import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'assets/backgrounds';
fs.mkdirSync(OUT_DIR, { recursive: true });

// Hash all existing day-001..365 images so we guarantee zero duplicates
function loadExistingHashes() {
  const hashes = new Set();
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (name.startsWith('day-') && name.endsWith('.jpg')) {
      const buf = fs.readFileSync(path.join(OUT_DIR, name));
      hashes.add(crypto.createHash('sha256').update(buf).digest('hex'));
    }
  }
  return hashes;
}

async function fetchCatalogPages(startPage, endPage) {
  const all = [];
  for (let page = startPage; page <= endPage; page++) {
    const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=100`);
    if (!res.ok) break;
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) break;
    all.push(...list);
  }
  return all;
}

function interleaveByAuthor(items) {
  const seenIds = new Set();
  const byAuthor = new Map();
  for (const item of items) {
    if (!item || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    const key = (item.author || 'unknown').trim();
    if (!byAuthor.has(key)) byAuthor.set(key, []);
    byAuthor.get(key).push(item);
  }
  const groups = [...byAuthor.values()].sort((a, b) => b.length - a.length);
  const out = [];
  let added = true;
  let round = 0;
  while (added) {
    added = false;
    for (const grp of groups) {
      if (round < grp.length) {
        out.push(grp[round]);
        added = true;
      }
    }
    round++;
  }
  return out;
}

async function downloadPhoto(id) {
  const url = `https://picsum.photos/id/${id}/600/800`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for id=${id}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('image')) throw new Error(`Non-image ${ct}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error(`Too small (${buf.length}B)`);
  return buf;
}

async function main() {
  const existingHashes = loadExistingHashes();
  console.log(`Loaded ${existingHashes.size} existing photo hashes.`);

  // Fetch pages 9..12 (completely disjoint from pages 1..8)
  const raw = await fetchCatalogPages(9, 12);
  const candidates = interleaveByAuthor(raw);
  console.log(`Found ${candidates.length} candidate photos for Dec 2026.`);

  let idx = 0;
  let saved = 0;
  while (saved < 31 && idx < candidates.length) {
    const cand = candidates[idx++];
    try {
      const buf = await downloadPhoto(cand.id);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      if (existingHashes.has(hash)) continue;
      existingHashes.add(hash);

      saved++;
      const outName = `dec2026-${String(saved).padStart(2, '0')}.jpg`;
      fs.writeFileSync(path.join(OUT_DIR, outName), buf);
    } catch {
      // Skip unavailable ID
    }
  }

  if (saved !== 31) {
    throw new Error(`Expected 31 Dec 2026 photos, got ${saved}`);
  }
  console.log('Successfully downloaded 31 unique photos for December 2026.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
