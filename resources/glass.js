/* Importance glass. The picture comes out of dark fog inside the mirror.
   The first seven percent are the most important pixels. After that, the
   quietest pixels return first and the band just outside the top seven is last. */
var GLASS_FADE_LAST = 4;
var GLASS_FADE_COUNT = GLASS_FADE_LAST + 1;
var GLASS_DRAW_MS = 40000 / (99 * GLASS_FADE_COUNT);
var GLASS_SPEED = 0.45;
var GLASS_SCALE = 4;
var GLASS_W = 1120;
var GLASS_H = 641;

var glassCanvas = null;
var glassCtx = null;
var glassPixels = null;
var glassW = 0;
var glassH = 0;
var glassRank = null;
var glassBands = null;
var glassImage = null;
var glassFog = null;
var glassFogW = 0;
var glassFogH = 0;
var glassX = 0;
var glassY = 0;
var glassTime = 0;
var glassClock = 0;
var glassRevealMs = 0;
var glassPercent = 1;
var glassFade = GLASS_FADE_LAST;
var glassCover = 1;
var glassCoverX = 0;
var glassCoverY = 0;
var glassAutoscale = false;
var glassPerm = new Uint8Array(512);
var GLASS_GRAD = [
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1
];

function glassBind(canvas, context) {
  glassCanvas = canvas;
  glassCtx = context;
}

function glassReady() {
  return !!glassPixels;
}

function glassCaption() {
  const fading = glassFade < GLASS_FADE_LAST ? ", fading in" : "";
  if (glassPercent <= 7) return "Most important " + glassPercent + "%" + fading;
  return "Most important 7%, then least important " + (glassPercent - 7) + "%" + fading;
}

function glassAtEnd() {
  return glassPercent >= 100 && glassFade >= GLASS_FADE_LAST;
}

function glassBlur(src, width, height, radius) {
  const span = radius * 2 + 1;
  const horizontal = new Float32Array(src.length);
  const vertical = new Float32Array(src.length);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        const xx = Math.min(width - 1, Math.max(0, x + offset));
        const i = (row + xx) * 3;
        r += src[i];
        g += src[i + 1];
        b += src[i + 2];
      }
      const o = (row + x) * 3;
      horizontal[o] = r / span;
      horizontal[o + 1] = g / span;
      horizontal[o + 2] = b / span;
    }
  }
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        const yy = Math.min(height - 1, Math.max(0, y + offset));
        const i = (yy * width + x) * 3;
        r += horizontal[i];
        g += horizontal[i + 1];
        b += horizontal[i + 2];
      }
      const o = (y * width + x) * 3;
      vertical[o] = r / span;
      vertical[o + 1] = g / span;
      vertical[o + 2] = b / span;
    }
  }
  return vertical;
}

function glassSeed(seed) {
  const source = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) source[i] = i;
  let state = (seed >>> 0) || 1;
  for (let i = 255; i > 0; i -= 1) {
    state = Math.imul(state ^ (state >>> 15), state | 1) >>> 0;
    state ^= (state + Math.imul(state ^ (state >>> 7), 0x6d2b79f5)) >>> 0;
    const j = state % (i + 1);
    const swap = source[i];
    source[i] = source[j];
    source[j] = swap;
  }
  for (let i = 0; i < 512; i += 1) glassPerm[i] = source[i & 255];
}

function glassHash(text) {
  let hash = 2166136261;
  const value = String(text || "");
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function glassFadeCurve(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function glassDot(hash, x, y, z) {
  const i = (hash % 12) * 3;
  return GLASS_GRAD[i] * x + GLASS_GRAD[i + 1] * y + GLASS_GRAD[i + 2] * z;
}

function glassNoise(x, y, z) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const xf = x - x0;
  const yf = y - y0;
  const zf = z - z0;
  const u = glassFadeCurve(xf);
  const v = glassFadeCurve(yf);
  const w = glassFadeCurve(zf);
  const xi = x0 & 255;
  const yi = y0 & 255;
  const zi = z0 & 255;
  const p0 = glassPerm[zi];
  const p1 = glassPerm[zi + 1];
  const y00 = glassPerm[yi + p0];
  const y10 = glassPerm[yi + 1 + p0];
  const y01 = glassPerm[yi + p1];
  const y11 = glassPerm[yi + 1 + p1];
  const n000 = glassDot(glassPerm[xi + y00], xf, yf, zf);
  const n100 = glassDot(glassPerm[xi + 1 + y00], xf - 1, yf, zf);
  const n010 = glassDot(glassPerm[xi + y10], xf, yf - 1, zf);
  const n110 = glassDot(glassPerm[xi + 1 + y10], xf - 1, yf - 1, zf);
  const n001 = glassDot(glassPerm[xi + y01], xf, yf, zf - 1);
  const n101 = glassDot(glassPerm[xi + 1 + y01], xf - 1, yf, zf - 1);
  const n011 = glassDot(glassPerm[xi + y11], xf, yf - 1, zf - 1);
  const n111 = glassDot(glassPerm[xi + 1 + y11], xf - 1, yf - 1, zf - 1);
  const nx00 = n000 + u * (n100 - n000);
  const nx10 = n010 + u * (n110 - n010);
  const nx01 = n001 + u * (n101 - n001);
  const nx11 = n011 + u * (n111 - n011);
  const nxy0 = nx00 + v * (nx10 - nx00);
  const nxy1 = nx01 + v * (nx11 - nx01);
  return nxy0 + w * (nxy1 - nxy0);
}

function glassFillFog() {
  glassFogW = Math.max(2, Math.ceil(GLASS_W / GLASS_SCALE));
  glassFogH = Math.max(2, Math.ceil(GLASS_H / GLASS_SCALE));
  if (!glassFog || glassFog.length !== glassFogW * glassFogH * 3) {
    glassFog = new Uint8ClampedArray(glassFogW * glassFogH * 3);
  }
  const t = glassTime;
  for (let y = 0; y < glassFogH; y += 1) {
    for (let x = 0; x < glassFogW; x += 1) {
      const sx = x * 0.055 + glassX;
      const sy = y * 0.055 + glassY;
      const wx = glassNoise(sx * 0.55 + 2.2, sy * 0.55, t * 0.6);
      const wy = glassNoise(sx * 0.55, sy * 0.55 + 5.5, t * 0.6 + 3);
      const px = sx + wx * 0.8;
      const py = sy + wy * 0.8;
      let n = glassNoise(px, py, t * 0.55);
      n += glassNoise(px * 1.8 + 9, py * 1.8, t * 0.7) * 0.28;
      let bloom = glassNoise(sx * 0.2 + 4, sy * 0.2, t * 0.35) * 0.5 + 0.5;
      bloom = bloom * bloom * bloom;
      let light = n * 0.48 + 0.46 + bloom * 0.28;
      if (light < 0) light = 0;
      if (light > 1) light = 1;
      const gray = 107 - light * 88;
      const o = (y * glassFogW + x) * 3;
      glassFog[o] = gray;
      glassFog[o + 1] = gray;
      glassFog[o + 2] = gray;
    }
  }
}

function glassFit() {
  if (!glassW || !glassH) {
    glassCover = 1;
    glassCoverX = 0;
    glassCoverY = 0;
    return;
  }
  // Height always fills the oval, which crops pictures wider than the hole.
  // Autoscale shrinks those until the whole picture is inside, leaving gaps
  // above and below. Taller pictures already fit, with gaps on the sides.
  const fitH = GLASS_H / glassH;
  const fitW = GLASS_W / glassW;
  if (glassAutoscale && fitW < fitH) {
    glassCover = fitW;
    glassCoverX = 0;
    glassCoverY = (GLASS_H - glassH * fitW) / 2;
    return;
  }
  glassCover = fitH;
  glassCoverX = (GLASS_W - glassW * fitH) / 2;
  glassCoverY = 0;
}

function glassAt(x, y) {
  const ix = (x - glassCoverX) / glassCover;
  const iy = (y - glassCoverY) / glassCover;
  if (ix < 0 || iy < 0 || ix >= glassW || iy >= glassH) return -1;
  return (iy | 0) * glassW + (ix | 0);
}

function glassPrepare(bytes, width, height, seedText) {
  glassW = width;
  glassH = height;
  const n = width * height;
  const src = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    src[i * 3] = bytes[i * 4];
    src[i * 3 + 1] = bytes[i * 4 + 1];
    src[i * 3 + 2] = bytes[i * 4 + 2];
  }
  const blurred = glassBlur(src, width, height, 4);
  const score = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const dr = src[i * 3] - blurred[i * 3];
    const dg = src[i * 3 + 1] - blurred[i * 3 + 1];
    const db = src[i * 3 + 2] - blurred[i * 3 + 2];
    score[i] = Math.hypot(dr, dg, db);
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) order[i] = i;
  order.sort((a, b) => score[b] - score[a] || a - b);
  glassRank = new Uint32Array(n);
  for (let rank = 0; rank < n; rank += 1) glassRank[order[rank]] = rank;
  glassBands = new Uint32Array(101);
  for (let band = 0; band <= 100; band += 1) glassBands[band] = Math.round(n * band / 100);
  glassPixels = bytes;
  const seed = glassHash(seedText);
  glassSeed(seed);
  glassX = (seed % 997) / 10;
  glassY = (seed % 577) / 10;
  glassTime = 0;
  glassClock = 0;
  glassRevealMs = 0;
  glassPercent = 1;
  glassFade = GLASS_FADE_LAST;
  glassFit();
  glassCanvas.width = GLASS_W;
  glassCanvas.height = GLASS_H;
  glassImage = glassCtx.createImageData(GLASS_W, GLASS_H);
  glassFog = null;
}

function glassPaint() {
  if (!glassPixels || !glassImage) return;
  glassFillFog();
  const n = glassW * glassH;
  const elite = glassBands[Math.min(glassPercent, 7)];
  const tail = glassPercent > 7 ? glassBands[107 - glassPercent] : n;
  const prev = glassPercent - 1;
  const prevElite = glassBands[Math.min(prev, 7)];
  const prevTail = prev > 7 ? glassBands[107 - prev] : n;
  const fadeNum = glassFade + 1;
  const keepFog = GLASS_FADE_COUNT - fadeNum;
  const out = glassImage.data;
  const maxX = glassFogW - 1;
  const maxY = glassFogH - 1;
  for (let y = 0, i = 0; y < GLASS_H; y += 1) {
    const fy = y / GLASS_SCALE;
    let y0 = fy | 0;
    let ty = fy - y0;
    if (y0 >= maxY) {
      y0 = maxY;
      ty = 0;
    }
    const y1 = y0 === maxY ? maxY : y0 + 1;
    const row0 = y0 * glassFogW;
    const row1 = y1 * glassFogW;
    const sty = 1 - ty;
    for (let x = 0; x < GLASS_W; x += 1, i += 1) {
      const d = i * 4;
      const at = glassAt(x, y);
      const s = at < 0 ? 0 : at * 4;
      const rank = at < 0 ? n : glassRank[at];
      const arrived = at >= 0 && (rank < elite || rank >= tail);
      const held = at >= 0 && (rank < prevElite || rank >= prevTail);
      if (held || (arrived && fadeNum === GLASS_FADE_COUNT)) {
        out[d] = glassPixels[s];
        out[d + 1] = glassPixels[s + 1];
        out[d + 2] = glassPixels[s + 2];
      } else {
        const fx = x / GLASS_SCALE;
        let x0 = fx | 0;
        let tx = fx - x0;
        if (x0 >= maxX) {
          x0 = maxX;
          tx = 0;
        }
        const x1 = x0 === maxX ? maxX : x0 + 1;
        const stx = 1 - tx;
        const i00 = (row0 + x0) * 3;
        const i10 = (row0 + x1) * 3;
        const i01 = (row1 + x0) * 3;
        const i11 = (row1 + x1) * 3;
        const fr = glassFog[i00] * stx * sty + glassFog[i10] * tx * sty + glassFog[i01] * stx * ty + glassFog[i11] * tx * ty;
        const fg = glassFog[i00 + 1] * stx * sty + glassFog[i10 + 1] * tx * sty + glassFog[i01 + 1] * stx * ty + glassFog[i11 + 1] * tx * ty;
        const fb = glassFog[i00 + 2] * stx * sty + glassFog[i10 + 2] * tx * sty + glassFog[i01 + 2] * stx * ty + glassFog[i11 + 2] * tx * ty;
        if (arrived) {
          out[d] = (glassPixels[s] * fadeNum + fr * keepFog) / GLASS_FADE_COUNT;
          out[d + 1] = (glassPixels[s + 1] * fadeNum + fg * keepFog) / GLASS_FADE_COUNT;
          out[d + 2] = (glassPixels[s + 2] * fadeNum + fb * keepFog) / GLASS_FADE_COUNT;
        } else {
          out[d] = fr;
          out[d + 1] = fg;
          out[d + 2] = fb;
        }
      }
      out[d + 3] = 255;
    }
  }
  glassCtx.putImageData(glassImage, 0, 0);
}

function glassShowClear() {
  if (!glassPixels || !glassCanvas) return;
  glassCanvas.width = GLASS_W;
  glassCanvas.height = GLASS_H;
  const sx = (0 - glassCoverX) / glassCover;
  const sy = (0 - glassCoverY) / glassCover;
  const sw = GLASS_W / glassCover;
  const sh = GLASS_H / glassCover;
  const source = document.createElement("canvas");
  source.width = glassW;
  source.height = glassH;
  source.getContext("2d").putImageData(new ImageData(glassPixels, glassW, glassH), 0, 0);
  glassCtx.fillStyle = "#050505";
  glassCtx.fillRect(0, 0, GLASS_W, GLASS_H);
  glassCtx.drawImage(source, sx, sy, sw, sh, 0, 0, GLASS_W, GLASS_H);
}

function glassForward() {
  if (glassAtEnd()) return false;
  glassFade += 1;
  if (glassFade === GLASS_FADE_COUNT) {
    glassFade = 0;
    glassPercent += 1;
  }
  return true;
}

function glassStep(dir) {
  if (!glassPixels) return false;
  if (dir > 0) {
    if (glassFade < GLASS_FADE_LAST) {
      glassFade = GLASS_FADE_LAST;
      return true;
    }
    if (glassPercent >= 100) return false;
    glassPercent += 1;
    glassFade = GLASS_FADE_LAST;
    return true;
  }
  if (glassFade < GLASS_FADE_LAST) {
    if (glassPercent <= 1) return false;
    glassPercent -= 1;
    glassFade = GLASS_FADE_LAST;
    return true;
  }
  if (glassPercent <= 1) return false;
  glassPercent -= 1;
  glassFade = GLASS_FADE_LAST;
  return true;
}

function glassRestart() {
  glassPercent = 1;
  glassFade = 0;
  glassRevealMs = 0;
}

function glassTick(active, running) {
  const now = performance.now();
  const dt = glassClock ? Math.min(0.1, (now - glassClock) / 1000) : 0;
  glassClock = now;
  if (!active || !glassPixels) return "";
  glassTime += dt * GLASS_SPEED;
  let changed = false;
  let finished = false;
  if (running) {
    glassRevealMs += dt * 1000;
    while (glassRevealMs >= GLASS_DRAW_MS) {
      glassRevealMs -= GLASS_DRAW_MS;
      if (!glassForward()) {
        finished = true;
        break;
      }
      changed = true;
    }
  }
  if (glassAtEnd() && !running && !finished) return "";
  glassPaint();
  if (finished) return "end";
  return changed ? "step" : "";
}
