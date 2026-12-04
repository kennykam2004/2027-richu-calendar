import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'assets/backgrounds';
fs.mkdirSync(OUT_DIR, { recursive: true });

async function fetchCatalog() {
  const all = [];
  for (let page = 1; page <= 8; page++) {
    const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=100`);
    if (!res.ok) throw new Error(`Failed catalog page ${page}: HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) break;
    all.push(...list);
  }
  return all;
}

// Round-robin interleave by author so consecutive days never share the same shoot/photographer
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

  // Shuffle group order deterministically for natural variety
  const groups = [...byAuthor.values()];
  groups.sort((a, b) => b.length - a.length);

  const interleaved = [];
  let added = true;
  let round = 0;
  while (added) {
    added = false;
    for (const grp of groups) {
      if (round < grp.length) {
        interleaved.push(grp[round]);
        added = true;
      }
    }
    round++;
  }
  return interleaved;
}

async function downloadPhoto(id, outPath) {
  const url = `https://picsum.photos/id/${id}/600/800`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for id=${id}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('image')) throw new Error(`Non-image content-type ${ct} for id=${id}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error(`Suspiciously small image (${buf.length}B) for id=${id}`);
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  console.log('Fetching photo catalog...');
  const raw = await fetchCatalog();
  const candidates = interleaveByAuthor(raw);
  console.log(`Catalog ready: ${candidates.length} unique candidate photos.`);

  if (candidates.length < 365) {
    throw new Error(`Not enough candidate photos: ${candidates.length}`);
  }

  let cursor = 0;
  let completed = 0;
  let totalBytes = 0;
  const usedIds = new Set();

  async function processSlot(dayIndex) {
    const dayNum = String(dayIndex + 1).padStart(3, '0');
    const outPath = path.join(OUT_DIR, `day-${dayNum}.jpg`);

    while (cursor < candidates.length) {
      const idx = cursor++;
      const cand = candidates[idx];
      if (usedIds.has(cand.id)) continue;
      usedIds.add(cand.id);
      try {
        const size = await downloadPhoto(cand.id, outPath);
        totalBytes += size;
        completed++;
        if (completed % 50 === 0 || completed === 365) {
          console.log(`Downloaded ${completed}/365 photos (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`);
        }
        return;
      } catch (err) {
        // Skip broken ID and try next candidate
      }
    }
    throw new Error(`Ran out of candidates at day ${dayNum}`);
  }

  // Concurrent worker pool of 12
  const CONCURRENCY = 12;
  let nextDay = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (nextDay < 365) {
      const d = nextDay++;
      await processSlot(d);
    }
  });
  await Promise.all(workers);

  console.log(`Done! Saved 365 unique photos totaling ${(totalBytes / 1024 / 1024).toFixed(2)} MB.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
