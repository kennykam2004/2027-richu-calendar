import fs from 'node:fs';
import zlib from 'node:zlib';

fs.mkdirSync('assets/backgrounds', { recursive: true });
fs.mkdirSync('assets/icons', { recursive: true });

// Minimal pure-Node RGBA PNG encoder using built-in zlib
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const out = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(filePath, out);
  console.log('Wrote', filePath, out.length, 'bytes');
}

function clamp(v, lo = 0, hi = 255) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic hash noise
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
    0.28 * valueNoise(x * 2.1 + 13.7, y * 2.1 + 7.3) +
    0.17 * valueNoise(x * 4.3 + 29.1, y * 4.3 + 19.4)
  );
}

function renderBackground(filePath, pixelFn) {
  const W = 750;
  const H = 1000;
  const buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const nx = x / W;
      const [r0, g0, b0] = pixelFn(nx, ny, x, y);
      // Soft dark editorial vignette for white text legibility
      const dx = (nx - 0.5) * 1.15;
      const dy = (ny - 0.48) * 1.08;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const vig = 1 - smoothstep(0.28, 0.92, dist) * 0.42;
      const bottomShade = 1 - smoothstep(0.55, 1.0, ny) * 0.25;
      const grain = (hash2(x * 0.73, y * 0.91) - 0.5) * 7.5;
      const idx = (y * W + x) * 4;
      buf[idx] = clamp(r0 * vig * bottomShade + grain);
      buf[idx + 1] = clamp(g0 * vig * bottomShade + grain);
      buf[idx + 2] = clamp(b0 * vig * bottomShade + grain);
      buf[idx + 3] = 255;
    }
  }
  writePng(filePath, W, H, buf);
}

// 1. bg-warm-window.png: moody warm afternoon window light across textured taupe plaster wall
renderBackground('assets/backgrounds/bg-warm-window.png', (nx, ny) => {
  const plaster = fbm(nx * 9, ny * 12);
  let r = lerp(58, 86, 1 - ny * 0.65) + (plaster - 0.5) * 18;
  let g = lerp(45, 68, 1 - ny * 0.65) + (plaster - 0.5) * 14;
  let b = lerp(38, 55, 1 - ny * 0.65) + (plaster - 0.5) * 11;

  // Angled window panes casting warm sunlit patches
  const u = nx * 0.86 + ny * 0.42;
  const v = ny * 0.92 - nx * 0.28;
  const paneA =
    smoothstep(0.24, 0.29, u) * (1 - smoothstep(0.54, 0.59, u)) *
    smoothstep(0.10, 0.16, v) * (1 - smoothstep(0.46, 0.52, v));
  const paneB =
    smoothstep(0.61, 0.66, u) * (1 - smoothstep(0.90, 0.95, u)) *
    smoothstep(0.10, 0.16, v) * (1 - smoothstep(0.46, 0.52, v));
  const paneC =
    smoothstep(0.24, 0.29, u) * (1 - smoothstep(0.54, 0.59, u)) *
    smoothstep(0.54, 0.60, v) * (1 - smoothstep(0.84, 0.90, v));

  const sun = Math.min(1, (paneA + paneB * 0.88 + paneC * 0.68)) * (1 - ny * 0.35);
  // Subtle curtain fold shadow
  const curtain = smoothstep(0.0, 0.35, Math.sin(nx * 24 + plaster * 1.2) * 0.5 + 0.5) * 0.12;
  r += sun * (78 - curtain * 35);
  g += sun * (58 - curtain * 25);
  b += sun * (34 - curtain * 15);
  return [r, g, b];
});

// 2. bg-autumn-rain.png: moody rainy dusk window with warm blurred amber bokeh
const bokehLights = [
  [0.24, 0.28, 0.085, [215, 150, 82], 0.42],
  [0.68, 0.22, 0.11, [198, 128, 68], 0.34],
  [0.48, 0.36, 0.065, [235, 178, 108], 0.38],
  [0.78, 0.44, 0.095, [175, 118, 72], 0.28],
  [0.18, 0.52, 0.075, [212, 152, 88], 0.26],
  [0.58, 0.58, 0.08, [160, 120, 84], 0.22],
  [0.34, 0.68, 0.06, [205, 146, 86], 0.18],
];
const rainDrops = Array.from({ length: 85 }, (_, i) => [
  hash2(i * 3.1, 1.7),
  hash2(i * 7.3, 4.9),
  0.004 + hash2(i, 9.2) * 0.006,
  0.03 + hash2(i, 12.4) * 0.07,
]);

renderBackground('assets/backgrounds/bg-autumn-rain.png', (nx, ny) => {
  const mist = fbm(nx * 5, ny * 6);
  let r = lerp(34, 20, ny) + mist * 12;
  let g = lerp(39, 25, ny) + mist * 14;
  let b = lerp(46, 32, ny) + mist * 16;

  for (const [bx, by, br, col, alpha] of bokehLights) {
    const d = Math.hypot(nx - bx, (ny - by) * 1.33);
    if (d < br * 1.6) {
      const k = (1 - smoothstep(br * 0.45, br * 1.45, d)) * alpha;
      r = lerp(r, col[0], k);
      g = lerp(g, col[1], k);
      b = lerp(b, col[2], k);
    }
  }

  for (const [dx, dy, rad, trail] of rainDrops) {
    const tilt = (ny - dy) * 0.04;
    const rx = Math.abs(nx - (dx + tilt));
    if (rx < rad * 1.4 && ny > dy - trail && ny < dy + rad * 1.4) {
      const head = 1 - smoothstep(0, rad * 1.25, Math.hypot(nx - dx, (ny - dy) * 1.33));
      const streak =
        ny <= dy && ny >= dy - trail
          ? (1 - smoothstep(0, rad * 0.45, rx)) * smoothstep(dy - trail, dy, ny) * 0.22
          : 0;
      const glow = Math.max(head * 0.48, streak);
      r += glow * 54;
      g += glow * 58;
      b += glow * 64;
    }
  }
  return [r, g, b];
});

// 3. bg-ocean-horizon.png: serene blue-hour sea horizon with foreshortened gentle ripples
renderBackground('assets/backgrounds/bg-ocean-horizon.png', (nx, ny) => {
  const horizon = 0.46;
  const clouds = fbm(nx * 4.5, ny * 8);
  if (ny < horizon) {
    const t = ny / horizon;
    let r = lerp(38, 96, Math.pow(t, 1.45)) + (clouds - 0.5) * 18;
    let g = lerp(48, 82, Math.pow(t, 1.35)) + (clouds - 0.5) * 14;
    let b = lerp(70, 104, Math.pow(t, 1.2)) + (clouds - 0.5) * 18;
    const glow = Math.exp(-Math.pow((nx - 0.52) * 2.2, 2)) * smoothstep(0.15, horizon, ny);
    r += glow * 34;
    g += glow * 22;
    b += glow * 16;
    return [r, g, b];
  } else {
    const wt = (ny - horizon) / (1 - horizon);
    const perspY = Math.log(wt + 0.045) * 34;
    const rippleNoise = fbm(nx * 14, perspY * 0.45);
    const wave = Math.sin(perspY * 5.2 + rippleNoise * 7.5 + nx * 16) * 0.5 + 0.5;
    const fineRipple = fbm(nx * 26, perspY * 1.4);
    const shimmer =
      Math.exp(-Math.pow((nx - 0.52) * 3.4, 2)) *
      (1 - wt * 0.82) *
      smoothstep(0.45, 0.88, wave * 0.65 + fineRipple * 0.35);
    let r = lerp(46, 16, Math.pow(wt, 0.72)) + shimmer * 38 + (fineRipple - 0.5) * 9;
    let g = lerp(56, 26, Math.pow(wt, 0.72)) + shimmer * 32 + (fineRipple - 0.5) * 10;
    let b = lerp(74, 42, Math.pow(wt, 0.72)) + shimmer * 36 + (fineRipple - 0.5) * 12;
    return [r, g, b];
  }
});

// 4. App icons (180, 192, 512) - warm cream linen + terracotta sun arch & charcoal crescent
function renderAppIcon(size, filePath) {
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = y / size - 0.5;
    for (let x = 0; x < size; x++) {
      const nx = x / size - 0.5;
      const paperGrain = (hash2(x * 0.8, y * 0.8) - 0.5) * 5;
      let r = 246 - Math.abs(ny) * 8 + paperGrain;
      let g = 240 - Math.abs(ny) * 8 + paperGrain;
      let b = 232 - Math.abs(ny) * 10 + paperGrain;

      // Subtle inner stationery frame border
      const boxDist = Math.max(Math.abs(nx), Math.abs(ny));
      const borderAlpha =
        smoothstep(0.395, 0.402, boxDist) * (1 - smoothstep(0.405, 0.412, boxDist)) * 0.25;
      r = lerp(r, 168, borderAlpha);
      g = lerp(g, 93, borderAlpha);
      b = lerp(b, 59, borderAlpha);

      // Terracotta arch / doorway ("日厝")
      const inArchTop = Math.hypot(nx, ny + 0.03) <= 0.19 && ny <= -0.03;
      const inArchBody = Math.abs(nx) <= 0.19 && ny > -0.03 && ny <= 0.21;
      const archInner =
        Math.hypot(nx, ny + 0.025) <= 0.145 && ny <= -0.025 ||
        (Math.abs(nx) <= 0.145 && ny > -0.025 && ny <= 0.215);
      const archEdge = (inArchTop || inArchBody) && !archInner;
      if (archEdge) {
        r = 168;
        g = 93;
        b = 59;
      }

      // Warm sun circle rising inside arch
      const sunD = Math.hypot(nx, ny - 0.02);
      const sunA = 1 - smoothstep(0.072, 0.082, sunD);
      if (sunA > 0) {
        r = lerp(r, 206, sunA);
        g = lerp(g, 132, sunA);
        b = lerp(b, 86, sunA);
      }

      // Horizon baseline
      if (Math.abs(ny - 0.21) <= 0.012 && Math.abs(nx) <= 0.24) {
        r = 56;
        g = 50;
        b = 46;
      }

      // Tiny charcoal crescent accent upper right
      const moonOuter = Math.hypot(nx - 0.21, ny + 0.21);
      const moonInner = Math.hypot(nx - 0.23, ny + 0.225);
      const moonA = (1 - smoothstep(0.038, 0.045, moonOuter)) * smoothstep(0.032, 0.039, moonInner);
      if (moonA > 0) {
        r = lerp(r, 56, moonA);
        g = lerp(g, 50, moonA);
        b = lerp(b, 46, moonA);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = clamp(r);
      buf[idx + 1] = clamp(g);
      buf[idx + 2] = clamp(b);
      buf[idx + 3] = 255;
    }
  }
  writePng(filePath, size, size, buf);
}

renderAppIcon(180, 'assets/icons/apple-touch-icon.png');
renderAppIcon(192, 'assets/icons/icon-192.png');
renderAppIcon(512, 'assets/icons/icon-512.png');
