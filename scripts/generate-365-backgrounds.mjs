import fs from 'node:fs';
import path from 'node:path';

const TMP_DIR = 'C:/Users/User/.gemini/antigravity/brain/b2cc8489-8970-47ff-8cbd-9642498750de/scratch/bg_build';
const OUT_DIR = 'assets/backgrounds';
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const W = 600;
const H = 800;
const SRC_W = 720;
const SRC_H = 960;

// Load decoded 720x960 RGB photos
const basePhotos = {
  lake: fs.readFileSync(path.join(TMP_DIR, 'lake.rgb')),
  moon: fs.readFileSync(path.join(TMP_DIR, 'moon.rgb')),
  mist: fs.readFileSync(path.join(TMP_DIR, 'mist.rgb'))
};

// ---------------- Math & Noise Helpers ----------------
function clamp(v, lo = 0, hi = 255) {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function makeRng(seed) {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function valueNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, y) {
  return (
    0.55 * valueNoise(x, y) +
    0.28 * valueNoise(x * 2.13 + 11.7, y * 2.13 + 7.3) +
    0.17 * valueNoise(x * 4.31 + 29.1, y * 4.31 + 19.4)
  );
}

// Bilinear sample from 720x960 base RGB
function samplePhoto(buf, u, v, mirror) {
  const uu = clamp(mirror ? 1 - u : u, 0, 0.9999);
  const vv = clamp(v, 0, 0.9999);
  const fx = uu * (SRC_W - 1);
  const fy = vv * (SRC_H - 1);
  const x0 = fx | 0;
  const y0 = fy | 0;
  const x1 = Math.min(SRC_W - 1, x0 + 1);
  const y1 = Math.min(SRC_H - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const i00 = (y0 * SRC_W + x0) * 3;
  const i10 = (y0 * SRC_W + x1) * 3;
  const i01 = (y1 * SRC_W + x0) * 3;
  const i11 = (y1 * SRC_W + x1) * 3;

  const r = lerp(lerp(buf[i00], buf[i10], tx), lerp(buf[i01], buf[i11], tx), ty);
  const g = lerp(lerp(buf[i00 + 1], buf[i10 + 1], tx), lerp(buf[i01 + 1], buf[i11 + 1], tx), ty);
  const b = lerp(lerp(buf[i00 + 2], buf[i10 + 2], tx), lerp(buf[i01 + 2], buf[i11 + 2], tx), ty);
  return [r, g, b];
}

// Color grade helper: tint shadows & highlights + brightness
function gradeColor(r, g, b, tint, warmth, exposure) {
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const nr = (r * exposure) + tint[0] * (1 - luma * 0.5) + warmth * 14;
  const ng = (g * exposure) + tint[1] * (1 - luma * 0.5) + warmth * 4;
  const nb = (b * exposure) + tint[2] * (1 - luma * 0.5) - warmth * 12;
  return [nr, ng, nb];
}

// Render lunar disc / crescent based on lunarDay (1..30)
function lunarOverlay(nx, ny, mx, my, radius, lunarDay) {
  const dx = nx - mx;
  const dy = (ny - my) * (H / W);
  const d = Math.hypot(dx, dy);
  if (d > radius * 4.2) return 0;

  // Soft atmospheric halo
  const phaseFullness = Math.sin((lunarDay / 30) * Math.PI); // 0 near new moon, 1 near full moon
  const halo = Math.exp(-(d * d) / (radius * radius * 3.8)) * (0.12 + 0.24 * phaseFullness);

  if (d > radius * 1.15) return halo;

  const discEdge = 1 - smoothstep(radius * 0.88, radius * 1.05, d);
  if (discEdge <= 0) return halo;

  // Crescent/gibbous terminator
  const angle = (lunarDay / 30) * Math.PI * 2;
  const cosA = Math.cos(angle);
  const xNorm = dx / radius;
  const yNorm = dy / radius;
  const rx = Math.sqrt(Math.max(0.0001, 1 - yNorm * yNorm));
  const lit = lunarDay <= 15
    ? smoothstep(-rx * cosA - 0.12, -rx * cosA + 0.12, xNorm)
    : 1 - smoothstep(rx * cosA - 0.12, rx * cosA + 0.12, xNorm);

  const earthshine = 0.08;
  return halo + discEdge * (earthshine + lit * 0.88);
}

// Write 24-bit BGR BMP header + buffer
const rowStride = W * 3;
const bmpBuf = Buffer.alloc(54 + rowStride * H);
bmpBuf.write('BM', 0);
bmpBuf.writeUInt32LE(54 + rowStride * H, 2);
bmpBuf.writeUInt32LE(54, 10);
bmpBuf.writeUInt32LE(40, 14);
bmpBuf.writeInt32LE(W, 18);
bmpBuf.writeInt32LE(-H, 22); // top-down
bmpBuf.writeUInt16LE(1, 26);
bmpBuf.writeUInt16LE(24, 28);
bmpBuf.writeUInt32LE(rowStride * H, 34);

function renderDayBmp(dayIndex, sceneIndex, lunarDay, outBmpPath) {
  const rng = makeRng(dayIndex * 7919 + 37);
  const seedX = rng() * 50;
  const seedY = rng() * 50;
  const mirror = rng() > 0.5;
  const zoom = 0.78 + rng() * 0.2;
  const panX = (1 - zoom) * rng();
  const panY = (1 - zoom) * rng();

  const tints = [
    [-6, 2, 16], [10, 4, -4], [-8, 8, 6], [14, 0, 8], [4, 10, 14], [-10, -2, 12]
  ];
  const tint = tints[Math.floor(rng() * tints.length)];
  const warmth = (rng() - 0.5) * 1.4;
  const exposure = 0.88 + rng() * 0.18;

  // Precompute per-scene random parameters
  const bokehs = Array.from({ length: 7 }, () => ({
    x: 0.12 + rng() * 0.76,
    y: 0.14 + rng() * 0.58,
    r: 0.055 + rng() * 0.075,
    col: [175 + rng() * 65, 115 + rng() * 75, 65 + rng() * 75],
    a: 0.18 + rng() * 0.26
  }));

  const drops = Array.from({ length: 65 }, () => ({
    x: rng(),
    y: rng(),
    r: 0.003 + rng() * 0.005,
    trail: 0.025 + rng() * 0.06
  }));

  const stars = Array.from({ length: 75 }, () => ({
    x: rng(),
    y: rng() * 0.62,
    b: 0.35 + rng() * 0.65,
    sz: 0.0015 + rng() * 0.0022
  }));

  const snows = Array.from({ length: 55 }, () => ({
    x: rng(),
    y: rng(),
    r: 0.003 + rng() * 0.011,
    a: 0.16 + rng() * 0.38
  }));

  const moonX = 0.2 + rng() * 0.6;
  const moonY = 0.16 + rng() * 0.2;
  const horizon = 0.42 + rng() * 0.14;
  const sunAngle = 0.32 + rng() * 0.36;
  const mistLevel = 0.42 + rng() * 0.24;
  const skyPalettes = [
    [[34, 44, 68], [92, 78, 102]],   // dusk mauve
    [[26, 40, 56], [76, 98, 118]],   // misty blue
    [[42, 36, 52], [116, 82, 86]],   // rose twilight
    [[24, 46, 48], [68, 96, 92]],    // sage dawn
    [[36, 38, 48], [108, 92, 74]],   // warm amber dusk
    [[20, 28, 46], [54, 68, 96]]     // deep midnight
  ];
  const skyPal = skyPalettes[Math.floor(rng() * skyPalettes.length)];
  const winSkew = 0.28 + rng() * 0.32;
  const winShift = (rng() - 0.5) * 0.14;
  const lanternX = 0.28 + rng() * 0.44;
  const lanternY = 0.52 + rng() * 0.14;

  // Build pixel buffer
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    const rowOff = 54 + y * rowStride;
    for (let x = 0; x < W; x++) {
      const nx = x / W;
      let r = 30, g = 35, b = 42;

      switch (sceneIndex) {
        case 0: {
          // 0: Twilight Lake (Photo variation + mist & color grade)
          const [pr, pg, pb] = samplePhoto(basePhotos.lake, panX + nx * zoom, panY + ny * zoom, mirror);
          [r, g, b] = gradeColor(pr, pg, pb, tint, warmth, exposure);
          const mistBand = Math.exp(-Math.pow((ny - mistLevel) * 7.5, 2)) * (0.4 + 0.6 * fbm(nx * 5 + seedX, ny * 6));
          r += mistBand * 28; g += mistBand * 30; b += mistBand * 34;
          break;
        }
        case 1: {
          // 1: Midnight Moon (Photo variation + dynamic night grade + subtle stars)
          const [pr, pg, pb] = samplePhoto(basePhotos.moon, panX + nx * zoom, panY + ny * zoom, mirror);
          [r, g, b] = gradeColor(pr, pg, pb, tint, warmth * 0.5, exposure * 0.96);
          break;
        }
        case 2: {
          // 2: Morning Mist Forest (Photo variation + seasonal tone + drifting fog)
          const [pr, pg, pb] = samplePhoto(basePhotos.mist, panX + nx * zoom, panY + ny * zoom, mirror);
          [r, g, b] = gradeColor(pr, pg, pb, tint, warmth, exposure * 0.9);
          const fog = Math.exp(-Math.pow((ny - mistLevel) * 5.8, 2)) * fbm(nx * 4.5 + seedX, ny * 8 + seedY);
          r += fog * 22; g += fog * 24; b += fog * 22;
          break;
        }
        case 3: {
          // 3: Warm Sunlit Window on Plaster
          const plaster = fbm(nx * 8 + seedX, ny * 11 + seedY);
          r = lerp(54, 82, 1 - ny * 0.65) + (plaster - 0.5) * 18 + warmth * 8;
          g = lerp(42, 65, 1 - ny * 0.65) + (plaster - 0.5) * 14 + warmth * 4;
          b = lerp(35, 52, 1 - ny * 0.65) + (plaster - 0.5) * 12;
          const u = nx * 0.85 + ny * winSkew + winShift;
          const v = ny * 0.92 - nx * (winSkew * 0.65);
          const pA = smoothstep(0.24, 0.29, u) * (1 - smoothstep(0.53, 0.58, u)) * smoothstep(0.10, 0.16, v) * (1 - smoothstep(0.45, 0.51, v));
          const pB = smoothstep(0.60, 0.65, u) * (1 - smoothstep(0.89, 0.94, u)) * smoothstep(0.10, 0.16, v) * (1 - smoothstep(0.45, 0.51, v));
          const pC = smoothstep(0.24, 0.29, u) * (1 - smoothstep(0.53, 0.58, u)) * smoothstep(0.53, 0.59, v) * (1 - smoothstep(0.84, 0.90, v));
          const sun = Math.min(1, pA + pB * 0.85 + pC * 0.65) * (1 - ny * 0.3);
          r += sun * 76; g += sun * 56; b += sun * 32;
          break;
        }
        case 4: {
          // 4: Rainy Dusk Window Bokeh
          const mist = fbm(nx * 5 + seedX, ny * 6 + seedY);
          r = lerp(skyPal[0][0], 18, ny) + mist * 12;
          g = lerp(skyPal[0][1], 22, ny) + mist * 13;
          b = lerp(skyPal[0][2], 28, ny) + mist * 15;
          for (const bk of bokehs) {
            const d = Math.hypot(nx - bk.x, (ny - bk.y) * 1.33);
            if (d < bk.r * 1.55) {
              const k = (1 - smoothstep(bk.r * 0.42, bk.r * 1.45, d)) * bk.a;
              r = lerp(r, bk.col[0], k);
              g = lerp(g, bk.col[1], k);
              b = lerp(b, bk.col[2], k);
            }
          }
          for (const dr of drops) {
            const rx = Math.abs(nx - (dr.x + (ny - dr.y) * 0.04));
            if (rx < dr.r * 1.4 && ny > dr.y - dr.trail && ny < dr.y + dr.r * 1.4) {
              const head = 1 - smoothstep(0, dr.r * 1.25, Math.hypot(nx - dr.x, (ny - dr.y) * 1.33));
              const streak = ny <= dr.y ? (1 - smoothstep(0, dr.r * 0.45, rx)) * smoothstep(dr.y - dr.trail, dr.y, ny) * 0.2 : 0;
              const gw = Math.max(head * 0.45, streak);
              r += gw * 52; g += gw * 56; b += gw * 62;
            }
          }
          break;
        }
        case 5: {
          // 5: Ocean Horizon with foreshortened ripples
          const clouds = fbm(nx * 4.5 + seedX, ny * 8 + seedY);
          if (ny < horizon) {
            const t = ny / horizon;
            r = lerp(skyPal[0][0], skyPal[1][0], Math.pow(t, 1.35)) + (clouds - 0.5) * 18;
            g = lerp(skyPal[0][1], skyPal[1][1], Math.pow(t, 1.3)) + (clouds - 0.5) * 14;
            b = lerp(skyPal[0][2], skyPal[1][2], Math.pow(t, 1.2)) + (clouds - 0.5) * 16;
            const glow = Math.exp(-Math.pow((nx - sunAngle) * 2.3, 2)) * smoothstep(0.15, horizon, ny);
            r += glow * 34; g += glow * 22; b += glow * 16;
          } else {
            const wt = (ny - horizon) / (1 - horizon);
            const perspY = Math.log(wt + 0.045) * 34;
            const rNoise = fbm(nx * 14 + seedX, perspY * 0.45 + seedY);
            const wave = Math.sin(perspY * 5.2 + rNoise * 7.5 + nx * 16) * 0.5 + 0.5;
            const fine = fbm(nx * 26 + seedX, perspY * 1.4);
            const shimmer = Math.exp(-Math.pow((nx - sunAngle) * 3.4, 2)) * (1 - wt * 0.82) * smoothstep(0.45, 0.88, wave * 0.65 + fine * 0.35);
            r = lerp(46, 16, Math.pow(wt, 0.72)) + shimmer * 38 + (fine - 0.5) * 9;
            g = lerp(56, 26, Math.pow(wt, 0.72)) + shimmer * 32 + (fine - 0.5) * 10;
            b = lerp(74, 42, Math.pow(wt, 0.72)) + shimmer * 36 + (fine - 0.5) * 12;
          }
          break;
        }
        case 6: {
          // 6: Mountain Dusk Layered Ink Ridges
          const clouds = fbm(nx * 3.8 + seedX, ny * 6 + seedY);
          r = lerp(skyPal[0][0], skyPal[1][0], Math.pow(ny, 0.8)) + (clouds - 0.5) * 16;
          g = lerp(skyPal[0][1], skyPal[1][1], Math.pow(ny, 0.8)) + (clouds - 0.5) * 14;
          b = lerp(skyPal[0][2], skyPal[1][2], Math.pow(ny, 0.8)) + (clouds - 0.5) * 16;
          for (let layer = 0; layer < 4; layer++) {
            const baseY = 0.42 + layer * 0.13;
            const ridge = baseY + (valueNoise(nx * (3.2 + layer * 1.6) + seedX + layer * 17, seedY + layer * 9) - 0.5) * (0.14 - layer * 0.015);
            if (ny > ridge) {
              const depth = (layer + 1) / 4;
              const mist = Math.exp(-(ny - ridge) * 14) * (1 - depth * 0.5) * 0.38;
              r = lerp(r, 20 + (1 - depth) * 28, 0.88) + mist * 35;
              g = lerp(g, 24 + (1 - depth) * 32, 0.88) + mist * 36;
              b = lerp(b, 32 + (1 - depth) * 40, 0.88) + mist * 40;
            }
          }
          break;
        }
        case 7: {
          // 7: Starry Alpine Ridge with True 2027 Lunar Phase
          const mw = Math.exp(-Math.pow((nx * 0.75 + ny * 0.65 - 0.68) * 4.2, 2)) * fbm(nx * 6 + seedX, ny * 6 + seedY);
          r = lerp(16, 30, ny) + mw * 22;
          g = lerp(24, 42, ny) + mw * 26;
          b = lerp(38, 62, ny) + mw * 36;
          const mGlow = lunarOverlay(nx, ny, moonX, moonY, 0.048, lunarDay);
          r += mGlow * 175; g += mGlow * 172; b += mGlow * 158;
          for (const st of stars) {
            const d = Math.hypot(nx - st.x, (ny - st.y) * 1.33);
            if (d < st.sz * 2.2) {
              const sA = (1 - smoothstep(0, st.sz * 2, d)) * st.b;
              r += sA * 180; g += sA * 185; b += sA * 200;
            }
          }
          const ridge = 0.66 + (valueNoise(nx * 4.5 + seedX, seedY) - 0.5) * 0.16;
          if (ny > ridge) {
            r = lerp(r, 12, 0.94); g = lerp(g, 16, 0.94); b = lerp(b, 22, 0.94);
          }
          break;
        }
        case 8: {
          // 8: Zen Botanical Leaf Shadows on Warm Wall
          const paper = fbm(nx * 10 + seedX, ny * 12 + seedY);
          r = lerp(96, 62, ny * 0.8) + (paper - 0.5) * 18 + warmth * 6;
          g = lerp(84, 54, ny * 0.8) + (paper - 0.5) * 15 + warmth * 3;
          b = lerp(72, 46, ny * 0.8) + (paper - 0.5) * 12;
          // Diagonal leaf / reed shadow strokes
          const diag = nx * 0.8 + ny * 0.55;
          const leafWave = Math.sin(diag * 18 + seedX + fbm(nx * 4, ny * 4) * 2.4);
          const stem = Math.exp(-Math.pow((nx - (0.3 + ny * 0.35 + winShift)) * 18, 2));
          const shadow = smoothstep(0.2, 0.85, leafWave * 0.5 + 0.5) * smoothstep(0.1, 0.7, nx + ny * 0.3) * 0.34 + stem * 0.22;
          r *= (1 - shadow); g *= (1 - shadow); b *= (1 - shadow);
          break;
        }
        case 9: {
          // 9: Quiet Winter Snow Twilight
          const fog = fbm(nx * 4 + seedX, ny * 5 + seedY);
          r = lerp(34, 58, ny * 0.75) + fog * 16;
          g = lerp(42, 66, ny * 0.75) + fog * 18;
          b = lerp(56, 78, ny * 0.75) + fog * 20;
          const ridge = 0.68 + (valueNoise(nx * 7 + seedX, seedY) - 0.5) * 0.14;
          if (ny > ridge) {
            r = 22; g = 28; b = 36;
          }
          for (const sn of snows) {
            const d = Math.hypot(nx - sn.x, (ny - sn.y) * 1.33);
            if (d < sn.r * 1.5) {
              const k = (1 - smoothstep(sn.r * 0.25, sn.r * 1.4, d)) * sn.a;
              r += k * 140; g += k * 145; b += k * 155;
            }
          }
          break;
        }
        case 10: {
          // 10: Dawn Clouds Sea
          const cloudA = fbm(nx * 3.6 + seedX, ny * 7 + seedY);
          const cloudB = fbm(nx * 6.5 + seedY, ny * 11 + seedX);
          r = lerp(skyPal[0][0], skyPal[1][0], ny * 0.85) + (cloudA - 0.45) * 34;
          g = lerp(skyPal[0][1], skyPal[1][1], ny * 0.85) + (cloudA - 0.45) * 28;
          b = lerp(skyPal[0][2], skyPal[1][2], ny * 0.85) + (cloudA - 0.45) * 32;
          const seaBand = smoothstep(0.45, 0.72, ny) * smoothstep(0.38, 0.76, cloudB);
          r += seaBand * 38; g += seaBand * 32; b += seaBand * 36;
          const ridge = 0.72 + (valueNoise(nx * 3.5 + seedX, seedY) - 0.5) * 0.12;
          if (ny > ridge) {
            r = lerp(r, 20, 0.86); g = lerp(g, 24, 0.86); b = lerp(b, 32, 0.86);
          }
          break;
        }
        case 11:
        default: {
          // 11: Warm Evening Lantern Glow in Mist
          const mist = fbm(nx * 5 + seedX, ny * 7 + seedY);
          r = lerp(24, 34, ny) + mist * 12;
          g = lerp(28, 38, ny) + mist * 13;
          b = lerp(36, 44, ny) + mist * 14;
          const dLantern = Math.hypot(nx - lanternX, (ny - lanternY) * 1.33);
          const glow = Math.exp(-(dLantern * dLantern) / 0.032);
          const core = 1 - smoothstep(0.015, 0.032, dLantern);
          r += glow * 105 + core * 95;
          g += glow * 64 + core * 68;
          b += glow * 26 + core * 28;
          // Water reflection below lantern
          if (ny > lanternY + 0.04) {
            const wt = ny - lanternY;
            const refl = Math.exp(-Math.pow((nx - lanternX) * (9 - wt * 4), 2)) * (1 - wt * 1.4) * (0.4 + 0.6 * Math.sin(ny * 140 + mist * 5));
            if (refl > 0) {
              r += refl * 62; g += refl * 38; b += refl * 14;
            }
          }
          break;
        }
      }

      // Unified subtle editorial vignette & fine film grain for crisp white text
      const dx = (nx - 0.5) * 1.15;
      const dy = (ny - 0.48) * 1.08;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const vig = 1 - smoothstep(0.3, 0.95, dist) * 0.38;
      const bottomShade = 1 - smoothstep(0.58, 1.0, ny) * 0.24;
      const grain = (hash2(x * 0.73 + dayIndex, y * 0.91) - 0.5) * 6.5;

      const rr = clamp(r * vig * bottomShade + grain);
      const gg = clamp(g * vig * bottomShade + grain);
      const bb = clamp(b * vig * bottomShade + grain);

      const idx = rowOff + x * 3;
      bmpBuf[idx] = bb;     // B
      bmpBuf[idx + 1] = gg; // G
      bmpBuf[idx + 2] = rr; // R
    }
  }

  fs.writeFileSync(outBmpPath, bmpBuf);
}

// Parse lunar day (1..30) from data/quotes-2027.json
const data = JSON.parse(fs.readFileSync('data/quotes-2027.json', 'utf8'));
const LUNAR_DAYS_ZH = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

function extractLunarDay(lunarDateZh) {
  for (let i = 1; i <= 30; i++) {
    if (lunarDateZh.endsWith(LUNAR_DAYS_ZH[i])) return i;
  }
  return 15;
}

const t0 = Date.now();
for (let i = 0; i < data.days.length; i++) {
  const day = data.days[i];
  const sceneIdx = i % 12;
  const lunarDay = extractLunarDay(day.lunarDateZh);
  const bmpPath = path.join(TMP_DIR, `day-${day.dayOfYear}.bmp`);
  renderDayBmp(i, sceneIdx, lunarDay, bmpPath);
  if ((i + 1) % 60 === 0 || i === 364) {
    console.log(`Rendered ${i + 1}/365 BMPs (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
}
