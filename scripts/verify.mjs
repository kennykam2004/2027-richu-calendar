import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync('data/quotes-2027.json', 'utf8'));
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const html = fs.readFileSync('index.html', 'utf8');
const appJs = fs.readFileSync('app.js', 'utf8');
const swJs = fs.readFileSync('sw.js', 'utf8');

const dates = new Set(data.days.map((d) => d.date));
const quotes = new Set(data.days.map((d) => d.quote));
const images = new Set(data.days.map((d) => d.image));

const EXPECTED_DAYS = 396; // 2026-12 (31) + 2027 (365)
if (data.days.length !== EXPECTED_DAYS || dates.size !== EXPECTED_DAYS) {
  throw new Error(`Invalid days count: ${data.days.length}`);
}
if (quotes.size !== EXPECTED_DAYS) {
  throw new Error(`Duplicate quotes found: ${quotes.size}`);
}
if (images.size !== EXPECTED_DAYS) {
  throw new Error(`Expected ${EXPECTED_DAYS} unique daily images, got ${images.size}`);
}
for (const img of images) {
  if (!fs.existsSync(img)) {
    throw new Error(`Missing daily image: ${img}`);
  }
}

for (const sc of data.scenes) {
  if (!fs.existsSync(sc.image)) {
    throw new Error(`Missing scene image: ${sc.image}`);
  }
}

for (const ic of manifest.icons) {
  if (!fs.existsSync(ic.src)) {
    throw new Error(`Missing icon: ${ic.src}`);
  }
}

const precacheMatches = [...swJs.matchAll(/'(\.\/[^']+)'/g)]
  .map((m) => m[1])
  .filter((p) => p !== './');

for (const p of precacheMatches) {
  if (!fs.existsSync(p)) {
    throw new Error(`Missing sw.js precache asset: ${p}`);
  }
}

const idCalls = [...appJs.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
for (const id of new Set(idCalls)) {
  if (!html.includes(`id="${id}"`)) {
    throw new Error(`Missing HTML id referenced in app.js: ${id}`);
  }
}

console.log('VERIFICATION PASSED:', {
  days: data.days.length,
  uniqueQuotes: quotes.size,
  scenes: data.scenes.length,
  precacheAssets: precacheMatches.length,
  domIdsChecked: new Set(idCalls).size
});
