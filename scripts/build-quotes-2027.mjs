import fs from 'node:fs';
import { QUOTES_DEC_2026 } from './quotes-2026-dec.mjs';
import { QUOTES_PART_1 } from './quotes-part1.mjs';
import { QUOTES_PART_2 } from './quotes-part2.mjs';

if (QUOTES_DEC_2026.length !== 31) {
  throw new Error(`Expected 31 quotes for Dec 2026, got ${QUOTES_DEC_2026.length}`);
}

const ALL_2027_QUOTES = [...QUOTES_PART_1, ...QUOTES_PART_2];
if (ALL_2027_QUOTES.length !== 365) {
  throw new Error(`Expected 365 quotes for 2027, got ${ALL_2027_QUOTES.length}`);
}

const MONTHS_ZH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const LUNAR_DAYS_ZH = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

const SCENES = {
  'bg-twilight-lake': {
    id: 'bg-twilight-lake',
    label: '暮色湖畔',
    image: 'assets/backgrounds/bg-twilight-lake.jpg',
    fallbackColor: '#2B3A4A'
  },
  'bg-midnight-moon': {
    id: 'bg-midnight-moon',
    label: '夜月微光',
    image: 'assets/backgrounds/bg-midnight-moon.jpg',
    fallbackColor: '#13262B'
  },
  'bg-morning-mist': {
    id: 'bg-morning-mist',
    label: '晨霧山林',
    image: 'assets/backgrounds/bg-morning-mist.jpg',
    fallbackColor: '#2D3A35'
  },
  'bg-warm-window': {
    id: 'bg-warm-window',
    label: '午後窗影',
    image: 'assets/backgrounds/bg-warm-window.png',
    fallbackColor: '#4A392F'
  },
  'bg-autumn-rain': {
    id: 'bg-autumn-rain',
    label: '秋夜微雨',
    image: 'assets/backgrounds/bg-autumn-rain.png',
    fallbackColor: '#252930'
  },
  'bg-ocean-horizon': {
    id: 'bg-ocean-horizon',
    label: '藍調海平線',
    image: 'assets/backgrounds/bg-ocean-horizon.png',
    fallbackColor: '#283347'
  }
};

const lunarFmt = new Intl.DateTimeFormat('zh-Hant-TW-u-ca-chinese', {
  timeZone: 'Asia/Taipei',
  month: 'long',
  day: 'numeric'
});

function formatLunarZh(dateObj) {
  const parts = lunarFmt.formatToParts(dateObj);
  const m = parts.find((p) => p.type === 'month')?.value || '';
  const dNum = Number(parts.find((p) => p.type === 'day')?.value || '1');
  const dZh = LUNAR_DAYS_ZH[dNum] || String(dNum);
  return `${m}${dZh}`;
}

const days = [];

// 1. December 2026 (31 days: 2026-12-01 .. 2026-12-31, dayOfYear 335..365)
for (let i = 0; i < 31; i++) {
  const dt = new Date(Date.UTC(2026, 11, 1 + i, 4, 0, 0));
  const dayNum = dt.getUTCDate();
  const dayPadded = String(dayNum).padStart(2, '0');
  const isoDate = `2026-12-${dayPadded}`;
  const [title, quote, quoteSceneId] = QUOTES_DEC_2026[i];
  const scene = SCENES[quoteSceneId] || SCENES['bg-twilight-lake'];

  days.push({
    date: isoDate,
    year: 2026,
    month: 12,
    monthKey: '2026-12',
    dayOfYear: String(335 + i).padStart(3, '0'),
    monthZh: MONTHS_ZH[11],
    day: dayNum,
    dayPadded,
    weekdayZh: WEEKDAYS_ZH[dt.getUTCDay()],
    lunarDateZh: formatLunarZh(dt),
    title,
    quote,
    author: '日厝手札',
    source: '每日微光筆記',
    sceneId: 'daily-unique',
    image: `assets/backgrounds/dec2026-${dayPadded}.jpg`,
    fallbackColor: scene.fallbackColor
  });
}

// 2. Full 2027 (365 days: 2027-01-01 .. 2027-12-31, dayOfYear 001..365)
for (let i = 0; i < 365; i++) {
  const dt = new Date(Date.UTC(2027, 0, 1 + i, 4, 0, 0));
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const dayNum = dt.getUTCDate();
  const monthPadded = String(monthIdx + 1).padStart(2, '0');
  const dayPadded = String(dayNum).padStart(2, '0');
  const isoDate = `${year}-${monthPadded}-${dayPadded}`;

  const [title, quote, quoteSceneId] = ALL_2027_QUOTES[i];
  const scene = SCENES[quoteSceneId] || SCENES['bg-twilight-lake'];
  const dayOfYear = String(i + 1).padStart(3, '0');

  days.push({
    date: isoDate,
    year: 2027,
    month: monthIdx + 1,
    monthKey: `${year}-${monthPadded}`,
    dayOfYear,
    monthZh: MONTHS_ZH[monthIdx],
    day: dayNum,
    dayPadded,
    weekdayZh: WEEKDAYS_ZH[dt.getUTCDay()],
    lunarDateZh: formatLunarZh(dt),
    title,
    quote,
    author: '2027 日厝手札',
    source: '每日微光筆記',
    sceneId: 'daily-unique',
    image: `assets/backgrounds/day-${dayOfYear}.jpg`,
    fallbackColor: scene.fallbackColor
  });
}

const months = [
  { key: '2026-12', year: 2026, month: 12, label: '26年12月' },
  ...Array.from({ length: 12 }, (_, idx) => ({
    key: `2027-${String(idx + 1).padStart(2, '0')}`,
    year: 2027,
    month: idx + 1,
    label: `${idx + 1}月`
  }))
];

const payload = {
  version: '2026.12-2027.12',
  title: '日厝｜2026–2027 每日語錄手機日曆',
  range: { start: '2026-12-01', end: '2027-12-31' },
  months,
  scenes: Object.values(SCENES),
  days
};

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/quotes-2027.json', JSON.stringify(payload, null, 2), 'utf8');
console.log(`Generated data/quotes-2027.json with ${days.length} days across ${months.length} months.`);
console.log('Sample 2026-12-04:', days.find((d) => d.date === '2026-12-04'));
console.log('Sample 2027-01-01:', days.find((d) => d.date === '2027-01-01'));
console.log('Sample 2027-12-31:', days[days.length - 1]);
