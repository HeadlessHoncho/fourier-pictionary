/* Circle mode. Each superpixel is one closed Fourier series.
   Frames open as gray specks and grow on a cubed log curve. Color uses the
   same fade as Pieces, fed that cubed clock, so it stays gray well past halfway. */
const CIRCLE_FRAMES = 34;
const CIRCLE_TERMS = 48;
const CIRCLE_SAMPLES = 128;
const CIRCLE_DRAW = 200;
const CIRCLE_SMALL = 0.04;

function circleFrameCount() {
  return CIRCLE_FRAMES;
}

function circleColor(t) {
  const eased = t * t * t;
  if (eased <= 0) return 0;
  if (eased >= 1) return 1;
  return 1 - Math.log(1 + 5 * (1 - eased)) / Math.log(6);
}

function circleStep(index) {
  const last = CIRCLE_FRAMES - 1;
  if (index >= last) return { terms: CIRCLE_TERMS, scale: 1, color: 1 };
  const t = index <= 0 ? 0 : index / last;
  const eased = t * t * t;
  const scale = Math.exp(Math.log(CIRCLE_SMALL) * (1 - eased));
  const terms = Math.round(Math.exp(Math.log(3) * (1 - eased) + Math.log(CIRCLE_TERMS) * eased));
  return { terms, scale, color: circleColor(t) };
}

function circleFade(color, saturation) {
  const gray = 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2];
  return [
    Math.round(gray + saturation * (color[0] - gray)),
    Math.round(gray + saturation * (color[1] - gray)),
    Math.round(gray + saturation * (color[2] - gray)),
  ];
}

function circleLab(r, g, b) {
  let red = r / 255;
  let green = g / 255;
  let blue = b / 255;
  red = red <= 0.04045 ? red / 12.92 : ((red + 0.055) / 1.055) ** 2.4;
  green = green <= 0.04045 ? green / 12.92 : ((green + 0.055) / 1.055) ** 2.4;
  blue = blue <= 0.04045 ? blue / 12.92 : ((blue + 0.055) / 1.055) ** 2.4;
  let x = red * 0.4124564 + green * 0.3575761 + blue * 0.1804375;
  let y = red * 0.2126729 + green * 0.7151522 + blue * 0.072175;
  let z = red * 0.0193339 + green * 0.119192 + blue * 0.9503041;
  x /= 0.95047;
  z /= 1.08883;
  const bend = (value) => (value > 0.008856 ? Math.cbrt(value) : 7.787037 * value + 16 / 116);
  const fx = bend(x);
  const fy = bend(y);
  const fz = bend(z);
  return [(116 * fy - 16) * 2.55, 500 * (fx - fy) + 128, 200 * (fy - fz) + 128];
}

function circleSlic(rgba, width, height) {
  const segments = 110;
  const compactness = 16;
  const iterations = 8;
  const count = width * height;
  const step = Math.max(8, Math.round(Math.sqrt(count / segments)));
  const lab = new Float32Array(count * 3);
  for (let i = 0, pixel = 0; i < count; i += 1, pixel += 4) {
    const sample = circleLab(rgba[pixel], rgba[pixel + 1], rgba[pixel + 2]);
    lab[i * 3] = sample[0];
    lab[i * 3 + 1] = sample[1];
    lab[i * 3 + 2] = sample[2];
  }
  const centers = [];
  for (let y = Math.floor(step / 2); y < height; y += step) {
    for (let x = Math.floor(step / 2); x < width; x += step) {
      const at = (y * width + x) * 3;
      centers.push([lab[at], lab[at + 1], lab[at + 2], y, x]);
    }
  }
  const labels = new Int32Array(count);
  const distance = new Float32Array(count);
  const spatial = (compactness / step) ** 2;
  for (let round = 0; round < iterations; round += 1) {
    labels.fill(-1);
    distance.fill(Infinity);
    for (let index = 0; index < centers.length; index += 1) {
      const center = centers[index];
      const cy = center[3] | 0;
      const cx = center[4] | 0;
      const y0 = Math.max(0, cy - 2 * step);
      const y1 = Math.min(height, cy + 2 * step + 1);
      const x0 = Math.max(0, cx - 2 * step);
      const x1 = Math.min(width, cx + 2 * step + 1);
      for (let y = y0; y < y1; y += 1) {
        const row = y * width;
        const dy = y - center[3];
        for (let x = x0; x < x1; x += 1) {
          const at = row + x;
          const colorAt = at * 3;
          const dl = lab[colorAt] - center[0];
          const da = lab[colorAt + 1] - center[1];
          const db = lab[colorAt + 2] - center[2];
          const dx = x - center[4];
          const dist = dl * dl + da * da + db * db + spatial * (dy * dy + dx * dx);
          if (dist < distance[at]) {
            distance[at] = dist;
            labels[at] = index;
          }
        }
      }
    }
    const sumL = new Float64Array(centers.length);
    const sumA = new Float64Array(centers.length);
    const sumB = new Float64Array(centers.length);
    const sumY = new Float64Array(centers.length);
    const sumX = new Float64Array(centers.length);
    const seen = new Uint32Array(centers.length);
    for (let y = 0; y < height; y += 1) {
      const row = y * width;
      for (let x = 0; x < width; x += 1) {
        const index = labels[row + x];
        if (index < 0) continue;
        const colorAt = (row + x) * 3;
        sumL[index] += lab[colorAt];
        sumA[index] += lab[colorAt + 1];
        sumB[index] += lab[colorAt + 2];
        sumY[index] += y;
        sumX[index] += x;
        seen[index] += 1;
      }
    }
    for (let index = 0; index < centers.length; index += 1) {
      if (!seen[index]) continue;
      const n = seen[index];
      centers[index][0] = sumL[index] / n;
      centers[index][1] = sumA[index] / n;
      centers[index][2] = sumB[index] / n;
      centers[index][3] = sumY[index] / n;
      centers[index][4] = sumX[index] / n;
    }
  }
  for (let i = 0; i < count; i += 1) if (labels[i] < 0) labels[i] = 0;
  return labels;
}

function circleComponents(mask, width, height) {
  const labels = new Int32Array(width * height);
  let count = 0;
  const stack = [];
  for (let i = 0; i < labels.length; i += 1) {
    if (!mask[i] || labels[i]) continue;
    count += 1;
    labels[i] = count;
    stack.push(i);
    while (stack.length) {
      const at = stack.pop();
      const x = at % width;
      const y = (at / width) | 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const next = ny * width + nx;
          if (!mask[next] || labels[next]) continue;
          labels[next] = count;
          stack.push(next);
        }
      }
    }
  }
  return { labels, count };
}

function circleTrace(mask, width, height) {
  let start = -1;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i]) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];
  const sx = start % width;
  const sy = (start / width) | 0;
  const points = [[sx, sy]];
  let x = sx;
  let y = sy;
  let prev = 4;
  const limit = width * height + 4;
  for (let guard = 0; guard < limit; guard += 1) {
    let found = -1;
    for (let turn = 0; turn < 8; turn += 1) {
      const dir = (prev + 1 + turn) & 7;
      const nx = x + dx[dir];
      const ny = y + dy[dir];
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[ny * width + nx]) {
        found = dir;
        break;
      }
    }
    if (found < 0) break;
    x += dx[found];
    y += dy[found];
    prev = (found + 4) & 7;
    if (x === sx && y === sy) break;
    points.push([x, y]);
  }
  return points.length >= 8 ? points : null;
}

function circleResample(points, samples) {
  const n = points.length;
  if (n < 3) return null;
  const cumulative = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    cumulative[i + 1] = cumulative[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cumulative[n];
  if (length < 2) return null;
  const out = new Array(samples);
  let seg = 0;
  for (let s = 0; s < samples; s += 1) {
    const target = length * s / samples;
    while (seg < n - 1 && cumulative[seg + 1] < target) seg += 1;
    const span = cumulative[seg + 1] - cumulative[seg] || 1;
    const t = (target - cumulative[seg]) / span;
    const a = points[seg];
    const b = points[(seg + 1) % n];
    out[s] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  return out;
}

function circleSeries(points) {
  const sampled = circleResample(points, CIRCLE_SAMPLES);
  if (!sampled) return null;
  const n = CIRCLE_SAMPLES;
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  const freq = new Float64Array(n);
  for (let k = 0; k < n; k += 1) {
    let re = 0;
    let im = 0;
    for (let t = 0; t < n; t += 1) {
      const ang = -2 * Math.PI * k * t / n;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const x = sampled[t][0];
      const y = sampled[t][1];
      re += x * cs + y * sn;
      im += y * cs - x * sn;
    }
    real[k] = re / n;
    imag[k] = im / n;
    freq[k] = k < n / 2 ? k : k - n;
  }
  const order = new Array(n);
  for (let i = 0; i < n; i += 1) order[i] = i;
  order.sort((a, b) => (Math.abs(freq[a]) + (freq[a] < 0 ? 0.1 : 0)) - (Math.abs(freq[b]) + (freq[b] < 0 ? 0.1 : 0)));
  const sortedReal = new Float64Array(n);
  const sortedImag = new Float64Array(n);
  const sortedFreq = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    sortedReal[i] = real[order[i]];
    sortedImag[i] = imag[order[i]];
    sortedFreq[i] = freq[order[i]];
  }
  return { real: sortedReal, imag: sortedImag, freq: sortedFreq };
}

function decodeCirclePieces(raw) {
  if (!raw || raw.length < 4) return null;
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const count = view.getUint32(0, true);
  const stride = 32 + 128 * 24;
  if (count > 2000 || raw.length < 4 + count * stride) return null;
  const pieces = [];
  let offset = 4;
  for (let i = 0; i < count; i += 1) {
    const area = view.getFloat64(offset, true);
    offset += 8;
    const color = [
      view.getFloat64(offset, true),
      view.getFloat64(offset + 8, true),
      view.getFloat64(offset + 16, true),
    ];
    offset += 24;
    const real = new Float64Array(128);
    const imag = new Float64Array(128);
    const freq = new Float64Array(128);
    for (let k = 0; k < 128; k += 1) real[k] = view.getFloat64(offset + k * 8, true);
    offset += 128 * 8;
    for (let k = 0; k < 128; k += 1) imag[k] = view.getFloat64(offset + k * 8, true);
    offset += 128 * 8;
    for (let k = 0; k < 128; k += 1) freq[k] = view.getFloat64(offset + k * 8, true);
    offset += 128 * 8;
    pieces.push({ area, color, real, imag, freq });
  }
  return pieces;
}

function buildCirclePieces(rgba, width, height) {
  if (typeof engineBuildCircles === "function") {
    try {
      const raw = engineBuildCircles(rgba, width, height);
      const built = raw instanceof Uint8Array ? decodeCirclePieces(raw) : null;
      if (built && built.length) return built;
    } catch (error) {
      /* The script in this file still builds the series if the engine cannot. */
    }
  }
  return buildCirclePiecesJs(rgba, width, height);
}

function buildCirclePiecesJs(rgba, width, height) {
  const labels = circleSlic(rgba, width, height);
  const clusterCount = labels.reduce((max, value) => (value > max ? value : max), 0) + 1;
  const pieces = [];
  const mask = new Uint8Array(width * height);
  for (let cluster = 0; cluster < clusterCount; cluster += 1) {
    mask.fill(0);
    let any = false;
    for (let i = 0; i < labels.length; i += 1) {
      if (labels[i] === cluster) {
        mask[i] = 1;
        any = true;
      }
    }
    if (!any) continue;
    const parts = circleComponents(mask, width, height);
    for (let part = 1; part <= parts.count; part += 1) {
      let area = 0;
      let red = 0;
      let green = 0;
      let blue = 0;
      const partMask = new Uint8Array(width * height);
      for (let i = 0; i < parts.labels.length; i += 1) {
        if (parts.labels[i] !== part) continue;
        partMask[i] = 1;
        area += 1;
        const pixel = i * 4;
        red += rgba[pixel];
        green += rgba[pixel + 1];
        blue += rgba[pixel + 2];
      }
      if (area < 24) continue;
      const contour = circleTrace(partMask, width, height);
      if (!contour) continue;
      const series = circleSeries(contour);
      if (!series) continue;
      pieces.push({
        area,
        color: [red / area, green / area, blue / area],
        real: series.real,
        imag: series.imag,
        freq: series.freq,
      });
    }
  }
  pieces.sort((a, b) => b.area - a.area);
  return pieces;
}

function circlePolygon(piece, count, scale) {
  const use = Math.max(1, Math.min(count, piece.real.length));
  const xy = new Int32Array(CIRCLE_DRAW * 2);
  for (let sample = 0; sample < CIRCLE_DRAW; sample += 1) {
    const theta = sample / CIRCLE_DRAW;
    let x = 0;
    let y = 0;
    for (let k = 0; k < use; k += 1) {
      let re = piece.real[k];
      let im = piece.imag[k];
      if (Math.abs(piece.freq[k]) > 0.5) {
        re *= scale;
        im *= scale;
      }
      const ang = 2 * Math.PI * piece.freq[k] * theta;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      x += re * cs - im * sn;
      y += re * sn + im * cs;
    }
    xy[sample * 2] = Math.round(x);
    xy[sample * 2 + 1] = Math.round(y);
  }
  return xy;
}

function paintCircleFrame(context, width, height, pieces, index) {
  const step = circleStep(index);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.lineWidth = 2;
  context.lineJoin = "round";
  context.lineCap = "round";
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    const poly = circlePolygon(piece, step.terms, step.scale);
    const ink = circleFade(piece.color, step.color);
    context.beginPath();
    context.moveTo(poly[0], poly[1]);
    for (let p = 2; p < poly.length; p += 2) context.lineTo(poly[p], poly[p + 1]);
    context.closePath();
    context.fillStyle = `rgb(${ink[0]},${ink[1]},${ink[2]})`;
    context.strokeStyle = context.fillStyle;
    context.fill();
    context.stroke();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildCirclePieces, circleStep, circleFrameCount, circlePolygon, circleFade };
}
