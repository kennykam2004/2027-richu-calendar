import fs from 'node:fs';
import { QUOTES_PART_1 } from './quotes-part1.mjs';
import { QUOTES_PART_2 } from './quotes-part2.mjs';

const ALL_QUOTES = [...QUOTES_PART_1, ...QUOTES_PART_2];
if (ALL_QUOTES.length !== 365) {
  throw new Error(`Expected 365 quotes for 2027, got ${ALL_QUOTES.length}`);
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
for (let i = 0; i < 365; i++) {
  // Use 04:00 UTC == 12:00 Asia/Taipei to avoid DST/midnight edge issues
  const dt = new Date(Date.UTC(2027, 0, 1 + i, 4, 0, 0));
  const year = dt.getUTCFullYear();
  const monthIdx = dt.getUTCMonth();
  const dayNum = dt.getUTCDate();
  const isoDate = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

  const [title, quote, quoteSceneId] = ALL_QUOTES[i];
  const scene = SCENES[quoteSceneId] || SCENES['bg-twilight-lake'];
  const dayOfYear = String(i + 1).padStart(3, '0');

  days.push({
    date: isoDate,
    dayOfYear,
    month: monthIdx + 1,
    monthZh: MONTHS_ZH[monthIdx],
    day: dayNum,
    dayPadded: String(dayNum).padStart(2, '0'),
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

const payload = {
  version: '2027.1',
  title: '2027 日厝｜每日語錄手機日曆',
  year: 2027,
  scenes: Object.values(SCENES),
  days
};

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/quotes-2027.json', JSON.stringify(payload, null, 2), 'utf8');
console.log(`Generated data/quotes-2027.json with ${days.length} days.`);
console.log('Sample 2027-01-01:', days[0]);
console.log('Sample 2027-09-13:', days.find((d) => d.date === '2027-09-13'));
console.log('Sample 2027-12-31:', days[364]);
