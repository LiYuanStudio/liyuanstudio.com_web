import { useEffect, useState } from 'react';
import type { SubscriptionAsset } from '../data/ratings-mock.js';
import {
  resolveIdentityTier,
  type RuleShockStatus,
  type StressAction,
  type SurveyHoldingFeedback,
  type SurveySubmission,
  type ThrottleFreq,
  type UtilizationBucket,
  type VoteDirection,
} from '../lib/ratings-engine.js';

const SCENARIO_OPTIONS = [
  '软件工程与 Agent 编程',
  '学术科研与长文阅读',
  '日常办公与写作',
  '图像视频音频多模态创作',
  '轻度日常问答',
] as const;

const SPEND_OPTIONS = [
  '0 元 (纯白嫖)',
  '$1–$20',
  '$21–$50',
  '$51–$150',
  '$151–$300',
  '$300 以上',
] as const;

const HOURS_OPTIONS = [
  '少于 30 分钟',
  '0.5–2 小时',
  '2–5 小时',
  '5 小时以上 (高频/Agent 挂机)',
] as const;

const CHURN_REASON_OPTIONS = [
  '性价比不如纯 API',
  '模型能力掉队或疑似降智',
  '触发限流墙太频繁',
  '中途涨价或改积分制 (信用破产)',
  '额度用不完导致时间损耗',
  '找到了更好替代品',
] as const;

interface CensusSurveyPanelProps {
  open: boolean;
  assets: readonly SubscriptionAsset[];
  onClose: () => void;
  onSubmit: (submission: SurveySubmission) => void;
}

const DEFAULT_FEEDBACK: SurveyHoldingFeedback = {
  utilization: 'high',
  throttleFreq: 'occasional',
  ruleShock: 'no',
};

export function CensusSurveyPanel({ open, assets, onClose, onSubmit }: CensusSurveyPanelProps) {
  const [step, setStep] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [scenarios, setScenarios] = useState<string[]>(['软件工程与 Agent 编程']);
  const [monthlySpend, setMonthlySpend] = useState<string>('$51–$150');
  const [dailyHours, setDailyHours] = useState<string>('2–5 小时');
  const [activeHoldings, setActiveHoldings] = useState<string[]>(['claude', 'google-ai']);
  const [churnedLast90d, setChurnedLast90d] = useState<string[]>(['zhipu-glm']);
  const [churnReasons, setChurnReasons] = useState<string[]>(['中途涨价或改积分制 (信用破产)']);
  const [holdingFeedback, setHoldingFeedback] = useState<Record<string, SurveyHoldingFeedback>>({
    claude: { utilization: 'high', throttleFreq: 'occasional', ruleShock: 'no' },
    'google-ai': { utilization: 'comfort', throttleFreq: 'never', ruleShock: 'no' },
  });
  const [primaryAssetId, setPrimaryAssetId] = useState<string>('claude');
  const [stressAction, setStressAction] = useState<StressAction>('keep');
  const [votes, setVotes] = useState<Record<string, VoteDirection>>({
    'google-ai': 'bull',
    claude: 'bull',
    chatgpt: 'bear',
    'kimi-code': 'bull',
    'zhipu-glm': 'bear',
    'minimax-m': 'bear',
  });
  const [oneLineThesis, setOneLineThesis] = useState<string>(
    'Google Ultra 降价叠加云盘股息托底最稳，Claude 写代码不可替代但盼放宽 Pro/Max 限流。',
  );
  const [bypassMinTimeForDemo, setBypassMinTimeForDemo] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    setElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setElapsedSeconds((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const ratedAssets = assets.filter((a) => !a.isBenchmark);
  const identity = resolveIdentityTier(activeHoldings, churnedLast90d);

  const toggleBounded = (list: string[], value: string, max: number) => {
    if (list.includes(value)) return list.filter((item) => item !== value);
    if (list.length >= max) return [...list.slice(1), value];
    return [...list, value];
  };

  const toggleHolding = (id: string) => {
    setActiveHoldings((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!next.includes(primaryAssetId) && next.length > 0) {
        setPrimaryAssetId(next[0]);
      }
      return next;
    });
    setHoldingFeedback((prev) => (prev[id] ? prev : { ...prev, [id]: { ...DEFAULT_FEEDBACK } }));
  };

  const updateHoldingFeedback = (id: string, patch: Partial<SurveyHoldingFeedback>) => {
    setHoldingFeedback((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? DEFAULT_FEEDBACK), ...patch },
    }));
  };

  const handleFinalSubmit = () => {
    onSubmit({
      scenarios,
      monthlySpend,
      dailyHours,
      activeHoldings,
      churnedLast90d,
      churnReasons,
      holdingFeedback,
      primaryAssetId,
      stressAction,
      votes,
      oneLineThesis,
      elapsedSeconds,
      bypassMinTimeForDemo,
    });
  };

  const steps = [
    'A 画像与体量',
    'B 持仓与退订',
    'C 交付与踩雷',
    'D 护城河压测',
    'E 多空共识',
  ];

  return (
    <div className="survey-backdrop" role="dialog" aria-modal="true" aria-labelledby="survey-modal-title">
      <div className="survey-drawer">
        <div className="survey-header">
          <div>
            <h2 id="survey-modal-title">AI 订阅用户普查 (V1.0 · 12 题交互原型)</h2>
            <p className="survey-subtitle">
              行为事实优先于情绪打分，提交后将按三层身份权重实时驱动大盘与个股重算。
            </p>
          </div>
          <button type="button" className="survey-close" onClick={onClose} aria-label="关闭普查窗口">
            ×
          </button>
        </div>

        <div className="survey-meta-strip">
          <span className={`survey-weight-badge is-${identity.tier}`}>
            {identity.label}
          </span>
          <span className="survey-timer">
            耗时 {elapsedSeconds}s / 35s 防刷基线
          </span>
          <label className="survey-demo-toggle">
            <input
              type="checkbox"
              checked={bypassMinTimeForDemo}
              onChange={(e) => setBypassMinTimeForDemo(e.target.checked)}
            />
            <span>Mock 演示跳过 35s 等待</span>
          </label>
        </div>

        <div className="survey-step-tabs" role="tablist" aria-label="问卷模块切换">
          {steps.map((label, idx) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={step === idx}
              className={`survey-step-tab${step === idx ? ' is-active' : ''}`}
              onClick={() => setStep(idx)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="survey-body">
          {step === 0 && (
            <div className="survey-section">
              <div className="survey-field">
                <label className="survey-q-label">1. 主要使用场景（最多选 2 项，用于自动归入场景专榜）</label>
                <div className="survey-option-grid">
                  {SCENARIO_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`survey-choice${scenarios.includes(opt) ? ' is-selected' : ''}`}
                      onClick={() => setScenarios((prev) => toggleBounded(prev, opt, 2))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label">2. 当前月均 AI 总支出（含包月 + API 充值）</label>
                <div className="survey-option-grid is-compact">
                  {SPEND_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`survey-choice${monthlySpend === opt ? ' is-selected' : ''}`}
                      onClick={() => setMonthlySpend(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label">3. 每日重度使用时长（用于反推真实等效 API 折现比）</label>
                <div className="survey-option-grid is-compact">
                  {HOURS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`survey-choice${dailyHours === opt ? ' is-selected' : ''}`}
                      onClick={() => setDailyHours(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="survey-section">
              <div className="survey-field">
                <label className="survey-q-label">4. 当前正在生效的付费 AI 订阅（勾选即解锁 1.0 真实持仓权重）</label>
                <div className="survey-option-grid is-compact">
                  {ratedAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className={`survey-choice${activeHoldings.includes(asset.id) ? ' is-selected' : ''}`}
                      onClick={() => toggleHolding(asset.id)}
                    >
                      <span>{asset.shortName}</span>
                      <span className="survey-choice-sub">{asset.ticker} · {asset.rating}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label">5. 过去 90 天内主动退订 / 清仓过的订阅（0.8 权重做空实证）</label>
                <div className="survey-option-grid is-compact">
                  {ratedAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className={`survey-choice${churnedLast90d.includes(asset.id) ? ' is-selected is-warn' : ''}`}
                      onClick={() => setChurnedLast90d((prev) =>
                        prev.includes(asset.id) ? prev.filter((x) => x !== asset.id) : [...prev, asset.id],
                      )}
                    >
                      <span>{asset.shortName}</span>
                      <span className="survey-choice-sub">已退订</span>
                    </button>
                  ))}
                </div>
              </div>

              {churnedLast90d.length > 0 && (
                <div className="survey-field">
                  <label className="survey-q-label">6. 最核心清仓原因（限选 2 项）</label>
                  <div className="survey-option-grid">
                    {CHURN_REASON_OPTIONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        className={`survey-choice${churnReasons.includes(reason) ? ' is-selected is-warn' : ''}`}
                        onClick={() => setChurnReasons((prev) => toggleBounded(prev, reason, 2))}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="survey-section">
              <p className="survey-hint">
                7–9 题仅针对你当前勾选的持仓标的展开：若「明确遭遇未公告规则收紧」或「频繁限流」比例超阈值，将直接触发 CreditWatch 预警。
              </p>
              {activeHoldings.length === 0 ? (
                <p className="survey-empty">
                  你当前未勾选任何在持订阅（将按 {identity.label} 处理），可直接进入下一步或返回模块 B 勾选持仓。
                </p>
              ) : (
                activeHoldings.map((holdingId) => {
                  const asset = ratedAssets.find((a) => a.id === holdingId);
                  if (!asset) return null;
                  const fb = holdingFeedback[holdingId] ?? DEFAULT_FEEDBACK;
                  return (
                    <div key={holdingId} className="survey-holding-card">
                      <div className="survey-holding-head">
                        <strong>{asset.name}</strong>
                        <span>{asset.ticker}</span>
                      </div>
                      <div className="survey-inline-group">
                        <span>7. 月均配额利用率</span>
                        <div className="survey-seg">
                          {([
                            ['low', '<30% 过剩'],
                            ['comfort', '30–70% 舒适'],
                            ['high', '70–95% 高效'],
                            ['wall', '常 100% 撞墙'],
                          ] as [UtilizationBucket, string][]).map(([val, text]) => (
                            <button
                              key={val}
                              type="button"
                              className={fb.utilization === val ? 'is-active' : ''}
                              onClick={() => updateHoldingFeedback(holdingId, { utilization: val })}
                            >
                              {text}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="survey-inline-group">
                        <span>8. 近 30 天限流撞墙频率</span>
                        <div className="survey-seg">
                          {([
                            ['never', '从未'],
                            ['occasional', '偶尔 1–2 次'],
                            ['weekly', '每周 ≥1 次'],
                            ['daily', '几乎每天'],
                          ] as [ThrottleFreq, string][]).map(([val, text]) => (
                            <button
                              key={val}
                              type="button"
                              className={fb.throttleFreq === val ? 'is-active' : ''}
                              onClick={() => updateHoldingFeedback(holdingId, { throttleFreq: val })}
                            >
                              {text}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="survey-inline-group">
                        <span>9. 未公告规则收紧 / 疑似降智</span>
                        <div className="survey-seg">
                          {([
                            ['no', '否'],
                            ['suspected', '疑似存在'],
                            ['confirmed', '明确遭遇 (触发预警)'],
                          ] as [RuleShockStatus, string][]).map(([val, text]) => (
                            <button
                              key={val}
                              type="button"
                              className={fb.ruleShock === val ? 'is-active' : ''}
                              onClick={() => updateHoldingFeedback(holdingId, { ruleShock: val })}
                            >
                              {text}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {step === 3 && (
            <div className="survey-section">
              <div className="survey-field">
                <label className="survey-q-label">10. 选择你最依赖的 1 个主力订阅进行「涨价 20% 或配额砍半」护城河压测</label>
                <div className="survey-option-grid is-compact">
                  {ratedAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className={`survey-choice${primaryAssetId === asset.id ? ' is-selected' : ''}`}
                      onClick={() => setPrimaryAssetId(asset.id)}
                    >
                      {asset.shortName}
                    </button>
                  ))}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label">如果该订阅下月涨价 20% 或额度砍半，你的真实操作是？</label>
                <div className="survey-option-grid">
                  {([
                    ['keep', '依然续费 (强刚需护城河)'],
                    ['downgrade', '降级到更低档位'],
                    ['switch', '立刻清仓，切换至其他包月订阅'],
                    ['api', '立刻清仓，全面转回纯 API 按量计费'],
                  ] as [StressAction, string][]).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`survey-choice${stressAction === val ? ' is-selected' : ''}`}
                      onClick={() => setStressAction(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="survey-section">
              <div className="survey-field">
                <label className="survey-q-label">11. 未来 90 天多空共识投票（计算净多空指数 = 看涨% - 看跌%）</label>
                <div className="survey-vote-table">
                  {ratedAssets.map((asset) => {
                    const current = votes[asset.id] ?? 'skip';
                    return (
                      <div key={asset.id} className="survey-vote-row">
                        <div className="survey-vote-name">
                          <strong>{asset.shortName}</strong>
                          <span>{asset.rating}</span>
                        </div>
                        <div className="survey-seg">
                          {([
                            ['bull', '看涨'],
                            ['neutral', '中性'],
                            ['bear', '看跌'],
                            ['skip', '跳过'],
                          ] as [VoteDirection, string][]).map(([dir, txt]) => (
                            <button
                              key={dir}
                              type="button"
                              className={current === dir ? `is-active is-vote-${dir}` : ''}
                              onClick={() => setVotes((prev) => ({ ...prev, [asset.id]: dir }))}
                            >
                              {txt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label" htmlFor="survey-thesis-input">
                  12. 一句话投研逻辑（选填：核心催化剂或暴雷点）
                </label>
                <textarea
                  id="survey-thesis-input"
                  className="survey-textarea"
                  rows={2}
                  value={oneLineThesis}
                  onChange={(e) => setOneLineThesis(e.target.value)}
                  placeholder="例如：Ultra 降价叠加云盘股息托底最稳，但某厂改积分制后立刻清仓。"
                />
              </div>
            </div>
          )}
        </div>

        <div className="survey-footer">
          <button
            type="button"
            className="survey-btn-secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            上一步
          </button>
          <div className="survey-footer-right">
            {step < steps.length - 1 ? (
              <button
                type="button"
                className="survey-btn-primary"
                onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              >
                下一步 ({step + 1}/{steps.length})
              </button>
            ) : (
              <button
                type="button"
                className="survey-btn-primary"
                onClick={handleFinalSubmit}
              >
                提交普查并实时重算大盘
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
