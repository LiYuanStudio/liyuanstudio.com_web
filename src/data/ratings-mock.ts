/**
 * Mock market dataset for the AI Subscription Credit Rating & User Census Terminal (V1.0).
 * Anchored to the Nov 2026 baseline snapshot with synthetic historical series for interactive UI preview.
 * AI 订阅信用评级与用户普查前端 Mock 数据集：锚定 2026 年 11 月 V1.0 基线快照并构造历史走势。
 */

export type TimeframeKey = '1M' | '3M' | '6M' | 'YTD';
export type ChartMetricKey = 'score' | 'netBullBear' | 'apiRatio';
export type SectorBoardKey = 'composite' | 'coding' | 'office' | 'multimodal';
export type TierFilterKey = 'all' | 'investment' | 'speculative' | 'risk-free';
export type ColorSchemeMode = 'global' | 'cn';

export interface HistoryPoint {
  date: string;
  score: number;
  netBullBear: number;
  apiRatio: number;
  event?: string;
}

export interface SubscriptionTierOption {
  id: string;
  label: string;
  monthlyUsd: number;
  /** Equivalent frontier API spend unlocked at 100% monthly utilization (USD). */
  fullUtilApiValueUsd: number;
  /** Hard bundled perks monthly fair value such as cloud storage or workspace suite (USD). */
  bundledDividendUsd: number;
  /** Typical DeepSeek pure pay-as-you-go API cost for equivalent workload (USD). */
  deepseekEquivUsd: number;
  throttleRiskLabel: string;
}

export interface CreditWatchNotice {
  severity: 'watch' | 'downgrade';
  headline: string;
  detail: string;
  triggeredAt: string;
}

export interface SubscriptionAsset {
  id: string;
  ticker: string;
  name: string;
  shortName: string;
  vendor: string;
  pricingSummary: string;
  rating: string;
  previousRating: string;
  tierGroup: 'investment' | 'speculative' | 'risk-free';
  tierLabel: string;
  positionAdvice: string;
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
    /** Weight 1.0 verified holders net bull-bear */
    verifiedNetIndex: number;
    /** Weight 0.8 churned within 90d net bull-bear */
    churnedNetIndex: number;
    /** Weight 0.0 non-paying observer thermometer (excluded from official score) */
    observerNetIndex: number;
  };
  stressTest: {
    keepRenewing: number;
    downgradeTier: number;
    switchSubscription: number;
    moveToPureApi: number;
  };
  capitalFlow: {
    netInflowCount: number;
    retention90dPct: number;
    throttleComplaintPct: number;
    throttleDeltaPp: number;
  };
  sectorScores: Record<SectorBoardKey, number>;
  sectorRatings: Record<SectorBoardKey, string>;
  creditWatch?: CreditWatchNotice;
  bullThesis: string;
  bearRisk: string;
  tiers: SubscriptionTierOption[];
  series: HistoryPoint[];
}

export interface MarketIndexSummary {
  id: SectorBoardKey;
  ticker: string;
  name: string;
  shortLabel: string;
  value: number;
  deltaPts: number;
  deltaPct: number;
  investmentShare: string;
  description: string;
  series: HistoryPoint[];
}

export interface RatingChangeLogItem {
  id: string;
  date: string;
  ticker: string;
  name: string;
  action: 'upgrade' | 'downgrade' | 'watch' | 'benchmark';
  fromGrade: string;
  toGrade: string;
  summary: string;
}

export interface ChurnReasonMetric {
  label: string;
  sharePct: number;
  topImpacted: string;
}

export const DATES_YTD = [
  '2026-01-12', '2026-01-26', '2026-02-09', '2026-02-23',
  '2026-03-09', '2026-03-23', '2026-04-06', '2026-04-20',
  '2026-05-04', '2026-05-18', '2026-06-01', '2026-06-15',
  '2026-06-29', '2026-07-13', '2026-07-27', '2026-08-10',
  '2026-08-24', '2026-09-07', '2026-09-21', '2026-10-05',
  '2026-10-19', '2026-11-02', '2026-11-16', '2026-11-30',
] as const;

function buildSeries(
  scores: readonly number[],
  bullBears: readonly number[],
  apiRatios: readonly number[],
  events: Readonly<Record<number, string>> = {},
): HistoryPoint[] {
  return DATES_YTD.map((date, idx) => ({
    date,
    score: scores[idx],
    netBullBear: bullBears[idx],
    apiRatio: apiRatios[idx],
    event: events[idx],
  }));
}

export const INVESTMENT_GRADE_THRESHOLD = 65;

export const DIMENSION_META = [
  { key: 'valuationPe', label: '算力折现率与估值 (PE)', weight: 30, desc: '等效 API 折现比与单位美元智能产出' },
  { key: 'contractCredit', label: '契约信用与配额治理', weight: 25, desc: '限流透明度、未公告涨价与降智投诉率' },
  { key: 'dividendFloor', label: '下限托底权益 (股息率)', weight: 20, desc: '云存储、开发套件与跨终端生态折现' },
  { key: 'retentionFlow', label: '普查留存与净资金流', weight: 25, desc: '90 天锁仓留存率、净流入与涨价抗压' },
] as const;

export const MOCK_SURVEY_META = {
  edition: '2026 Q4 种子内测快照 (Mock)',
  asOfDate: '2026-11-30',
  validSamples: 1284,
  filteredSpam: 147,
  holderRatioPct: 68,
  churnedRatioPct: 19,
  observerRatioPct: 13,
  deepseekTokenCostYoY: -62,
  investmentGradeCount: 3,
  ratedSubscriptionCount: 6,
};

export const SUBSCRIPTION_ASSETS: SubscriptionAsset[] = [
  {
    id: 'google-ai',
    ticker: 'GOOG-AI',
    name: 'Google AI Ultra / Pro',
    shortName: 'Google AI',
    vendor: 'Google',
    pricingSummary: 'Pro $19.99 · Ultra 5x $99.99 · Ultra 20x $199.99',
    rating: 'AA+',
    previousRating: 'AA-',
    tierGroup: 'investment',
    tierLabel: '核心投资级',
    positionAdvice: '核心底仓，适合年付或长期定投',
    score: 89.4,
    dimensions: {
      valuationPe: 91,
      contractCredit: 87,
      dividendFloor: 96,
      retentionFlow: 84,
    },
    sentiment: {
      bullishPct: 58,
      neutralPct: 26,
      bearishPct: 16,
      netIndex: 42,
      outlookLabel: '看涨',
      verifiedNetIndex: 46,
      churnedNetIndex: -14,
      observerNetIndex: 29,
    },
    stressTest: {
      keepRenewing: 64,
      downgradeTier: 21,
      switchSubscription: 9,
      moveToPureApi: 6,
    },
    capitalFlow: {
      netInflowCount: 248,
      retention90dPct: 91.2,
      throttleComplaintPct: 7.4,
      throttleDeltaPp: -2.1,
    },
    sectorScores: {
      composite: 89.4,
      coding: 87.2,
      office: 92.6,
      multimodal: 93.4,
    },
    sectorRatings: {
      composite: 'AA+',
      coding: 'AA',
      office: 'AAA',
      multimodal: 'AAA',
    },
    bullThesis: '旗舰模型基准持续领跑，2026 年 5 月 Ultra 顶配下调至 $200，叠加 30TB 云盘与 Antigravity 等硬资产股息，安全边际居全市场首位。',
    bearRisk: '重度多 Agent 并发场景下仍有地区性配额排队，且超大容量云盘权益对轻度用户存在冗余。',
    tiers: [
      { id: 'goog-pro', label: 'Google AI Pro ($19.99/月)', monthlyUsd: 19.99, fullUtilApiValueUsd: 62, bundledDividendUsd: 9.99, deepseekEquivUsd: 14, throttleRiskLabel: '低' },
      { id: 'goog-u5', label: 'Google AI Ultra 5x ($99.99/月)', monthlyUsd: 99.99, fullUtilApiValueUsd: 260, bundledDividendUsd: 32, deepseekEquivUsd: 58, throttleRiskLabel: '极低' },
      { id: 'goog-u20', label: 'Google AI Ultra 20x ($199.99/月)', monthlyUsd: 199.99, fullUtilApiValueUsd: 590, bundledDividendUsd: 48, deepseekEquivUsd: 122, throttleRiskLabel: '极低' },
    ],
    series: buildSeries(
      [79.2, 79.8, 80.4, 80.1, 81.0, 81.5, 81.9, 82.4, 83.0, 85.8, 86.2, 86.5, 86.1, 86.8, 87.2, 87.6, 87.4, 88.0, 88.3, 88.7, 88.5, 89.0, 89.2, 89.4],
      [18, 19, 21, 20, 22, 24, 25, 26, 28, 36, 37, 35, 34, 36, 37, 38, 37, 39, 40, 41, 39, 41, 42, 42],
      [1.82, 1.85, 1.88, 1.86, 1.91, 1.94, 1.96, 1.98, 2.02, 2.48, 2.51, 2.53, 2.50, 2.55, 2.58, 2.61, 2.60, 2.64, 2.66, 2.69, 2.67, 2.71, 2.73, 2.75],
      { 9: '05/18 Ultra 降价至 $200，上调至 AA+', 18: '09/21 多模态与开发套件权益扩容' },
    ),
  },
  {
    id: 'claude',
    ticker: 'CLDE-AI',
    name: 'Claude Max / Ultra / Pro',
    shortName: 'Claude',
    vendor: 'Anthropic',
    pricingSummary: 'Pro $20 · Max $100 (5x) · Ultra $200 (10x)',
    rating: 'A+',
    previousRating: 'A',
    tierGroup: 'investment',
    tierLabel: '中坚投资级',
    positionAdvice: '主力工作流配置，按月或按季持有',
    score: 81.8,
    dimensions: {
      valuationPe: 84,
      contractCredit: 78,
      dividendFloor: 68,
      retentionFlow: 94,
    },
    sentiment: {
      bullishPct: 47,
      neutralPct: 24,
      bearishPct: 29,
      netIndex: 18,
      outlookLabel: '偏多震荡',
      verifiedNetIndex: 25,
      churnedNetIndex: -32,
      observerNetIndex: 11,
    },
    stressTest: {
      keepRenewing: 71,
      downgradeTier: 16,
      switchSubscription: 8,
      moveToPureApi: 5,
    },
    capitalFlow: {
      netInflowCount: 162,
      retention90dPct: 89.6,
      throttleComplaintPct: 24.8,
      throttleDeltaPp: -4.2,
    },
    sectorScores: {
      composite: 81.8,
      coding: 91.5,
      office: 82.0,
      multimodal: 64.2,
    },
    sectorRatings: {
      composite: 'A+',
      coding: 'AAA',
      office: 'A+',
      multimodal: 'BB+',
    },
    bullThesis: '企业级与软件工程刚需护城河极深，Ultra 认证账号取消 5 小时滚动限流后，重度 Agent 编程用户留存与续费意愿均位居第一。',
    bearRisk: '缺少云盘、视频等生态托底权益（股息率偏低），Pro 与 Max 档位在长上下文连续对话时仍较易触发限流墙。',
    tiers: [
      { id: 'clde-pro', label: 'Claude Pro ($20/月)', monthlyUsd: 20, fullUtilApiValueUsd: 54, bundledDividendUsd: 0, deepseekEquivUsd: 13, throttleRiskLabel: '中高' },
      { id: 'clde-max', label: 'Claude Max 5x ($100/月)', monthlyUsd: 100, fullUtilApiValueUsd: 270, bundledDividendUsd: 0, deepseekEquivUsd: 62, throttleRiskLabel: '中' },
      { id: 'clde-ultra', label: 'Claude Ultra 10x ($200/月)', monthlyUsd: 200, fullUtilApiValueUsd: 560, bundledDividendUsd: 0, deepseekEquivUsd: 118, throttleRiskLabel: '低' },
    ],
    series: buildSeries(
      [78.5, 78.2, 79.0, 78.8, 79.4, 79.1, 78.6, 78.0, 77.5, 78.1, 78.8, 79.4, 79.0, 79.3, 79.7, 79.9, 80.2, 81.4, 81.7, 81.5, 81.2, 81.6, 81.7, 81.8],
      [14, 12, 15, 13, 16, 14, 10, 8, 6, 9, 12, 14, 13, 14, 15, 16, 16, 21, 20, 19, 17, 18, 18, 18],
      [2.10, 2.08, 2.12, 2.11, 2.15, 2.13, 2.05, 1.98, 1.95, 2.02, 2.10, 2.18, 2.16, 2.20, 2.24, 2.26, 2.30, 2.48, 2.52, 2.50, 2.46, 2.51, 2.54, 2.55],
      { 7: '04/20 5 小时滚动限流投诉攀升', 17: '09/07 Ultra 认证账号取消 5h 限流' },
    ),
  },
  {
    id: 'chatgpt',
    ticker: 'OAI-GPT',
    name: 'ChatGPT Pro / Plus / Go',
    shortName: 'ChatGPT',
    vendor: 'OpenAI',
    pricingSummary: 'Go $8 · Plus $20 · Pro $100 / $200 / $500',
    rating: 'BBB+',
    previousRating: 'A-',
    tierGroup: 'investment',
    tierLabel: '门槛投资级',
    positionAdvice: '谨慎持有，严格控制档位不盲目追高',
    score: 69.2,
    dimensions: {
      valuationPe: 61,
      contractCredit: 68,
      dividendFloor: 77,
      retentionFlow: 73,
    },
    sentiment: {
      bullishPct: 24,
      neutralPct: 36,
      bearishPct: 40,
      netIndex: -16,
      outlookLabel: '中性偏空',
      verifiedNetIndex: -12,
      churnedNetIndex: -46,
      observerNetIndex: -24,
    },
    stressTest: {
      keepRenewing: 38,
      downgradeTier: 31,
      switchSubscription: 22,
      moveToPureApi: 9,
    },
    capitalFlow: {
      netInflowCount: -64,
      retention90dPct: 76.4,
      throttleComplaintPct: 18.5,
      throttleDeltaPp: 6.4,
    },
    sectorScores: {
      composite: 69.2,
      coding: 70.4,
      office: 75.8,
      multimodal: 76.5,
    },
    sectorRatings: {
      composite: 'BBB+',
      coding: 'BBB+',
      office: 'A-',
      multimodal: 'A-',
    },
    creditWatch: {
      severity: 'watch',
      headline: '高估值分层观察：Pro 顶配拉升至 $500 且 Go 档含广告提示',
      detail: '价格梯度陡峭化导致个人用户算力折现率（PE）滑落至 61 分，若后续 Plus 核心推理配额继续收缩将触发降级复审。',
      triggeredAt: '2026-10-22',
    },
    bullThesis: '通用问答与语音、图像多模态生态底盘依然稳固，企业采购惯性强，Plus 档位仍具基础日用粘性。',
    bearRisk: 'Pro 档位最高拉升至 $500 溢价极其陡峭，低价 Go 档标注可能包含广告，个人开发者与重度用户性价比边际持续走弱。',
    tiers: [
      { id: 'oai-go', label: 'ChatGPT Go ($8/月)', monthlyUsd: 8, fullUtilApiValueUsd: 16, bundledDividendUsd: 0, deepseekEquivUsd: 6, throttleRiskLabel: '高' },
      { id: 'oai-plus', label: 'ChatGPT Plus ($20/月)', monthlyUsd: 20, fullUtilApiValueUsd: 44, bundledDividendUsd: 4, deepseekEquivUsd: 14, throttleRiskLabel: '中' },
      { id: 'oai-pro200', label: 'ChatGPT Pro ($200/月)', monthlyUsd: 200, fullUtilApiValueUsd: 310, bundledDividendUsd: 10, deepseekEquivUsd: 95, throttleRiskLabel: '低' },
      { id: 'oai-pro500', label: 'ChatGPT Pro Ultra ($500/月)', monthlyUsd: 500, fullUtilApiValueUsd: 620, bundledDividendUsd: 15, deepseekEquivUsd: 185, throttleRiskLabel: '极低' },
    ],
    series: buildSeries(
      [76.8, 76.5, 76.1, 75.8, 75.2, 74.9, 74.5, 74.0, 73.8, 73.1, 72.9, 72.5, 72.4, 72.0, 72.2, 71.8, 71.5, 71.2, 70.9, 70.4, 69.6, 69.4, 69.3, 69.2],
      [9, 8, 7, 5, 3, 2, 0, -2, -3, -5, -6, -7, -8, -9, -8, -10, -11, -12, -13, -14, -17, -16, -16, -16],
      [1.76, 1.74, 1.72, 1.70, 1.68, 1.66, 1.63, 1.60, 1.58, 1.54, 1.52, 1.50, 1.48, 1.46, 1.47, 1.44, 1.42, 1.40, 1.38, 1.35, 1.28, 1.27, 1.26, 1.25],
      { 20: '10/19 Pro $500 档与 Go 广告条款引发下调至 BBB+' },
    ),
  },
  {
    id: 'kimi-code',
    ticker: 'KIMI-CD',
    name: 'Kimi Code',
    shortName: 'Kimi Code',
    vendor: 'Moonshot AI',
    pricingSummary: '国内 ¥99–¥1,399 · 海外 $19–$199',
    rating: 'BB+',
    previousRating: 'BB-',
    tierGroup: 'speculative',
    tierLabel: '投机级顶端',
    positionAdvice: '小仓位卫星配置，按月博弈不锁长约',
    score: 62.5,
    dimensions: {
      valuationPe: 79,
      contractCredit: 48,
      dividendFloor: 58,
      retentionFlow: 62,
    },
    sentiment: {
      bullishPct: 52,
      neutralPct: 27,
      bearishPct: 21,
      netIndex: 31,
      outlookLabel: '看涨',
      verifiedNetIndex: 34,
      churnedNetIndex: -18,
      observerNetIndex: 38,
    },
    stressTest: {
      keepRenewing: 41,
      downgradeTier: 22,
      switchSubscription: 24,
      moveToPureApi: 13,
    },
    capitalFlow: {
      netInflowCount: 136,
      retention90dPct: 71.8,
      throttleComplaintPct: 21.4,
      throttleDeltaPp: 1.8,
    },
    sectorScores: {
      composite: 62.5,
      coding: 73.8,
      office: 66.4,
      multimodal: 51.0,
    },
    sectorRatings: {
      composite: 'BB+',
      coding: 'BBB+',
      office: 'BBB-',
      multimodal: 'B+',
    },
    bullThesis: '开源权重模型榜首且原生 1M 上下文，支持 API Key 共享会员额度，在代码仓库级长上下文任务上性价比弹性极强。',
    bearRisk: '月度总额度上限数字未公开披露，契约透明度扣分导致暂未跨越 65 分投资级门槛，且跨月结转规则尚未锁定。',
    tiers: [
      { id: 'kimi-starter', label: 'Kimi Code 入门 ($19 / ¥99)', monthlyUsd: 19, fullUtilApiValueUsd: 52, bundledDividendUsd: 6, deepseekEquivUsd: 12, throttleRiskLabel: '中' },
      { id: 'kimi-pro', label: 'Kimi Code Pro ($69 / ¥499)', monthlyUsd: 69, fullUtilApiValueUsd: 188, bundledDividendUsd: 14, deepseekEquivUsd: 42, throttleRiskLabel: '中' },
      { id: 'kimi-max', label: 'Kimi Code Max ($199 / ¥1,399)', monthlyUsd: 199, fullUtilApiValueUsd: 520, bundledDividendUsd: 24, deepseekEquivUsd: 112, throttleRiskLabel: '低' },
    ],
    series: buildSeries(
      [53.4, 54.0, 54.6, 55.2, 55.8, 56.1, 56.8, 57.2, 57.5, 57.8, 58.1, 58.4, 58.0, 58.6, 58.2, 59.4, 60.1, 60.8, 61.2, 61.5, 61.9, 62.1, 62.3, 62.5],
      [6, 8, 9, 11, 13, 12, 15, 16, 17, 18, 19, 20, 18, 21, 22, 24, 26, 27, 28, 29, 30, 30, 31, 31],
      [1.92, 1.95, 1.98, 2.02, 2.06, 2.08, 2.12, 2.15, 2.18, 2.20, 2.22, 2.25, 2.24, 2.28, 2.31, 2.36, 2.40, 2.44, 2.47, 2.50, 2.52, 2.55, 2.58, 2.61],
      { 15: '08/10 开放 API Key 共享会员额度，逼近投资级门槛' },
    ),
  },
  {
    id: 'zhipu-glm',
    ticker: 'ZHIP-GL',
    name: '智谱 GLM Coding Plan',
    shortName: '智谱 GLM',
    vendor: 'Zhipu AI',
    pricingSummary: '海外 $18–$168 · 国内新价 ¥118–¥1,078',
    rating: 'B',
    previousRating: 'BB-',
    tierGroup: 'speculative',
    tierLabel: '标准垃圾级',
    positionAdvice: '建议减仓或观望，仅在特定促销期短炒',
    score: 46.8,
    dimensions: {
      valuationPe: 56,
      contractCredit: 26,
      dividendFloor: 48,
      retentionFlow: 55,
    },
    sentiment: {
      bullishPct: 14,
      neutralPct: 28,
      bearishPct: 58,
      netIndex: -44,
      outlookLabel: '看跌',
      verifiedNetIndex: -41,
      churnedNetIndex: -74,
      observerNetIndex: -52,
    },
    stressTest: {
      keepRenewing: 17,
      downgradeTier: 19,
      switchSubscription: 38,
      moveToPureApi: 26,
    },
    capitalFlow: {
      netInflowCount: -184,
      retention90dPct: 48.2,
      throttleComplaintPct: 42.6,
      throttleDeltaPp: 19.3,
    },
    sectorScores: {
      composite: 46.8,
      coding: 53.2,
      office: 44.6,
      multimodal: 42.0,
    },
    sectorRatings: {
      composite: 'B',
      coding: 'B+',
      office: 'B-',
      multimodal: 'B-',
    },
    creditWatch: {
      severity: 'downgrade',
      headline: '触发一票降级 · 强制下调两档 (BB- → B)',
      detail: '2026 年 7 月底单方面切换不透明积分制，且国内新订价格较旧价大幅跳涨，限流投诉环比激增 +19.3pp，契约信用分强制扣减 15 分。',
      triggeredAt: '2026-07-29',
    },
    bullThesis: '海外低价入门档 ($18) 在轻量代码补全场景仍有一定绝对价格门槛优势。',
    bearRisk: '2026 年 7 月底切换积分制并大幅跳涨国内新价，存量预期与契约信用严重受损，主动退订净流出居全市场前列。',
    tiers: [
      { id: 'zhip-intl', label: 'GLM Coding 海外入门 ($18/月)', monthlyUsd: 18, fullUtilApiValueUsd: 32, bundledDividendUsd: 0, deepseekEquivUsd: 11, throttleRiskLabel: '高' },
      { id: 'zhip-cn-pro', label: 'GLM Coding 国内进阶 (~$58/月)', monthlyUsd: 58, fullUtilApiValueUsd: 68, bundledDividendUsd: 2, deepseekEquivUsd: 29, throttleRiskLabel: '极高' },
      { id: 'zhip-cn-max', label: 'GLM Coding 旗舰 (~$150/月)', monthlyUsd: 150, fullUtilApiValueUsd: 162, bundledDividendUsd: 4, deepseekEquivUsd: 68, throttleRiskLabel: '极高' },
    ],
    series: buildSeries(
      [59.8, 59.5, 59.2, 58.9, 59.4, 59.0, 58.7, 58.3, 58.1, 57.9, 57.6, 57.8, 57.5, 57.4, 49.2, 48.6, 48.1, 47.9, 47.5, 47.2, 47.0, 46.9, 46.8, 46.8],
      [-4, -5, -6, -7, -5, -6, -8, -9, -10, -11, -12, -11, -12, -13, -38, -40, -41, -42, -43, -43, -44, -44, -44, -44],
      [1.64, 1.63, 1.61, 1.60, 1.62, 1.60, 1.58, 1.55, 1.54, 1.52, 1.50, 1.51, 1.49, 1.48, 1.14, 1.12, 1.10, 1.09, 1.08, 1.07, 1.06, 1.06, 1.05, 1.05],
      { 14: '07/27 切换积分制且国内新价跳涨，强制下调两档至 B' },
    ),
  },
  {
    id: 'minimax-m',
    ticker: 'MNMX-MP',
    name: 'MiniMax M Plan',
    shortName: 'MiniMax M',
    vendor: 'MiniMax',
    pricingSummary: 'Go $22 · Explore $55 · Build $132',
    rating: 'CCC+',
    previousRating: 'B-',
    tierGroup: 'speculative',
    tierLabel: '深度垃圾级',
    positionAdvice: '原则上清仓避雷（仅限重度 H3 视频算力套利）',
    score: 36.4,
    dimensions: {
      valuationPe: 31,
      contractCredit: 34,
      dividendFloor: 42,
      retentionFlow: 41,
    },
    sentiment: {
      bullishPct: 11,
      neutralPct: 26,
      bearishPct: 63,
      netIndex: -52,
      outlookLabel: '看跌',
      verifiedNetIndex: -48,
      churnedNetIndex: -78,
      observerNetIndex: -59,
    },
    stressTest: {
      keepRenewing: 12,
      downgradeTier: 14,
      switchSubscription: 31,
      moveToPureApi: 43,
    },
    capitalFlow: {
      netInflowCount: -142,
      retention90dPct: 39.5,
      throttleComplaintPct: 33.2,
      throttleDeltaPp: 11.4,
    },
    sectorScores: {
      composite: 36.4,
      coding: 32.8,
      office: 34.5,
      multimodal: 61.8,
    },
    sectorRatings: {
      composite: 'CCC+',
      coding: 'CCC',
      office: 'CCC',
      multimodal: 'BB',
    },
    creditWatch: {
      severity: 'downgrade',
      headline: '严重包月价值倒挂 · 权益收缩观察',
      detail: '文本端官方 API 极廉价导致包月成本显著倒挂（等效 API 折现比仅 0.72x），叠加曾移除 Music 权益与额度不结转，文本/编程场景建议直接清仓。',
      triggeredAt: '2026-08-19',
    },
    bullThesis: '仅在多模态视频专榜具备垂直套利价值：重度 Hailuo H3 视频创作者可借 Build 档实现一定算力折价。',
    bearRisk: '文本模型存在明显代差且自家按量 API 极其便宜，包月严重倒挂；曾移除 Music 权益且未使用额度月底清零，Theta 衰减剧烈。',
    tiers: [
      { id: 'mnmx-go', label: 'MiniMax Go ($22/月)', monthlyUsd: 22, fullUtilApiValueUsd: 16, bundledDividendUsd: 2, deepseekEquivUsd: 9, throttleRiskLabel: '中' },
      { id: 'mnmx-exp', label: 'MiniMax Explore ($55/月)', monthlyUsd: 55, fullUtilApiValueUsd: 41, bundledDividendUsd: 5, deepseekEquivUsd: 21, throttleRiskLabel: '中高' },
      { id: 'mnmx-build', label: 'MiniMax Build ($132/月)', monthlyUsd: 132, fullUtilApiValueUsd: 98, bundledDividendUsd: 16, deepseekEquivUsd: 46, throttleRiskLabel: '中高' },
    ],
    series: buildSeries(
      [48.2, 47.6, 47.0, 46.5, 45.8, 45.1, 44.6, 44.0, 43.5, 43.0, 42.6, 42.1, 41.8, 41.2, 40.6, 39.5, 38.4, 37.9, 37.5, 37.2, 36.9, 36.7, 36.5, 36.4],
      [-18, -20, -22, -24, -26, -27, -29, -31, -33, -34, -36, -37, -38, -40, -42, -45, -47, -48, -49, -50, -51, -51, -52, -52],
      [1.08, 1.05, 1.03, 1.00, 0.98, 0.96, 0.94, 0.92, 0.90, 0.88, 0.86, 0.85, 0.84, 0.82, 0.80, 0.78, 0.76, 0.75, 0.74, 0.74, 0.73, 0.73, 0.72, 0.72],
      { 16: '08/24 移除 Music 权益且 API 降价加剧包月倒挂' },
    ),
  },
  {
    id: 'deepseek-api',
    ticker: 'DS-RF0',
    name: 'DeepSeek API（纯按量）',
    shortName: 'DeepSeek API',
    vendor: 'DeepSeek',
    pricingSummary: '无包月 · V4 Pro / Flash 错峰半价',
    rating: 'RF-0',
    previousRating: 'RF-0',
    tierGroup: 'risk-free',
    tierLabel: '无风险基准锚',
    positionAdvice: '检验一切包月订阅是否负溢价的国债定价标尺',
    score: 100,
    isBenchmark: true,
    dimensions: {
      valuationPe: 100,
      contractCredit: 96,
      dividendFloor: 50,
      retentionFlow: 92,
    },
    sentiment: {
      bullishPct: 72,
      neutralPct: 21,
      bearishPct: 7,
      netIndex: 65,
      outlookLabel: '做空高溢价订阅',
      verifiedNetIndex: 68,
      churnedNetIndex: 42,
      observerNetIndex: 61,
    },
    stressTest: {
      keepRenewing: 86,
      downgradeTier: 6,
      switchSubscription: 5,
      moveToPureApi: 3,
    },
    capitalFlow: {
      netInflowCount: 318,
      retention90dPct: 94.8,
      throttleComplaintPct: 4.2,
      throttleDeltaPp: -1.6,
    },
    sectorScores: {
      composite: 100,
      coding: 100,
      office: 100,
      multimodal: 100,
    },
    sectorRatings: {
      composite: 'RF-0',
      coding: 'RF-0',
      office: 'RF-0',
      multimodal: 'RF-0',
    },
    bullThesis: '零固定月费、零时间价值损耗（Theta = 0）、支持上下文缓存与错峰半价，是所有包月套餐估值对比的「无风险国债收益率」。',
    bearRisk: '需自备客户端或 Agent 工具链，无自带多模态视频或云盘打包权益，高频极端并发时可能触发瞬时 RPM 排队。',
    tiers: [
      { id: 'ds-payg', label: 'DeepSeek API 纯按量 (0 固定月费)', monthlyUsd: 0, fullUtilApiValueUsd: 0, bundledDividendUsd: 0, deepseekEquivUsd: 0, throttleRiskLabel: '无锁仓' },
    ],
    series: buildSeries(
      [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
      [48, 49, 51, 52, 53, 54, 55, 56, 56, 57, 58, 59, 60, 60, 62, 63, 63, 64, 64, 65, 65, 65, 65, 65],
      [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
      { 14: '07/27 错峰半价与 V4 缓存进一步压低无风险基准成本' },
    ),
  },
];

// Composite & sector index curves computed with market-share weighting across the 6 subscription products.
// 整体大盘与三大场景专指的历史曲线（加权聚合 6 个主流包月标的，不含无风险纯 API 锚）。
const COMPOSITE_SERIES = buildSeries(
  [70.2, 70.3, 70.5, 70.3, 70.6, 70.5, 70.4, 70.1, 70.0, 70.9, 71.1, 71.3, 71.1, 71.3, 69.8, 69.9, 70.0, 70.6, 70.8, 70.9, 70.8, 71.1, 71.3, 71.42],
  [5, 5, 6, 5, 6, 6, 5, 4, 3, 7, 8, 8, 7, 8, 2, 3, 3, 5, 6, 6, 5, 6, 7, 7],
  [1.76, 1.77, 1.78, 1.77, 1.79, 1.79, 1.78, 1.76, 1.75, 1.86, 1.88, 1.89, 1.88, 1.89, 1.81, 1.82, 1.83, 1.87, 1.89, 1.89, 1.87, 1.89, 1.91, 1.92],
  {
    9: '05/18 Google Ultra 降价带动大盘回升',
    14: '07/27 智谱切换积分制拖累信用大盘急挫 -1.5 点',
    17: '09/07 Claude Ultra 取消 5h 限流提振投资级',
    20: '10/19 ChatGPT Pro $500 档压制估值分化',
  },
);

const CODING_SERIES = buildSeries(
  [73.0, 73.1, 73.5, 73.4, 73.9, 74.0, 73.8, 73.6, 73.5, 74.8, 75.2, 75.6, 75.4, 75.7, 74.5, 75.3, 76.0, 77.2, 77.6, 77.9, 78.0, 78.2, 78.4, 78.6],
  [12, 12, 14, 13, 15, 15, 14, 13, 12, 17, 18, 19, 18, 19, 14, 18, 20, 24, 25, 25, 24, 25, 26, 26],
  [1.92, 1.93, 1.95, 1.95, 1.98, 1.99, 1.97, 1.96, 1.95, 2.08, 2.11, 2.14, 2.13, 2.15, 2.09, 2.15, 2.20, 2.31, 2.34, 2.35, 2.34, 2.36, 2.38, 2.40],
  { 15: '08/10 Kimi Code API Key 共享拉升编程专指', 17: '09/07 Claude Ultra 取消 5h 限流' },
);

const OFFICE_SERIES = buildSeries(
  [71.8, 71.7, 71.6, 71.5, 71.4, 71.2, 71.1, 70.9, 70.8, 71.2, 71.1, 71.0, 70.8, 70.7, 69.8, 69.7, 69.5, 69.6, 69.5, 69.4, 69.1, 69.1, 69.2, 69.15],
  [6, 5, 5, 4, 3, 2, 1, 0, -1, 2, 1, 1, 0, -1, -5, -5, -6, -5, -6, -6, -8, -7, -7, -7],
  [1.68, 1.67, 1.66, 1.65, 1.64, 1.63, 1.62, 1.60, 1.59, 1.65, 1.64, 1.63, 1.62, 1.61, 1.54, 1.53, 1.52, 1.52, 1.51, 1.50, 1.46, 1.46, 1.45, 1.45],
  { 20: '10/19 Go 广告提示与高价档拉低办公估值' },
);

const MULTIMODAL_SERIES = buildSeries(
  [71.2, 71.4, 71.6, 71.5, 71.8, 72.0, 72.2, 72.4, 72.6, 73.8, 74.0, 74.2, 74.1, 74.3, 74.0, 73.8, 73.6, 74.0, 74.3, 74.5, 74.4, 74.6, 74.7, 74.8],
  [10, 11, 12, 11, 13, 14, 15, 15, 16, 21, 22, 22, 21, 22, 20, 18, 17, 19, 20, 21, 20, 21, 22, 22],
  [1.70, 1.72, 1.74, 1.73, 1.76, 1.78, 1.80, 1.82, 1.84, 1.98, 2.00, 2.02, 2.01, 2.03, 2.00, 1.98, 1.96, 2.01, 2.04, 2.06, 2.05, 2.07, 2.08, 2.09],
  { 9: '05/18 Google 视频与图像配额扩容', 16: '08/24 MiniMax 移除 Music 权益但保留 H3 套利空间' },
);

export const MARKET_INDICES: MarketIndexSummary[] = [
  {
    id: 'composite',
    ticker: 'AI-CRI',
    name: 'AI 订阅信用大盘指数',
    shortLabel: '综合总榜',
    value: 71.42,
    deltaPts: 1.62,
    deltaPct: 2.32,
    investmentShare: '3 / 6 投资级',
    description: '追踪主流 AI 包月订阅的加权综合信用水位，65.0 分为投资级与投机级严格分水岭。',
    series: COMPOSITE_SERIES,
  },
  {
    id: 'coding',
    ticker: 'CODE-IX',
    name: '编程与 Agent 专指',
    shortLabel: '编程与 Agent',
    value: 78.60,
    deltaPts: 4.10,
    deltaPct: 5.50,
    investmentShare: '4 / 6 投资级',
    description: '衡量代码库推理、Agent 并发吞吐与 API Key 共享弹性的垂直子指数。',
    series: CODING_SERIES,
  },
  {
    id: 'office',
    ticker: 'WORK-IX',
    name: '通用办公与长文专指',
    shortLabel: '通用办公',
    value: 69.15,
    deltaPts: -0.65,
    deltaPct: -0.93,
    investmentShare: '4 / 6 投资级',
    description: '衡量日常写作、长文档检索与生态办公套件托底价值的垂直子指数。',
    series: OFFICE_SERIES,
  },
  {
    id: 'multimodal',
    ticker: 'MM-IX',
    name: '多模态视频/音频专指',
    shortLabel: '多模态创作',
    value: 74.80,
    deltaPts: 0.80,
    deltaPct: 1.08,
    investmentShare: '2 / 6 投资级',
    description: '独立评估图像、视频、音频算力折价，避免垂直套利标的被综合文本分淹没。',
    series: MULTIMODAL_SERIES,
  },
];

export const RATING_CHANGE_LOG: RatingChangeLogItem[] = [
  {
    id: 'log-1',
    date: '2026-10-22',
    ticker: 'OAI-GPT',
    name: 'ChatGPT Pro / Plus / Go',
    action: 'watch',
    fromGrade: 'A-',
    toGrade: 'BBB+',
    summary: 'Pro 档拉升至 $500 且低价 Go 档含广告提示，估值 PE 分跌至 61，列入高估值观察。',
  },
  {
    id: 'log-2',
    date: '2026-09-07',
    ticker: 'CLDE-AI',
    name: 'Claude Max / Ultra / Pro',
    action: 'upgrade',
    fromGrade: 'A',
    toGrade: 'A+',
    summary: 'Ultra 认证账号取消 5 小时滚动限流，编程刚需留存升至 89.6%，上调一档。',
  },
  {
    id: 'log-3',
    date: '2026-08-24',
    ticker: 'MNMX-MP',
    name: 'MiniMax M Plan',
    action: 'downgrade',
    fromGrade: 'B-',
    toGrade: 'CCC+',
    summary: '文本模型代差扩大叠加官方 API 极廉价形成包月倒挂，移除 Music 权益后跌入深度垃圾级。',
  },
  {
    id: 'log-4',
    date: '2026-07-29',
    ticker: 'ZHIP-GL',
    name: '智谱 GLM Coding Plan',
    action: 'downgrade',
    fromGrade: 'BB-',
    toGrade: 'B',
    summary: '未提前 30 天充分告知即切换积分制并上调国内新价，触发一票降级规则强制下调两档。',
  },
  {
    id: 'log-5',
    date: '2026-05-18',
    ticker: 'GOOG-AI',
    name: 'Google AI Ultra / Pro',
    action: 'upgrade',
    fromGrade: 'AA-',
    toGrade: 'AA+',
    summary: 'Ultra 顶配降价至 $200 并强化云盘与开发套件股息，升至核心投资级榜首。',
  },
];

export const CHURN_REASONS: ChurnReasonMetric[] = [
  { label: '触发限流墙太频繁', sharePct: 31, topImpacted: 'Claude Pro / 智谱 GLM' },
  { label: '中途改积分制或涨价 (信用破产)', sharePct: 24, topImpacted: '智谱 GLM / ChatGPT Pro' },
  { label: '性价比不如纯按量 API', sharePct: 21, topImpacted: 'MiniMax M / ChatGPT Pro' },
  { label: '月度额度用不完导致 Theta 损耗', sharePct: 14, topImpacted: '高价档位 ($100+)' },
  { label: '模型能力掉队或疑似路由降级', sharePct: 10, topImpacted: 'MiniMax M / 智谱 GLM' },
];

export function sliceSeriesByTimeframe(series: readonly HistoryPoint[], timeframe: TimeframeKey): HistoryPoint[] {
  const counts: Record<TimeframeKey, number> = {
    '1M': 5,
    '3M': 10,
    '6M': 16,
    YTD: series.length,
  };
  const count = counts[timeframe];
  return series.slice(Math.max(0, series.length - count));
}

export function computeRangeDelta(
  series: readonly HistoryPoint[],
  timeframe: TimeframeKey,
  metric: ChartMetricKey = 'score',
): { latest: number; delta: number; deltaPct: number } {
  const sliced = sliceSeriesByTimeframe(series, timeframe);
  const first = sliced[0];
  const last = sliced[sliced.length - 1];
  const startVal = first[metric];
  const endVal = last[metric];
  const delta = Number((endVal - startVal).toFixed(2));
  const deltaPct = Math.abs(startVal) < 0.001
    ? 0
    : Number(((delta / Math.abs(startVal)) * 100).toFixed(2));
  return { latest: endVal, delta, deltaPct };
}
