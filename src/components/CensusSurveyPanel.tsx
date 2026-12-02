import { useEffect, useState } from 'react';
import type { SubscriptionAsset } from '../data/ratings-mock.js';
import type {
  RuleShockStatus,
  StressAction,
  SurveyHoldingFeedback,
  SurveySubmission,
  ThrottleFreq,
  UtilizationBucket,
  VoteDirection,
} from '../lib/ratings-engine.js';

const SCENARIO_OPTIONS = [
  '软件工程与 Agent 编程',
  '学术科研与长文阅读',
  '日常办公与写作',
  '图像视频音频多模态创作',
  '轻度日常问答',
] as const;

const SPEND_OPTIONS = [
  '0 元 (纯免费)',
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
  '5 小时以上',
] as const;

const CHURN_REASON_OPTIONS = [
  '性价比不如纯 API',
  '模型能力掉队或疑似降智',
  '触发限流墙太频繁',
  '中途涨价或改积分制',
  '额度用不完导致浪费',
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
  // Silently measure fill duration for backend risk-control without exposing thresholds in the UI.
  // 静默记录填写耗时交由风控引擎判定，绝不在前台暴露防刷规则或权重细节。
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [scenarios, setScenarios] = useState<string[]>(['软件工程与 Agent 编程']);
  const [monthlySpend, setMonthlySpend] = useState<string>('$51–$150');
  const [dailyHours, setDailyHours] = useState<string>('2–5 小时');
  const [activeHoldings, setActiveHoldings] = useState<string[]>(['claude', 'google-ai']);
  const [churnedLast90d, setChurnedLast90d] = useState<string[]>(['zhipu-glm']);
  const [churnReasons, setChurnReasons] = useState<string[]>(['中途涨价或改积分制']);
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
  const [oneLineThesis, setOneLineThesis] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setElapsedSeconds(0);
    setStep(0);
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
      bypassMinTimeForDemo: true,
    });
  };

  const steps = ['使用画像', '当前订阅', '使用体验', '价格敏感度', '未来预期'];

  return (
    <div className="survey-backdrop" role="dialog" aria-modal="true" aria-labelledby="survey-modal-title">
      <div className="survey-drawer">
        <div className="survey-header">
          <div>
            <h2 id="survey-modal-title">AI 订阅用户普查</h2>
            <p className="survey-subtitle">约 2 分钟完成，按你的真实付费与使用情况填写即可。</p>
          </div>
          <button type="button" className="survey-close" onClick={onClose} aria-label="关闭问卷">
            ×
          </button>
        </div>

        <div className="survey-step-tabs" role="tablist" aria-label="问卷步骤">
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
                <label className="survey-q-label">1. 主要使用场景（最多选 2 项）</label>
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
                <label className="survey-q-label">2. 当前月均 AI 总支出（含包月与 API 充值）</label>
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
                <label className="survey-q-label">3. 每日重度使用时长</label>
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
                <label className="survey-q-label">4. 当前正在生效的付费 AI 订阅</label>
                <div className="survey-option-grid is-compact">
                  {ratedAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className={`survey-choice${activeHoldings.includes(asset.id) ? ' is-selected' : ''}`}
                      onClick={() => toggleHolding(asset.id)}
                    >
                      <span>{asset.shortName}</span>
                      <span className="survey-choice-sub">{asset.pricingShort}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="survey-field">
                <label className="survey-q-label">5. 过去 90 天内主动退订过哪些订阅？</label>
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
                  <label className="survey-q-label">6. 最核心的退订原因（最多选 2 项）</label>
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
              <p className="survey-hint">请针对你当前正在使用的订阅填写近 30 天的实际体验。</p>
              {activeHoldings.length === 0 ? (
                <p className="survey-empty">当前未选择在用订阅，可直接进入下一步。</p>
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
                            ['low', '低于 30%'],
                            ['comfort', '30%–70%'],
                            ['high', '70%–95%'],
                            ['wall', '经常用满撞墙'],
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
                        <span>8. 近 30 天遇到限流的频率</span>
                        <div className="survey-seg">
                          {([
                            ['never', '从未'],
                            ['occasional', '偶尔 1–2 次'],
                            ['weekly', '每周 1 次以上'],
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
                        <span>9. 近 30 天是否遭遇未提前公告的规则收紧或服务降级？</span>
                        <div className="survey-seg">
                          {([
                            ['no', '否'],
                            ['suspected', '疑似存在'],
                            ['confirmed', '明确遭遇'],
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
                <label className="survey-q-label">10. 你目前最依赖的 1 个主力订阅是？</label>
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
                <label className="survey-q-label">如果该订阅下月涨价 20% 或配额砍半，你会怎么做？</label>
                <div className="survey-option-grid">
                  {([
                    ['keep', '依然续费'],
                    ['downgrade', '降级到更低档位'],
                    ['switch', '退订并切换至其他包月'],
                    ['api', '退订并改用纯按量 API'],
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
                <label className="survey-q-label">11. 未来 90 天对各家订阅的预期</label>
                <div className="survey-vote-table">
                  {ratedAssets.map((asset) => {
                    const current = votes[asset.id] ?? 'skip';
                    return (
                      <div key={asset.id} className="survey-vote-row">
                        <div className="survey-vote-name">
                          <strong>{asset.shortName}</strong>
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
                  12. 补充一句你最看好或最不看好的理由（选填）
                </label>
                <textarea
                  id="survey-thesis-input"
                  className="survey-textarea"
                  rows={2}
                  value={oneLineThesis}
                  onChange={(e) => setOneLineThesis(e.target.value)}
                  placeholder="可留空"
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
                提交问卷
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
