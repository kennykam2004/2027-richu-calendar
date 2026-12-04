// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-brown; icon-glyph: calendar-alt;

/**
 * 2027 日厝｜iOS 桌面小工具 (Scriptable)
 * 支援小 (2x2)、中 (4x2)、大 (4x4) 三種尺寸，點擊可開啟當日 PWA 頁面。
 *
 * 【設定方式】
 * 1. 將本專案部署至 GitHub Pages / Cloudflare Pages / Vercel 後，把下方 CALENDAR_BASE_URL 換成你的網址。
 * 2. 若想純離線使用，也可將本專案的 data/quotes-2027.json 放進 iCloud Drive 的
 *    「Scriptable/2027-richu-quotes.json」（即使不填網址也能讀取）。
 * 3. 測試技巧：長按桌面小工具 → 編輯小工具 → Parameter 填入 "2027-09-13"，即可預覽指定日期！
 */

const CALENDAR_BASE_URL = "https://kennykam2004.github.io/2027-richu-calendar/"; // 已自動設定為你的 GitHub Pages 網址
const REMOTE_JSON_URL = `${CALENDAR_BASE_URL}data/quotes-2027.json`;
const CACHE_JSON_FILENAME = "2027-richu-quotes.json";
const CACHE_IMG_DIR = "2027-richu-bg-cache";

const fm = FileManager.iCloud();
const baseDir = fm.documentsDirectory();
const cachedJsonPath = fm.joinPath(baseDir, CACHE_JSON_FILENAME);
const imgCacheDir = fm.joinPath(baseDir, CACHE_IMG_DIR);
if (!fm.fileExists(imgCacheDir)) {
  fm.createDirectory(imgCacheDir, true);
}

// ---------------- Data Loading ----------------
async function loadCalendarData() {
  const isConfigured = !CALENDAR_BASE_URL.includes("your-domain.example.com");
  if (isConfigured) {
    try {
      const req = new Request(REMOTE_JSON_URL);
      req.timeoutInterval = 8;
      const json = await req.loadJSON();
      if (json && Array.isArray(json.days)) {
        fm.writeString(cachedJsonPath, JSON.stringify(json));
        return json;
      }
    } catch (e) {
      // Fallback to cached file below
    }
  }

  if (fm.fileExists(cachedJsonPath)) {
    if (fm.isFileStoredIniCloud(cachedJsonPath)) {
      await fm.downloadFileFromiCloud(cachedJsonPath);
    }
    const raw = fm.readString(cachedJsonPath);
    return JSON.parse(raw);
  }
  return null;
}

async function loadBackgroundImage(entry) {
  if (!entry || !entry.image) return null;
  const safeName = entry.image.replace(/[^a-zA-Z0-9._-]/g, "_");
  const localImgPath = fm.joinPath(imgCacheDir, safeName);

  if (fm.fileExists(localImgPath)) {
    if (fm.isFileStoredIniCloud(localImgPath)) {
      await fm.downloadFileFromiCloud(localImgPath);
    }
    return fm.readImage(localImgPath);
  }

  const isConfigured = !CALENDAR_BASE_URL.includes("your-domain.example.com");
  if (isConfigured) {
    try {
      const imgReq = new Request(`${CALENDAR_BASE_URL}${entry.image}`);
      imgReq.timeoutInterval = 10;
      const img = await imgReq.loadImage();
      if (img) {
        fm.writeImage(localImgPath, img);
        return img;
      }
    } catch (e) {
      return null;
    }
  }
  return null;
}

// ---------------- Date Selection ----------------
function pickTargetEntry(data) {
  const param = (args.widgetParameter || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const match = data.days.find((d) => d.date === param);
    if (match) return match;
  }

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const todayIso = `${y}-${m}-${d}`;

  const exact = data.days.find((item) => item.date === todayIso);
  if (exact) return exact;

  // Before 2027-01-01, preview the matching month/day in 2027 or Jan 1
  if (todayIso < "2027-01-01") {
    return data.days[0];
  }
  return data.days[data.days.length - 1];
}

// ---------------- Widget Rendering ----------------
function createOverlayGradient(hexFallback) {
  const g = new LinearGradient();
  g.locations = [0, 0.4, 1];
  if (hexFallback) {
    g.colors = [
      new Color(hexFallback, 0.92),
      new Color("#14181E", 0.88),
      new Color("#0B0E12", 0.96)
    ];
  } else {
    g.colors = [
      new Color("#0E1216", 0.46),
      new Color("#0E1216", 0.24),
      new Color("#0A0E12", 0.72)
    ];
  }
  return g;
}

function addHairline(parent) {
  const lineStack = parent.addStack();
  lineStack.size = new Size(0, 1);
  lineStack.backgroundColor = new Color("#FFFFFF", 0.42);
  lineStack.addSpacer();
}

function buildSmallWidget(w, entry) {
  w.setPadding(14, 14, 14, 14);

  // Top 3-column metadata
  const top = w.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const mTxt = top.addText(entry.monthZh);
  mTxt.font = Font.mediumSystemFont(11);
  mTxt.textColor = new Color("#FFFFFF", 0.92);
  top.addSpacer();

  const mid = top.addStack();
  mid.layoutVertically();
  mid.centerAlignContent();
  const wTxt = mid.addText(entry.weekdayZh);
  wTxt.font = Font.regularSystemFont(9);
  wTxt.textColor = new Color("#FFFFFF", 0.88);
  const lTxt = mid.addText(entry.lunarDateZh);
  lTxt.font = Font.regularSystemFont(9);
  lTxt.textColor = new Color("#FFFFFF", 0.8);
  top.addSpacer();

  const sTxt = top.addText(entry.dayOfYear);
  sTxt.font = Font.mediumSystemFont(10);
  sTxt.textColor = new Color("#FFFFFF", 0.85);

  w.addSpacer(6);
  addHairline(w);
  w.addSpacer();

  const dayTxt = w.addText(entry.dayPadded);
  dayTxt.font = new Font("TimesNewRomanPSMT", 38);
  dayTxt.textColor = Color.white();
  dayTxt.centerAlignText();

  const titleTxt = w.addText(entry.title);
  titleTxt.font = Font.semiboldSystemFont(11);
  titleTxt.textColor = new Color("#FFFFFF", 0.95);
  titleTxt.lineLimit = 1;
  w.addSpacer(3);

  const qTxt = w.addText(entry.quote);
  qTxt.font = Font.lightSystemFont(10);
  qTxt.textColor = new Color("#FFFFFF", 0.86);
  qTxt.lineLimit = 2;
}

function buildMediumWidget(w, entry) {
  w.setPadding(14, 18, 14, 18);

  // Inline top row: Large Day + Month/Weekday/Lunar + Serial
  const top = w.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const dayTxt = top.addText(entry.dayPadded);
  dayTxt.font = new Font("TimesNewRomanPSMT", 38);
  dayTxt.textColor = Color.white();

  top.addSpacer(12);

  const metaCol = top.addStack();
  metaCol.layoutVertically();
  const row1 = metaCol.addText(`${entry.monthZh} · ${entry.weekdayZh}`);
  row1.font = Font.mediumSystemFont(12);
  row1.textColor = new Color("#FFFFFF", 0.94);
  const row2 = metaCol.addText(`農曆 ${entry.lunarDateZh}`);
  row2.font = Font.regularSystemFont(11);
  row2.textColor = new Color("#FFFFFF", 0.8);

  top.addSpacer();

  const serialTxt = top.addText(entry.dayOfYear);
  serialTxt.font = Font.mediumSystemFont(12);
  serialTxt.textColor = new Color("#FFFFFF", 0.85);

  w.addSpacer(6);
  addHairline(w);
  w.addSpacer(8);

  const titleTxt = w.addText(entry.title);
  titleTxt.font = Font.semiboldSystemFont(13);
  titleTxt.textColor = new Color("#FFFFFF", 0.96);
  titleTxt.lineLimit = 1;
  w.addSpacer(4);

  const qTxt = w.addText(entry.quote);
  qTxt.font = Font.lightSystemFont(12);
  qTxt.textColor = new Color("#FFFFFF", 0.9);
  qTxt.lineLimit = 3;
  w.addSpacer();
}

function buildLargeWidget(w, entry) {
  w.setPadding(20, 22, 18, 22);

  // Top 3-column metadata
  const top = w.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const mTxt = top.addText(entry.monthZh);
  mTxt.font = Font.mediumSystemFont(13);
  mTxt.textColor = new Color("#FFFFFF", 0.92);
  top.addSpacer();

  const mid = top.addStack();
  mid.layoutVertically();
  mid.centerAlignContent();
  const wTxt = mid.addText(entry.weekdayZh);
  wTxt.font = Font.regularSystemFont(11);
  wTxt.textColor = new Color("#FFFFFF", 0.9);
  const lTxt = mid.addText(entry.lunarDateZh);
  lTxt.font = Font.regularSystemFont(11);
  lTxt.textColor = new Color("#FFFFFF", 0.82);
  top.addSpacer();

  const sTxt = top.addText(entry.dayOfYear);
  sTxt.font = Font.mediumSystemFont(12);
  sTxt.textColor = new Color("#FFFFFF", 0.88);

  w.addSpacer(10);
  addHairline(w);
  w.addSpacer();

  // Centered big serif day number
  const dayRow = w.addStack();
  dayRow.layoutHorizontally();
  dayRow.addSpacer();
  const dayTxt = dayRow.addText(entry.dayPadded);
  dayTxt.font = new Font("TimesNewRomanPSMT", 68);
  dayTxt.textColor = Color.white();
  dayRow.addSpacer();

  w.addSpacer(6);

  const titleRow = w.addStack();
  titleRow.layoutHorizontally();
  titleRow.addSpacer();
  const titleTxt = titleRow.addText(entry.title);
  titleTxt.font = Font.semiboldSystemFont(15);
  titleTxt.textColor = new Color("#FFFFFF", 0.96);
  titleTxt.centerAlignText();
  titleRow.addSpacer();

  w.addSpacer(12);

  const qRow = w.addStack();
  qRow.layoutHorizontally();
  qRow.addSpacer();
  const qTxt = qRow.addText(entry.quote);
  qTxt.font = Font.lightSystemFont(13.5);
  qTxt.textColor = new Color("#FFFFFF", 0.92);
  qTxt.centerAlignText();
  qTxt.lineLimit = 5;
  qRow.addSpacer();

  w.addSpacer();

  const footRow = w.addStack();
  footRow.layoutHorizontally();
  footRow.addSpacer();
  const footStr = entry.source
    ? `${entry.author || ""} 《${entry.source.replace(/[《》]/g, "")}》`
    : (entry.author || "");
  const footTxt = footRow.addText(footStr.trim());
  footTxt.font = Font.regularSystemFont(11);
  footTxt.textColor = new Color("#FFFFFF", 0.76);
  footRow.addSpacer();
}

function buildFallbackSetupWidget(w) {
  w.backgroundGradient = createOverlayGradient("#2B3A4A");
  w.setPadding(16, 16, 16, 16);
  const t = w.addText("2027 日厝小工具");
  t.font = Font.semiboldSystemFont(14);
  t.textColor = Color.white();
  w.addSpacer(6);
  const msg = w.addText(
    "尚未讀取到 quotes-2027.json。\n請在腳本頂端設定 CALENDAR_BASE_URL，或將檔案放進 iCloud Drive / Scriptable / 2027-richu-quotes.json。"
  );
  msg.font = Font.regularSystemFont(11);
  msg.textColor = new Color("#FFFFFF", 0.84);
}

// ---------------- Main ----------------
const widget = new ListWidget();
const data = await loadCalendarData();

if (!data || !Array.isArray(data.days) || data.days.length === 0) {
  buildFallbackSetupWidget(widget);
} else {
  const entry = pickTargetEntry(data);
  const bgImg = await loadBackgroundImage(entry);
  if (bgImg) {
    widget.backgroundImage = bgImg;
    widget.backgroundGradient = createOverlayGradient(null);
  } else {
    widget.backgroundGradient = createOverlayGradient(entry.fallbackColor || "#2B3A4A");
  }

  if (!CALENDAR_BASE_URL.includes("your-domain.example.com")) {
    widget.url = `${CALENDAR_BASE_URL}?date=${entry.date}`;
  }

  const family = config.widgetFamily || "large";
  if (family === "small") {
    buildSmallWidget(widget, entry);
  } else if (family === "medium") {
    buildMediumWidget(widget, entry);
  } else {
    buildLargeWidget(widget, entry);
  }
}

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentLarge();
}
Script.complete();
