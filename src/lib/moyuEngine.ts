// moyuEngine.ts
// 100% self-calculated, zero-API-dependency Moyu Calendar & Work-Life Telemetry Engine.
// Computes real-time off-work countdown, payday countdown, dynamic nearest Chinese holidays,
// accurate 24 solar terms, and live day/week/month/year progress on both SSR and client.

export interface MoyuPrefs {
  workStart: string; // e.g. "09:30"
  workEnd: string;   // e.g. "18:30"
  payDay: number;    // 1..28 or 31 (month end)
}

export interface HolidayCountdown {
  id: string;
  name: string;
  dateStr: string;
  days: number;
  tone: 'green' | 'amber' | 'magenta' | 'crimson';
}

export interface WorkStatusSnapshot {
  state: 'before' | 'working' | 'lunch' | 'after' | 'weekend';
  label: string;
  countdownText: string;
  dayProgress: number; // 0..100
  hint: string;
}

export interface MoyuSnapshot {
  now: Date;
  gregorian: string;
  weekdayCN: string;
  solarTerm: string;
  dayOffset: number; // 0=Mon .. 6=Sun
  workStatus: WorkStatusSnapshot;
  weekProgress: number;
  monthProgress: number;
  yearProgress: number;
  daysToWeekend: number;
  daysToPayday: number;
  holidays: HolidayCountdown[]; // sorted nearest first (top 4)
  weekOfYear: number; // 1..52
  almanac: {
    good: string[];
    avoid: string[];
    luckyKey: string;
    luckyDrink: string;
  };
}

export const DEFAULT_MOYU_PREFS: MoyuPrefs = {
  workStart: '09:30',
  workEnd: '18:30',
  payDay: 10,
};

const PREFS_STORAGE_KEY = 'tomatox_moyu_prefs_v1';

export function loadMoyuPrefs(): MoyuPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_MOYU_PREFS };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOYU_PREFS };
    const parsed = JSON.parse(raw);
    return {
      workStart: typeof parsed.workStart === 'string' ? parsed.workStart : DEFAULT_MOYU_PREFS.workStart,
      workEnd: typeof parsed.workEnd === 'string' ? parsed.workEnd : DEFAULT_MOYU_PREFS.workEnd,
      payDay: typeof parsed.payDay === 'number' && parsed.payDay >= 1 && parsed.payDay <= 31 ? parsed.payDay : DEFAULT_MOYU_PREFS.payDay,
    };
  } catch {
    return { ...DEFAULT_MOYU_PREFS };
  }
}

export function saveMoyuPrefs(prefs: MoyuPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent('tomatox:moyu-prefs-change', { detail: prefs }));
  } catch {
    // ignore storage errors
  }
}

export const MOYU_QUOTES: string[] = [
  '工作是做不完的，但今天的晚风、咖啡和好心情过期不候。',
  '代码跑在服务器上，灵魂应该走在阳光下。适度摸鱼，才能保持长期创造力。',
  '每小时抬头看一眼远方、喝一口温水，你的颈椎和双眼会感谢此刻的自己。',
  '真正的高手从不靠透支时间赢，而是用 20% 的专注拿下 80% 的关键产出。',
  '你在认真改 Bug 的时候，Bug 也在认真看你。不如先去泡杯茶，回来灵感自然来。',
  '人生不是 7×24 小时的线上服务，允许自己优雅降级、定期重启。',
  '把繁琐交给自动化脚本，把时间留给阅读、散步和真正热爱的小事。',
  '周一不焦虑，周三不内耗，周五不加班——这就是打工人的黄金 SLA。',
  '别让别人的紧急事务，打乱你自己的生命节拍。按时下班，劳逸结合。',
  '写得出高并发架构，也配得上准点去吃一顿热气腾腾的晚饭。',
  '间歇性放空不是偷懒，而是大脑后台在进行 Garbage Collection。',
  '薪水买的是你的工作时段，而不是你的全部生活。下班铃响，切换人生模式。',
];

export const WEEKDAY_TIPS: string[] = [
  '周一 · 缓启动策略：先清理 2 件小任务建立正反馈，下午泡杯热饮稳住节奏。',
  '周二 · 黄金推进日：精力最稳的一天，适合啃掉本周最硬的一块技术骨头。',
  '周三 · 赛程过半日：中午奖励自己一顿好的，熬过今天就是下坡路。',
  '周四 · 摸鱼充电日：疯狂星期四！把收尾工作提前铺平，别留到周五下午。',
  '周五 · 准点撤离日：严禁周五下午 4 点后上线新功能，打包心情准备迎接双休。',
  '周六 · 完全离线日：睡到自然醒，去晒太阳、看场电影或折腾点自己喜欢的小玩具。',
  '周日 · 温柔蓄能日：慢下来读几页书、整理桌面，用从容的状态迎接新一周。',
];

const ALMANAC_GOOD = [
  '删冗余代码', '准点下班', '泡杯热美式', '重构旧组件', '写清晰注释',
  '早睡半小时', '备份数据库', '学习新工具', '摸鱼伸懒腰', '整理桌面',
  '提交小 PR', '散步吹晚风', '优化构建速度', '听纯音乐编码',
];

const ALMANAC_AVOID = [
  '周五晚间发版', '盲目引入重依赖', '空腹改线上库', '无备份强推 main',
  '熬夜硬刚 Bug', '过度设计抽象', '边开会边写核心逻辑', '忽略类型报错',
  '跳过代码评审', '久坐不喝水', '临时改需求上线', '带情绪回消息',
];

const LUCKY_KEYS = ['⌘ + K', '⌘ + S', 'Ctrl + Z', 'Alt + Shift + S', 'Tab', 'Esc', '⌘ + Enter'];
const LUCKY_DRINKS = ['冰美式', '乌龙茶', '热拿铁', '气泡水', '柠檬红茶', '温白开', '抹茶拿铁'];

export interface CodeFortune {
  lotNo: string;
  rank: string;
  title: string;
  poem: string;
  detail: string;
}

export const CODE_FORTUNES: CodeFortune[] = [
  { lotNo: '第 01 签', rank: '上上签', title: '一次编译零报错', poem: '千行代码无尘埃，准点收工晚风来。', detail: '今日写下的逻辑顺滑如丝，测试全绿，适合准点下班。' },
  { lotNo: '第 02 签', rank: '大吉', title: '需求稳定不返工', poem: '文档清晰无歧义，评审一遍皆欢喜。', detail: '沟通极其顺畅，没有临时插单，摸鱼额度 +30 分钟。' },
  { lotNo: '第 03 签', rank: '上签', title: '删掉三百行屎山', poem: '挥剑斩断冗余藤，轻舟已过万重坑。', detail: '代码越写越少，性能反而翻倍，重构成就感拉满。' },
  { lotNo: '第 04 签', rank: '中吉', title: '泡茶归来解难题', poem: '伏案三时眉未展，起身倒水悟真玄。', detail: '卡了两天的难题在起身活动那一刻突然迎刃而解。' },
  { lotNo: '第 05 签', rank: '特签', title: '提示一发即命中', poem: '妙语轻敲唤灵犀，省得浮生半日闲。', detail: 'AI 一次生成即用，省下两小时拿去喝咖啡看文章。' },
  { lotNo: '第 06 签', rank: '大吉', title: '线上风平浪亦静', poem: '监控全绿无告警，安稳度日胜神仙。', detail: '服务稳如磐石，今日无突发故障，安心推进自己的节奏。' },
  { lotNo: '第 07 签', rank: '上签', title: '准点打卡奔晚霞', poem: '铃响合盖不回头，热饭清风皆自由。', detail: '今日事今日毕，下班铃响准时撤离，享受完整夜晚。' },
  { lotNo: '第 08 签', rank: '中吉', title: '小步提交免冲突', poem: '细水长流合主干，莫待山高再解纷。', detail: '宜拆小 PR、勤 commit，合并代码丝滑无冲突。' },
  { lotNo: '第 09 签', rank: '上上签', title: '开源项目获星标', poem: '独坐灯前造小器，忽闻四海有知音。', detail: '用心打磨的小工具今天会有意外收获或好反馈。' },
  { lotNo: '第 10 签', rank: '吉', title: '早睡早起精神满', poem: '莫向深夜借光阴，养足元气写乾坤。', detail: '今晚适合早点休息，明天思路会比咖啡更清醒。' },
];

function computeDailyAlmanac(y: number, m: number, d: number) {
  const seed = y * 10000 + (m + 1) * 100 + d;
  const pick2 = (arr: string[], offset: number) => {
    const i1 = (seed + offset) % arr.length;
    const i2 = (seed * 7 + offset + 3) % arr.length;
    return i1 === i2 ? [arr[i1], arr[(i2 + 1) % arr.length]] : [arr[i1], arr[i2]];
  };
  return {
    good: pick2(ALMANAC_GOOD, 1),
    avoid: pick2(ALMANAC_AVOID, 5),
    luckyKey: LUCKY_KEYS[seed % LUCKY_KEYS.length],
    luckyDrink: LUCKY_DRINKS[(seed * 3) % LUCKY_DRINKS.length],
  };
}

// Accurate Chinese public holiday dates (2025–2029)
interface HolidayEntry {
  id: string;
  name: string;
  month: number; // 1..12
  day: number;
  year: number;
}

const FIXED_AND_LUNAR_HOLIDAYS: HolidayEntry[] = [
  // 2025
  { id: 'newYear', name: '元旦', year: 2025, month: 1, day: 1 },
  { id: 'springFestival', name: '春节', year: 2025, month: 1, day: 29 },
  { id: 'qingming', name: '清明', year: 2025, month: 4, day: 4 },
  { id: 'laborDay', name: '劳动节', year: 2025, month: 5, day: 1 },
  { id: 'dragonBoat', name: '端午', year: 2025, month: 5, day: 31 },
  { id: 'nationalDay', name: '国庆', year: 2025, month: 10, day: 1 },
  { id: 'midAutumn', name: '中秋', year: 2025, month: 10, day: 6 },
  // 2026
  { id: 'newYear', name: '元旦', year: 2026, month: 1, day: 1 },
  { id: 'springFestival', name: '春节', year: 2026, month: 2, day: 17 },
  { id: 'qingming', name: '清明', year: 2026, month: 4, day: 5 },
  { id: 'laborDay', name: '劳动节', year: 2026, month: 5, day: 1 },
  { id: 'dragonBoat', name: '端午', year: 2026, month: 6, day: 19 },
  { id: 'midAutumn', name: '中秋', year: 2026, month: 9, day: 25 },
  { id: 'nationalDay', name: '国庆', year: 2026, month: 10, day: 1 },
  // 2027
  { id: 'newYear', name: '元旦', year: 2027, month: 1, day: 1 },
  { id: 'springFestival', name: '春节', year: 2027, month: 2, day: 6 },
  { id: 'qingming', name: '清明', year: 2027, month: 4, day: 5 },
  { id: 'laborDay', name: '劳动节', year: 2027, month: 5, day: 1 },
  { id: 'dragonBoat', name: '端午', year: 2027, month: 6, day: 9 },
  { id: 'midAutumn', name: '中秋', year: 2027, month: 9, day: 15 },
  { id: 'nationalDay', name: '国庆', year: 2027, month: 10, day: 1 },
  // 2028
  { id: 'newYear', name: '元旦', year: 2028, month: 1, day: 1 },
  { id: 'springFestival', name: '春节', year: 2028, month: 1, day: 26 },
  { id: 'qingming', name: '清明', year: 2028, month: 4, day: 4 },
  { id: 'laborDay', name: '劳动节', year: 2028, month: 5, day: 1 },
  { id: 'dragonBoat', name: '端午', year: 2028, month: 5, day: 28 },
  { id: 'nationalDay', name: '国庆', year: 2028, month: 10, day: 1 },
  { id: 'midAutumn', name: '中秋', year: 2028, month: 10, day: 3 },
  // 2029
  { id: 'newYear', name: '元旦', year: 2029, month: 1, day: 1 },
  { id: 'springFestival', name: '春节', year: 2029, month: 2, day: 13 },
  { id: 'qingming', name: '清明', year: 2029, month: 4, day: 4 },
  { id: 'laborDay', name: '劳动节', year: 2029, month: 5, day: 1 },
];

// Accurate 24 Solar Terms lookup (month, approx start day, name)
const SOLAR_TERMS: Array<[number, number, string]> = [
  [1, 5, '小寒'], [1, 20, '大寒'],
  [2, 4, '立春'], [2, 19, '雨水'],
  [3, 5, '惊蛰'], [3, 20, '春分'],
  [4, 4, '清明'], [4, 20, '谷雨'],
  [5, 5, '立夏'], [5, 21, '小满'],
  [6, 5, '芒种'], [6, 21, '夏至'],
  [7, 7, '小暑'], [7, 22, '大暑'],
  [8, 7, '立秋'], [8, 23, '处暑'],
  [9, 7, '白露'], [9, 23, '秋分'],
  [10, 8, '寒露'], [10, 23, '霜降'],
  [11, 7, '立冬'], [11, 22, '小雪'],
  [12, 7, '大雪'], [12, 21, '冬至'],
];

export function getSolarTerm(date: Date): string {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  let current = '冬至';
  for (const [tm, td, name] of SOLAR_TERMS) {
    if (m > tm || (m === tm && d >= td)) {
      current = name;
    }
  }
  return current;
}

function parseHM(hm: string, fallbackH: number, fallbackM: number): [number, number] {
  const parts = hm.split(':').map((n) => parseInt(n, 10));
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return [parts[0], parts[1]];
  }
  return [fallbackH, fallbackM];
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatHMS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

function computeDaysToPayday(today: Date, payDay: number): number {
  const y = today.getFullYear();
  const m = today.getMonth();
  const lastDayThisMonth = new Date(y, m + 1, 0).getDate();
  const targetDayThisMonth = Math.min(payDay, lastDayThisMonth);
  let target = new Date(y, m, targetDayThisMonth);
  if (target.getTime() < today.getTime()) {
    const lastDayNextMonth = new Date(y, m + 2, 0).getDate();
    target = new Date(y, m + 1, Math.min(payDay, lastDayNextMonth));
  }
  return Math.max(0, Math.round((target.getTime() - today.getTime()) / 86400000));
}

export function computeMoyuSnapshot(now: Date = new Date(), prefs: MoyuPrefs = DEFAULT_MOYU_PREFS): MoyuSnapshot {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const todayMidnight = new Date(y, m, d);

  const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
  const dayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // 0=Mon..6=Sun
  const weekdayNamesCN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  // 1. Workday live countdown & day progress
  const [sh, sm] = parseHM(prefs.workStart, 9, 30);
  const [eh, em] = parseHM(prefs.workEnd, 18, 30);
  const startSec = sh * 3600 + sm * 60;
  const endSec = Math.max(startSec + 3600, eh * 3600 + em * 60);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  let workStatus: WorkStatusSnapshot;
  if (isWeekend) {
    workStatus = {
      state: 'weekend',
      label: '双休充电中',
      countdownText: 'OFFLINE',
      dayProgress: 100,
      hint: '周末模式全开，彻底远离工作群，好好享受生活。',
    };
  } else if (nowSec < startSec) {
    workStatus = {
      state: 'before',
      label: '距开工还有',
      countdownText: formatHMS(startSec - nowSec),
      dayProgress: 0,
      hint: '早安！吃份热乎早餐，以从容的节奏开启今天。',
    };
  } else if (nowSec >= endSec) {
    workStatus = {
      state: 'after',
      label: '已下班 · 自由时光',
      countdownText: 'DONE',
      dayProgress: 100,
      hint: '今日工时已清零，记得合上电脑，享受下班后的夜晚。',
    };
  } else {
    const pct = Math.min(100, Math.max(0, ((nowSec - startSec) / (endSec - startSec)) * 100));
    const isLunch = nowSec >= 12 * 3600 && nowSec < 13.5 * 3600;
    workStatus = {
      state: isLunch ? 'lunch' : 'working',
      label: isLunch ? '午休能量补给 · 距下班' : '距下班还有',
      countdownText: formatHMS(endSec - nowSec),
      dayProgress: Math.round(pct * 10) / 10,
      hint: isLunch ? '干饭与午休时间，放下屏幕小憩 20 分钟效率翻倍。' : '保持节奏，适度喝水伸展，离下班又近了一秒。',
    };
  }

  // 2. Week work progress (Mon start -> Fri end)
  let weekProgress: number;
  if (isWeekend) {
    weekProgress = 100;
  } else {
    const dayFrac = workStatus.dayProgress / 100;
    weekProgress = Math.min(100, Math.round(((dayOffset + dayFrac) / 5) * 1000) / 10);
  }

  // 3. Month natural progress
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const monthElapsed = (d - 1) + nowSec / 86400;
  const monthProgress = Math.min(100, Math.round((monthElapsed / daysInMonth) * 1000) / 10);

  // 4. Year progress
  const startOfYear = new Date(y, 0, 1).getTime();
  const startOfNextYear = new Date(y + 1, 0, 1).getTime();
  const yearProgress = Math.min(
    100,
    Math.round(((now.getTime() - startOfYear) / (startOfNextYear - startOfYear)) * 1000) / 10
  );

  // 5. Days to weekend (Sat)
  const daysToWeekend = isWeekend ? 0 : 6 - dayOfWeek;

  // 6. Days to payday
  const daysToPayday = computeDaysToPayday(todayMidnight, prefs.payDay);

  // 7. Nearest 4 upcoming Chinese holidays
  const tones: Array<'green' | 'amber' | 'magenta' | 'crimson'> = ['amber', 'magenta', 'crimson', 'green'];
  const upcoming: HolidayCountdown[] = [];
  const seenIds = new Set<string>();

  for (const h of FIXED_AND_LUNAR_HOLIDAYS) {
    const target = new Date(h.year, h.month - 1, h.day);
    const diff = Math.round((target.getTime() - todayMidnight.getTime()) / 86400000);
    if (diff >= 0 && !seenIds.has(h.id)) {
      seenIds.add(h.id);
      upcoming.push({
        id: h.id,
        name: h.name,
        dateStr: `${h.month}.${h.day}`,
        days: diff,
        tone: tones[upcoming.length % tones.length],
      });
    }
  }
  upcoming.sort((a, b) => a.days - b.days);
  const topHolidays = upcoming.slice(0, 4).map((item, idx) => ({
    ...item,
    tone: tones[idx % tones.length],
  }));

  const dayOfYear = Math.floor((now.getTime() - startOfYear) / 86400000) + 1;
  const weekOfYear = Math.min(52, Math.max(1, Math.ceil(dayOfYear / 7)));

  return {
    now,
    gregorian: `${y}年${m + 1}月${d}日`,
    weekdayCN: weekdayNamesCN[dayOfWeek],
    solarTerm: getSolarTerm(now),
    dayOffset,
    workStatus,
    weekProgress,
    monthProgress,
    yearProgress,
    daysToWeekend,
    daysToPayday,
    holidays: topHolidays,
    weekOfYear,
    almanac: computeDailyAlmanac(y, m, d),
  };
}
