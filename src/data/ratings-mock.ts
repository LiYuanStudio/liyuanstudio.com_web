/**
 * Mock OHLCV candlestick & credit rating dataset for the AI Subscription Market (V1.0).
 * Provides three authentic K-line intervals: Hourly (1H), Daily (1D), and Weekly (1W),
 * anchored to the Nov 2026 V1.0 baseline snapshot.
 * AI 订阅信用大盘多周期 K 线 Mock 数据：提供小时K / 日K / 周K 三套独立 OHLCV 与样本量序列。
 */

export type KlineInterval = '1H' | '1D' | '1W';
export type ColorSchemeMode = 'cn' | 'global';

export interface OhlcvBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Survey responses / weighted census volume in that period */
  volume: number;
  event?: string;
}

export interface SubscriptionAsset {
  id: string;
  ticker: string;
  name: string;
  shortName: string;
  pricingShort: string;
  rating: string;
  previousRating: string;
  tierGroup: 'investment' | 'speculative' | 'risk-free';
  tierLabel: string;
  score: number;
  isBenchmark?: boolean;
  dimensions: {
    valuationPe: number;
    contractCredit: number;
    dividendFloor: number;
    retentionFlow: number;
  };
  sentiment: {
    bullishPct: number;
    neutralPct: number;
    bearishPct: number;
    netIndex: number;
    outlookLabel: string;
    verifiedNetIndex: number;
    churnedNetIndex: number;
    observerNetIndex: number;
  };
  capitalFlow: {
    netInflowCount: number;
    retention90dPct: number;
    throttleComplaintPct: number;
    throttleDeltaPp: number;
  };
  creditWatch?: {
    severity: 'watch' | 'downgrade';
    headline: string;
    triggeredAt: string;
  };
  candlesByInterval: Record<KlineInterval, OhlcvBar[]>;
}

export interface MarketComposite {
  id: 'composite';
  ticker: string;
  name: string;
  shortName: string;
  score: number;
  investmentShare: string;
  candlesByInterval: Record<KlineInterval, OhlcvBar[]>;
}

export const INVESTMENT_GRADE_THRESHOLD = 65;

export const KLINE_INTERVAL_OPTIONS: ReadonlyArray<{ key: KlineInterval; label: string }> = [
  { key: '1H', label: '小时K' },
  { key: '1D', label: '日K' },
  { key: '1W', label: '周K' },
];

export const MOCK_SURVEY_META = {
  validSamples: 1284,
  filteredSpam: 147,
};

const END_MS = Date.UTC(2026, 10, 30, 22, 0, 0); // 2026-11-30 22:00 UTC

// 72 hourly timestamps (last 3 days)
export const DATES_1H: string[] = Array.from({ length: 72 }, (_, i) => {
  const d = new Date(END_MS - (71 - i) * 3600 * 1000);
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  return `${m}-${day} ${hh}:00`;
});

// 72 daily timestamps (~2.5 months: mid-Sep to Nov 30)
export const DATES_1D: string[] = Array.from({ length: 72 }, (_, i) => {
  const d = new Date(END_MS - (71 - i) * 24 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
});

// 48 weekly timestamps (full year 2026-01 to 2026-11-30)
export const DATES_1W: string[] = Array.from({ length: 48 }, (_, i) => {
  const d = new Date(END_MS - (47 - i) * 7 * 24 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
});

function seeded(seed: number, i: number): number {
  const x = Math.sin(seed * 91.7 + i * 17.31) * 43758.5453;
  return x - Math.floor(x);
}

function buildCandles(
  dates: readonly string[],
  seed: number,
  anchors: ReadonlyArray<readonly [number, number]>,
  volatility: number,
  baseVol: number,
  events: Readonly<Record<number, string>> = {},
): OhlcvBar[] {
  const count = dates.length;
  const targets: number[] = new Array(count).fill(0);
  for (let i = 0; i < count; i += 1) {
    let seg = 0;
    while (seg < anchors.length - 2 && i > anchors[seg + 1][0]) seg += 1;
    const [x0, y0] = anchors[seg];
    const [x1, y1] = anchors[seg + 1];
    const t = x1 === x0 ? 1 : (i - x0) / (x1 - x0);
    targets[i] = y0 + (y1 - y0) * Math.max(0, Math.min(1, t));
  }

  const bars: OhlcvBar[] = [];
  let prevClose = targets[0];

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const r1 = seeded(seed, i * 3 + 1) - 0.5;
    const r2 = seeded(seed, i * 3 + 2);
    const r3 = seeded(seed, i * 3 + 3);
    const hasEvent = Boolean(events[i]);

    const open = Number((prevClose + r1 * volatility * 0.45).toFixed(2));
    const close = isLast
      ? Number(targets[i].toFixed(2))
      : Number((targets[i] + r1 * volatility * 1.15).toFixed(2));

    const bodyHigh = Math.max(open, close);
    const bodyLow = Math.min(open, close);
    const wickScale = hasEvent ? volatility * 1.7 : volatility * 0.95;
    const high = Number(Math.min(100, bodyHigh + r2 * wickScale).toFixed(2));
    const low = Number(Math.max(12, bodyLow - r3 * wickScale).toFixed(2));

    const moveBoost = 1 + Math.abs(close - open) / Math.max(0.3, volatility);
    const eventBoost = hasEvent ? 2.15 : 1;
    const volume = Math.round(baseVol * (0.52 + r2 * 0.96) * moveBoost * eventBoost);

    bars.push({
      date: dates[i],
      open,
      high,
      low,
      close,
      volume,
      event: events[i],
    });
    prevClose = close;
  }

  return bars;
}

function buildMultiIntervalSeries(cfg: {
  seed: number;
  hourlyAnchors: ReadonlyArray<readonly [number, number]>;
  dailyAnchors: ReadonlyArray<readonly [number, number]>;
  weeklyAnchors: ReadonlyArray<readonly [number, number]>;
  volH: number;
  volD: number;
  volW: number;
  baseVolD: number;
  hourlyEvents?: Readonly<Record<number, string>>;
  dailyEvents?: Readonly<Record<number, string>>;
  weeklyEvents?: Readonly<Record<number, string>>;
}): Record<KlineInterval, OhlcvBar[]> {
  return {
    '1H': buildCandles(DATES_1H, cfg.seed + 100, cfg.hourlyAnchors, cfg.volH, Math.round(cfg.baseVolD * 0.14), cfg.hourlyEvents),
    '1D': buildCandles(DATES_1D, cfg.seed, cfg.dailyAnchors, cfg.volD, cfg.baseVolD, cfg.dailyEvents),
    '1W': buildCandles(DATES_1W, cfg.seed + 200, cfg.weeklyAnchors, cfg.volW, Math.round(cfg.baseVolD * 4.8), cfg.weeklyEvents),
  };
}

export const SUBSCRIPTION_ASSETS: SubscriptionAsset[] = [
  {
    id: 'google-ai',
    ticker: 'GOOG-AI',
    name: 'Google AI Ultra / Pro',
    shortName: 'Google AI',
    pricingShort: '$19.99 – $199.99',
    rating: 'AA+',
    previousRating: 'AA-',
    tierGroup: 'investment',
    tierLabel: '核心投资级',
    score: 89.4,
    dimensions: { valuationPe: 91, contractCredit: 87, dividendFloor: 96, retentionFlow: 84 },
    sentiment: {
      bullishPct: 58, neutralPct: 26, bearishPct: 16, netIndex: 42, outlookLabel: '看涨',
      verifiedNetIndex: 46, churnedNetIndex: -14, observerNetIndex: 29,
    },
    capitalFlow: { netInflowCount: 248, retention90dPct: 91.2, throttleComplaintPct: 7.4, throttleDeltaPp: -2.1 },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 11,
      hourlyAnchors: [[0, 88.6], [18, 89.1], [38, 88.9], [56, 89.6], [71, 89.4]],
      dailyAnchors: [[0, 86.4], [18, 87.2], [36, 88.5], [52, 87.9], [64, 89.1], [71, 89.4]],
      weeklyAnchors: [[0, 78.2], [14, 80.5], [19, 86.2], [30, 86.8], [39, 88.4], [47, 89.4]],
      volH: 0.35,
      volD: 1.15,
      volW: 1.65,
      baseVolD: 195,
      dailyEvents: { 36: '开发套件与云盘股息扩容' },
      weeklyEvents: { 19: '05/18 Ultra 降价至 $200' },
    }),
  },
  {
    id: 'claude',
    ticker: 'CLDE-AI',
    name: 'Claude Max / Ultra / Pro',
    shortName: 'Claude',
    pricingShort: '$20 – $200',
    rating: 'A+',
    previousRating: 'A',
    tierGroup: 'investment',
    tierLabel: '中坚投资级',
    score: 81.8,
    dimensions: { valuationPe: 84, contractCredit: 78, dividendFloor: 68, retentionFlow: 94 },
    sentiment: {
      bullishPct: 47, neutralPct: 24, bearishPct: 29, netIndex: 18, outlookLabel: '偏多震荡',
      verifiedNetIndex: 25, churnedNetIndex: -32, observerNetIndex: 11,
    },
    capitalFlow: { netInflowCount: 162, retention90dPct: 89.6, throttleComplaintPct: 24.8, throttleDeltaPp: -4.2 },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 23,
      hourlyAnchors: [[0, 81.2], [22, 82.1], [44, 81.4], [60, 82.0], [71, 81.8]],
      dailyAnchors: [[0, 79.4], [12, 83.2], [28, 81.6], [46, 80.5], [60, 82.1], [71, 81.8]],
      weeklyAnchors: [[0, 78.4], [15, 76.2], [27, 79.1], [35, 83.4], [42, 81.0], [47, 81.8]],
      volH: 0.45,
      volD: 1.45,
      volW: 1.85,
      baseVolD: 230,
      hourlyEvents: { 44: '晚高峰 Pro 限流波动' },
      dailyEvents: { 12: 'Ultra 取消 5h 限流' },
      weeklyEvents: { 15: '5h 限流投诉抬头', 35: 'Ultra 取消 5h 限流' },
    }),
  },
  {
    id: 'chatgpt',
    ticker: 'OAI-GPT',
    name: 'ChatGPT Pro / Plus / Go',
    shortName: 'ChatGPT',
    pricingShort: '$8 – $500',
    rating: 'BBB+',
    previousRating: 'A-',
    tierGroup: 'investment',
    tierLabel: '门槛投资级',
    score: 69.2,
    dimensions: { valuationPe: 61, contractCredit: 68, dividendFloor: 77, retentionFlow: 73 },
    sentiment: {
      bullishPct: 24, neutralPct: 36, bearishPct: 40, netIndex: -16, outlookLabel: '中性偏空',
      verifiedNetIndex: -12, churnedNetIndex: -46, observerNetIndex: -24,
    },
    capitalFlow: { netInflowCount: -64, retention90dPct: 76.4, throttleComplaintPct: 18.5, throttleDeltaPp: 6.4 },
    creditWatch: {
      severity: 'watch',
      headline: 'Pro 档拉升至 $500 · Go 档含广告提示，列入高估值观察',
      triggeredAt: '2026-10-22',
    },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 37,
      hourlyAnchors: [[0, 69.8], [24, 69.5], [48, 68.9], [71, 69.2]],
      dailyAnchors: [[0, 72.4], [20, 71.8], [34, 68.6], [52, 70.1], [71, 69.2]],
      weeklyAnchors: [[0, 76.8], [16, 74.9], [30, 72.5], [41, 68.8], [47, 69.2]],
      volH: 0.38,
      volD: 1.25,
      volW: 1.55,
      baseVolD: 260,
      dailyEvents: { 34: 'Pro $500 与 Go 广告条款' },
      weeklyEvents: { 41: 'Pro $500 上线承压' },
    }),
  },
  {
    id: 'kimi-code',
    ticker: 'KIMI-CD',
    name: 'Kimi Code',
    shortName: 'Kimi Code',
    pricingShort: '¥99–¥1,399 / $19–$199',
    rating: 'BB+',
    previousRating: 'BB-',
    tierGroup: 'speculative',
    tierLabel: '投机级顶端',
    score: 62.5,
    dimensions: { valuationPe: 79, contractCredit: 48, dividendFloor: 58, retentionFlow: 62 },
    sentiment: {
      bullishPct: 52, neutralPct: 27, bearishPct: 21, netIndex: 31, outlookLabel: '看涨',
      verifiedNetIndex: 34, churnedNetIndex: -18, observerNetIndex: 38,
    },
    capitalFlow: { netInflowCount: 136, retention90dPct: 71.8, throttleComplaintPct: 21.4, throttleDeltaPp: 1.8 },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 53,
      hourlyAnchors: [[0, 61.6], [26, 62.2], [50, 62.8], [71, 62.5]],
      dailyAnchors: [[0, 58.8], [18, 60.4], [38, 61.9], [56, 63.4], [71, 62.5]],
      weeklyAnchors: [[0, 53.2], [14, 56.1], [28, 58.2], [32, 61.6], [42, 62.9], [47, 62.5]],
      volH: 0.48,
      volD: 1.4,
      volW: 1.75,
      baseVolD: 165,
      dailyEvents: { 56: '冲刺 65 分投资级门槛' },
      weeklyEvents: { 32: '开放 API Key 共享额度' },
    }),
  },
  {
    id: 'zhipu-glm',
    ticker: 'ZHIP-GL',
    name: '智谱 GLM Coding Plan',
    shortName: '智谱 GLM',
    pricingShort: '$18–$168 / ¥118–¥1,078',
    rating: 'B',
    previousRating: 'BB-',
    tierGroup: 'speculative',
    tierLabel: '标准垃圾级',
    score: 46.8,
    dimensions: { valuationPe: 56, contractCredit: 26, dividendFloor: 48, retentionFlow: 55 },
    sentiment: {
      bullishPct: 14, neutralPct: 28, bearishPct: 58, netIndex: -44, outlookLabel: '看跌',
      verifiedNetIndex: -41, churnedNetIndex: -74, observerNetIndex: -52,
    },
    capitalFlow: { netInflowCount: -184, retention90dPct: 48.2, throttleComplaintPct: 42.6, throttleDeltaPp: 19.3 },
    creditWatch: {
      severity: 'downgrade',
      headline: '触发一票降级 · 强制下调两档 (BB- → B)：切换积分制且国内新价跳涨',
      triggeredAt: '2026-07-29',
    },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 71,
      hourlyAnchors: [[0, 47.4], [30, 47.0], [54, 46.5], [71, 46.8]],
      dailyAnchors: [[0, 49.6], [22, 48.4], [44, 47.5], [60, 46.6], [71, 46.8]],
      weeklyAnchors: [[0, 59.6], [18, 58.2], [28, 57.5], [30, 48.6], [38, 48.1], [47, 46.8]],
      volH: 0.42,
      volD: 1.25,
      volW: 1.8,
      baseVolD: 180,
      weeklyEvents: { 30: '07/27 切换积分制 · 强降两档' },
    }),
  },
  {
    id: 'minimax-m',
    ticker: 'MNMX-MP',
    name: 'MiniMax M Plan',
    shortName: 'MiniMax M',
    pricingShort: '$22 / $55 / $132',
    rating: 'CCC+',
    previousRating: 'B-',
    tierGroup: 'speculative',
    tierLabel: '深度垃圾级',
    score: 36.4,
    dimensions: { valuationPe: 31, contractCredit: 34, dividendFloor: 42, retentionFlow: 41 },
    sentiment: {
      bullishPct: 11, neutralPct: 26, bearishPct: 63, netIndex: -52, outlookLabel: '看跌',
      verifiedNetIndex: -48, churnedNetIndex: -78, observerNetIndex: -59,
    },
    capitalFlow: { netInflowCount: -142, retention90dPct: 39.5, throttleComplaintPct: 33.2, throttleDeltaPp: 11.4 },
    creditWatch: {
      severity: 'downgrade',
      headline: '文本包月严重倒挂 + 移除 Music 权益（仅重度 H3 视频具套利价值）',
      triggeredAt: '2026-08-24',
    },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 89,
      hourlyAnchors: [[0, 36.9], [32, 36.6], [56, 36.2], [71, 36.4]],
      dailyAnchors: [[0, 39.2], [20, 38.1], [44, 37.2], [71, 36.4]],
      weeklyAnchors: [[0, 48.2], [16, 44.6], [30, 41.2], [33, 38.2], [47, 36.4]],
      volH: 0.35,
      volD: 1.1,
      volW: 1.5,
      baseVolD: 140,
      weeklyEvents: { 33: '08/24 移除 Music 权益' },
    }),
  },
  {
    id: 'deepseek-api',
    ticker: 'DS-RF0',
    name: 'DeepSeek API (纯按量)',
    shortName: 'DeepSeek API',
    pricingShort: '无包月 · 错峰半价',
    rating: 'RF-0',
    previousRating: 'RF-0',
    tierGroup: 'risk-free',
    tierLabel: '无风险锚',
    score: 100,
    isBenchmark: true,
    dimensions: { valuationPe: 100, contractCredit: 96, dividendFloor: 50, retentionFlow: 92 },
    sentiment: {
      bullishPct: 72, neutralPct: 21, bearishPct: 7, netIndex: 65, outlookLabel: '做空高溢价',
      verifiedNetIndex: 68, churnedNetIndex: 42, observerNetIndex: 61,
    },
    capitalFlow: { netInflowCount: 318, retention90dPct: 94.8, throttleComplaintPct: 4.2, throttleDeltaPp: -1.6 },
    candlesByInterval: buildMultiIntervalSeries({
      seed: 103,
      hourlyAnchors: [[0, 99.6], [36, 99.8], [71, 100.0]],
      dailyAnchors: [[0, 97.6], [35, 98.9], [71, 100.0]],
      weeklyAnchors: [[0, 92.0], [18, 95.4], [30, 98.2], [47, 100.0]],
      volH: 0.18,
      volD: 0.45,
      volW: 0.75,
      baseVolD: 210,
      weeklyEvents: { 30: 'V4 错峰半价压低基准' },
    }),
  },
];

function aggregateComposite(assets: readonly SubscriptionAsset[], interval: KlineInterval): OhlcvBar[] {
  const rated = assets.filter((a) => !a.isBenchmark);
  const weights = [0.24, 0.22, 0.22, 0.14, 0.10, 0.08];
  const baseDates = interval === '1H' ? DATES_1H : interval === '1D' ? DATES_1D : DATES_1W;

  const weeklyEvents: Record<number, string> = {
    19: 'Google Ultra 降价拉升大盘',
    30: '智谱改积分制拖累大盘急挫',
    35: 'Claude Ultra 取消 5h 限流反弹',
    41: 'ChatGPT Pro $500 承压分化',
  };
  const dailyEvents: Record<number, string> = {
    12: 'Claude Ultra 取消限流',
    34: 'ChatGPT Pro $500 承压',
  };

  return baseDates.map((date, i) => {
    let open = 0;
    let high = 0;
    let low = 0;
    let close = 0;
    let volume = 0;
    let wSum = 0;

    rated.forEach((asset, idx) => {
      const bar = asset.candlesByInterval[interval][i];
      if (!bar) return;
      const w = weights[idx] ?? 0.1;
      open += bar.open * w;
      high += bar.high * w;
      low += bar.low * w;
      close += bar.close * w;
      volume += bar.volume;
      wSum += w;
    });

    const scale = wSum || 1;
    const o = Number((open / scale).toFixed(2));
    const c = Number((close / scale).toFixed(2));
    const bodyMax = Math.max(o, c);
    const bodyMin = Math.min(o, c);
    const rawH = high / scale;
    const rawL = low / scale;
    const h = Number((bodyMax + Math.max(0, rawH - bodyMax) * 0.42).toFixed(2));
    const l = Number((bodyMin - Math.max(0, bodyMin - rawL) * 0.42).toFixed(2));
    const event = interval === '1W' ? weeklyEvents[i] : interval === '1D' ? dailyEvents[i] : undefined;

    return { date, open: o, high: h, low: l, close: c, volume, event };
  });
}

export function buildCompositeMarket(assets: readonly SubscriptionAsset[]): MarketComposite {
  const candlesByInterval: Record<KlineInterval, OhlcvBar[]> = {
    '1H': aggregateComposite(assets, '1H'),
    '1D': aggregateComposite(assets, '1D'),
    '1W': aggregateComposite(assets, '1W'),
  };
  const rated = assets.filter((a) => !a.isBenchmark);
  const invCount = rated.filter((a) => a.score >= INVESTMENT_GRADE_THRESHOLD).length;
  const latest = candlesByInterval['1D'][candlesByInterval['1D'].length - 1];
  return {
    id: 'composite',
    ticker: 'AI-CRI',
    name: 'AI 订阅信用大盘',
    shortName: '综合大盘',
    score: latest ? latest.close : 71.0,
    investmentShare: `${invCount}/${rated.length} 投资级`,
    candlesByInterval,
  };
}

export const INITIAL_COMPOSITE: MarketComposite = buildCompositeMarket(SUBSCRIPTION_ASSETS);

export function computeCandlesDelta(candles: readonly OhlcvBar[]) {
  const first = candles[0];
  const last = candles[candles.length - 1];
  if (!first || !last) return { latest: 0, delta: 0, deltaPct: 0 };
  const delta = Number((last.close - first.open).toFixed(2));
  const deltaPct = Math.abs(first.open) < 0.001
    ? 0
    : Number(((delta / first.open) * 100).toFixed(2));
  return { latest: last.close, delta, deltaPct };
}

export function computeMovingAverage(candles: readonly OhlcvBar[], period: number): Array<number | null> {
  let sum = 0;
  return candles.map((bar, idx) => {
    sum += bar.close;
    if (idx >= period) sum -= candles[idx - period].close;
    if (idx < period - 1) return null;
    return Number((sum / period).toFixed(2));
  });
}
