/**
 * Dynamic credit rating & questionnaire recalibration engine (V1.0).
 * Implements Bayesian prior shrinkage (anti-small-sample jitter), three-tier voter
 * weighting (1.0 holder / 0.8 churned / 0.0 observer), CreditWatch triggers, and live market updates.
 * 动态信用评级与问卷调参引擎：实现贝叶斯先验收缩防抖、三层身份权重隔离、一票降级与实时大盘重算。
 */

import type {
  MarketIndexSummary,
  SubscriptionAsset,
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
  /** Prior sample anchor N0 for Bayesian shrinkage: final = (N/(N+N0))*survey + (N0/(N+N0))*prior. */
  priorAnchorN0: number;
  /** Recency decay half-life in days (7 / 30 / 90). */
  halfLifeDays: 7 | 30 | 90;
  /** Weight share allocated to user census survey signals vs objective price/benchmark anchors (0.4..0.85). */
  surveyWeightShare: number;
}

export interface SurveyApplyResult {
  assets: SubscriptionAsset[];
  indices: MarketIndexSummary[];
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

/**
 * Bayesian shrinkage blends live survey observations with baseline prior so early
 * low-sample waves cannot wildly swing a subscription's credit grade.
 * 贝叶斯先验收缩：低样本量时向基准先验靠拢，随着有效普查样本增长逐步由社区实测主导。
 */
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

function recomputeCompositeIndices(
  assets: readonly SubscriptionAsset[],
  prevIndices: readonly MarketIndexSummary[],
  stampLabel: string,
): MarketIndexSummary[] {
  const rated = assets.filter((a) => !a.isBenchmark);
  const avg = (getter: (a: SubscriptionAsset) => number) =>
    Number((rated.reduce((sum, a) => sum + getter(a), 0) / Math.max(1, rated.length)).toFixed(2));

  return prevIndices.map((index) => {
    const newValue = index.id === 'composite'
      ? avg((a) => a.score)
      : avg((a) => a.sectorScores[index.id]);
    const prevSeries = index.series;
    const base90d = prevSeries[Math.max(0, prevSeries.length - 10)]?.score ?? newValue;
    const deltaPts = Number((newValue - base90d).toFixed(2));
    const deltaPct = Math.abs(base90d) < 0.01 ? 0 : Number(((deltaPts / base90d) * 100).toFixed(2));
    const investmentCount = rated.filter((a) => (index.id === 'composite' ? a.score : a.sectorScores[index.id]) >= 65).length;

    const latest = prevSeries[prevSeries.length - 1];
    const nextSeries = [
      ...prevSeries.slice(0, -1),
      {
        ...latest,
        score: newValue,
        netBullBear: Math.round(avg((a) => a.sentiment.netIndex)),
        event: stampLabel,
      },
    ];

    return {
      ...index,
      value: newValue,
      deltaPts,
      deltaPct,
      investmentShare: `${investmentCount} / ${rated.length} 投资级`,
      series: nextSeries,
    };
  });
}

/**
 * Applies one submitted census questionnaire to the live mock market state.
 * Note: single-submission impact is intentionally amplified (~18x simulated cohort weight)
 * in Mock Preview mode so the user can visibly observe how each module moves scores & charts.
 * 在 Mock 演示模式下放大单份问卷的可见反馈权重，便于直观体验问卷如何驱动大盘与评级重算。
 */
export function applySurveySubmission(
  assets: readonly SubscriptionAsset[],
  indices: readonly MarketIndexSummary[],
  submission: SurveySubmission,
  calibration: CalibrationConfig,
): SurveyApplyResult {
  const { tier, weight } = resolveIdentityTier(submission.activeHoldings, submission.churnedLast90d);

  // Anti-sybil check 1: minimum completion duration (35s rule in V1.0 spec).
  if (!submission.bypassMinTimeForDemo && submission.elapsedSeconds < 35) {
    return {
      assets: [...assets],
      indices: [...indices],
      identityTier: tier,
      identityWeight: weight,
      acceptedIntoOfficial: false,
      antiSybilStatus: 'flagged_speed',
      summaryMessage: `拦截：填写耗时 ${submission.elapsedSeconds}s 低于 35s 反刷票阈值，未计入正式评级。`,
      affectedTickers: [],
    };
  }

  // Anti-sybil check 2: single-pattern straight-lining across >= 4 voted tickers.
  const votedValues = Object.values(submission.votes).filter((v) => v !== 'skip');
  if (votedValues.length >= 4 && votedValues.every((v) => v === votedValues[0])) {
    return {
      assets: [...assets],
      indices: [...indices],
      identityTier: tier,
      identityWeight: weight,
      acceptedIntoOfficial: false,
      antiSybilStatus: 'flagged_pattern',
      summaryMessage: '拦截：检测到全篇单一规律投票（反水军规则），样本已转入复核隔离区。',
      affectedTickers: [],
    };
  }

  // Scale factor reflects recency half-life & survey weight share in the sandbox.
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

    // Non-paying observer (weight 0.0): only shifts the off-market observer thermometer!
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

    const latestPoint = asset.series[asset.series.length - 1];
    const nextSeries = [
      ...asset.series.slice(0, -1),
      {
        ...latestPoint,
        score: rawScore,
        netBullBear: nextNetIndex,
        event: '普查样本实时重算',
      },
    ];

    const scoreShift = rawScore - asset.score;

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
      sectorScores: {
        composite: rawScore,
        coding: clamp(Number((asset.sectorScores.coding + scoreShift).toFixed(1)), 15, 100),
        office: clamp(Number((asset.sectorScores.office + scoreShift).toFixed(1)), 15, 100),
        multimodal: clamp(Number((asset.sectorScores.multimodal + scoreShift * 0.7).toFixed(1)), 15, 100),
      },
      creditWatch: triggeredWatch
        ? {
            severity: fb?.ruleShock === 'confirmed' ? 'downgrade' : 'watch',
            headline: fb?.ruleShock === 'confirmed'
              ? '普查触发契约异常预警 · 契约分扣减'
              : '触发负面观察名单：30 日限流投诉环比激增',
            detail: '来自最新普查样本的实测反馈已实时注入风控引擎，若连续两周维持高位将执行强制降级。',
            triggeredAt: '刚刚 (Mock 实时)',
          }
        : asset.creditWatch,
      series: nextSeries,
    };
  });

  const nextIndices = tier === 'observer'
    ? [...indices]
    : recomputeCompositeIndices(nextAssets, indices, '新普查样本已实时重算');

  return {
    assets: nextAssets,
    indices: nextIndices,
    identityTier: tier,
    identityWeight: weight,
    acceptedIntoOfficial: tier !== 'observer',
    antiSybilStatus: tier === 'observer' ? 'observer_only' : 'verified',
    summaryMessage: tier === 'observer'
      ? `已收录场外观望样本（权重 0.0）：仅更新场外情绪温度计，不污染正式信用评级。`
      : `已按「${tier === 'holder' ? '真实持仓 1.0' : '90 天退订 0.8'}」权重入池，实时重算 ${affectedTickers.length} 个标的与大盘指数。`,
    affectedTickers,
  };
}

/**
 * Simulates a sudden mass-survey shock (e.g. 200 holders reporting unannounced throttling / credit switch)
 * so the user can test how CreditWatch & forced 2-notch downgrade behave dynamically.
 * 模拟突发大批量普查投诉冲击，直观验证 CreditWatch 与强制下调两档风控机制。
 */
export function simulateMassThrottleShock(
  assets: readonly SubscriptionAsset[],
  indices: readonly MarketIndexSummary[],
  targetAssetId: string,
): { assets: SubscriptionAsset[]; indices: MarketIndexSummary[]; message: string } {
  const nextAssets: SubscriptionAsset[] = assets.map((asset): SubscriptionAsset => {
    if (asset.id !== targetAssetId || asset.isBenchmark) return asset;
    const nextCredit = clamp(asset.dimensions.contractCredit - 15, 5, 100);
    const nextRetention = clamp(asset.dimensions.retentionFlow - 8, 10, 100);
    const rawScore = Number(
      (asset.dimensions.valuationPe * 0.3 + nextCredit * 0.25 + asset.dimensions.dividendFloor * 0.2 + nextRetention * 0.25).toFixed(1),
    );
    const baseGrade = scoreToGrade(rawScore);
    const forcedGrade = downgradeNotches(baseGrade, 2);
    const nextNet = clamp(asset.sentiment.netIndex - 28, -90, 90);
    const tierInfo = classifyTierGroup(rawScore);
    const latest = asset.series[asset.series.length - 1];

    return {
      ...asset,
      previousRating: asset.rating,
      rating: forcedGrade,
      score: rawScore,
      tierGroup: tierInfo.tierGroup,
      tierLabel: tierInfo.tierLabel,
      dimensions: {
        ...asset.dimensions,
        contractCredit: nextCredit,
        retentionFlow: nextRetention,
      },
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
        detail: '模拟 200 份持仓普查集中上报未公告限流与规则收缩（环比 +18.5pp > 15pp 红线），契约信用直扣 15 分并触发强制下调两档。',
        triggeredAt: '模拟突发预警',
      },
      series: [
        ...asset.series.slice(0, -1),
        {
          ...latest,
          score: rawScore,
          netBullBear: nextNet,
          event: `模拟突发暴雷：强降两档至 ${forcedGrade}`,
        },
      ],
    };
  });

  const target = nextAssets.find((a) => a.id === targetAssetId);
  const nextIndices = recomputeCompositeIndices(
    nextAssets,
    indices,
    `突发模拟：${target?.shortName ?? targetAssetId} 触发强降两档`,
  );

  return {
    assets: nextAssets,
    indices: nextIndices,
    message: `已模拟 200 份持仓问卷集中上报「突发限流 +18.5pp」：${target?.name} 契约分直扣 15 分，评级强制下调两档至 ${target?.rating}。`,
  };
}
