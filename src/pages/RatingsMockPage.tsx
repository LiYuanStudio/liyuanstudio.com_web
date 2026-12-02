import { useMemo, useState } from 'react';
import {
  INITIAL_COMPOSITE,
  KLINE_INTERVAL_OPTIONS,
  MOCK_SURVEY_META,
  SUBSCRIPTION_ASSETS,
  computeCandlesDelta,
  type ColorSchemeMode,
  type KlineInterval,
  type MarketComposite,
  type SubscriptionAsset,
} from '../data/ratings-mock.js';
import {
  DotMatrixKlineChart,
  DotMatrixMiniKline,
} from '../components/DotMatrixKlineChart.js';
import { CensusSurveyPanel } from '../components/CensusSurveyPanel.js';
import { SiteFooter } from '../components/SiteFooter.js';
import {
  applySurveySubmission,
  simulateMassThrottleShock,
  type CalibrationConfig,
  type SurveySubmission,
} from '../lib/ratings-engine.js';
import './ratings-mock.css';

const DEFAULT_CALIBRATION: CalibrationConfig = {
  priorAnchorN0: 60,
  halfLifeDays: 30,
  surveyWeightShare: 0.65,
};

function formatSigned(val: number, suffix = ''): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(2).replace(/\.00$/, '')}${suffix}`;
}

export function RatingsMockPage() {
  const [assets, setAssets] = useState<SubscriptionAsset[]>(() => SUBSCRIPTION_ASSETS);
  const [composite, setComposite] = useState<MarketComposite>(() => INITIAL_COMPOSITE);
  const [sampleCount, setSampleCount] = useState<number>(MOCK_SURVEY_META.validSamples);

  const [selectedId, setSelectedId] = useState<string>('composite');
  const [interval, setIntervalKey] = useState<KlineInterval>('1D');
  const [colorScheme, setColorScheme] = useState<ColorSchemeMode>('cn');
  const [surveyOpen, setSurveyOpen] = useState<boolean>(false);
  const [liveNotice, setLiveNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const activeAsset = useMemo(
    () => (selectedId === 'composite' ? null : assets.find((a) => a.id === selectedId) ?? null),
    [assets, selectedId],
  );

  const activeCandles = useMemo(
    () => (activeAsset ? activeAsset.candlesByInterval[interval] : composite.candlesByInterval[interval]),
    [activeAsset, composite, interval],
  );

  const activeDelta = useMemo(() => computeCandlesDelta(activeCandles), [activeCandles]);

  const compositeDelta = useMemo(
    () => computeCandlesDelta(composite.candlesByInterval[interval]),
    [composite, interval],
  );

  const trendClass = (delta: number) => (delta >= 0 ? 'is-up' : 'is-down');

  const handleSurveySubmit = (submission: SurveySubmission) => {
    const result = applySurveySubmission(assets, submission, DEFAULT_CALIBRATION);
    setSurveyOpen(false);
    if (result.antiSybilStatus === 'flagged_speed' || result.antiSybilStatus === 'flagged_pattern') {
      setLiveNotice({ tone: 'warn', text: result.summaryMessage });
      return;
    }
    setAssets(result.assets);
    setComposite(result.composite);
    setSampleCount((c) => c + 1);
    setIsDirty(true);
    setLiveNotice({ tone: 'ok', text: result.summaryMessage });
  };

  const handleShockDemo = () => {
    const targetId = activeAsset && !activeAsset.isBenchmark ? activeAsset.id : 'claude';
    const shocked = simulateMassThrottleShock(assets, targetId);
    setAssets(shocked.assets);
    setComposite(shocked.composite);
    setSampleCount((c) => c + 200);
    setSelectedId(targetId);
    setIsDirty(true);
    setLiveNotice({ tone: 'warn', text: shocked.message });
  };

  const handleReset = () => {
    setAssets(SUBSCRIPTION_ASSETS);
    setComposite(INITIAL_COMPOSITE);
    setSampleCount(MOCK_SURVEY_META.validSamples);
    setIsDirty(false);
    setLiveNotice(null);
  };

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
                className={colorScheme === 'cn' ? 'is-active' : ''}
                onClick={() => setColorScheme('cn')}
              >
                红涨青跌
              </button>
              <button
                type="button"
                className={colorScheme === 'global' ? 'is-active' : ''}
                onClick={() => setColorScheme('global')}
              >
                青涨红跌
              </button>
            </div>
            <button
              type="button"
              className="ratings-primary-cta"
              onClick={() => setSurveyOpen(true)}
            >
              参与普查
            </button>
          </div>
        </div>
      </header>

      <main className="ratings-main" id="main-content" tabIndex={-1}>
        {liveNotice && (
          <div className={`ratings-live-banner is-${liveNotice.tone}`} role="status" aria-live="polite">
            <span>{liveNotice.text}</span>
            {isDirty && (
              <button type="button" className="ratings-reset-link" onClick={handleReset}>
                恢复基线
              </button>
            )}
          </div>
        )}

        {/* Main K-Line Stage: Composite Index OR Selected Subscription Sub-Board */}
        <section className="kline-stage" aria-labelledby="active-board-title">
          <div className="kline-stage-head">
            <div className="kline-title-block">
              <div className="kline-title-row">
                <h1 id="active-board-title">
                  {activeAsset ? activeAsset.name : composite.name}
                </h1>
                <span className={`grade-pill is-${activeAsset ? activeAsset.tierGroup : 'investment'}`}>
                  {activeAsset ? activeAsset.rating : composite.investmentShare}
                </span>
              </div>
              {activeAsset?.creditWatch && (
                <p className="kline-watch-line" role="alert">
                  CreditWatch · {activeAsset.creditWatch.headline}
                </p>
              )}
            </div>

            <div className="kline-price-block">
              <div className="kline-price-row">
                <strong className="kline-score tabular">
                  {activeDelta.latest.toFixed(1)}
                </strong>
                <span className={`kline-delta tabular ${trendClass(activeDelta.delta)}`}>
                  {formatSigned(activeDelta.delta)} ({formatSigned(activeDelta.deltaPct, '%')})
                </span>
              </div>

              <div className="ratings-segmented" role="tablist" aria-label="K 线周期">
                {KLINE_INTERVAL_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={interval === opt.key}
                    className={interval === opt.key ? 'is-active' : ''}
                    onClick={() => setIntervalKey(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DotMatrixKlineChart
            candles={activeCandles}
            colorScheme={colorScheme}
            ariaLabel={`${activeAsset ? activeAsset.name : composite.name} 点阵 K 线图`}
          />

          {/* Clean 4-metric strip: high legibility, zero paragraph clutter */}
          <div className="kline-summary-strip">
            {activeAsset ? (
              <>
                <div className="summary-cell">
                  <span>算力折现 PE</span>
                  <strong className="tabular">{activeAsset.dimensions.valuationPe}</strong>
                </div>
                <div className="summary-cell">
                  <span>契约信用</span>
                  <strong className="tabular">{activeAsset.dimensions.contractCredit}</strong>
                </div>
                <div className="summary-cell">
                  <span>权益股息</span>
                  <strong className="tabular">{activeAsset.dimensions.dividendFloor}</strong>
                </div>
                <div className="summary-cell">
                  <span>90D 净多空</span>
                  <strong className={`tabular ${trendClass(activeAsset.sentiment.netIndex)}`}>
                    {formatSigned(activeAsset.sentiment.netIndex, '%')} · {activeAsset.sentiment.outlookLabel}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="summary-cell">
                  <span>投资级门槛</span>
                  <strong className="tabular">65.0 (BBB-)</strong>
                </div>
                <div className="summary-cell">
                  <span>投资级占比</span>
                  <strong className="tabular">{composite.investmentShare}</strong>
                </div>
                <div className="summary-cell">
                  <span>有效普查样本</span>
                  <strong className="tabular">{sampleCount.toLocaleString()} 份</strong>
                </div>
                <div className="summary-cell">
                  <span>无风险基准</span>
                  <strong className="tabular">DeepSeek API</strong>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Sub-Boards Section: Composite + All 7 Subscription Boards */}
        <section className="subboards-section" aria-labelledby="subboards-heading">
          <div className="subboards-head">
            <h2 id="subboards-heading">大盘与订阅分盘</h2>
            <div className="subboards-actions">
              <button
                type="button"
                className="subboards-action-btn"
                onClick={handleShockDemo}
              >
                模拟问卷限流冲击
              </button>
              {isDirty && (
                <button
                  type="button"
                  className="subboards-action-btn"
                  onClick={handleReset}
                >
                  重置基线
                </button>
              )}
            </div>
          </div>

          <div className="subboards-grid">
            {/* Composite Master Board Card */}
            <button
              type="button"
              className={`board-card is-master${selectedId === 'composite' ? ' is-selected' : ''}`}
              onClick={() => setSelectedId('composite')}
            >
              <div className="board-card-top">
                <div className="board-card-name">
                  <strong>{composite.name}</strong>
                  <span className="board-ticker">{composite.ticker}</span>
                </div>
                <span className="grade-pill is-investment">大盘</span>
              </div>

              <div className="board-card-bottom">
                <div className="board-numbers">
                  <strong className="tabular">{compositeDelta.latest.toFixed(1)}</strong>
                  <span className={`tabular ${trendClass(compositeDelta.delta)}`}>
                    {formatSigned(compositeDelta.deltaPct, '%')}
                  </span>
                </div>
                <DotMatrixMiniKline candles={composite.candlesByInterval[interval]} colorScheme={colorScheme} />
              </div>
            </button>

            {/* 7 Subscription Sub-Boards */}
            {assets.map((asset) => {
              const candles = asset.candlesByInterval[interval];
              const delta = computeCandlesDelta(candles);
              const isSelected = selectedId === asset.id;
              return (
                <button
                  key={asset.id}
                  type="button"
                  className={`board-card${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedId(asset.id)}
                >
                  <div className="board-card-top">
                    <div className="board-card-name">
                      <strong>{asset.shortName}</strong>
                      <span className="board-ticker">{asset.ticker}</span>
                    </div>
                    <span className={`grade-pill is-${asset.tierGroup}`}>{asset.rating}</span>
                  </div>

                  <div className="board-card-bottom">
                    <div className="board-numbers">
                      <strong className="tabular">
                        {asset.isBenchmark ? 'RF-0' : delta.latest.toFixed(1)}
                      </strong>
                      <span className={`tabular ${trendClass(delta.delta)}`}>
                        {formatSigned(delta.deltaPct, '%')}
                      </span>
                    </div>
                    <DotMatrixMiniKline candles={candles} colorScheme={colorScheme} />
                  </div>
                </button>
              );
            })}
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
