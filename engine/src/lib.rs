//! Fourier builders. The page paints; this segments circles and traces drawing curves.
mod drawing;

const SAMPLES: usize = 128;
const TERMS: usize = SAMPLES;

struct Piece {
    area: f64,
    color: [f64; 3],
    real: [f64; TERMS],
    imag: [f64; TERMS],
    freq: [f64; TERMS],
}

fn lab(r: f64, g: f64, b: f64) -> [f64; 3] {
    let bend_channel = |value: f64| {
        if value <= 0.04045 {
            value / 12.92
        } else {
            ((value + 0.055) / 1.055).powf(2.4)
        }
    };
    let red = bend_channel(r / 255.0);
    let green = bend_channel(g / 255.0);
    let blue = bend_channel(b / 255.0);
    let mut x = red * 0.4124564 + green * 0.3575761 + blue * 0.1804375;
    let y = red * 0.2126729 + green * 0.7151522 + blue * 0.0721750;
    let mut z = red * 0.0193339 + green * 0.1191920 + blue * 0.9503041;
    x /= 0.95047;
    z /= 1.08883;
    let bend = |value: f64| {
        if value > 0.008856 {
            value.cbrt()
        } else {
            7.787037 * value + 16.0 / 116.0
        }
    };
    let fx = bend(x);
    let fy = bend(y);
    let fz = bend(z);
    [
        (116.0 * fy - 16.0) * 2.55,
        500.0 * (fx - fy) + 128.0,
        200.0 * (fy - fz) + 128.0,
    ]
}

fn slic(rgba: &[u8], width: usize, height: usize) -> Vec<i32> {
    let count = width * height;
    let step = ((count as f64 / 110.0).sqrt().round() as usize).max(8);
    let mut lab_px = vec![[0.0_f32; 3]; count];
    for i in 0..count {
        let pixel = i * 4;
        let sample = lab(
            rgba[pixel] as f64,
            rgba[pixel + 1] as f64,
            rgba[pixel + 2] as f64,
        );
        lab_px[i] = [sample[0] as f32, sample[1] as f32, sample[2] as f32];
    }
    let mut centers = Vec::new();
    let mut y = step / 2;
    while y < height {
        let mut x = step / 2;
        while x < width {
            let sample = lab_px[y * width + x];
            centers.push([sample[0], sample[1], sample[2], y as f32, x as f32]);
            x += step;
        }
        y += step;
    }
    let mut labels = vec![-1_i32; count];
    let mut distance = vec![f32::INFINITY; count];
    let spatial = (16.0 / step as f32).powi(2);
    for _ in 0..8 {
        labels.fill(-1);
        distance.fill(f32::INFINITY);
        for (index, center) in centers.iter().enumerate() {
            let cy = center[3] as usize;
            let cx = center[4] as usize;
            let y0 = cy.saturating_sub(2 * step);
            let y1 = (cy + 2 * step + 1).min(height);
            let x0 = cx.saturating_sub(2 * step);
            let x1 = (cx + 2 * step + 1).min(width);
            for py in y0..y1 {
                let dy = py as f32 - center[3];
                for px in x0..x1 {
                    let at = py * width + px;
                    let color = lab_px[at];
                    let dl = color[0] - center[0];
                    let da = color[1] - center[1];
                    let db = color[2] - center[2];
                    let dx = px as f32 - center[4];
                    let dist = dl * dl + da * da + db * db + spatial * (dy * dy + dx * dx);
                    if dist < distance[at] {
                        distance[at] = dist;
                        labels[at] = index as i32;
                    }
                }
            }
        }
        let n = centers.len();
        let mut sum_l = vec![0.0_f64; n];
        let mut sum_a = vec![0.0_f64; n];
        let mut sum_b = vec![0.0_f64; n];
        let mut sum_y = vec![0.0_f64; n];
        let mut sum_x = vec![0.0_f64; n];
        let mut seen = vec![0_u32; n];
        for py in 0..height {
            for px in 0..width {
                let index = labels[py * width + px];
                if index < 0 {
                    continue;
                }
                let index = index as usize;
                let color = lab_px[py * width + px];
                sum_l[index] += color[0] as f64;
                sum_a[index] += color[1] as f64;
                sum_b[index] += color[2] as f64;
                sum_y[index] += py as f64;
                sum_x[index] += px as f64;
                seen[index] += 1;
            }
        }
        for index in 0..n {
            if seen[index] == 0 {
                continue;
            }
            let denom = seen[index] as f64;
            centers[index][0] = (sum_l[index] / denom) as f32;
            centers[index][1] = (sum_a[index] / denom) as f32;
            centers[index][2] = (sum_b[index] / denom) as f32;
            centers[index][3] = (sum_y[index] / denom) as f32;
            centers[index][4] = (sum_x[index] / denom) as f32;
        }
    }
    for label in &mut labels {
        if *label < 0 {
            *label = 0;
        }
    }
    labels
}

fn components(mask: &[u8], width: usize, height: usize) -> (Vec<i32>, i32) {
    let mut labels = vec![0_i32; width * height];
    let mut count = 0;
    let mut stack = Vec::new();
    for i in 0..labels.len() {
        if mask[i] == 0 || labels[i] != 0 {
            continue;
        }
        count += 1;
        labels[i] = count;
        stack.push(i);
        while let Some(at) = stack.pop() {
            let x = at % width;
            let y = at / width;
            for dy in -1..=1 {
                let ny = y as isize + dy;
                if ny < 0 || ny >= height as isize {
                    continue;
                }
                for dx in -1..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let nx = x as isize + dx;
                    if nx < 0 || nx >= width as isize {
                        continue;
                    }
                    let next = ny as usize * width + nx as usize;
                    if mask[next] == 0 || labels[next] != 0 {
                        continue;
                    }
                    labels[next] = count;
                    stack.push(next);
                }
            }
        }
    }
    (labels, count)
}

fn trace(mask: &[u8], width: usize, height: usize) -> Option<Vec<[f64; 2]>> {
    let start = mask.iter().position(|value| *value != 0)?;
    let dx = [1, 1, 0, -1, -1, -1, 0, 1];
    let dy = [0, 1, 1, 1, 0, -1, -1, -1];
    let sx = start % width;
    let sy = start / width;
    let mut points = vec![[sx as f64, sy as f64]];
    let mut x = sx;
    let mut y = sy;
    let mut prev = 4_usize;
    let limit = width * height + 4;
    for _ in 0..limit {
        let mut found = None;
        for turn in 0..8 {
            let dir = (prev + 1 + turn) & 7;
            let nx = x as isize + dx[dir];
            let ny = y as isize + dy[dir];
            if nx >= 0
                && ny >= 0
                && (nx as usize) < width
                && (ny as usize) < height
                && mask[ny as usize * width + nx as usize] != 0
            {
                found = Some(dir);
                break;
            }
        }
        let Some(dir) = found else { break };
        x = (x as isize + dx[dir]) as usize;
        y = (y as isize + dy[dir]) as usize;
        prev = (dir + 4) & 7;
        if x == sx && y == sy {
            break;
        }
        points.push([x as f64, y as f64]);
    }
    if points.len() >= 8 {
        Some(points)
    } else {
        None
    }
}

fn resample(points: &[[f64; 2]]) -> Option<Vec<[f64; 2]>> {
    let n = points.len();
    if n < 3 {
        return None;
    }
    let mut cumulative = vec![0.0; n + 1];
    for i in 0..n {
        let a = points[i];
        let b = points[(i + 1) % n];
        cumulative[i + 1] = cumulative[i] + (b[0] - a[0]).hypot(b[1] - a[1]);
    }
    let length = cumulative[n];
    if length < 2.0 {
        return None;
    }
    let mut out = Vec::with_capacity(SAMPLES);
    let mut seg = 0;
    for s in 0..SAMPLES {
        let target = length * s as f64 / SAMPLES as f64;
        while seg < n - 1 && cumulative[seg + 1] < target {
            seg += 1;
        }
        let span = (cumulative[seg + 1] - cumulative[seg]).max(1e-12);
        let t = (target - cumulative[seg]) / span;
        let a = points[seg];
        let b = points[(seg + 1) % n];
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    Some(out)
}

fn series(points: &[[f64; 2]]) -> Option<Piece> {
    let sampled = resample(points)?;
    let mut real = [0.0; TERMS];
    let mut imag = [0.0; TERMS];
    let mut freq = [0.0; TERMS];
    let n = SAMPLES as f64;
    for k in 0..SAMPLES {
        let mut re = 0.0;
        let mut im = 0.0;
        for t in 0..SAMPLES {
            let ang = -2.0 * std::f64::consts::PI * k as f64 * t as f64 / n;
            let (sn, cs) = ang.sin_cos();
            let x = sampled[t][0];
            let y = sampled[t][1];
            re += x * cs + y * sn;
            im += y * cs - x * sn;
        }
        real[k] = re / n;
        imag[k] = im / n;
        freq[k] = if k < SAMPLES / 2 {
            k as f64
        } else {
            k as f64 - n
        };
    }
    let mut order: Vec<usize> = (0..SAMPLES).collect();
    order.sort_by(|a, b| {
        let ka = freq[*a].abs() + if freq[*a] < 0.0 { 0.1 } else { 0.0 };
        let kb = freq[*b].abs() + if freq[*b] < 0.0 { 0.1 } else { 0.0 };
        ka.partial_cmp(&kb).unwrap_or(std::cmp::Ordering::Equal)
    });
    let mut piece = Piece {
        area: 0.0,
        color: [0.0; 3],
        real: [0.0; TERMS],
        imag: [0.0; TERMS],
        freq: [0.0; TERMS],
    };
    for (i, index) in order.into_iter().enumerate() {
        piece.real[i] = real[index];
        piece.imag[i] = imag[index];
        piece.freq[i] = freq[index];
    }
    Some(piece)
}

fn build_pieces(rgba: &[u8], width: usize, height: usize) -> Vec<Piece> {
    if width < 2 || height < 2 || rgba.len() < width * height * 4 {
        return Vec::new();
    }
    let labels = slic(rgba, width, height);
    let cluster_count = labels.iter().copied().max().unwrap_or(0) as usize + 1;
    let mut pieces = Vec::new();
    let mut mask = vec![0_u8; width * height];
    for cluster in 0..cluster_count {
        mask.fill(0);
        let mut any = false;
        for (i, label) in labels.iter().enumerate() {
            if *label == cluster as i32 {
                mask[i] = 1;
                any = true;
            }
        }
        if !any {
            continue;
        }
        let (parts, part_count) = components(&mask, width, height);
        for part in 1..=part_count {
            let mut area = 0_usize;
            let mut red = 0.0;
            let mut green = 0.0;
            let mut blue = 0.0;
            let mut part_mask = vec![0_u8; width * height];
            for (i, label) in parts.iter().enumerate() {
                if *label != part {
                    continue;
                }
                part_mask[i] = 1;
                area += 1;
                let pixel = i * 4;
                red += rgba[pixel] as f64;
                green += rgba[pixel + 1] as f64;
                blue += rgba[pixel + 2] as f64;
            }
            if area < 24 {
                continue;
            }
            let Some(contour) = trace(&part_mask, width, height) else {
                continue;
            };
            let Some(mut piece) = series(&contour) else {
                continue;
            };
            let denom = area as f64;
            piece.area = denom;
            piece.color = [red / denom, green / denom, blue / denom];
            pieces.push(piece);
        }
    }
    pieces.sort_by(|a, b| b.area.partial_cmp(&a.area).unwrap_or(std::cmp::Ordering::Equal));
    pieces
}

fn pack(pieces: &[Piece]) -> Vec<u8> {
    let mut out = Vec::with_capacity(4 + pieces.len() * (32 + TERMS * 24));
    out.extend_from_slice(&(pieces.len() as u32).to_le_bytes());
    for piece in pieces {
        out.extend_from_slice(&piece.area.to_le_bytes());
        for channel in piece.color {
            out.extend_from_slice(&channel.to_le_bytes());
        }
        for value in piece.real {
            out.extend_from_slice(&value.to_le_bytes());
        }
        for value in piece.imag {
            out.extend_from_slice(&value.to_le_bytes());
        }
        for value in piece.freq {
            out.extend_from_slice(&value.to_le_bytes());
        }
    }
    out
}

use std::cell::{Cell, RefCell};

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUT_LEN: Cell<u32> = const { Cell::new(0) };
}

#[no_mangle]
pub extern "C" fn input_buffer(len: usize) -> *mut u8 {
    INPUT.with(|cell| {
        let mut input = cell.borrow_mut();
        input.clear();
        input.resize(len, 0);
        input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn output_len() -> u32 {
    OUT_LEN.with(|cell| cell.get())
}

#[no_mangle]
pub extern "C" fn build_circles(width: u32, height: u32) -> *const u8 {
    let packed = INPUT.with(|cell| pack(&build_pieces(&cell.borrow(), width as usize, height as usize)));
    store_output(packed)
}

#[no_mangle]
pub extern "C" fn build_drawing(width: u32, height: u32) -> *const u8 {
    let packed = INPUT.with(|cell| drawing::build(&cell.borrow(), width as usize, height as usize));
    store_output(packed)
}

fn store_output(packed: Vec<u8>) -> *const u8 {
    OUTPUT.with(|cell| {
        let mut output = cell.borrow_mut();
        *output = packed;
        OUT_LEN.with(|len| len.set(output.len() as u32));
        output.as_ptr()
    })
}
