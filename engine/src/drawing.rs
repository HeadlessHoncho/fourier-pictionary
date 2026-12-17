//! Drawing curves. Same tracer as Play.html: brightness bands, an Euler tour, then a magnitude-sorted series.
//! Neighbor order follows the page, so a picture keeps the curves it already draws.

const MIN_CHAIN: usize = 22;
const LEVELS: [f64; 6] = [0.12, 0.28, 0.45, 0.62, 0.78, 0.90];
const NEIGHBORS: [(i32, i32); 8] = [
    (-1, -1),
    (-1, 0),
    (-1, 1),
    (0, -1),
    (0, 1),
    (1, -1),
    (1, 0),
    (1, 1),
];

struct Term {
    n: i32,
    re: f64,
    im: f64,
}

struct Curve {
    cx: f64,
    cy: f64,
    scale: f64,
    area: f64,
    color: [f64; 3],
    ink: bool,
    terms: Vec<Term>,
}

struct Loop {
    points: Vec<[f64; 2]>,
    color: [f64; 3],
    area: f64,
    ink: bool,
}

fn push_u32(out: &mut Vec<u8>, value: u32) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn push_i32(out: &mut Vec<u8>, value: i32) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn push_f64(out: &mut Vec<u8>, value: f64) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn blur_axis(src: &[f64], width: usize, height: usize, horizontal: bool) -> Vec<f64> {
    let mut out = vec![0.0; src.len()];
    let length = if horizontal { width } else { height };
    let stride = if horizontal { 1 } else { width };
    let lines = if horizontal { height } else { width };
    for line in 0..lines {
        let base = if horizontal { line * width } else { line };
        for i in 0..length {
            let left = i.saturating_sub(1);
            let right = (i + 1).min(length - 1);
            let sum = src[base + left * stride] + src[base + i * stride] + src[base + right * stride];
            out[base + i * stride] = sum / 3.0;
        }
    }
    out
}

fn box_blur(src: &[f64], width: usize, height: usize) -> Vec<f64> {
    blur_axis(&blur_axis(src, width, height, true), width, height, false)
}

fn quantile(values: &[f64], qs: &[f64]) -> Vec<f64> {
    let mut sorted = values.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let last = sorted.len() - 1;
    qs.iter()
        .map(|&q| {
            let pos = q * last as f64;
            let lo = pos.floor() as usize;
            let hi = pos.ceil() as usize;
            if lo == hi {
                sorted[lo]
            } else {
                sorted[lo] * (hi as f64 - pos) + sorted[hi] * (pos - lo as f64)
            }
        })
        .collect()
}

fn boundary(mask: &[u8], width: usize, height: usize) -> Vec<u8> {
    let mut edge = vec![0u8; width * height];
    for y in 0..height {
        for x in 0..width {
            let i = y * width + x;
            if mask[i] == 0 {
                continue;
            }
            let up = if y == 0 { 0 } else { mask[i - width] };
            let down = if y + 1 == height { 0 } else { mask[i + width] };
            let left = if x == 0 { 0 } else { mask[i - 1] };
            let right = if x + 1 == width { 0 } else { mask[i + 1] };
            if up == 0 || down == 0 || left == 0 || right == 0 {
                edge[i] = 1;
            }
        }
    }
    edge
}

fn grid_graph(mask: &[u8], width: usize, height: usize) -> (Vec<Vec<i32>>, Vec<i32>) {
    let count = width * height;
    let mut present = vec![false; count];
    let mut order = Vec::new();
    let mut adj = vec![Vec::new(); count];
    for i in 0..count {
        if mask[i] != 0 {
            present[i] = true;
            order.push(i as i32);
        }
    }
    for &node_id in &order {
        let node = node_id as usize;
        let y = (node / width) as i32;
        let x = (node % width) as i32;
        for (dy, dx) in NEIGHBORS {
            let ny = y + dy;
            let nx = x + dx;
            if ny < 0 || nx < 0 || ny >= height as i32 || nx >= width as i32 {
                continue;
            }
            let other = ny as usize * width + nx as usize;
            if node < other && present[other] {
                adj[node].push(other as i32);
                adj[other].push(node as i32);
            }
        }
    }
    (adj, order)
}

fn components(adj: &[Vec<i32>], order: &[i32]) -> Vec<Vec<i32>> {
    let mut seen = vec![false; adj.len()];
    let mut groups = Vec::new();
    for &start in order {
        let start_i = start as usize;
        if seen[start_i] {
            continue;
        }
        let mut stack = vec![start];
        seen[start_i] = true;
        let mut group = Vec::new();
        while let Some(node) = stack.pop() {
            group.push(node);
            let neighbors = adj[node as usize].clone();
            for other in neighbors {
                let other_i = other as usize;
                if !seen[other_i] {
                    seen[other_i] = true;
                    stack.push(other);
                }
            }
        }
        groups.push(group);
    }
    groups
}

fn double_odd(group: &[i32], adj: &mut [Vec<i32>]) {
    let mut member = vec![false; adj.len()];
    for &node in group {
        member[node as usize] = true;
    }
    let mut odds: Vec<i32> = group
        .iter()
        .copied()
        .filter(|&node| adj[node as usize].len() % 2 == 1)
        .collect();
    while odds.len() >= 2 {
        let start = odds.remove(0);
        let mut parent = vec![-2i32; adj.len()];
        parent[start as usize] = -1;
        let mut queue = vec![start];
        let mut head = 0;
        let mut found = None;
        while head < queue.len() {
            let node = queue[head];
            head += 1;
            if node != start && odds.contains(&node) {
                found = Some(node);
                break;
            }
            for &other in &adj[node as usize] {
                if parent[other as usize] == -2 && member[other as usize] {
                    parent[other as usize] = node;
                    queue.push(other);
                }
            }
        }
        let Some(found_node) = found else {
            break;
        };
        if let Some(pos) = odds.iter().position(|&odd| odd == found_node) {
            odds.remove(pos);
        }
        let mut node = found_node;
        while node != start {
            let prev = parent[node as usize];
            adj[prev as usize].push(node);
            adj[node as usize].push(prev);
            node = prev;
        }
    }
}

fn euler(start: i32, adj: &mut [Vec<i32>]) -> Vec<i32> {
    let mut stack = vec![start];
    let mut trail = Vec::new();
    while let Some(&node) = stack.last() {
        if let Some(next) = adj[node as usize].pop() {
            if let Some(at) = adj[next as usize].iter().position(|&item| item == node) {
                adj[next as usize].remove(at);
            }
            stack.push(next);
        } else {
            trail.push(stack.pop().unwrap());
        }
    }
    trail.reverse();
    trail
}

fn as_xy(mut circuit: Vec<i32>, width: i32) -> Vec<[f64; 2]> {
    if circuit.len() >= 2 && circuit[0] == *circuit.last().unwrap() {
        circuit.pop();
    }
    circuit
        .into_iter()
        .map(|index| {
            let y = index / width;
            let x = index - y * width;
            [x as f64, y as f64]
        })
        .collect()
}

fn euler_pieces(mask: &[u8], width: usize, height: usize) -> Vec<Vec<[f64; 2]>> {
    let (adj, order) = grid_graph(mask, width, height);
    let mut pieces = Vec::new();
    for group in components(&adj, &order) {
        if group.len() < MIN_CHAIN {
            continue;
        }
        let mut sub = vec![Vec::new(); width * height];
        for &node in &group {
            sub[node as usize] = adj[node as usize].clone();
        }
        double_odd(&group, &mut sub);
        let points = as_xy(euler(group[0], &mut sub), width as i32);
        if points.len() >= MIN_CHAIN {
            pieces.push(points);
        }
    }
    pieces
}

struct Regions {
    labels: Vec<i32>,
    colors: Vec<[f64; 3]>,
}

fn mask_colors(bytes: &[u8], mask: &[u8], width: usize, height: usize) -> Regions {
    let mut labels = vec![-1i32; mask.len()];
    let mut colors = Vec::new();
    let mut stack = Vec::new();
    for start in 0..mask.len() {
        if mask[start] == 0 || labels[start] != -1 {
            continue;
        }
        let id = colors.len() as i32;
        let mut red = 0.0;
        let mut green = 0.0;
        let mut blue = 0.0;
        let mut count = 0.0;
        labels[start] = id;
        stack.push(start);
        while let Some(i) = stack.pop() {
            let pixel = i * 4;
            red += bytes[pixel] as f64;
            green += bytes[pixel + 1] as f64;
            blue += bytes[pixel + 2] as f64;
            count += 1.0;
            let y = i / width;
            let x = i - y * width;
            if y > 0 && mask[i - width] != 0 && labels[i - width] == -1 {
                labels[i - width] = id;
                stack.push(i - width);
            }
            if y + 1 < height && mask[i + width] != 0 && labels[i + width] == -1 {
                labels[i + width] = id;
                stack.push(i + width);
            }
            if x > 0 && mask[i - 1] != 0 && labels[i - 1] == -1 {
                labels[i - 1] = id;
                stack.push(i - 1);
            }
            if x + 1 < width && mask[i + 1] != 0 && labels[i + 1] == -1 {
                labels[i + 1] = id;
                stack.push(i + 1);
            }
        }
        colors.push([red / count, green / count, blue / count]);
    }
    Regions { labels, colors }
}

fn enclosed_color(points: &[[f64; 2]], bytes: &[u8], width: usize, height: usize) -> Option<([f64; 3], f64)> {
    let n = points.len();
    if n < 3 {
        return None;
    }
    let mut edges = Vec::new();
    let mut min_y = f64::INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for i in 0..n {
        let mut x0 = points[i][0];
        let mut y0 = points[i][1];
        let next = points[(i + 1) % n];
        let mut x1 = next[0];
        let mut y1 = next[1];
        if y0 == y1 {
            continue;
        }
        if y0 > y1 {
            std::mem::swap(&mut x0, &mut x1);
            std::mem::swap(&mut y0, &mut y1);
        }
        if y0 < min_y {
            min_y = y0;
        }
        if y1 > max_y {
            max_y = y1;
        }
        edges.push((x0, y0, x1, y1));
    }
    if edges.is_empty() {
        return None;
    }
    min_y = 0.0_f64.max(min_y.ceil());
    max_y = (height as f64 - 1.0).min(max_y.floor());
    if max_y < min_y {
        return None;
    }
    let min_i = min_y as i32;
    let max_i = max_y as i32;
    let mut rows = vec![Vec::new(); (max_i - min_i + 1) as usize];
    for (x0, y0, x1, y1) in edges {
        let y_start = min_i.max(y0.ceil() as i32);
        let y_stop = max_i.min(y1.ceil() as i32 - 1);
        let dy = y1 - y0;
        let mut y = y_start;
        while y <= y_stop {
            rows[(y - min_i) as usize].push(x0 + ((y as f64 - y0) / dy) * (x1 - x0));
            y += 1;
        }
    }
    let mut red = 0.0;
    let mut green = 0.0;
    let mut blue = 0.0;
    let mut count = 0.0;
    for y in min_i..=max_i {
        let xs = &mut rows[(y - min_i) as usize];
        if xs.len() < 2 {
            continue;
        }
        xs.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let mut k = 0;
        while k + 1 < xs.len() {
            let x_start = 0.max(xs[k].ceil() as i32);
            let x_stop = (width as i32 - 1).min(xs[k + 1].floor() as i32);
            let mut x = x_start;
            while x <= x_stop {
                let pixel = ((y as usize) * width + x as usize) * 4;
                red += bytes[pixel] as f64;
                green += bytes[pixel + 1] as f64;
                blue += bytes[pixel + 2] as f64;
                count += 1.0;
                x += 1;
            }
            k += 2;
        }
    }
    if count == 0.0 {
        return None;
    }
    Some(([red / count, green / count, blue / count], count))
}

fn loop_color(points: &[[f64; 2]], regions: &Regions, width: usize) -> [f64; 3] {
    let mut red = 0.0;
    let mut green = 0.0;
    let mut blue = 0.0;
    let mut count = 0.0;
    for point in points {
        let x = point[0] as usize;
        let y = point[1] as usize;
        let id = regions.labels[y * width + x];
        if id < 0 {
            continue;
        }
        let color = regions.colors[id as usize];
        red += color[0];
        green += color[1];
        blue += color[2];
        count += 1.0;
    }
    if count == 0.0 {
        return [28.0, 20.0, 14.0];
    }
    [red / count, green / count, blue / count]
}

fn negative_space(blurred: &[f64], bytes: &[u8], width: usize, height: usize, level: f64) -> ([f64; 3], Vec<Loop>) {
    let mask: Vec<u8> = blurred.iter().map(|&value| if value > level { 1 } else { 0 }).collect();
    let regions = mask_colors(bytes, &mask, width, height);
    let mut totals = vec![0i32; regions.colors.len()];
    let mut touches = vec![false; regions.colors.len()];
    for y in 0..height {
        for x in 0..width {
            let id = regions.labels[y * width + x];
            if id < 0 {
                continue;
            }
            let id = id as usize;
            totals[id] += 1;
            if x == 0 || y == 0 || x + 1 == width || y + 1 == height {
                touches[id] = true;
            }
        }
    }
    let mut largest = -1i32;
    for id in 0..totals.len() {
        if touches[id] && (largest < 0 || totals[id] > totals[largest as usize]) {
            largest = id as i32;
        }
    }
    let mut loops = Vec::new();
    for id in 0..totals.len() {
        if totals[id] < 48 || id as i32 == largest {
            continue;
        }
        let mut piece = vec![0u8; blurred.len()];
        for i in 0..regions.labels.len() {
            if regions.labels[i] == id as i32 {
                piece[i] = 1;
            }
        }
        for points in euler_pieces(&boundary(&piece, width, height), width, height) {
            let Some((_, area)) = enclosed_color(&points, bytes, width, height) else {
                continue;
            };
            let total = totals[id] as f64;
            if area < total * 0.5 || area > total * 1.35 {
                continue;
            }
            loops.push(Loop {
                points,
                color: regions.colors[id],
                area,
                ink: false,
            });
        }
    }
    let background = if largest >= 0 {
        regions.colors[largest as usize]
    } else {
        [255.0, 255.0, 255.0]
    };
    (background, loops)
}

fn contour_loops(luma: &[f64], bytes: &[u8], width: usize, height: usize) -> (Vec<Loop>, [f64; 3]) {
    let blurred = box_blur(luma, width, height);
    let mut subject = Vec::new();
    for &value in &blurred {
        if value < 235.0 {
            subject.push(value);
        }
    }
    let sample = if subject.len() >= 32 { &subject } else { &blurred };
    let levels = quantile(sample, &LEVELS);
    let mut loops = Vec::new();
    for &level in &levels {
        let mask: Vec<u8> = blurred.iter().map(|&value| if value <= level { 1 } else { 0 }).collect();
        let regions = mask_colors(bytes, &mask, width, height);
        let mut edge = boundary(&mask, width, height);
        for x in 0..width {
            edge[x] = 0;
            edge[(height - 1) * width + x] = 0;
        }
        for y in 0..height {
            edge[y * width] = 0;
            edge[y * width + width - 1] = 0;
        }
        for points in euler_pieces(&edge, width, height) {
            let mut min_y = f64::INFINITY;
            let mut max_y = f64::NEG_INFINITY;
            for point in &points {
                if point[1] < min_y {
                    min_y = point[1];
                }
                if point[1] > max_y {
                    max_y = point[1];
                }
            }
            if min_y > height as f64 * 0.9 && max_y - min_y < height as f64 * 0.06 {
                continue;
            }
            if let Some((color, area)) = enclosed_color(&points, bytes, width, height) {
                loops.push(Loop {
                    points,
                    color,
                    area,
                    ink: true,
                });
            } else {
                loops.push(Loop {
                    color: loop_color(&points, &regions, width),
                    points,
                    area: 0.0,
                    ink: true,
                });
            }
        }
    }
    let (background, space) = negative_space(&blurred, bytes, width, height, levels[levels.len() - 1]);
    loops.extend(space);
    (loops, background)
}

fn smooth_closed(pts: &[[f64; 2]]) -> Vec<[f64; 2]> {
    let n = pts.len();
    if n < 3 {
        return pts.to_vec();
    }
    (0..n)
        .map(|i| {
            let a = pts[(i + n - 1) % n];
            let b = pts[i];
            let c = pts[(i + 1) % n];
            [(a[0] + b[0] + c[0]) / 3.0, (a[1] + b[1] + c[1]) / 3.0]
        })
        .collect()
}

fn resample_closed(pts: &[[f64; 2]], samples: usize) -> Option<Vec<[f64; 2]>> {
    let n = pts.len();
    let mut cumulative = vec![0.0; n + 1];
    for i in 0..n {
        let a = pts[i];
        let b = pts[(i + 1) % n];
        cumulative[i + 1] = cumulative[i] + (b[0] - a[0]).hypot(b[1] - a[1]);
    }
    let length = cumulative[n];
    if length <= 0.0 {
        return None;
    }
    let mut out = Vec::with_capacity(samples);
    let mut seg = 0;
    for s in 0..samples {
        let target = length * s as f64 / samples as f64;
        while seg < n - 1 && cumulative[seg + 1] < target {
            seg += 1;
        }
        let span = cumulative[seg + 1] - cumulative[seg];
        let span = if span == 0.0 { 1.0 } else { span };
        let t = (target - cumulative[seg]) / span;
        let a = pts[seg];
        let b = pts[(seg + 1) % n];
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    Some(out)
}

fn fourier(pts: &[[f64; 2]]) -> Option<(f64, f64, f64, Vec<Term>)> {
    let n = pts.len();
    let mut cx = 0.0;
    let mut cy = 0.0;
    for point in pts {
        cx += point[0];
        cy += point[1];
    }
    cx /= n as f64;
    cy /= n as f64;
    let mut scale = 0.0_f64;
    let mut centered = Vec::with_capacity(n);
    for point in pts {
        let x = point[0] - cx;
        let y = point[1] - cy;
        scale = scale.max(x.abs()).max(y.abs());
        centered.push([x, y]);
    }
    if scale == 0.0 {
        return None;
    }
    let mut terms = Vec::with_capacity(n);
    for k in 0..n {
        let mut re = 0.0;
        let mut im = 0.0;
        for t in 0..n {
            let ang = -2.0 * std::f64::consts::PI * k as f64 * t as f64 / n as f64;
            let (sn, cs) = ang.sin_cos();
            re += centered[t][0] * cs - centered[t][1] * sn;
            im += centered[t][0] * sn + centered[t][1] * cs;
        }
        let freq = if k < n / 2 { k as i32 } else { k as i32 - n as i32 };
        terms.push(Term {
            n: freq,
            re: re / n as f64 / scale,
            im: im / n as f64 / scale,
        });
    }
    terms.sort_by(|a, b| {
        let mag_b = b.re * b.re + b.im * b.im;
        let mag_a = a.re * a.re + a.im * a.im;
        mag_b.partial_cmp(&mag_a).unwrap_or(std::cmp::Ordering::Equal)
    });
    Some((cx, cy, scale, terms))
}

fn fit_loops(loops: Vec<Loop>, background: [f64; 3]) -> (Vec<Curve>, [f64; 3]) {
    let mut curves = Vec::new();
    for loop_item in loops {
        let count = loop_item.points.len().clamp(64, 512);
        let Some(sampled) = resample_closed(&smooth_closed(&loop_item.points), count) else {
            continue;
        };
        let Some((cx, cy, scale, terms)) = fourier(&sampled) else {
            continue;
        };
        curves.push(Curve {
            cx,
            cy,
            scale,
            area: loop_item.area,
            color: loop_item.color,
            ink: loop_item.ink,
            terms,
        });
    }
    curves.sort_by(|a, b| b.area.partial_cmp(&a.area).unwrap_or(std::cmp::Ordering::Equal));
    (curves, background)
}

fn pack(curves: &[Curve], background: [f64; 3]) -> Vec<u8> {
    let mut out = Vec::new();
    push_u32(&mut out, curves.len() as u32);
    push_f64(&mut out, background[0]);
    push_f64(&mut out, background[1]);
    push_f64(&mut out, background[2]);
    for curve in curves {
        push_f64(&mut out, curve.cx);
        push_f64(&mut out, curve.cy);
        push_f64(&mut out, curve.scale);
        push_f64(&mut out, curve.area);
        push_f64(&mut out, curve.color[0]);
        push_f64(&mut out, curve.color[1]);
        push_f64(&mut out, curve.color[2]);
        push_u32(&mut out, if curve.ink { 1 } else { 0 });
        push_u32(&mut out, curve.terms.len() as u32);
        for term in &curve.terms {
            push_i32(&mut out, term.n);
            push_f64(&mut out, term.re);
            push_f64(&mut out, term.im);
        }
    }
    out
}

pub(crate) fn build(rgba: &[u8], width: usize, height: usize) -> Vec<u8> {
    let count = width.saturating_mul(height);
    if count == 0 || rgba.len() < count.saturating_mul(4) {
        return pack(&[], [255.0, 255.0, 255.0]);
    }
    let mut luma = vec![0.0; count];
    for i in 0..count {
        let pixel = i * 4;
        luma[i] = 0.299 * rgba[pixel] as f64 + 0.587 * rgba[pixel + 1] as f64 + 0.114 * rgba[pixel + 2] as f64;
    }
    let (loops, background) = contour_loops(&luma, rgba, width, height);
    let (curves, background) = fit_loops(loops, background);
    pack(&curves, background)
}
