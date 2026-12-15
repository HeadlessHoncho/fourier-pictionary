"""Turn an image into one closed curve and its Fourier series.

The curve is a single loop, so it is exactly a finite Fourier series:

    z(t) = sum_n c_n * exp(2 * pi * i * n * t),   t in [0, 1)

Pixel coordinates (y grows downward, matching the image):

    x = center_x + scale * Re(z)
    y = center_y + scale * Im(z)

Thin strokes are reduced to a centerline. Filled shapes contribute their
outline. Photos contribute an edge trace. Those strokes become one loop:
the pen tours each piece, crosses to the next along a straight bridge, and
retraces that bridge. The finished loop is a finite Fourier series.
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def load_gray(path: Path, max_side: int) -> np.ndarray:
    im = Image.open(path)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, rgba)
    gray = np.asarray(im.convert("L"), dtype=np.float64)
    h, w = gray.shape
    scale = max_side / max(h, w)
    if scale < 1:
        resized = im.convert("L").resize(
            (max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS
        )
        gray = np.asarray(resized, dtype=np.float64)
    return gray


def load_scene(path: Path, max_side: int) -> tuple[Image.Image, np.ndarray]:
    im = Image.open(path)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, rgba)
    rgb = im.convert("RGB")
    width, height = rgb.size
    scale = max_side / max(width, height)
    if scale < 1:
        rgb = rgb.resize(
            (max(1, int(width * scale)), max(1, int(height * scale))), Image.Resampling.LANCZOS
        )
    channels = np.asarray(rgb, dtype=np.float64)
    luma = 0.2126 * channels[:, :, 0] + 0.7152 * channels[:, :, 1] + 0.0722 * channels[:, :, 2]
    return rgb, luma


def box_blur(a: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return a
    kernel = np.ones(2 * radius + 1, dtype=np.float64)
    kernel /= kernel.sum()

    def along_rows(img: np.ndarray) -> np.ndarray:
        padded = np.pad(img, ((0, 0), (radius, radius)), mode="edge")
        out = np.zeros_like(img)
        for offset, weight in enumerate(kernel):
            out += weight * padded[:, offset : offset + img.shape[1]]
        return out

    return along_rows(along_rows(a).T).T


def sobel(a: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    p = np.pad(a, 1, mode="edge")
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (
        p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2]
    )
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (
        p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:]
    )
    return gx, gy, np.hypot(gx, gy)


def non_max_suppress(mag: np.ndarray, gx: np.ndarray, gy: np.ndarray) -> np.ndarray:
    ang = np.rad2deg(np.arctan2(gy, gx)) % 180
    m = mag
    z = np.zeros_like(m)
    left = np.pad(m, ((0, 0), (1, 0)), mode="edge")[:, :-1]
    right = np.pad(m, ((0, 0), (0, 1)), mode="edge")[:, 1:]
    up = np.pad(m, ((1, 0), (0, 0)), mode="edge")[:-1, :]
    down = np.pad(m, ((0, 1), (0, 0)), mode="edge")[1:, :]
    up_left = np.pad(m, ((1, 0), (1, 0)), mode="edge")[:-1, :-1]
    up_right = np.pad(m, ((1, 0), (0, 1)), mode="edge")[:-1, 1:]
    down_left = np.pad(m, ((0, 1), (1, 0)), mode="edge")[1:, :-1]
    down_right = np.pad(m, ((0, 1), (0, 1)), mode="edge")[1:, 1:]
    horiz = (ang < 22.5) | (ang >= 157.5)
    diag = (ang >= 22.5) & (ang < 67.5)
    vert = (ang >= 67.5) & (ang < 112.5)
    adiag = (ang >= 112.5) & (ang < 157.5)
    keep = np.zeros(m.shape, dtype=bool)
    keep[horiz] = (m[horiz] >= left[horiz]) & (m[horiz] >= right[horiz])
    keep[vert] = (m[vert] >= up[vert]) & (m[vert] >= down[vert])
    keep[diag] = (m[diag] >= up_right[diag]) & (m[diag] >= down_left[diag])
    keep[adiag] = (m[adiag] >= up_left[adiag]) & (m[adiag] >= down_right[adiag])
    out = z
    out[keep] = m[keep]
    return out


NEIGHBORS = (
    (-1, -1),
    (-1, 0),
    (-1, 1),
    (0, -1),
    (0, 1),
    (1, -1),
    (1, 0),
    (1, 1),
)


def otsu_threshold(gray: np.ndarray) -> int:
    hist, _ = np.histogram(gray.ravel(), bins=256, range=(0, 256))
    prob = hist.astype(np.float64) / max(1.0, float(hist.sum()))
    omega = np.cumsum(prob)
    mu = np.cumsum(prob * np.arange(256))
    total = mu[-1]
    denom = omega * (1.0 - omega)
    sigma = np.divide((total * omega - mu) ** 2, denom, out=np.zeros(256), where=denom > 0)
    return int(np.argmax(sigma))


def otsu_mask(gray: np.ndarray) -> np.ndarray:
    # A nearly white or nearly black page makes Otsu pick an empty class.
    # Split those on the paper color instead.
    paper = float(np.median(gray))
    if paper >= 200:
        return gray < paper * 0.82
    if paper <= 55:
        return gray > paper + (255.0 - paper) * 0.18
    thresh = otsu_threshold(gray)
    border = np.concatenate([gray[0, :], gray[-1, :], gray[:, 0], gray[:, -1]])
    if float(border.mean()) >= thresh:
        return gray < thresh
    return gray > thresh


def erode(mask: np.ndarray) -> np.ndarray:
    padded = np.pad(mask, 1, mode="constant", constant_values=False)
    out = padded[1:-1, 1:-1].copy()
    for dy, dx in NEIGHBORS:
        out &= padded[1 + dy : 1 + dy + mask.shape[0], 1 + dx : 1 + dx + mask.shape[1]]
    return out


def erosion_depth(mask: np.ndarray, cap: int = 12) -> int:
    current = mask
    depth = 0
    while current.any() and depth < cap:
        current = erode(current)
        depth += 1
    return depth


def skeletonize(mask: np.ndarray) -> np.ndarray:
    """Zhang-Suen thinning. Keeps endpoints and the center of each stroke."""
    img = np.pad(mask.astype(np.uint8), 1, mode="constant")
    changed = True
    while changed:
        changed = False
        for step in (0, 1):
            p2 = img[:-2, 1:-1]
            p3 = img[:-2, 2:]
            p4 = img[1:-1, 2:]
            p5 = img[2:, 2:]
            p6 = img[2:, 1:-1]
            p7 = img[2:, :-2]
            p8 = img[1:-1, :-2]
            p9 = img[:-2, :-2]
            center = img[1:-1, 1:-1]
            neighbors = (p2, p3, p4, p5, p6, p7, p8, p9)
            branch = np.zeros_like(center, dtype=np.uint8)
            for i, nbr in enumerate(neighbors):
                nxt = neighbors[(i + 1) % 8]
                branch += ((nbr == 0) & (nxt == 1)).astype(np.uint8)
            count = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9
            kill = (center == 1) & (count >= 2) & (count <= 6) & (branch == 1)
            if step == 0:
                kill &= (p2 * p4 * p6 == 0) & (p4 * p6 * p8 == 0)
            else:
                kill &= (p2 * p4 * p8 == 0) & (p2 * p6 * p8 == 0)
            if np.any(kill):
                center[kill] = 0
                changed = True
    return img[1:-1, 1:-1].astype(bool)


def boundary(mask: np.ndarray) -> np.ndarray:
    padded = np.pad(mask, 1, mode="constant", constant_values=False)
    center = padded[1:-1, 1:-1]
    return center & (
        ~padded[:-2, 1:-1] | ~padded[2:, 1:-1] | ~padded[1:-1, :-2] | ~padded[1:-1, 2:]
    )


def edge_binary(gray: np.ndarray) -> np.ndarray:
    blurred = box_blur(gray, 1)
    gx, gy, mag = sobel(blurred)
    thin = non_max_suppress(mag, gx, gy)
    peak = float(thin.max())
    if peak <= 0:
        return np.zeros(gray.shape, dtype=bool)
    binary = np.zeros(gray.shape, dtype=bool)
    for frac in (0.22, 0.12, 0.06):
        binary = thin >= frac * peak
        if int(binary.sum()) >= 32:
            break
    return binary


def ink_binary(gray: np.ndarray) -> np.ndarray:
    mask = otsu_mask(gray)
    if not mask.any():
        return edge_binary(gray)
    depth = erosion_depth(mask)
    fraction = float(mask.mean())
    if depth <= 5:
        return skeletonize(mask)
    if fraction < 0.55:
        return boundary(mask)
    return edge_binary(gray)


def _grid_graph(binary: np.ndarray) -> dict[tuple[int, int], list[tuple[int, int]]]:
    ys, xs = np.nonzero(binary)
    nodes = list(zip(ys.tolist(), xs.tolist()))
    present = set(nodes)
    adj: dict[tuple[int, int], list[tuple[int, int]]] = {node: [] for node in nodes}
    for y, x in nodes:
        for dy, dx in NEIGHBORS:
            other = (y + dy, x + dx)
            if other in present and (y, x) < other:
                adj[(y, x)].append(other)
                adj[other].append((y, x))
    return adj


def _components(adj: dict[tuple[int, int], list[tuple[int, int]]]) -> list[list[tuple[int, int]]]:
    seen: set[tuple[int, int]] = set()
    groups: list[list[tuple[int, int]]] = []
    for start in adj:
        if start in seen:
            continue
        stack = [start]
        seen.add(start)
        group: list[tuple[int, int]] = []
        while stack:
            node = stack.pop()
            group.append(node)
            for other in adj[node]:
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
        groups.append(group)
    return groups


def _double_odd_paths(group: set[tuple[int, int]], adj: dict[tuple[int, int], list[tuple[int, int]]]) -> None:
    odds = {node for node in group if len(adj[node]) % 2 == 1}
    while len(odds) >= 2:
        start = odds.pop()
        parent: dict[tuple[int, int], tuple[int, int] | None] = {start: None}
        queue: deque[tuple[int, int]] = deque([start])
        found = None
        while queue:
            node = queue.popleft()
            if node != start and node in odds:
                found = node
                break
            for other in adj[node]:
                if other not in parent and other in group:
                    parent[other] = node
                    queue.append(other)
        if found is None:
            break
        odds.remove(found)
        node = found
        while node != start:
            prev = parent[node]
            assert prev is not None
            adj[prev].append(node)
            adj[node].append(prev)
            node = prev


def _euler_circuit(
    start: tuple[int, int], adj: dict[tuple[int, int], list[tuple[int, int]]]
) -> list[tuple[int, int]]:
    local = {node: list(neighbors) for node, neighbors in adj.items()}
    stack = [start]
    trail: list[tuple[int, int]] = []
    while stack:
        node = stack[-1]
        if local[node]:
            nxt = local[node].pop()
            local[nxt].remove(node)
            stack.append(nxt)
        else:
            trail.append(stack.pop())
    trail.reverse()
    return trail


def _as_xy(circuit: list[tuple[int, int]]) -> np.ndarray:
    if len(circuit) >= 2 and circuit[0] == circuit[-1]:
        circuit = circuit[:-1]
    return np.asarray([(x, y) for y, x in circuit], dtype=np.float64)


def _nearest(path: np.ndarray, feature: np.ndarray) -> tuple[int, int]:
    delta_x = path[:, None, 0] - feature[None, :, 0]
    delta_y = path[:, None, 1] - feature[None, :, 1]
    index = int(np.argmin(delta_x * delta_x + delta_y * delta_y))
    row, col = divmod(index, feature.shape[0])
    return row, col


def _euler_pieces(binary: np.ndarray, min_chain: int) -> list[np.ndarray]:
    adj = _grid_graph(binary)
    pieces: list[np.ndarray] = []
    for group in _components(adj):
        if len(group) < min_chain:
            continue
        members = set(group)
        sub = {node: list(adj[node]) for node in members}
        _double_odd_paths(members, sub)
        circuit = _euler_circuit(group[0], sub)
        points = _as_xy(circuit)
        if len(points) >= min_chain:
            pieces.append(points)
    return pieces


def one_loop(binary: np.ndarray, min_chain: int) -> np.ndarray:
    """Cover every stroke with one closed tour. Bridges are crossed twice."""
    pieces = _euler_pieces(binary, min_chain)
    if not pieces:
        raise SystemExit("Nothing to trace. Try a higher-contrast image.")
    pieces.sort(key=len, reverse=True)
    path = pieces[0]
    rest = pieces[1:]
    while rest:
        best_k = 0
        best_i = 0
        best_j = 0
        best_d = float("inf")
        for k, feature in enumerate(rest):
            i, j = _nearest(path, feature)
            distance = float(np.sum((path[i] - feature[j]) ** 2))
            if distance < best_d:
                best_d = distance
                best_k = k
                best_i = i
                best_j = j
        feature = rest.pop(best_k)
        if best_j:
            feature = np.vstack([feature[best_j:], feature[:best_j]])
        detour = np.vstack([feature, feature[:1]])
        path = np.vstack([path[: best_i + 1], detour, path[best_i:]])
    return path


def stroke_binary(gray: np.ndarray) -> np.ndarray:
    binary = ink_binary(gray)
    if int(binary.sum()) < 32:
        binary = edge_binary(gray)
    return binary


def smooth_closed(pts: np.ndarray, win: int) -> np.ndarray:
    if win <= 1 or len(pts) < win:
        return pts
    acc = np.zeros_like(pts)
    half = win // 2
    for i in range(-half, half + 1):
        acc += np.roll(pts, i, axis=0)
    return acc / win


def resample_closed(pts: np.ndarray, samples: int) -> np.ndarray:
    if len(pts) < 2:
        raise SystemExit("The traced curve is too short.")
    loop = np.vstack([pts, pts[0]])
    step = np.hypot(np.diff(loop[:, 0]), np.diff(loop[:, 1]))
    length = float(step.sum())
    if length <= 0:
        raise SystemExit("The traced curve has no length.")
    cumulative = np.concatenate([[0.0], np.cumsum(step)])
    targets = np.linspace(0.0, length, samples, endpoint=False)
    x = np.interp(targets, cumulative, loop[:, 0])
    y = np.interp(targets, cumulative, loop[:, 1])
    return np.column_stack([x, y])


def fourier_coefficients(pts: np.ndarray) -> dict:
    center = pts.mean(axis=0)
    centered = pts - center
    scale = float(np.max(np.abs(centered)))
    if scale == 0:
        raise SystemExit("The curve collapsed to a point.")
    z = (centered[:, 0] + 1j * centered[:, 1]) / scale
    coeffs = np.fft.fft(z) / len(z)
    freq = np.fft.fftfreq(len(z), d=1.0 / len(z)).astype(int)
    return {
        "center": center,
        "scale": scale,
        "freq": freq,
        "coeffs": coeffs,
        "samples": z,
    }


def reconstruct(freq: np.ndarray, coeffs: np.ndarray, count: int, samples: int) -> np.ndarray:
    count = max(1, min(count, len(coeffs)))
    order = np.argsort(-np.abs(coeffs))[:count]
    t = np.linspace(0.0, 1.0, samples, endpoint=False)
    chosen_n = freq[order].astype(np.float64)[:, None]
    chosen_c = coeffs[order][:, None]
    return np.sum(chosen_c * np.exp(2j * np.pi * chosen_n * t[None, :]), axis=0)


def to_pixels(z: np.ndarray, center: np.ndarray, scale: float) -> np.ndarray:
    return np.column_stack([center[0] + scale * z.real, center[1] + scale * z.imag])


def write_svg(path: Path, pts: np.ndarray, width: int, height: int) -> None:
    commands = [f"M {pts[0, 0]:.2f} {pts[0, 1]:.2f}"]
    commands.extend(f"L {x:.2f} {y:.2f}" for x, y in pts[1:])
    commands.append("Z")
    body = " ".join(commands)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">
  <rect width="100%" height="100%" fill="white"/>
  <path d="{body}" fill="none" stroke="black" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def write_preview(
    path: Path,
    gray: np.ndarray,
    loop: np.ndarray,
    series: np.ndarray,
    terms: int,
) -> None:
    h, w = gray.shape
    src = Image.fromarray(gray.astype(np.uint8), mode="L").convert("RGB")
    panels = [src, _ink(loop, w, h), _ink(series, w, h)]
    labels = ["source", "single closed curve", f"Fourier series, {terms} terms"]
    pad = 8
    label_h = 22
    canvas = Image.new("RGB", (w * 3 + pad * 4, h + pad * 2 + label_h), "white")
    draw = ImageDraw.Draw(canvas)
    for i, (panel, label) in enumerate(zip(panels, labels)):
        x = pad + i * (w + pad)
        canvas.paste(panel, (x, pad))
        draw.text((x, pad + h + 4), label, fill=(0, 0, 0))
    canvas.save(path)


def _ink(pts: np.ndarray, w: int, h: int) -> Image.Image:
    im = Image.new("RGB", (w, h), "white")
    draw = ImageDraw.Draw(im)
    xy = [(float(x), float(y)) for x, y in pts]
    xy.append(xy[0])
    draw.line(xy, fill=(0, 0, 0), width=2, joint="curve")
    return im


def write_json(path: Path, spec: dict, terms: int) -> None:
    freq = spec["freq"]
    coeffs = spec["coeffs"]
    order = np.argsort(-np.abs(coeffs))
    kept = order[:terms]
    ranking = np.argsort(freq[kept])
    kept = kept[ranking]
    payload = {
        "parameter": "t in [0, 1)",
        "formula": "z(t) = sum c_n * exp(2*pi*i*n*t)",
        "pixel": "x = center[0] + scale * Re(z); y = center[1] + scale * Im(z)",
        "y_axis": "down",
        "center": [float(spec["center"][0]), float(spec["center"][1])],
        "scale": spec["scale"],
        "terms": [
            {
                "n": int(freq[i]),
                "re": float(coeffs[i].real),
                "im": float(coeffs[i].imag),
            }
            for i in kept
        ],
    }
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def write_viewer(path: Path, spec: dict, terms: int) -> None:
    freq = spec["freq"]
    coeffs = spec["coeffs"]
    order = np.argsort(-np.abs(coeffs))[:terms]
    terms_js = [
        [int(freq[i]), float(coeffs[i].real), float(coeffs[i].imag)]
        for i in order
    ]
    # Largest circles first, which is the usual epicycle order.
    terms_js.sort(key=lambda row: -(row[1] ** 2 + row[2] ** 2))
    data = json.dumps(terms_js)
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Fourier series drawing</title>
<style>
  body {{ margin: 0; font: 15px sans-serif; background: #f4f4f4; color: #111; }}
  main {{ max-width: 920px; margin: 24px auto; padding: 0 16px; }}
  canvas {{ width: 100%; height: auto; background: white; border: 1px solid #ccc; }}
  label {{ display: block; margin: 12px 0; }}
  input {{ width: 100%; }}
</style>
</head>
<body>
<main>
  <p>One closed curve. Drag the slider to add harmonics. The pen is the partial sum.</p>
  <canvas id="c" width="880" height="640"></canvas>
  <label>Harmonics: <span id="count"></span>
    <input id="k" type="range" min="1" max="{terms}" value="{terms}"/>
  </label>
</main>
<script>
const TERMS = {data};
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const slider = document.getElementById("k");
const count = document.getElementById("count");
const SAMPLES = 1200;
let path = [];
let t0 = performance.now();

function partial(k) {{
  const use = TERMS.slice(0, k);
  const pts = new Array(SAMPLES);
  for (let s = 0; s < SAMPLES; s++) {{
    const t = s / SAMPLES;
    let re = 0, im = 0;
    for (const [n, cr, ci] of use) {{
      const ang = 2 * Math.PI * n * t;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      re += cr * cs - ci * sn;
      im += cr * sn + ci * cs;
    }}
    pts[s] = [re, im];
  }}
  return pts;
}}

function frame(now) {{
  const k = Number(slider.value);
  count.textContent = k + " / " + TERMS.length;
  if (path.length !== k) path = partial(k);
  const t = ((now - t0) / 8000) % 1;
  const use = TERMS.slice(0, k);
  let max = 1e-6;
  for (const p of path) max = Math.max(max, Math.abs(p[0]), Math.abs(p[1]));
  const margin = 28;
  const scale = (Math.min(canvas.width, canvas.height) / 2 - margin) / max;
  const ox = canvas.width / 2, oy = canvas.height / 2;
  const X = (v) => ox + v * scale;
  const Y = (v) => oy + v * scale;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  path.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
  ctx.closePath();
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  let re = 0, im = 0;
  ctx.lineWidth = 1;
  for (const [n, cr, ci] of use) {{
    const ang = 2 * Math.PI * n * t;
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const dre = cr * cs - ci * sn;
    const dim = cr * sn + ci * cs;
    const amp = Math.hypot(dre, dim);
    if (amp * scale > 1.2) {{
      ctx.beginPath();
      ctx.arc(X(re), Y(im), amp * scale, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(X(re), Y(im));
      ctx.lineTo(X(re + dre), Y(im + dim));
      ctx.stroke();
    }}
    re += dre;
    im += dim;
  }}
  ctx.beginPath();
  ctx.arc(X(re), Y(im), 3.5, 0, Math.PI * 2);
  ctx.fillStyle = "#c0392b";
  ctx.fill();
  requestAnimationFrame(frame);
}}
slider.addEventListener("input", () => {{ path = []; }});
requestAnimationFrame(frame);
</script>
</body>
</html>
"""
    path.write_text(html, encoding="utf-8")


def terms_for_error(spec: dict, tolerance: float) -> int:
    samples = spec["samples"]
    lo, hi = 1, len(samples)
    best = hi
    while lo <= hi:
        mid = (lo + hi) // 2
        drawn = reconstruct(spec["freq"], spec["coeffs"], mid, len(samples))
        error = float(np.max(np.abs(drawn - samples)))
        if error <= tolerance:
            best = mid
            hi = mid - 1
        else:
            lo = mid + 1
    return best


def contour_loops(luma: np.ndarray, min_chain: int) -> list[np.ndarray]:
    """Closed brightness contours. Each one is a separate Fourier series."""
    blurred = box_blur(luma, 1)
    subject = blurred[blurred < 235]
    if subject.size < 32:
        subject = blurred.ravel()
    levels = np.quantile(subject, [0.12, 0.28, 0.45, 0.62, 0.78, 0.90])
    height, _width = blurred.shape
    loops: list[np.ndarray] = []
    for level in levels:
        edge = boundary(blurred <= float(level))
        edge[0, :] = False
        edge[-1, :] = False
        edge[:, 0] = False
        edge[:, -1] = False
        for pts in _euler_pieces(edge, min_chain):
            vertical = pts[:, 1]
            # The soft floor shadow is a wide mark along the bottom edge.
            if vertical.min() > height * 0.9 and (vertical.max() - vertical.min()) < height * 0.06:
                continue
            loops.append(pts)
    if not loops:
        raise SystemExit("No closed contours found.")
    return loops


def convert_contours(luma: np.ndarray, sample_cap: int, terms: int, min_chain: int, smooth: int) -> dict:
    curves = []
    worst = 0.0
    for loop in contour_loops(luma, min_chain):
        smoothed = smooth_closed(loop, smooth)
        count = int(np.clip(len(smoothed), 64, min(sample_cap, 768)))
        sampled = resample_closed(smoothed, count)
        spec = fourier_coefficients(sampled)
        kept = min(terms, count) if terms > 0 else terms_for_error(spec, 0.008)
        partial = reconstruct(spec["freq"], spec["coeffs"], kept, count)
        error = float(np.max(np.abs(partial - spec["samples"])))
        worst = max(worst, error)
        curves.append(
            {
                "spec": spec,
                "count": kept,
                "loop_px": to_pixels(spec["samples"], spec["center"], spec["scale"]),
                "series_px": to_pixels(partial, spec["center"], spec["scale"]),
            }
        )
    return {"curves": curves, "partial_err": worst}


def convert(gray: np.ndarray, samples: int, terms: int, min_chain: int, smooth: int) -> dict:
    loop = one_loop(stroke_binary(gray), min_chain)
    loop = smooth_closed(loop, smooth)
    sampled = resample_closed(loop, samples)
    spec = fourier_coefficients(sampled)
    count = min(terms, samples) if terms > 0 else terms_for_error(spec, 0.008)
    full = reconstruct(spec["freq"], spec["coeffs"], samples, samples)
    partial = reconstruct(spec["freq"], spec["coeffs"], count, samples)
    return {
        "spec": spec,
        "count": count,
        "full_err": float(np.max(np.abs(full - spec["samples"]))),
        "partial_err": float(np.max(np.abs(partial - spec["samples"]))),
        "loop_px": to_pixels(spec["samples"], spec["center"], spec["scale"]),
        "series_px": to_pixels(partial, spec["center"], spec["scale"]),
    }


def _path_data(pts: np.ndarray) -> str:
    commands = [f"M {pts[0, 0]:.2f} {pts[0, 1]:.2f}"]
    commands.extend(f"L {x:.2f} {y:.2f}" for x, y in pts[1:])
    commands.append("Z")
    return " ".join(commands)


def write_svg_many(path: Path, loops: list[np.ndarray], width: int, height: int) -> None:
    body = " ".join(_path_data(pts) for pts in loops if len(pts) >= 2)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">
  <rect width="100%" height="100%" fill="white"/>
  <path d="{body}" fill="none" stroke="black" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def _ink_many(loops: list[np.ndarray], w: int, h: int) -> Image.Image:
    im = Image.new("RGB", (w, h), "white")
    draw = ImageDraw.Draw(im)
    for pts in loops:
        xy = [(float(x), float(y)) for x, y in pts]
        xy.append(xy[0])
        draw.line(xy, fill=(0, 0, 0), width=1, joint="curve")
    return im


def _curve_record(spec: dict, terms: int) -> dict:
    freq = spec["freq"]
    coeffs = spec["coeffs"]
    order = np.argsort(-np.abs(coeffs))[:terms]
    order = order[np.argsort(freq[order])]
    return {
        "center": [float(spec["center"][0]), float(spec["center"][1])],
        "scale": spec["scale"],
        "terms": [
            {"n": int(freq[i]), "re": float(coeffs[i].real), "im": float(coeffs[i].imag)}
            for i in order
        ],
    }


def write_contours(out: Path, source: Image.Image, result: dict) -> None:
    out.mkdir(parents=True, exist_ok=True)
    width, height = source.size
    curves = result["curves"]
    loops = [curve["loop_px"] for curve in curves]
    series = [curve["series_px"] for curve in curves]
    write_svg_many(out / "curve.svg", loops, width, height)
    write_svg_many(out / "fourier.svg", series, width, height)
    payload = {
        "kind": "separate curves",
        "parameter": "t in [0, 1) for each curve",
        "formula": "z(t) = sum c_n * exp(2*pi*i*n*t)",
        "pixel": "x = center[0] + scale * Re(z); y = center[1] + scale * Im(z)",
        "y_axis": "down",
        "curves": [_curve_record(curve["spec"], curve["count"]) for curve in curves],
    }
    (out / "coefficients.json").write_text(json.dumps(payload), encoding="utf-8")
    write_contour_viewer(out / "epicycles.html", payload["curves"])
    panels = [source, _ink_many(loops, width, height), _ink_many(series, width, height)]
    labels = ["source", f"{len(curves)} closed curves", "one Fourier series each"]
    pad = 8
    canvas = Image.new("RGB", (width * 3 + pad * 4, height + pad * 2 + 22), "white")
    draw = ImageDraw.Draw(canvas)
    for i, (panel, label) in enumerate(zip(panels, labels)):
        x = pad + i * (width + pad)
        canvas.paste(panel, (x, pad))
        draw.text((x, pad + height + 4), label, fill=(0, 0, 0))
    canvas.save(out / "preview.png")


def write_contour_viewer(path: Path, curves: list[dict]) -> None:
    packed = []
    for curve in curves:
        terms = sorted(curve["terms"], key=lambda term: -(term["re"] ** 2 + term["im"] ** 2))
        packed.append(
            {
                "cx": curve["center"][0],
                "cy": curve["center"][1],
                "scale": curve["scale"],
                "terms": [[term["n"], term["re"], term["im"]] for term in terms],
            }
        )
    data = json.dumps(packed)
    longest = max(len(curve["terms"]) for curve in curves)
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Fourier contour drawing</title>
<style>
  body {{ margin: 0; font: 15px sans-serif; background: #f4f4f4; color: #111; }}
  main {{ max-width: 920px; margin: 24px auto; padding: 0 16px; }}
  canvas {{ width: 100%; height: auto; background: white; border: 1px solid #ccc; }}
  label {{ display: block; margin: 12px 0; }}
  input {{ width: 100%; }}
</style>
</head>
<body>
<main>
  <p>Each closed curve is its own Fourier series. The slider keeps that many harmonics of every curve.</p>
  <canvas id="c" width="880" height="720"></canvas>
  <label>Harmonics per curve: <span id="count"></span>
    <input id="k" type="range" min="1" max="{longest}" value="{longest}"/>
  </label>
</main>
<script>
const CURVES = {data};
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const slider = document.getElementById("k");
const count = document.getElementById("count");
let cacheKey = -1;
let paths = [];

function build(k) {{
  return CURVES.map((curve) => {{
    const use = curve.terms.slice(0, k);
    const samples = Math.max(80, Math.min(500, use.length * 4));
    const pts = new Array(samples);
    for (let s = 0; s < samples; s++) {{
      const t = s / samples;
      let re = 0, im = 0;
      for (const [n, cr, ci] of use) {{
        const ang = 2 * Math.PI * n * t;
        const cs = Math.cos(ang), sn = Math.sin(ang);
        re += cr * cs - ci * sn;
        im += cr * sn + ci * cs;
      }}
      pts[s] = [curve.cx + curve.scale * re, curve.cy + curve.scale * im];
    }}
    return pts;
  }});
}}

function frame(now) {{
  const k = Number(slider.value);
  count.textContent = k;
  if (cacheKey !== k) {{ paths = build(k); cacheKey = k; }}
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const path of paths) for (const [x, y] of path) {{
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }}
  const margin = 16;
  const scale = Math.min((canvas.width - margin * 2) / (maxX - minX || 1), (canvas.height - margin * 2) / (maxY - minY || 1));
  const X = (v) => margin + (v - minX) * scale;
  const Y = (v) => margin + (v - minY) * scale;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 1.2;
  const t = ((now - t0) / 9000) % 1;
  paths.forEach((path) => {{
    ctx.beginPath();
    path.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
    ctx.closePath();
    ctx.stroke();
    const pen = path[Math.floor(t * path.length) % path.length];
    ctx.beginPath();
    ctx.arc(X(pen[0]), Y(pen[1]), 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "#c0392b";
    ctx.fill();
  }});
  requestAnimationFrame(frame);
}}
const t0 = performance.now();
slider.addEventListener("input", () => {{ cacheKey = -1; }});
requestAnimationFrame(frame);
</script>
</body>
</html>
"""
    path.write_text(html, encoding="utf-8")


def write_outputs(out: Path, gray: np.ndarray, result: dict) -> None:
    out.mkdir(parents=True, exist_ok=True)
    h, w = gray.shape
    write_svg(out / "curve.svg", result["loop_px"], w, h)
    write_svg(out / "fourier.svg", result["series_px"], w, h)
    write_json(out / "coefficients.json", result["spec"], result["count"])
    write_viewer(out / "epicycles.html", result["spec"], result["count"])
    write_preview(out / "preview.png", gray, result["loop_px"], result["series_px"], result["count"])


def demo_face(path: Path) -> None:
    im = Image.new("L", (640, 720), 255)
    draw = ImageDraw.Draw(im)
    draw.ellipse((120, 80, 520, 560), outline=0, width=2)
    draw.polygon([(230, 150), (270, 40), (320, 160)], outline=0, width=2)
    draw.polygon([(410, 160), (470, 40), (500, 170)], outline=0, width=2)
    draw.ellipse((210, 240, 290, 320), outline=0, width=2)
    draw.ellipse((350, 240, 430, 320), outline=0, width=2)
    draw.arc((250, 300, 390, 430), 20, 160, fill=0, width=2)
    draw.arc((190, 380, 450, 520), 15, 165, fill=0, width=2)
    for x0, x1, y in ((80, 200, 280), (80, 190, 320), (80, 200, 360), (440, 580, 280), (450, 580, 320), (440, 570, 360)):
        draw.line((x0, y, x1, y + 8), fill=0, width=2)
    im.save(path)


def self_test() -> None:
    n = 256
    t = np.linspace(0.0, 1.0, n, endpoint=False)
    z = np.exp(2j * np.pi * t)
    coeffs = np.fft.fft(z) / n
    # A unit circle traversed once is the single harmonic n = 1.
    assert abs(coeffs[1] - 1) < 1e-9
    assert np.max(np.abs(np.delete(coeffs, 1))) < 1e-9
    back = np.fft.ifft(coeffs * n)
    assert np.max(np.abs(back - z)) < 1e-9


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", nargs="?", type=Path, help="Input image")
    parser.add_argument("--out", type=Path, help="Output directory")
    parser.add_argument("--samples", type=int, default=2048, help="Points on the closed curve (default 2048)")
    parser.add_argument(
        "--terms",
        type=int,
        default=0,
        help="Harmonics to keep. 0 keeps the smallest set that stays within 0.8%% of the curve.",
    )
    parser.add_argument("--max-side", type=int, default=720, help="Resize so the long side is at most this")
    parser.add_argument("--min-chain", type=int, default=16, help="Drop traced strokes shorter than this")
    parser.add_argument("--smooth", type=int, default=3, help="Circular moving-average window before the series")
    parser.add_argument("--demo", action="store_true", help="Draw a sample face and convert it")
    parser.add_argument(
        "--mode",
        choices=("loop", "contours"),
        default="loop",
        help="loop is one series. contours is one series per closed brightness curve.",
    )
    args = parser.parse_args()
    self_test()
    if args.demo:
        demo_dir = Path(__file__).resolve().parent / "demo"
        demo_dir.mkdir(parents=True, exist_ok=True)
        image = demo_dir / "face.png"
        demo_face(image)
        args.out = args.out or (demo_dir / "out")
    elif args.image is None:
        parser.error("give an image path, or pass --demo")
    else:
        image = args.image
    out = args.out or image.with_name(image.stem + "-fourier")
    if args.mode == "contours":
        source, luma = load_scene(image, args.max_side)
        result = convert_contours(luma, args.samples, args.terms, args.min_chain, args.smooth)
        write_contours(out, source, result)
        counts = [curve["count"] for curve in result["curves"]]
        print(f"curves: {len(counts)}")
        print(f"harmonics per curve: {min(counts)} to {max(counts)}")
        print(f"kept-series max error: {result['partial_err']:.3e}")
    else:
        gray = load_gray(image, args.max_side)
        result = convert(gray, args.samples, args.terms, args.min_chain, args.smooth)
        write_outputs(out, gray, result)
        print(f"curve samples: {args.samples}")
        print(f"harmonics kept: {result['count']}")
        print(f"full-series sample error: {result['full_err']:.3e}")
        print(f"kept-series max error: {result['partial_err']:.3e}")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
