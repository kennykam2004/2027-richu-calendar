const STORAGE_KEYS = {
  OVERRIDES: 'richu2027_overrides_v1',
  FAVORITES: 'richu2027_favorites_v1',
  NOTES: 'richu2027_notes_v1',
  SETTINGS: 'richu2027_settings_v1'
};

const PHOTO_DB_NAME = 'richu2027_photos';
const PHOTO_STORE = 'dayPhotos';

const MIN_DATE = '2026-12-01';
const MAX_DATE = '2027-12-31';

const state = {
  baseData: null,
  daysByDate: new Map(),
  overrides: {},
  favorites: new Set(),
  notes: {},
  settings: {
    dateGated: false,
    simDate: ''
  },
  selectedDate: '2026-12-04',
  calendarMonthKey: '2026-12',
  calendarFilter: 'all',
  calendarLayout: 'grid',
  editorSceneId: 'daily-unique',
  editorCustomPhotoUrl: null,
  pendingCustomPhotoFile: null,
  clearCustomPhotoFlag: false
};

// ---------------- IndexedDB for Custom Day Photos ----------------
function openPhotoDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        db.createObjectStore(PHOTO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getCustomPhotoDataUrl(dateStr) {
  try {
    const db = await openPhotoDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const req = tx.objectStore(PHOTO_STORE).get(dateStr);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function setCustomPhotoDataUrl(dateStr, dataUrl) {
  const db = await openPhotoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    const store = tx.objectStore(PHOTO_STORE);
    if (dataUrl) {
      store.put(dataUrl, dateStr);
    } else {
      store.delete(dateStr);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearAllCustomPhotos() {
  try {
    const db = await openPhotoDB();
    return new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

// ---------------- Persistence ----------------
function loadLocalState() {
  try {
    state.overrides = JSON.parse(localStorage.getItem(STORAGE_KEYS.OVERRIDES) || '{}');
  } catch {
    state.overrides = {};
  }
  try {
    const favArr = JSON.parse(localStorage.getItem(STORAGE_KEYS.FAVORITES) || '[]');
    state.favorites = new Set(Array.isArray(favArr) ? favArr : []);
  } catch {
    state.favorites = new Set();
  }
  try {
    state.notes = JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTES) || '{}');
  } catch {
    state.notes = {};
  }
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
    state.settings = {
      dateGated: Boolean(s.dateGated),
      simDate: typeof s.simDate === 'string' ? s.simDate : ''
    };
  } catch {
    state.settings = { dateGated: false, simDate: '' };
  }
}

function saveOverrides() {
  localStorage.setItem(STORAGE_KEYS.OVERRIDES, JSON.stringify(state.overrides));
}

function saveFavorites() {
  localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify([...state.favorites]));
}

function saveNotes() {
  localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(state.notes));
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
}

// ---------------- Date Utilities ----------------
function getSystemIsoToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getEffectiveTodayIso() {
  return state.settings.simDate || getSystemIsoToday();
}

function getInitialSelectedDate() {
  const params = new URLSearchParams(window.location.search);
  const queryDate = params.get('date');
  if (queryDate && state.daysByDate.has(queryDate)) {
    return queryDate;
  }
  const eff = getEffectiveTodayIso();
  if (state.daysByDate.has(eff)) {
    return eff;
  }
  if (eff < MIN_DATE) return MIN_DATE;
  return MAX_DATE;
}

function isDateLocked(dateStr) {
  if (!state.settings.dateGated) return false;
  const eff = getEffectiveTodayIso();
  return dateStr > eff;
}

function getMergedDay(dateStr) {
  const base = state.daysByDate.get(dateStr);
  if (!base) return null;
  const ov = state.overrides[dateStr];
  if (!ov) return base;
  const useDailyUnique = !ov.sceneId || ov.sceneId === 'daily-unique';
  const scene = useDailyUnique ? null : state.baseData.scenes.find((s) => s.id === ov.sceneId);
  return {
    ...base,
    ...ov,
    image: scene ? scene.image : base.image,
    fallbackColor: scene ? scene.fallbackColor : base.fallbackColor
  };
}

function shiftDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const next = dt.toISOString().slice(0, 10);
  if (next < MIN_DATE) return MIN_DATE;
  if (next > MAX_DATE) return MAX_DATE;
  return next;
}

// ---------------- UI Toast ----------------
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 2400);
}

// ---------------- Render: Mode & Today View ----------------
function renderModeControls() {
  const pill = document.getElementById('btnModePill');
  const pillText = document.getElementById('modePillText');
  const toggle = document.getElementById('toggleDateGate');
  const simInput = document.getElementById('simDateInput');

  if (state.settings.dateGated) {
    pill.classList.add('is-gated');
    pillText.textContent = '依日期解鎖';
  } else {
    pill.classList.remove('is-gated');
    pillText.textContent = '自由預覽';
  }
  toggle.checked = state.settings.dateGated;
  simInput.value = state.settings.simDate || '';
}

async function renderDailyCard() {
  const day = getMergedDay(state.selectedDate);
  if (!day) return;

  const effToday = getEffectiveTodayIso();
  document.getElementById('brandYear').textContent = String(day.year || day.date.slice(0, 4));
  document.getElementById('stripDateLabel').textContent = day.date.replaceAll('-', ' / ');
  document.getElementById('stripTodayBadge').classList.toggle('hidden', day.date !== effToday);

  document.getElementById('cardMonthZh').textContent = day.monthZh;
  document.getElementById('cardWeekdayZh').textContent = day.weekdayZh;
  document.getElementById('cardLunarZh').textContent = day.lunarDateZh;
  document.getElementById('cardSerial').textContent = day.dayOfYear;
  document.getElementById('cardDayNumber').textContent = day.dayPadded;
  document.getElementById('cardTitle').textContent = day.title;
  document.getElementById('cardQuote').textContent = day.quote;

  const authorEl = document.getElementById('cardAuthor');
  const sourceEl = document.getElementById('cardSource');
  authorEl.textContent = day.author || '';
  sourceEl.textContent = day.source ? `《${day.source.replace(/[《》]/g, '')}》` : '';

  const customPhoto = await getCustomPhotoDataUrl(day.date);
  const bgImg = document.getElementById('cardBgImg');
  bgImg.src = customPhoto || day.image;

  // Lock veil
  const locked = isDateLocked(day.date);
  const veil = document.getElementById('cardLockVeil');
  veil.classList.toggle('hidden', !locked);
  if (locked) {
    document.getElementById('lockHeading').textContent = `將於 ${day.date.replaceAll('-', '/')} 解鎖`;
    const diffDays = Math.ceil(
      (new Date(`${day.date}T00:00:00`) - new Date(`${effToday}T00:00:00`)) / 86400000
    );
    document.getElementById('lockSubtext').textContent =
      diffDays > 0
        ? `距離這一天還有 ${diffDays} 天。每日清晨開啟屬於那一天的文字，也可以先開啟自由預覽模式。`
        : '每日清晨開啟屬於那一天的文字。';
  }

  // Favorite button
  const isFav = state.favorites.has(day.date);
  const favBtn = document.getElementById('btnFavorite');
  favBtn.classList.toggle('is-favorited', isFav);
  document.getElementById('btnFavoriteLabel').textContent = isFav ? '已收藏' : '收藏';

  // Journal
  const journalEl = document.getElementById('journalInput');
  journalEl.value = state.notes[day.date] || '';
}

// ---------------- Render: Calendar & Archive Wall ----------------
function renderMonthStrip() {
  const strip = document.getElementById('monthStrip');
  strip.innerHTML = '';
  for (const mInfo of state.baseData.months) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `month-chip${state.calendarMonthKey === mInfo.key ? ' active' : ''}`;
    btn.textContent = mInfo.label;
    btn.addEventListener('click', () => {
      state.calendarMonthKey = mInfo.key;
      renderCalendarView();
    });
    strip.appendChild(btn);
  }
}

function matchesFilter(day) {
  if (state.calendarFilter === 'favorites') return state.favorites.has(day.date);
  if (state.calendarFilter === 'notes') return Boolean((state.notes[day.date] || '').trim());
  if (state.calendarFilter === 'edited') return Boolean(state.overrides[day.date]);
  return true;
}

function renderCalendarView() {
  renderMonthStrip();

  const monthDays = state.baseData.days
    .filter((d) => d.monthKey === state.calendarMonthKey)
    .map((d) => getMergedDay(d.date));

  const gridPanel = document.getElementById('calendarGridPanel');
  const wallPanel = document.getElementById('archiveWallPanel');
  const isGrid = state.calendarLayout === 'grid';
  gridPanel.classList.toggle('hidden', !isGrid);
  wallPanel.classList.toggle('hidden', isGrid);

  if (isGrid) {
    const gridEl = document.getElementById('calendarDaysGrid');
    gridEl.innerHTML = '';
    const [calYear, calMonth] = state.calendarMonthKey.split('-').map(Number);
    const firstDt = new Date(Date.UTC(calYear, calMonth - 1, 1));
    const leadingBlanks = firstDt.getUTCDay();

    for (let i = 0; i < leadingBlanks; i++) {
      const blank = document.createElement('div');
      blank.className = 'cal-cell is-empty';
      gridEl.appendChild(blank);
    }

    for (const day of monthDays) {
      const cell = document.createElement('button');
      cell.type = 'button';
      const locked = isDateLocked(day.date);
      const matched = matchesFilter(day);
      cell.className = 'cal-cell';
      if (day.date === state.selectedDate) cell.classList.add('is-selected');
      if (locked) cell.classList.add('is-locked');
      if (!matched) cell.classList.add('is-dimmed');

      const lunarShort = day.lunarDateZh.endsWith('初一')
        ? day.lunarDateZh.replace('初一', '')
        : day.lunarDateZh.slice(-2);

      const solarSpan = document.createElement('span');
      solarSpan.className = 'cal-solar';
      solarSpan.textContent = day.day;

      const lunarSpan = document.createElement('span');
      lunarSpan.className = `cal-lunar${day.lunarDateZh.endsWith('初一') ? ' is-first' : ''}`;
      lunarSpan.textContent = lunarShort;

      const dots = document.createElement('div');
      dots.className = 'cal-dots';
      if (state.favorites.has(day.date)) {
        const d = document.createElement('span');
        d.className = 'dot-fav';
        dots.appendChild(d);
      }
      if ((state.notes[day.date] || '').trim()) {
        const d = document.createElement('span');
        d.className = 'dot-note';
        dots.appendChild(d);
      }
      if (state.overrides[day.date]) {
        const d = document.createElement('span');
        d.className = 'dot-edit';
        dots.appendChild(d);
      }

      cell.append(solarSpan, lunarSpan, dots);
      cell.addEventListener('click', () => {
        state.selectedDate = day.date;
        switchView('today');
        renderDailyCard();
      });
      gridEl.appendChild(cell);
    }
  } else {
    const wallGrid = document.getElementById('archiveWallGrid');
    const emptyEl = document.getElementById('archiveEmptyState');
    wallGrid.innerHTML = '';

    const visibleDays = monthDays.filter((d) => matchesFilter(d) && !isDateLocked(d.date));
    emptyEl.classList.toggle('hidden', visibleDays.length > 0);

    for (const day of visibleDays) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'wall-card';

      const img = document.createElement('img');
      img.loading = 'lazy';
      img.src = day.image;
      img.alt = '';
      getCustomPhotoDataUrl(day.date).then((customUrl) => {
        if (customUrl) img.src = customUrl;
      });

      const content = document.createElement('div');
      content.className = 'wall-card-content';
      content.innerHTML = `
        <div class="wall-card-top">
          <span>${day.monthZh}</span>
          <span>${day.lunarDateZh}</span>
        </div>
        <div>
          <div class="wall-card-day">${day.dayPadded}</div>
          <div class="wall-card-title">${escapeHtml(day.title)}</div>
          <div class="wall-card-quote">${escapeHtml(day.quote)}</div>
        </div>
      `;

      card.append(img, content);
      card.addEventListener('click', () => {
        state.selectedDate = day.date;
        switchView('today');
        renderDailyCard();
      });
      wallGrid.appendChild(card);
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// ---------------- Daily Card Editor Sheet ----------------
async function openEditorSheet() {
  const day = getMergedDay(state.selectedDate);
  if (!day) return;

  document.getElementById('editorSheetTitle').textContent = `自訂 ${day.date.replaceAll('-', '/')}`;
  document.getElementById('editTitle').value = day.title;
  document.getElementById('editQuote').value = day.quote;
  document.getElementById('editAuthor').value = day.author || '';
  document.getElementById('editSource').value = day.source || '';

  state.editorSceneId = day.sceneId || 'daily-unique';
  state.pendingCustomPhotoFile = null;
  state.clearCustomPhotoFlag = false;
  state.editorCustomPhotoUrl = await getCustomPhotoDataUrl(day.date);

  document.getElementById('btnClearPhoto').classList.toggle('hidden', !state.editorCustomPhotoUrl);
  renderScenePicker(state.daysByDate.get(day.date)?.image || day.image);
  document.getElementById('editorBackdrop').classList.remove('hidden');
}

function renderScenePicker(dailyImage) {
  const container = document.getElementById('scenePicker');
  container.innerHTML = '';
  const options = [
    { id: 'daily-unique', label: '當日專屬圖', image: dailyImage },
    ...state.baseData.scenes
  ];
  for (const scene of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `scene-thumb${state.editorSceneId === scene.id ? ' active' : ''}`;
    btn.innerHTML = `<img src="${scene.image}" alt="" /><span>${escapeHtml(scene.label)}</span>`;
    btn.addEventListener('click', () => {
      state.editorSceneId = scene.id;
      renderScenePicker(dailyImage);
    });
    container.appendChild(btn);
  }
}

function closeEditorSheet() {
  document.getElementById('editorBackdrop').classList.add('hidden');
}

function compressImageToDataUrl(file, maxWidth = 1080) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---------------- High-Res PNG Card Export (1080x1440) ----------------
function wrapLines(ctx, text, maxWidth) {
  const chars = [...text];
  const lines = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function exportCurrentCardPng() {
  const day = getMergedDay(state.selectedDate);
  if (!day) return;
  if (isDateLocked(day.date)) {
    showToast('請先切換為自由預覽模式，再儲存圖卡');
    return;
  }

  showToast('正在產生高畫質圖卡⋯');
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background image cover
  const customPhoto = await getCustomPhotoDataUrl(day.date);
  const imgSrc = customPhoto || day.image;
  const img = await new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = imgSrc;
  });

  const scale = Math.max(W / img.width, H / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  // Dark vignette overlay
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(14, 18, 22, 0.44)');
  grad.addColorStop(0.35, 'rgba(14, 18, 22, 0.16)');
  grad.addColorStop(0.68, 'rgba(14, 18, 22, 0.36)');
  grad.addColorStop(1, 'rgba(10, 14, 18, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Top metadata row
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '500 32px "Noto Serif TC", "Songti TC", serif';
  ctx.textAlign = 'left';
  ctx.fillText(day.monthZh, 86, 108);

  ctx.textAlign = 'center';
  ctx.font = '400 26px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.fillText(day.weekdayZh, W / 2, 92);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.fillText(day.lunarDateZh, W / 2, 128);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '500 30px "Noto Serif TC", "Songti TC", serif';
  ctx.fillText(day.dayOfYear, W - 86, 108);

  // Divider line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(86, 160);
  ctx.lineTo(W - 86, 160);
  ctx.stroke();

  // Center day number
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '500 216px "Noto Serif TC", "Cormorant Garamond", "Songti TC", serif';
  ctx.fillText(day.dayPadded, W / 2, 540);

  // Theme title
  ctx.font = '500 38px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fillText(day.title, W / 2, 626);

  // Quote body
  ctx.font = '300 36px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const lines = wrapLines(ctx, day.quote, 760);
  const startY = 735;
  const lineH = 66;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, startY + idx * lineH);
  });

  // Footer attribution
  const footerText = `${day.author || ''}${day.source ? ` 《${day.source.replace(/[《》]/g, '')}》` : ''}`.trim();
  ctx.font = '400 28px "Noto Sans TC", "PingFang TC", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
  ctx.fillText(footerText, W / 2, H - 86);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const fileName = `2027-日厝-${day.date}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${day.date} ${day.title}` });
      return;
    } catch {
      // User cancelled share or unsupported, fallback to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast('已下載 PNG 圖卡');
}

// ---------------- Batch Import / Export ----------------
function buildMergedPayload() {
  return {
    ...state.baseData,
    exportedAt: new Date().toISOString(),
    days: state.baseData.days.map((d) => getMergedDay(d.date))
  };
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

async function handleImportFile(file) {
  const text = await file.text();
  let updatedCount = 0;

  if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.days;
    if (!Array.isArray(list)) {
      throw new Error('JSON 格式需為陣列或包含 days 欄位');
    }
    for (const item of list) {
      if (!item || !state.daysByDate.has(item.date)) continue;
      state.overrides[item.date] = {
        title: item.title ?? state.daysByDate.get(item.date).title,
        quote: item.quote ?? state.daysByDate.get(item.date).quote,
        author: item.author ?? '',
        source: item.source ?? '',
        sceneId: item.sceneId ?? state.daysByDate.get(item.date).sceneId
      };
      updatedCount++;
    }
  } else {
    const rows = parseCsvRows(text);
    if (rows.length < 2) throw new Error('CSV 內容為空');
    const headers = rows[0].map((h) => h.trim());
    const idx = (name) => headers.indexOf(name);
    const iDate = idx('date');
    if (iDate === -1) throw new Error('CSV 必須包含 date 欄位');

    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const dateStr = (cols[iDate] || '').trim();
      if (!state.daysByDate.has(dateStr)) continue;
      const base = state.daysByDate.get(dateStr);
      state.overrides[dateStr] = {
        title: idx('title') >= 0 && cols[idx('title')] ? cols[idx('title')].trim() : base.title,
        quote: idx('quote') >= 0 && cols[idx('quote')] ? cols[idx('quote')].trim() : base.quote,
        author: idx('author') >= 0 ? (cols[idx('author')] || '').trim() : base.author,
        source: idx('source') >= 0 ? (cols[idx('source')] || '').trim() : base.source,
        sceneId: idx('sceneId') >= 0 && cols[idx('sceneId')] ? cols[idx('sceneId')].trim() : base.sceneId
      };
      updatedCount++;
    }
  }

  saveOverrides();
  renderDailyCard();
  renderCalendarView();
  showToast(`已成功匯入並更新 ${updatedCount} 天內容`);
}

// ---------------- Navigation & Events ----------------
function switchView(viewName) {
  document.querySelectorAll('.view').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.remove('active'));

  const viewMap = {
    today: 'viewToday',
    calendar: 'viewCalendar',
    studio: 'viewStudio'
  };
  document.getElementById(viewMap[viewName]).classList.add('active');
  document.querySelector(`.nav-item[data-view="${viewName}"]`).classList.add('active');

  if (viewName === 'calendar') {
    const day = state.daysByDate.get(state.selectedDate);
    if (day) state.calendarMonthKey = day.monthKey;
    renderCalendarView();
  }
}

function wireEvents() {
  // Bottom Nav
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Top mode pill
  document.getElementById('btnModePill').addEventListener('click', () => {
    state.settings.dateGated = !state.settings.dateGated;
    saveSettings();
    renderModeControls();
    renderDailyCard();
    showToast(state.settings.dateGated ? '已開啟「依日期解鎖」模式' : '已切換為「自由預覽」模式');
  });

  document.getElementById('btnUnlockPreview').addEventListener('click', () => {
    state.settings.dateGated = false;
    saveSettings();
    renderModeControls();
    renderDailyCard();
    showToast('已開啟自由預覽模式');
  });

  // Date navigation
  document.getElementById('btnPrevDay').addEventListener('click', () => {
    state.selectedDate = shiftDate(state.selectedDate, -1);
    renderDailyCard();
  });
  document.getElementById('btnNextDay').addEventListener('click', () => {
    state.selectedDate = shiftDate(state.selectedDate, 1);
    renderDailyCard();
  });
  document.getElementById('btnJumpToday').addEventListener('click', () => {
    const eff = getEffectiveTodayIso();
    state.selectedDate = state.daysByDate.has(eff) ? eff : MIN_DATE;
    renderDailyCard();
    showToast(`已跳轉至 ${state.selectedDate}`);
  });

  // Touch swipe on card
  let touchStartX = 0;
  let touchStartY = 0;
  const stage = document.getElementById('cardStage');
  stage.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
    touchStartY = e.changedTouches[0].clientY;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      state.selectedDate = shiftDate(state.selectedDate, dx < 0 ? 1 : -1);
      renderDailyCard();
    }
  }, { passive: true });

  // Favorite & Journal
  document.getElementById('btnFavorite').addEventListener('click', () => {
    if (state.favorites.has(state.selectedDate)) {
      state.favorites.delete(state.selectedDate);
      showToast('已取消收藏');
    } else {
      state.favorites.add(state.selectedDate);
      showToast('已加入收藏');
    }
    saveFavorites();
    renderDailyCard();
  });

  document.getElementById('journalInput').addEventListener('input', (e) => {
    const val = e.target.value;
    if (val.trim()) {
      state.notes[state.selectedDate] = val;
    } else {
      delete state.notes[state.selectedDate];
    }
    saveNotes();
    document.getElementById('journalStatus').textContent = '已儲存';
  });

  // Editor sheet
  document.getElementById('btnEditCard').addEventListener('click', openEditorSheet);
  document.getElementById('btnCloseEditor').addEventListener('click', closeEditorSheet);
  document.getElementById('editorBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'editorBackdrop') closeEditorSheet();
  });

  document.getElementById('customPhotoInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    state.pendingCustomPhotoFile = await compressImageToDataUrl(file);
    state.clearCustomPhotoFlag = false;
    document.getElementById('btnClearPhoto').classList.remove('hidden');
    showToast('已選擇相簿照片，按下儲存變更即可套用');
  });

  document.getElementById('btnClearPhoto').addEventListener('click', () => {
    state.pendingCustomPhotoFile = null;
    state.editorCustomPhotoUrl = null;
    state.clearCustomPhotoFlag = true;
    document.getElementById('btnClearPhoto').classList.add('hidden');
    showToast('已移除自訂照片，儲存後將改回上方選擇的背景');
  });

  document.getElementById('editorForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dateStr = state.selectedDate;
    state.overrides[dateStr] = {
      title: document.getElementById('editTitle').value.trim(),
      quote: document.getElementById('editQuote').value.trim(),
      author: document.getElementById('editAuthor').value.trim(),
      source: document.getElementById('editSource').value.trim(),
      sceneId: state.editorSceneId
    };
    saveOverrides();
    if (state.pendingCustomPhotoFile) {
      await setCustomPhotoDataUrl(dateStr, state.pendingCustomPhotoFile);
    } else if (state.clearCustomPhotoFlag) {
      await setCustomPhotoDataUrl(dateStr, null);
    }
    closeEditorSheet();
    renderDailyCard();
    showToast('已更新這一天');
  });

  document.getElementById('btnRestoreDay').addEventListener('click', async () => {
    delete state.overrides[state.selectedDate];
    saveOverrides();
    await setCustomPhotoDataUrl(state.selectedDate, null);
    closeEditorSheet();
    renderDailyCard();
    showToast('已還原此日預設內容');
  });

  // PNG export
  document.getElementById('btnExportPng').addEventListener('click', exportCurrentCardPng);

  // Calendar filters & layout switch
  document.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.calendarFilter = pill.dataset.filter;
      renderCalendarView();
    });
  });

  document.getElementById('btnLayoutGrid').addEventListener('click', () => {
    state.calendarLayout = 'grid';
    document.getElementById('btnLayoutGrid').classList.add('active');
    document.getElementById('btnLayoutWall').classList.remove('active');
    renderCalendarView();
  });

  document.getElementById('btnLayoutWall').addEventListener('click', () => {
    state.calendarLayout = 'wall';
    document.getElementById('btnLayoutWall').classList.add('active');
    document.getElementById('btnLayoutGrid').classList.remove('active');
    renderCalendarView();
  });

  // Studio settings
  document.getElementById('toggleDateGate').addEventListener('change', (e) => {
    state.settings.dateGated = e.target.checked;
    saveSettings();
    renderModeControls();
    renderDailyCard();
  });

  document.getElementById('simDateInput').addEventListener('change', (e) => {
    state.settings.simDate = e.target.value;
    saveSettings();
    renderModeControls();
    if (state.settings.simDate && state.daysByDate.has(state.settings.simDate)) {
      state.selectedDate = state.settings.simDate;
    }
    renderDailyCard();
    showToast(state.settings.simDate ? `已設定模擬日期：${state.settings.simDate}` : '已切回系統真實日期');
  });

  document.getElementById('btnClearSimDate').addEventListener('click', () => {
    state.settings.simDate = '';
    saveSettings();
    renderModeControls();
    renderDailyCard();
    showToast('已改用系統真實日期');
  });

  document.getElementById('btnExportJson').addEventListener('click', () => {
    downloadTextFile(
      'quotes-2027.json',
      JSON.stringify(buildMergedPayload(), null, 2),
      'application/json'
    );
    showToast('已匯出 quotes-2027.json');
  });

  document.getElementById('btnExportCsv').addEventListener('click', () => {
    const header = 'date,title,quote,author,source,sceneId';
    const lines = state.baseData.days.map((d) => {
      const m = getMergedDay(d.date);
      return [m.date, m.title, m.quote, m.author, m.source, m.sceneId].map(csvEscape).join(',');
    });
    downloadTextFile('quotes-2027.csv', '\uFEFF' + [header, ...lines].join('\n'), 'text/csv;charset=utf-8');
    showToast('已匯出 CSV 範本');
  });

  document.getElementById('importDataInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await handleImportFile(file);
    } catch (err) {
      showToast(`匯入失敗：${err.message}`);
    }
    e.target.value = '';
  });

  document.getElementById('btnResetCustom').addEventListener('click', async () => {
    if (!window.confirm('確定要清除所有自訂語錄與上傳照片，恢復成預設的 2027 日曆內容嗎？')) {
      return;
    }
    state.overrides = {};
    saveOverrides();
    await clearAllCustomPhotos();
    renderDailyCard();
    renderCalendarView();
    showToast('已恢復所有預設內容');
  });

  document.getElementById('btnCopyWidgetScript').addEventListener('click', async () => {
    try {
      const res = await fetch('widget/2027-WarmCalendar-Scriptable.js');
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      showToast('已複製 Scriptable 小工具程式碼！');
    } catch {
      showToast('請使用旁邊的「下載 .js 腳本檔」取得小工具程式');
    }
  });
}

// ---------------- Bootstrap ----------------
async function init() {
  loadLocalState();
  const res = await fetch('data/quotes-2027.json?v=5', { cache: 'no-cache' });
  state.baseData = await res.json();
  state.daysByDate = new Map(state.baseData.days.map((d) => [d.date, d]));
  state.selectedDate = getInitialSelectedDate();

  renderModeControls();
  await renderDailyCard();
  wireEvents();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
  }
}

init().catch((err) => {
  console.error(err);
  showToast('日曆資料載入失敗，請確認以網頁伺服器開啟。');
});
