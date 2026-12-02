/**
 * Dynamic credit rating & questionnaire recalibration engine (V1.0).
 * Updates live OHLCV candles, volume bars, credit grades, and AI-CRI composite index.
 * 动态信用评级与问卷调参引擎：提交普查后按三层权重实时更新最新 K 线收盘价、样本成交量与大盘指数。
 */

import {
  buildCompositeMarket,
  type MarketComposite,
  type SubscriptionAsset,
} from '../data/ratings-mock.js';

export type SurveyIdentityTier = 'holder' | 'churned' | 'observer';
export type VoteDirection = 'bull' | 'neutral' | 'bear' | 'skip';
export type StressAction = 'keep' | 'downgrade' | 'switch' | 'api';
export type UtilizationBucket = 'low' | 'comfort' | 'high' | 'wall';
export type ThrottleFreq = 'never' | 'occasional' | 'weekly' | 'daily';
export type RuleShockStatus = 'no' | 'suspected' | 'confirmed';

export interface SurveyHoldingFeedback {
  utilization: UtilizationBucket;
  throttleFreq: ThrottleFreq;
  ruleShock: RuleShockStatus;
}

export interface SurveySubmission {
  scenarios: string[];
  monthlySpend: string;
  dailyHours: string;
  activeHoldings: string[];
  churnedLast90d: string[];
  churnReasons: string[];
  holdingFeedback: Record<string, SurveyHoldingFeedback>;
  primaryAssetId: string;
  stressAction: StressAction;
  votes: Record<string, VoteDirection>;
  oneLineThesis: string;
  elapsedSeconds: number;
  bypassMinTimeForDemo?: boolean;
}

export interface CalibrationConfig {
  priorAnchorN0: number;
  halfLifeDays: 7 | 30 | 90;
  surveyWeightShare: number;
}

export interface SurveyApplyResult {
  assets: SubscriptionAsset[];
  composite: MarketComposite;
  identityTier: SurveyIdentityTier;
  identityWeight: number;
  acceptedIntoOfficial: boolean;
  antiSybilStatus: 'verified' | 'observer_only' | 'flagged_speed' | 'flagged_pattern';
  summaryMessage: string;
  affectedTickers: string[];
}

export const GRADE_LADDER = [
  'AAA', 'AA+', 'AA', 'AA-',
  'A+', 'A', 'A-',
  'BBB+', 'BBB', 'BBB-',
  'BB+', 'BB', 'BB-',
  'B+', 'B', 'B-',
  'CCC+', 'CCC', 'CCC-',
] as const;

export function scoreToGrade(score: number): string {
  if (score >= 95) return 'AAA';
  if (score >= 89) return 'AA+';
  if (score >= 87) return 'AA';
  if (score >= 85) return 'AA-';
  if (score >= 81) return 'A+';
  if (score >= 78) return 'A';
  if (score >= 75) return 'A-';
  if (score >= 71) return 'BBB+';
  if (score >= 68) return 'BBB';
  if (score >= 65) return 'BBB-';
  if (score >= 61) return 'BB+';
  if (score >= 58) return 'BB';
  if (score >= 55) return 'BB-';
  if (score >= 50) return 'B+';
  if (score >= 45) return 'B';
  if (score >= 40) return 'B-';
  if (score >= 34) return 'CCC+';
  if (score >= 26) return 'CCC';
  return 'CCC-';
}

export function downgradeNotches(grade: string, notches: number): string {
  const idx = GRADE_LADDER.indexOf(grade as (typeof GRADE_LADDER)[number]);
  if (idx === -1) return grade;
  return GRADE_LADDER[Math.min(GRADE_LADDER.length - 1, idx + notches)];
}

export function netIndexToOutlook(netIndex: number): string {
  if (netIndex >= 25) return '看涨';
  if (netIndex >= 10) return '偏多震荡';
  if (netIndex >= -9) return '中性';
  if (netIndex >= -24) return '中性偏空';
  return '看跌';
}

export function classifyTierGroup(score: number): {
  tierGroup: 'investment' | 'speculative';
  tierLabel: string;
} {
  if (score >= 85) return { tierGroup: 'investment', tierLabel: '核心投资级' };
  if (score >= 75) return { tierGroup: 'investment', tierLabel: '中坚投资级' };
  if (score >= 65) return { tierGroup: 'investment', tierLabel: '门槛投资级' };
  if (score >= 55) return { tierGroup: 'speculative', tierLabel: '投机级顶端' };
  if (score >= 40) return { tierGroup: 'speculative', tierLabel: '标准垃圾级' };
  return { tierGroup: 'speculative', tierLabel: '深度垃圾级' };
}

export function applyBayesianShrinkage(
  surveyEstimate: number,
  priorBaseline: number,
  effectiveSamples: number,
  priorAnchorN0: number,
): number {
  const n = Math.max(0, effectiveSamples);
  const n0 = Math.max(1, priorAnchorN0);
  return (n / (n + n0)) * surveyEstimate + (n0 / (n + n0)) * priorBaseline;
}

export function resolveIdentityTier(
  activeHoldings: readonly string[],
  churnedLast90d: readonly string[],
): { tier: SurveyIdentityTier; weight: number; label: string } {
  if (activeHoldings.length > 0) {
    return { tier: 'holder', weight: 1.0, label: '真实持仓用户 (权重 1.0)' };
  }
  if (churnedLast90d.length > 0) {
    return { tier: 'churned', weight: 0.8, label: '近 90 天退订用户 (权重 0.8 · 做空实证)' };
  }
  return { tier: 'observer', weight: 0.0, label: '场外未付费观望者 (权重 0.0 · 仅计情绪温度计)' };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function patchLatestCandles(
  map: SubscriptionAsset['candlesByInterval'],
  nextClose: number,
  volBoost: number,
  eventLabel: string,
  extraLow = 0,
): SubscriptionAsset['candlesByInterval'] {
  const patch = (bars: SubscriptionAsset['candlesByInterval']['1D'], volFactor: number) => {
    const last = bars[bars.length - 1];
    return [
      ...bars.slice(0, -1),
      {
        ...last,
        close: nextClose,
        high: Number(Math.max(last.high, nextClose).toFixed(2)),
        low: Number(Math.min(last.low, nextClose - extraLow).toFixed(2)),
        volume: last.volume + Math.round(volBoost * volFactor),
        event: eventLabel,
      },
    ];
  };
  return {
    '1H': patch(map['1H'], 0.35),
    '1D': patch(map['1D'], 1.0),
    '1W': patch(map['1W'], 1.0),
  };
}

export function applySurveySubmission(
  assets: readonly SubscriptionAsset[],
  submission: SurveySubmission,
  calibration: CalibrationConfig,
): SurveyApplyResult {
  const { tier, weight } = resolveIdentityTier(submission.activeHoldings, submission.churnedLast90d);

  if (!submission.bypassMinTimeForDemo && submission.elapsedSeconds < 35) {
    return {
      assets: [...assets],
      composite: buildCompositeMarket(assets),
      identityTier: tier,
      identityWeight: weight,
      acceptedIntoOfficial: false,
      antiSybilStatus: 'flagged_speed',
      summaryMessage: `拦截：耗时 ${submission.elapsedSeconds}s 低于 35s 防刷基线，未计入大盘。`,
      affectedTickers: [],
    };
  }

  const votedValues = Object.values(submission.votes).filter((v) => v !== 'skip');
  if (votedValues.length >= 4 && votedValues.every((v) => v === votedValues[0])) {
    return {
      assets: [...assets],
      composite: buildCompositeMarket(assets),
      identityTier: tier,
      identityWeight: weight,
      acceptedIntoOfficial: false,
      antiSybilStatus: 'flagged_pattern',
      summaryMessage: '拦截：检测到全篇单一方向投票，样本转入隔离复核。',
      affectedTickers: [],
    };
  }

  const recencyBoost = calibration.halfLifeDays === 7 ? 1.35 : calibration.halfLifeDays === 30 ? 1.0 : 0.72;
  const shrinkageFactor = 80 / (80 + calibration.priorAnchorN0);
  const effectScale = recencyBoost * shrinkageFactor * (calibration.surveyWeightShare / 0.65);

  const affectedTickers: string[] = [];

  const nextAssets: SubscriptionAsset[] = assets.map((asset): SubscriptionAsset => {
    if (asset.isBenchmark) return asset;

    const vote = submission.votes[asset.id] ?? 'skip';
    const isHeld = submission.activeHoldings.includes(asset.id);
    const isChurned = submission.churnedLast90d.includes(asset.id);
    const fb = submission.holdingFeedback[asset.id];

    if (vote === 'skip' && !isHeld && !isChurned && submission.primaryAssetId !== asset.id) {
      return asset;
    }

    affectedTickers.push(asset.ticker);

    if (tier === 'observer') {
      const obsDelta = vote === 'bull' ? 4 : vote === 'bear' ? -4 : 0;
      return {
        ...asset,
        sentiment: {
          ...asset.sentiment,
          observerNetIndex: clamp(asset.sentiment.observerNetIndex + obsDelta, -95, 95),
        },
      };
    }

    let valuationDelta = 0;
    let creditDelta = 0;
    let retentionDelta = 0;
    let netSentimentDelta = 0;
    let inflowDelta = 0;
    let throttleDelta = 0;

    if (isHeld) {
      inflowDelta += 14;
      retentionDelta += 1.4;
    }
    if (isChurned) {
      inflowDelta -= 18;
      retentionDelta -= 2.4;
      creditDelta -= 1.8;
    }

    if (fb) {
      if (fb.utilization === 'high') valuationDelta += 2.2;
      if (fb.utilization === 'low') valuationDelta -= 1.8;
      if (fb.utilization === 'wall') {
        creditDelta -= 2.5;
        throttleDelta += 2.4;
      }
      if (fb.throttleFreq === 'weekly') {
        creditDelta -= 2.2;
        throttleDelta += 2.2;
      } else if (fb.throttleFreq === 'daily') {
        creditDelta -= 4.8;
        throttleDelta += 4.5;
      } else if (fb.throttleFreq === 'never') {
        creditDelta += 1.4;
        throttleDelta -= 0.8;
      }
      if (fb.ruleShock === 'confirmed') {
        creditDelta -= 6.5;
        throttleDelta += 3.5;
      } else if (fb.ruleShock === 'suspected') {
        creditDelta -= 2.2;
      }
    }

    if (submission.primaryAssetId === asset.id) {
      if (submission.stressAction === 'keep') retentionDelta += 2.6;
      if (submission.stressAction === 'downgrade') retentionDelta -= 0.8;
      if (submission.stressAction === 'switch') retentionDelta -= 2.2;
      if (submission.stressAction === 'api') {
        retentionDelta -= 2.8;
        valuationDelta -= 1.6;
      }
    }

    if (vote === 'bull') netSentimentDelta += 4;
    if (vote === 'bear') netSentimentDelta -= 4;

    const scaledVal = clamp(Math.round(asset.dimensions.valuationPe + valuationDelta * weight * effectScale), 10, 100);
    const scaledCred = clamp(Math.round(asset.dimensions.contractCredit + creditDelta * weight * effectScale), 5, 100);
    const scaledDiv = asset.dimensions.dividendFloor;
    const scaledRet = clamp(Math.round(asset.dimensions.retentionFlow + retentionDelta * weight * effectScale), 10, 100);

    const rawScore = Number(
      (scaledVal * 0.3 + scaledCred * 0.25 + scaledDiv * 0.2 + scaledRet * 0.25).toFixed(1),
    );
    const nextThrottleDeltaPp = Number((asset.capitalFlow.throttleDeltaPp + throttleDelta * effectScale).toFixed(1));
    const nextThrottlePct = clamp(Number((asset.capitalFlow.throttleComplaintPct + throttleDelta * 0.7).toFixed(1)), 1, 95);

    const triggeredWatch = nextThrottleDeltaPp >= 15 || fb?.ruleShock === 'confirmed';
    let nextRating = scoreToGrade(rawScore);
    if (fb?.ruleShock === 'confirmed') {
      nextRating = downgradeNotches(nextRating, 1);
    }

    const nextNetIndex = clamp(Math.round(asset.sentiment.netIndex + netSentimentDelta * weight * effectScale), -90, 90);
    const nextBull = clamp(asset.sentiment.bullishPct + (vote === 'bull' ? 2 : vote === 'bear' ? -1 : 0), 5, 90);
    const nextBear = clamp(asset.sentiment.bearishPct + (vote === 'bear' ? 2 : vote === 'bull' ? -1 : 0), 5, 90);
    const nextNeutral = Math.max(0, 100 - nextBull - nextBear);
    const tierInfo = classifyTierGroup(rawScore);

    const nextCandlesByInterval = patchLatestCandles(asset.candlesByInterval, rawScore, 65, '普查重算');

    return {
      ...asset,
      score: rawScore,
      rating: nextRating,
      tierGroup: tierInfo.tierGroup,
      tierLabel: tierInfo.tierLabel,
      dimensions: {
        valuationPe: scaledVal,
        contractCredit: scaledCred,
        dividendFloor: scaledDiv,
        retentionFlow: scaledRet,
      },
      sentiment: {
        ...asset.sentiment,
        bullishPct: nextBull,
        neutralPct: nextNeutral,
        bearishPct: nextBear,
        netIndex: nextNetIndex,
        outlookLabel: netIndexToOutlook(nextNetIndex),
        verifiedNetIndex: tier === 'holder' ? clamp(asset.sentiment.verifiedNetIndex + netSentimentDelta, -95, 95) : asset.sentiment.verifiedNetIndex,
        churnedNetIndex: tier === 'churned' ? clamp(asset.sentiment.churnedNetIndex + netSentimentDelta, -95, 95) : asset.sentiment.churnedNetIndex,
      },
      capitalFlow: {
        ...asset.capitalFlow,
        netInflowCount: asset.capitalFlow.netInflowCount + inflowDelta,
        throttleComplaintPct: nextThrottlePct,
        throttleDeltaPp: nextThrottleDeltaPp,
      },
      creditWatch: triggeredWatch
        ? {
            severity: fb?.ruleShock === 'confirmed' ? 'downgrade' : 'watch',
            headline: fb?.ruleShock === 'confirmed'
              ? '普查触发契约异常 · 契约分扣减'
              : '30 日限流投诉激增 · 列入负面观察',
            triggeredAt: '刚刚',
          }
        : asset.creditWatch,
      candlesByInterval: nextCandlesByInterval,
    };
  });

  return {
    assets: nextAssets,
    composite: buildCompositeMarket(nextAssets),
    identityTier: tier,
    identityWeight: weight,
    acceptedIntoOfficial: tier !== 'observer',
    antiSybilStatus: tier === 'observer' ? 'observer_only' : 'verified',
    summaryMessage: tier === 'observer'
      ? '已收录场外观望样本 (权重 0.0)：不改写正式 K 线。'
      : `已按「${tier === 'holder' ? '持仓 1.0' : '退订 0.8'}」入池，最新 K 线与大盘已实时重算。`,
    affectedTickers,
  };
}

export function simulateMassThrottleShock(
  assets: readonly SubscriptionAsset[],
  targetAssetId: string,
): { assets: SubscriptionAsset[]; composite: MarketComposite; message: string } {
  const nextAssets: SubscriptionAsset[] = assets.map((asset): SubscriptionAsset => {
    if (asset.id !== targetAssetId || asset.isBenchmark) return asset;
    const nextCredit = clamp(asset.dimensions.contractCredit - 15, 5, 100);
    const nextRetention = clamp(asset.dimensions.retentionFlow - 8, 10, 100);
    const rawScore = Number(
      (asset.dimensions.valuationPe * 0.3 + nextCredit * 0.25 + asset.dimensions.dividendFloor * 0.2 + nextRetention * 0.25).toFixed(1),
    );
    const forcedGrade = downgradeNotches(scoreToGrade(rawScore), 2);
    const nextNet = clamp(asset.sentiment.netIndex - 28, -90, 90);
    const tierInfo = classifyTierGroup(rawScore);

    return {
      ...asset,
      previousRating: asset.rating,
      rating: forcedGrade,
      score: rawScore,
      tierGroup: tierInfo.tierGroup,
      tierLabel: tierInfo.tierLabel,
      dimensions: { ...asset.dimensions, contractCredit: nextCredit, retentionFlow: nextRetention },
      sentiment: {
        ...asset.sentiment,
        bullishPct: clamp(asset.sentiment.bullishPct - 14, 5, 90),
        bearishPct: clamp(asset.sentiment.bearishPct + 14, 5, 90),
        netIndex: nextNet,
        outlookLabel: netIndexToOutlook(nextNet),
      },
      capitalFlow: {
        ...asset.capitalFlow,
        netInflowCount: asset.capitalFlow.netInflowCount - 120,
        throttleComplaintPct: clamp(Number((asset.capitalFlow.throttleComplaintPct + 18.5).toFixed(1)), 0, 98),
        throttleDeltaPp: Number((asset.capitalFlow.throttleDeltaPp + 18.5).toFixed(1)),
      },
      creditWatch: {
        severity: 'downgrade',
        headline: `触发一票降级 · 强制下调两档 (${asset.rating} → ${forcedGrade})`,
        triggeredAt: '模拟预警',
      },
      candlesByInterval: patchLatestCandles(
        asset.candlesByInterval,
        rawScore,
        320,
        `强降两档至 ${forcedGrade}`,
        1.2,
      ),
    };
  });

  const target = nextAssets.find((a) => a.id === targetAssetId);
  return {
    assets: nextAssets,
    composite: buildCompositeMarket(nextAssets),
    message: `模拟 200 份突发限流投诉：${target?.shortName} 放量长阴并强降两档至 ${target?.rating}。`,
  };
}
