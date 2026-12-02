import { useMemo, useState } from 'react';
import {
  CHURN_REASONS,
  DIMENSION_META,
  INVESTMENT_GRADE_THRESHOLD,
  MARKET_INDICES,
  MOCK_SURVEY_META,
  RATING_CHANGE_LOG,
  SUBSCRIPTION_ASSETS,
  computeRangeDelta,
  sliceSeriesByTimeframe,
  type ChartMetricKey,
  type ColorSchemeMode,
  type MarketIndexSummary,
  type SectorBoardKey,
  type SubscriptionAsset,
  type TierFilterKey,
  type TimeframeKey,
} from '../data/ratings-mock.js';
import {
  DotMatrixMarketChart,
  DotMatrixSparkline,
  DotSegmentBar,
  LED_COLORS,
  formatMetricValue,
  getTrendColors,
} from '../components/DotMatrixMarketChart.js';
import { CensusSurveyPanel } from '../components/CensusSurveyPanel.js';
import { SiteFooter } from '../components/SiteFooter.js';
import {
  applySurveySubmission,
  simulateMassThrottleShock,
  type CalibrationConfig,
  type SurveySubmission,
} from '../lib/ratings-engine.js';
import './ratings-mock.css';

const PARAMETER_PIPELINE_ROWS = [
  {
    param: '算力折现比 (等效 API / 月费)',
    source: '混合：公开价目表 + 普查利用率',
    sourceKind: 'hybrid',
    mechanism: '由官方 API 单价锚定上限，再乘以问卷第 3/7 题实测时长与利用率中位数折算真实折现比。',
  },
  {
    param: '突发限流 / 疑似降智投诉率',
    source: '纯用户普查 (权重 1.0 + 0.8)',
    sourceKind: 'survey',
    mechanism: '30 天滑动窗口 EMA 统计；环比激增超 +15pp 自动触发 CreditWatch 负面观察。',
  },
  {
    param: '契约违约与单方面改积分制',
    source: '事实公告 + 持仓问卷核验',
    sourceKind: 'hybrid',
    mechanism: '未提前 30 天充分告知即缩水核心权益时，触发一票降级：契约分直扣 15 分并强降两档。',
  },
  {
    param: '下限托底权益 (股息率)',
    source: '客观市场公允价锚定',
    sourceKind: 'objective',
    mechanism: '按云存储 TB 零售价、办公/开发工具独立订阅市价按季度校准，波动最低。',
  },
  {
    param: '90 天留存、净资金流与护城河压测',
    source: '纯用户普查 (贝叶斯防抖收缩)',
    sourceKind: 'survey',
    mechanism: '通过模块 B 持仓/退订差额与模块 D 涨价 20% 续费意愿计算，用先验锚点 N0 防止早期小样本剧烈抖动。',
  },
  {
    param: '未来 90 天净多空共识',
    source: '三层身份隔离投票',
    sourceKind: 'survey',
    mechanism: '正式指标仅计入持仓 (1.0) 与近 90 天退订 (0.8)；场外未付费观望者 (0.0) 独立展示预期差。',
  },
] as const;

function formatSigned(val: number, suffix = ''): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(2).replace(/\.00$/, '')}${suffix}`;
}

export function RatingsMockPage() {
  const [assets, setAssets] = useState<SubscriptionAsset[]>(() => SUBSCRIPTION_ASSETS);
  const [indices, setIndices] = useState<MarketIndexSummary[]>(() => MARKET_INDICES);
  const [sampleCount, setSampleCount] = useState<number>(MOCK_SURVEY_META.validSamples);
  const [filteredSpamCount, setFilteredSpamCount] = useState<number>(MOCK_SURVEY_META.filteredSpam);

  // Selection state: either an index ('index:composite' etc.) or a specific subscription asset ID.
  const [selectedId, setSelectedId] = useState<string>('index:composite');
  const [sectorBoard, setSectorBoard] = useState<SectorBoardKey>('composite');
  const [tierFilter, setTierFilter] = useState<TierFilterKey>('all');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('3M');
  const [metric, setMetric] = useState<ChartMetricKey>('score');
  const [colorScheme, setColorScheme] = useState<ColorSchemeMode>('global');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Dynamic parameter calibration controls.
  const [calibration, setCalibration] = useState<CalibrationConfig>({
    priorAnchorN0: 60,
    halfLifeDays: 30,
    surveyWeightShare: 0.65,
  });
  const [liveNotice, setLiveNotice] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [surveyOpen, setSurveyOpen] = useState<boolean>(false);

  // Breakeven calculator state.
  const allCalcTiers = useMemo(
    () => assets.filter((a) => !a.isBenchmark).flatMap((a) => a.tiers.map((t) => ({ ...t, assetName: a.shortName, assetRating: a.rating }))),
    [assets],
  );
  const [calcTierId, setCalcTierId] = useState<string>('goog-u20');
  const [calcUtilPct, setCalcUtilPct] = useState<number>(68);
  const [includeDividend, setIncludeDividend] = useState<boolean>(true);

  const trendColors = getTrendColors(colorScheme);

  const isViewingIndex = selectedId.startsWith('index:');
  const activeIndexObj = useMemo(() => {
    const key = isViewingIndex ? (selectedId.replace('index:', '') as SectorBoardKey) : sectorBoard;
    return indices.find((idx) => idx.id === key) ?? indices[0];
  }, [indices, isViewingIndex, selectedId, sectorBoard]);

  const activeAsset = useMemo(
    () => (isViewingIndex ? null : assets.find((a) => a.id === selectedId) ?? assets[0]),
    [assets, isViewingIndex, selectedId],
  );

  const activeSeries = useMemo(() => {
    const full = activeAsset ? activeAsset.series : activeIndexObj.series;
    return sliceSeriesByTimeframe(full, timeframe);
  }, [activeAsset, activeIndexObj, timeframe]);

  const activeDelta = useMemo(() => {
    const full = activeAsset ? activeAsset.series : activeIndexObj.series;
    return computeRangeDelta(full, timeframe, metric);
  }, [activeAsset, activeIndexObj, timeframe, metric]);

  const displayedPoint = hoverIndex !== null ? activeSeries[hoverIndex] : activeSeries[activeSeries.length - 1];
  const displayedValue = displayedPoint ? displayedPoint[metric] : activeDelta.latest;

  const filteredWatchlist = useMemo(() => {
    const list = assets.filter((asset) => {
      if (tierFilter === 'all') return true;
      return asset.tierGroup === tierFilter;
    });
    return [...list].sort((a, b) => {
      if (a.isBenchmark && !b.isBenchmark) return 1;
      if (!a.isBenchmark && b.isBenchmark) return -1;
      return b.sectorScores[sectorBoard] - a.sectorScores[sectorBoard];
    });
  }, [assets, tierFilter, sectorBoard]);

  const trendClass = (delta: number, isBenchmark = false) => {
    if (isBenchmark || Math.abs(delta) < 0.005) return 'is-neutral';
    return delta > 0 ? 'is-up' : 'is-down';
  };

  const trendColorHex = (delta: number, isBenchmark = false) => {
    if (isBenchmark || Math.abs(delta) < 0.005) return trendColors.neutral;
    return delta > 0 ? trendColors.up : trendColors.down;
  };

  const handleSurveySubmit = (submission: SurveySubmission) => {
    const result = applySurveySubmission(assets, indices, submission, calibration);
    setSurveyOpen(false);

    if (result.antiSybilStatus === 'flagged_speed' || result.antiSybilStatus === 'flagged_pattern') {
      setFilteredSpamCount((c) => c + 1);
      setLiveNotice({ tone: 'warn', text: result.summaryMessage });
      return;
    }

    setAssets(result.assets);
    setIndices(result.indices);
    setSampleCount((c) => c + 1);
    setIsDirty(true);
    setLiveNotice({ tone: 'ok', text: result.summaryMessage });
  };

  const handleSimulateShock = (targetId: string) => {
    const shocked = simulateMassThrottleShock(assets, indices, targetId);
    setAssets(shocked.assets);
    setIndices(shocked.indices);
    setSampleCount((c) => c + 200);
    setIsDirty(true);
    setSelectedId(targetId);
    setHoverIndex(null);
    setLiveNotice({ tone: 'warn', text: shocked.message });
  };

  const handleResetBaseline = () => {
    setAssets(SUBSCRIPTION_ASSETS);
    setIndices(MARKET_INDICES);
    setSampleCount(MOCK_SURVEY_META.validSamples);
    setFilteredSpamCount(MOCK_SURVEY_META.filteredSpam);
    setIsDirty(false);
    setHoverIndex(null);
    setLiveNotice({ tone: 'ok', text: '已恢复至 2026 年 11 月 V1.0 首期基线锚点快照。' });
  };

  // Breakeven calculation against DeepSeek pure pay-as-you-go benchmark.
  const selectedTier = allCalcTiers.find((t) => t.id === calcTierId) ?? allCalcTiers[0];
  const utilRatio = calcUtilPct / 100;
  const realizedApiValue = selectedTier ? selectedTier.fullUtilApiValueUsd * utilRatio : 0;
  const realizedDividend = selectedTier && includeDividend ? selectedTier.bundledDividendUsd : 0;
  const effectiveValue = realizedApiValue + realizedDividend;
  const thetaDecayUsd = selectedTier ? Math.max(0, selectedTier.monthlyUsd * (1 - utilRatio)) : 0;
  const deepseekCost = selectedTier ? selectedTier.deepseekEquivUsd * utilRatio : 0;
  const netVsMonthly = selectedTier ? effectiveValue - selectedTier.monthlyUsd : 0;
  const realizedPeRatio = selectedTier && selectedTier.monthlyUsd > 0
    ? effectiveValue / selectedTier.monthlyUsd
    : 1;
  const effectiveSurveySharePct = Math.round((sampleCount / (sampleCount + calibration.priorAnchorN0)) * 100);

  return (
    <div className={`ratings-page ly-dot-surface color-mode-${colorScheme}`}>
      <header className="ratings-nav">
        <div className="ratings-nav-inner">
          <a className="ratings-brand" href="/" aria-label="LiYuan Studio 首页">
            <img src="/brand/liyuan-wordmark.svg" alt="LiYuan Studio" />
          </a>

          <nav className="ratings-nav-links" aria-label="主导航">
            <a href="/products/">产品</a>
            <a href="/release/">动态</a>
            <a href="/blog/">博客</a>
            <a href="/ratings/" aria-current="page">信用大盘</a>
          </nav>

          <div className="ratings-nav-controls">
            <div className="ratings-segmented" role="group" aria-label="涨跌配色切换">
              <button
                type="button"
                className={colorScheme === 'global' ? 'is-active' : ''}
                onClick={() => setColorScheme('global')}
              >
                青涨玫跌
              </button>
              <button
                type="button"
                className={colorScheme === 'cn' ? 'is-active' : ''}
                onClick={() => setColorScheme('cn')}
              >
                红涨青跌
              </button>
            </div>
            <button
              type="button"
              className="ratings-primary-cta"
              onClick={() => setSurveyOpen(true)}
            >
              参与 Q4 普查
            </button>
          </div>
        </div>
      </header>

      <main className="ratings-main" id="main-content" tabIndex={-1}>
        <section className="ratings-masthead" aria-labelledby="ratings-page-title">
          <div className="ratings-masthead-left">
            <h1 id="ratings-page-title">AI 订阅信用大盘</h1>
            <p className="ratings-masthead-desc">
              以债券信用评级（AAA 到 CCC）与股票多空共识追踪主流 AI 订阅安全边际，由周期性用户普查动态重算。
            </p>
          </div>
          <div className="ratings-masthead-meta">
            <span>{MOCK_SURVEY_META.edition}</span>
            <span>有效样本 {sampleCount.toLocaleString()} 份 (已拦截 {filteredSpamCount} 份异常)</span>
            <span>65 分 BBB- 为投资级分水岭</span>
          </div>
        </section>

        {liveNotice && (
          <div className={`ratings-live-banner is-${liveNotice.tone}`} role="status" aria-live="polite">
            <span className="ratings-live-text">{liveNotice.text}</span>
            {isDirty && (
              <button type="button" className="ratings-reset-link" onClick={handleResetBaseline}>
                恢复 V1.0 基线
              </button>
            )}
          </div>
        )}

        {/* Top stock-market style index strip: 4 sector indices + DeepSeek Risk-Free anchor */}
        <section className="ratings-index-strip" aria-label="市场大盘与场景指数">
          {indices.map((idx) => {
            const isSelected = selectedId === `index:${idx.id}`;
            const range = computeRangeDelta(idx.series, timeframe, 'score');
            const sparkColor = trendColorHex(range.delta);
            return (
              <button
                key={idx.id}
                type="button"
                className={`index-tile${isSelected ? ' is-selected' : ''}`}
                onClick={() => {
                  setSectorBoard(idx.id);
                  setSelectedId(`index:${idx.id}`);
                  setHoverIndex(null);
                }}
              >
                <div className="index-tile-top">
                  <span className="index-ticker">{idx.ticker}</span>
                  <span className="index-share">{idx.investmentShare}</span>
                </div>
                <div className="index-name">{idx.shortLabel}</div>
                <div className="index-tile-bottom">
                  <div className="index-numbers">
                    <strong className="tabular">{idx.value.toFixed(2)}</strong>
                    <span className={`delta-text tabular ${trendClass(range.delta)}`}>
                      {formatSigned(range.delta)} ({formatSigned(range.deltaPct, '%')})
                    </span>
                  </div>
                  <DotMatrixSparkline
                    values={sliceSeriesByTimeframe(idx.series, timeframe).map((p) => p.score)}
                    color={sparkColor}
                    width={72}
                    height={26}
                  />
                </div>
              </button>
            );
          })}

          <button
            type="button"
            className={`index-tile is-anchor${selectedId === 'deepseek-api' ? ' is-selected' : ''}`}
            onClick={() => {
              setSelectedId('deepseek-api');
              setHoverIndex(null);
            }}
          >
            <div className="index-tile-top">
              <span className="index-ticker">DS-RF0</span>
              <span className="index-share">无风险锚</span>
            </div>
            <div className="index-name">DeepSeek 纯按量</div>
            <div className="index-tile-bottom">
              <div className="index-numbers">
                <strong className="tabular">1.00x</strong>
                <span className="delta-text tabular is-neutral">
                  Token 成本 YoY {MOCK_SURVEY_META.deepseekTokenCostYoY}%
                </span>
              </div>
              <DotMatrixSparkline
                values={[1, 1, 1, 1, 1, 1, 1, 1]}
                color={LED_COLORS.indigo}
                width={72}
                height={26}
              />
            </div>
          </button>
        </section>

        {/* Main Stock Terminal 2-Column Workspace */}
        <section className="ratings-terminal-grid" aria-label="行情主图与订阅自选列表">
          {/* Left Stage: Active Index or Subscription Terminal View */}
          <div className="ratings-stage">
            <div className="stage-quote-header">
              <div className="stage-quote-identity">
                <div className="stage-ticker-row">
                  <span className="stage-ticker">
                    {activeAsset ? activeAsset.ticker : activeIndexObj.ticker}
                  </span>
                  {activeAsset ? (
                    <span className={`grade-cell is-${activeAsset.tierGroup}`}>
                      {activeAsset.rating} · {activeAsset.tierLabel}
                    </span>
                  ) : (
                    <span className="grade-cell is-investment">
                      {activeIndexObj.investmentShare}
                    </span>
                  )}
                  {activeAsset && activeAsset.rating !== activeAsset.previousRating && (
                    <span className="stage-rating-shift tabular">
                      前期 {activeAsset.previousRating} → {activeAsset.rating}
                    </span>
                  )}
                </div>

                <h2>{activeAsset ? activeAsset.name : activeIndexObj.name}</h2>
                <p className="stage-subline">
                  {activeAsset ? activeAsset.pricingSummary : activeIndexObj.description}
                </p>
              </div>

              <div className="stage-quote-numbers">
                <div className="stage-big-price tabular">
                  {activeAsset?.isBenchmark && metric === 'score'
                    ? '1.00x 锚'
                    : formatMetricValue(displayedValue, metric)}
                </div>
                <div className="stage-delta-row">
                  <span className={`delta-text tabular ${trendClass(activeDelta.delta, activeAsset?.isBenchmark)}`}>
                    {activeAsset?.isBenchmark && metric === 'score'
                      ? '零固定月费 · Theta 衰减 0'
                      : `${timeframe} ${formatSigned(activeDelta.delta)} (${formatSigned(activeDelta.deltaPct, '%')})`}
                  </span>
                  {activeAsset && (
                    <span className={`outlook-text ${trendClass(activeAsset.sentiment.netIndex, activeAsset.isBenchmark)}`}>
                      90D 共识 {activeAsset.sentiment.netIndex > 0 ? '+' : ''}{activeAsset.sentiment.netIndex}% · {activeAsset.sentiment.outlookLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {activeAsset?.creditWatch && (
              <div className={`creditwatch-alert is-${activeAsset.creditWatch.severity}`} role="alert">
                <div className="creditwatch-head">
                  <strong>CreditWatch · {activeAsset.creditWatch.headline}</strong>
                  <span>{activeAsset.creditWatch.triggeredAt}</span>
                </div>
                <p>{activeAsset.creditWatch.detail}</p>
              </div>
            )}

            <div className="stage-toolbar">
              <div className="ratings-segmented" role="tablist" aria-label="图表指标切换">
                {([
                  ['score', '信用指数'],
                  ['netBullBear', '净多空共识'],
                  ['apiRatio', '等效 API 折现比'],
                ] as [ChartMetricKey, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={metric === key}
                    className={metric === key ? 'is-active' : ''}
                    onClick={() => {
                      setMetric(key);
                      setHoverIndex(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="ratings-segmented" role="tablist" aria-label="时间周期切换">
                {(['1M', '3M', '6M', 'YTD'] as TimeframeKey[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    role="tab"
                    aria-selected={timeframe === tf}
                    className={timeframe === tf ? 'is-active' : ''}
                    onClick={() => {
                      setTimeframe(tf);
                      setHoverIndex(null);
                    }}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <DotMatrixMarketChart
              points={activeSeries}
              metric={metric}
              colorScheme={colorScheme}
              isBenchmark={Boolean(activeAsset?.isBenchmark)}
              activeIndex={hoverIndex}
              onActiveIndexChange={setHoverIndex}
              ariaLabel={`${activeAsset ? activeAsset.name : activeIndexObj.name} ${timeframe} 点阵走势图`}
            />

            {/* Contextual Detail Pane: Subscription Research Sheet OR Composite Market Overview */}
            {activeAsset ? (
              <div className="stage-detail-stack">
                <div className="detail-block">
                  <div className="detail-block-head">
                    <h3>四大核心信用维度 (满分 100)</h3>
                    <span className="detail-meta-note">仓位建议：{activeAsset.positionAdvice}</span>
                  </div>
                  <div className="dimension-grid">
                    {DIMENSION_META.map((dim) => {
                      const val = activeAsset.dimensions[dim.key];
                      const barColor = val >= INVESTMENT_GRADE_THRESHOLD
                        ? trendColors.up
                        : val >= 50
                          ? LED_COLORS.indigo
                          : trendColors.down;
                      return (
                        <div key={dim.key} className="dimension-row">
                          <div className="dimension-row-top">
                            <span>{dim.label}</span>
                            <span className="dimension-weight tabular">权重 {dim.weight}%</span>
                          </div>
                          <div className="dimension-row-meter">
                            <DotSegmentBar value={val} color={barColor} segments={20} />
                            <strong className="tabular">{val}</strong>
                          </div>
                          <p className="dimension-desc">{dim.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="detail-two-col">
                  <div className="detail-block">
                    <div className="detail-block-head">
                      <h3>三层身份隔离多空共识</h3>
                      <span className="detail-meta-note tabular">
                        看涨 {activeAsset.sentiment.bullishPct}% / 中性 {activeAsset.sentiment.neutralPct}% / 看跌 {activeAsset.sentiment.bearishPct}%
                      </span>
                    </div>

                    <div className="sentiment-split-bar" aria-hidden="true">
                      <span
                        className="sent-bull"
                        style={{ width: `${activeAsset.sentiment.bullishPct}%`, backgroundColor: trendColors.up }}
                      />
                      <span
                        className="sent-neutral"
                        style={{ width: `${activeAsset.sentiment.neutralPct}%`, backgroundColor: 'rgba(255,255,255,0.22)' }}
                      />
                      <span
                        className="sent-bear"
                        style={{ width: `${activeAsset.sentiment.bearishPct}%`, backgroundColor: trendColors.down }}
                      />
                    </div>

                    <div className="tier-isolation-list">
                      <div className="isolation-row">
                        <span>真实持仓用户 (权重 1.0 · 计入评级)</span>
                        <strong className={`tabular ${trendClass(activeAsset.sentiment.verifiedNetIndex)}`}>
                          {formatSigned(activeAsset.sentiment.verifiedNetIndex, '%')}
                        </strong>
                      </div>
                      <div className="isolation-row">
                        <span>近 90 天退订用户 (权重 0.8 · 做空实证)</span>
                        <strong className={`tabular ${trendClass(activeAsset.sentiment.churnedNetIndex)}`}>
                          {formatSigned(activeAsset.sentiment.churnedNetIndex, '%')}
                        </strong>
                      </div>
                      <div className="isolation-row">
                        <span>场外未付费观望 (权重 0.0 · 情绪预期差)</span>
                        <strong className="tabular is-neutral">
                          {formatSigned(activeAsset.sentiment.observerNetIndex, '%')}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="detail-block">
                    <div className="detail-block-head">
                      <h3>涨价 20% / 额度砍半护城河压测</h3>
                      <span className="detail-meta-note tabular">
                        90D 留存 {activeAsset.capitalFlow.retention90dPct}% · 限流投诉 {activeAsset.capitalFlow.throttleComplaintPct}%
                      </span>
                    </div>

                    <div className="stress-list">
                      {([
                        ['依然续费 (强护城河)', activeAsset.stressTest.keepRenewing, trendColors.up],
                        ['降级至更低档位', activeAsset.stressTest.downgradeTier, LED_COLORS.indigo],
                        ['清仓切换其他订阅', activeAsset.stressTest.switchSubscription, 'rgba(255,255,255,0.45)'],
                        ['清仓转回纯 API', activeAsset.stressTest.moveToPureApi, trendColors.down],
                      ] as const).map(([label, pct, col]) => (
                        <div key={label} className="stress-row">
                          <span className="stress-label">{label}</span>
                          <DotSegmentBar value={pct} color={col} segments={14} />
                          <strong className="tabular">{pct}%</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="detail-two-col">
                  <div className="detail-block">
                    <h3>看涨催化与护城河</h3>
                    <p className="thesis-copy">{activeAsset.bullThesis}</p>
                  </div>
                  <div className="detail-block">
                    <h3>看跌风险与折价点</h3>
                    <p className="thesis-copy">{activeAsset.bearRisk}</p>
                  </div>
                </div>

                {!activeAsset.isBenchmark && (
                  <div className="detail-block">
                    <div className="detail-block-head">
                      <h3>场景分层专榜表现 (防垂直套利被淹没)</h3>
                      <span className="detail-meta-note">综合 / 编程 / 办公 / 多模态独立计分</span>
                    </div>
                    <div className="sector-mini-grid">
                      {([
                        ['composite', '综合总榜'],
                        ['coding', '编程与 Agent'],
                        ['office', '通用办公'],
                        ['multimodal', '多模态创作'],
                      ] as [SectorBoardKey, string][]).map(([key, label]) => (
                        <div key={key} className="sector-mini-cell">
                          <span>{label}</span>
                          <strong className="tabular">
                            {activeAsset.sectorRatings[key]} ({activeAsset.sectorScores[key].toFixed(1)})
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="stage-detail-stack">
                <div className="detail-block">
                  <div className="detail-block-head">
                    <h3>信用阶梯全景 ({activeIndexObj.shortLabel})</h3>
                    <span className="detail-meta-note">虚线 65 分为投资级 (BBB-) 与垃圾级严格分水岭</span>
                  </div>
                  <div className="ladder-list">
                    {assets
                      .filter((a) => !a.isBenchmark)
                      .sort((a, b) => b.sectorScores[activeIndexObj.id] - a.sectorScores[activeIndexObj.id])
                      .map((asset) => {
                        const s = asset.sectorScores[activeIndexObj.id];
                        const r = asset.sectorRatings[activeIndexObj.id];
                        const isInv = s >= INVESTMENT_GRADE_THRESHOLD;
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            className="ladder-row"
                            onClick={() => {
                              setSelectedId(asset.id);
                              setHoverIndex(null);
                            }}
                          >
                            <span className="ladder-name">
                              <strong>{asset.shortName}</strong>
                              <span className="ladder-ticker">{asset.ticker}</span>
                            </span>
                            <span className={`grade-cell is-${isInv ? 'investment' : 'speculative'}`}>{r}</span>
                            <span className="ladder-bar-wrap">
                              <DotSegmentBar
                                value={s}
                                color={isInv ? trendColors.up : trendColors.down}
                                segments={24}
                              />
                            </span>
                            <strong className="ladder-score tabular">{s.toFixed(1)}</strong>
                          </button>
                        );
                      })}
                  </div>
                </div>

                <div className="detail-two-col">
                  <div className="detail-block">
                    <div className="detail-block-head">
                      <h3>本季净资金流向 (新订 - 主动退订)</h3>
                      <span className="detail-meta-note">来自普查模块 B 真实持仓变动</span>
                    </div>
                    <div className="flow-list">
                      {[...assets]
                        .sort((a, b) => b.capitalFlow.netInflowCount - a.capitalFlow.netInflowCount)
                        .map((asset) => {
                          const net = asset.capitalFlow.netInflowCount;
                          const mag = Math.min(100, Math.round((Math.abs(net) / 320) * 100));
                          return (
                            <div key={asset.id} className="flow-row">
                              <span className="flow-name">{asset.shortName}</span>
                              <DotSegmentBar
                                value={mag}
                                color={net >= 0 ? trendColors.up : trendColors.down}
                                segments={14}
                              />
                              <strong className={`tabular ${trendClass(net)}`}>
                                {net > 0 ? `+${net}` : net} 人
                              </strong>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  <div className="detail-block">
                    <div className="detail-block-head">
                      <h3>Top 5 主动清仓原因拆解</h3>
                      <span className="detail-meta-note">来自近 90 天退订样本 (0.8 做空权重)</span>
                    </div>
                    <div className="churn-list">
                      {CHURN_REASONS.map((item) => (
                        <div key={item.label} className="churn-row">
                          <div className="churn-row-top">
                            <span>{item.label}</span>
                            <strong className="tabular">{item.sharePct}%</strong>
                          </div>
                          <div className="churn-row-sub">
                            <DotSegmentBar value={item.sharePct} max={40} color={trendColors.down} segments={16} />
                            <span>主要波及：{item.topImpacted}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Sticky Watchlist: Stock-App Ticker Table */}
          <aside className="ratings-watchlist" aria-label="AI 订阅行情列表">
            <div className="watchlist-head">
              <h2>订阅行情榜</h2>
              {!isViewingIndex && (
                <button
                  type="button"
                  className="watchlist-back-index"
                  onClick={() => {
                    setSelectedId(`index:${sectorBoard}`);
                    setHoverIndex(null);
                  }}
                >
                  回到大盘指数
                </button>
              )}
            </div>

            <div className="watchlist-filters">
              <div className="ratings-segmented is-full" role="tablist" aria-label="场景专榜筛选">
                {([
                  ['composite', '综合'],
                  ['coding', '编程'],
                  ['office', '办公'],
                  ['multimodal', '多模态'],
                ] as [SectorBoardKey, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={sectorBoard === key}
                    className={sectorBoard === key ? 'is-active' : ''}
                    onClick={() => {
                      setSectorBoard(key);
                      if (isViewingIndex) setSelectedId(`index:${key}`);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="watchlist-tier-row" role="group" aria-label="信用等级筛选">
                {([
                  ['all', '全部'],
                  ['investment', '投资级 ≥65'],
                  ['speculative', '垃圾/投机'],
                  ['risk-free', '无风险锚'],
                ] as [TierFilterKey, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`tier-filter-btn${tierFilter === key ? ' is-active' : ''}`}
                    onClick={() => setTierFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="watchlist-rows">
              {filteredWatchlist.map((asset) => {
                const range = computeRangeDelta(asset.series, timeframe, 'score');
                const isSelected = selectedId === asset.id;
                const displayScore = asset.isBenchmark ? null : asset.sectorScores[sectorBoard];
                const displayRating = asset.sectorRatings[sectorBoard];
                const sparkValues = sliceSeriesByTimeframe(asset.series, timeframe).map((p) => p.score);
                const sparkColor = trendColorHex(range.delta, asset.isBenchmark);

                return (
                  <button
                    key={asset.id}
                    type="button"
                    className={`watch-row${isSelected ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedId(asset.id);
                      setHoverIndex(null);
                    }}
                  >
                    <div className="watch-col-name">
                      <div className="watch-ticker-line">
                        <span className="watch-ticker">{asset.ticker}</span>
                        <span className={`grade-cell is-${asset.tierGroup}`}>{displayRating}</span>
                        {asset.creditWatch && (
                          <span className="watch-alert-flag" title={asset.creditWatch.headline}>CW</span>
                        )}
                      </div>
                      <strong className="watch-title">{asset.shortName}</strong>
                      <span className="watch-outlook">
                        净多空 {asset.sentiment.netIndex > 0 ? '+' : ''}{asset.sentiment.netIndex}% · {asset.sentiment.outlookLabel}
                      </span>
                    </div>

                    <div className="watch-col-spark">
                      <DotMatrixSparkline values={sparkValues} color={sparkColor} width={66} height={26} />
                    </div>

                    <div className="watch-col-price">
                      <strong className="tabular">
                        {displayScore === null ? '1.00x' : displayScore.toFixed(1)}
                      </strong>
                      <span className={`watch-pct tabular ${trendClass(range.delta, asset.isBenchmark)}`}>
                        {asset.isBenchmark ? '基准锚' : formatSigned(range.deltaPct, '%')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </section>

        {/* Below-the-fold Section 1: Dynamic Questionnaire Calibration Mechanism Sandbox */}
        <section className="ratings-band" aria-labelledby="calibration-title">
          <div className="band-header">
            <div>
              <h2 id="calibration-title">动态调参机制：用户普查驱动 × 客观基准锚定</h2>
              <p className="band-lead">
                多数交付质量、限流与留存指标无法单靠爬虫获得，因此系统采用「客观锚定 35% + 普查实测 65%」双轨机制，并通过贝叶斯收缩与时间衰减抑制小样本抖动。
              </p>
            </div>
            <div className="band-actions">
              <button
                type="button"
                className="ratings-secondary-cta"
                onClick={() => handleSimulateShock('claude')}
              >
                模拟 200 份限流暴雷冲击
              </button>
              <button
                type="button"
                className="ratings-primary-cta"
                onClick={() => setSurveyOpen(true)}
              >
                亲自填问卷测试重算
              </button>
            </div>
          </div>

          <div className="calibration-grid">
            <div className="calibration-controls">
              <h3>调参引擎实时沙盘</h3>
              <p className="calibration-formula tabular">
                最终指标 = (N / (N + N0)) × 普查实测 + (N0 / (N + N0)) × 客观先验 · 当前样本权重 {effectiveSurveySharePct}%
              </p>

              <div className="calib-control-row">
                <div className="calib-label-line">
                  <label htmlFor="prior-n0-range">贝叶斯先验收缩锚点 (N0)</label>
                  <strong className="tabular">{calibration.priorAnchorN0} 份</strong>
                </div>
                <input
                  id="prior-n0-range"
                  type="range"
                  min={20}
                  max={240}
                  step={10}
                  value={calibration.priorAnchorN0}
                  onChange={(e) => setCalibration((c) => ({ ...c, priorAnchorN0: Number(e.target.value) }))}
                />
                <span className="calib-help">N0 越大，冷启动早期越平滑抗抖；样本超 500 份后自动由社区实测主导。</span>
              </div>

              <div className="calib-control-row">
                <div className="calib-label-line">
                  <label htmlFor="survey-share-range">用户普查轨总权重占比</label>
                  <strong className="tabular">{Math.round(calibration.surveyWeightShare * 100)}% 普查 / {Math.round((1 - calibration.surveyWeightShare) * 100)}% 客观</strong>
                </div>
                <input
                  id="survey-share-range"
                  type="range"
                  min={45}
                  max={85}
                  step={5}
                  value={Math.round(calibration.surveyWeightShare * 100)}
                  onChange={(e) => setCalibration((c) => ({ ...c, surveyWeightShare: Number(e.target.value) / 100 }))}
                />
                <span className="calib-help">调节问卷实测（限流/留存/多空）与客观基准（定价/跑分/股息）的融合权重。</span>
              </div>

              <div className="calib-control-row">
                <div className="calib-label-line">
                  <span>EMA 时间衰减半衰期</span>
                  <strong className="tabular">{calibration.halfLifeDays} 天</strong>
                </div>
                <div className="ratings-segmented is-full" role="group" aria-label="时间衰减半衰期">
                  {([
                    [7, '7 天快反 (突发风控)'],
                    [30, '30 天标准 (月度滚动)'],
                    [90, '90 天稳态 (季度评级)'],
                  ] as const).map(([days, label]) => (
                    <button
                      key={days}
                      type="button"
                      className={calibration.halfLifeDays === days ? 'is-active' : ''}
                      onClick={() => setCalibration((c) => ({ ...c, halfLifeDays: days }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="calibration-table-wrap">
              <table className="calibration-table">
                <thead>
                  <tr>
                    <th>核心参数</th>
                    <th>数据驱动源</th>
                    <th>动态调参与风控机制</th>
                  </tr>
                </thead>
                <tbody>
                  {PARAMETER_PIPELINE_ROWS.map((row) => (
                    <tr key={row.param}>
                      <td className="col-param">{row.param}</td>
                      <td>
                        <span className={`source-tag is-${row.sourceKind}`}>{row.source}</span>
                      </td>
                      <td className="col-mech">{row.mechanism}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Below-the-fold Section 2: Breakeven Calculator + CreditWatch Event Log */}
        <section className="ratings-band ratings-bottom-grid" aria-label="盈亏平衡计算器与评级变动日志">
          <div className="calc-panel">
            <h2>包月订阅 vs DeepSeek 纯按量 API 盈亏平衡器</h2>
            <p className="band-lead">
              代入你真实的月度配额利用率，检验包月订阅是否存在 Theta 时间损耗或负溢价倒挂。
            </p>

            <div className="calc-inputs">
              <div className="calc-field">
                <label htmlFor="calc-tier-select">选择评估套餐档位</label>
                <select
                  id="calc-tier-select"
                  value={calcTierId}
                  onChange={(e) => setCalcTierId(e.target.value)}
                >
                  {allCalcTiers.map((tier) => (
                    <option key={tier.id} value={tier.id}>
                      {tier.label} [{tier.assetRating}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="calc-field">
                <div className="calib-label-line">
                  <label htmlFor="calc-util-range">你的月均配额真实利用率</label>
                  <strong className="tabular">{calcUtilPct}%</strong>
                </div>
                <input
                  id="calc-util-range"
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={calcUtilPct}
                  onChange={(e) => setCalcUtilPct(Number(e.target.value))}
                />
              </div>

              <label className="calc-checkbox">
                <input
                  type="checkbox"
                  checked={includeDividend}
                  onChange={(e) => setIncludeDividend(e.target.checked)}
                />
                <span>
                  计入附带硬资产股息折现 (当前档位约 ${selectedTier?.bundledDividendUsd ?? 0}/月)
                </span>
              </label>
            </div>

            {selectedTier && (
              <div className="calc-results">
                <div className="calc-metrics-grid">
                  <div className="calc-metric">
                    <span>等效产出 + 股息价值</span>
                    <strong className="tabular">${effectiveValue.toFixed(1)}</strong>
                  </div>
                  <div className="calc-metric">
                    <span>实测折现比 (PE)</span>
                    <strong className={`tabular ${realizedPeRatio >= 1 ? 'is-up' : 'is-down'}`}>
                      {realizedPeRatio.toFixed(2)}x
                    </strong>
                  </div>
                  <div className="calc-metric">
                    <span>月度 Theta 时间损耗</span>
                    <strong className="tabular is-down">-${thetaDecayUsd.toFixed(1)}</strong>
                  </div>
                  <div className="calc-metric">
                    <span>同等工作量 DeepSeek API</span>
                    <strong className="tabular is-neutral">${deepseekCost.toFixed(1)}</strong>
                  </div>
                </div>

                <div className={`calc-verdict ${netVsMonthly >= 0 ? 'is-up' : 'is-down'}`}>
                  <div className="calc-verdict-top">
                    <strong>
                      {netVsMonthly >= 0
                        ? `跑赢月费 +$${netVsMonthly.toFixed(1)} · 包月具正安全边际`
                        : `价值倒挂 -$${Math.abs(netVsMonthly).toFixed(1)} · 建议降档或切纯 API`}
                    </strong>
                    <span>限流风险：{selectedTier.throttleRiskLabel}</span>
                  </div>
                  <DotSegmentBar
                    value={Math.min(100, Math.round(realizedPeRatio * 45))}
                    color={netVsMonthly >= 0 ? trendColors.up : trendColors.down}
                    segments={24}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="changelog-panel">
            <h2>CreditWatch 与评级变动日志</h2>
            <p className="band-lead">
              记录每次由定价调整、积分制变更或普查限流激增触发的评级升降，点击可直达对应标的走势。
            </p>
            <div className="changelog-list">
              {RATING_CHANGE_LOG.map((item) => {
                const targetAsset = assets.find((a) => a.ticker === item.ticker);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="changelog-row"
                    onClick={() => {
                      if (targetAsset) {
                        setSelectedId(targetAsset.id);
                        setHoverIndex(null);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                  >
                    <div className="changelog-row-head">
                      <span className="changelog-date tabular">{item.date}</span>
                      <span className="changelog-ticker">{item.ticker}</span>
                      <span className={`changelog-shift is-${item.action} tabular`}>
                        {item.fromGrade} → {item.toGrade}
                      </span>
                    </div>
                    <strong>{item.name}</strong>
                    <p>{item.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />

      <CensusSurveyPanel
        open={surveyOpen}
        assets={assets}
        onClose={() => setSurveyOpen(false)}
        onSubmit={handleSurveySubmit}
      />
    </div>
  );
}
