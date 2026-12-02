import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RatingsMockPage } from './RatingsMockPage.js';
import {
  applyBayesianShrinkage,
  applySurveySubmission,
  downgradeNotches,
  scoreToGrade,
  simulateMassThrottleShock,
} from '../lib/ratings-engine.js';
import { SUBSCRIPTION_ASSETS } from '../data/ratings-mock.js';

describe('RatingsMockPage dot-matrix K-line terminal', () => {
  it('renders composite K-line board and all 7 subscription sub-boards', () => {
    render(<RatingsMockPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'AI 订阅信用大盘' })).toBeInTheDocument();
    expect(screen.getByText('AI-CRI')).toBeInTheDocument();
    expect(screen.getByText('Google AI')).toBeInTheDocument();
    expect(screen.getByText('Claude')).toBeInTheDocument();
    expect(screen.getByText('ChatGPT')).toBeInTheDocument();
    expect(screen.getByText('Kimi Code')).toBeInTheDocument();
    expect(screen.getByText('智谱 GLM')).toBeInTheDocument();
    expect(screen.getByText('MiniMax M')).toBeInTheDocument();
    expect(screen.getAllByText('DeepSeek API').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('tab', { name: '小时K' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '日K' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '周K' })).toBeInTheDocument();
  });

  it('switches between 小时K, 日K, and 周K cleanly', () => {
    render(<RatingsMockPage />);
    fireEvent.click(screen.getByRole('tab', { name: '小时K' }));
    expect(screen.getByRole('tab', { name: '小时K' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: '周K' }));
    expect(screen.getByRole('tab', { name: '周K' })).toHaveAttribute('aria-selected', 'true');
  });

  it('switches to a subscription sub-board and shows its K-line header and CreditWatch line', () => {
    render(<RatingsMockPage />);
    fireEvent.click(screen.getByRole('button', { name: /ZHIP-GL/ }));
    expect(screen.getByRole('heading', { level: 1, name: '智谱 GLM Coding Plan' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/强制下调两档/);
  });

  it('toggles color scheme, triggers shock demo, and resets baseline', () => {
    const { container } = render(<RatingsMockPage />);
    expect(container.querySelector('.color-mode-cn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '青涨红跌' }));
    expect(container.querySelector('.color-mode-global')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '模拟问卷限流冲击' }));
    expect(screen.getByRole('status')).toHaveTextContent(/强降两档/);

    fireEvent.click(screen.getByRole('button', { name: '恢复基线' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('submits the 12-question survey drawer and recalculates live K-line and composite', () => {
    render(<RatingsMockPage />);
    fireEvent.click(screen.getByRole('button', { name: '参与普查' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'E 多空共识' }));
    fireEvent.click(screen.getByRole('button', { name: '提交普查并实时重算大盘' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/最新 K 线与大盘已实时重算/);
  });

  it('enforces anti-sybil guard, observer isolation, and forced 2-notch downgrade', () => {
    expect(scoreToGrade(89.4)).toBe('AA+');
    expect(scoreToGrade(65)).toBe('BBB-');
    expect(downgradeNotches('BB-', 2)).toBe('B');
    expect(applyBayesianShrinkage(40, 80, 50, 50)).toBe(60);

    const config = { priorAnchorN0: 60, halfLifeDays: 30 as const, surveyWeightShare: 0.65 };

    const fast = applySurveySubmission(
      SUBSCRIPTION_ASSETS,
      {
        scenarios: [],
        monthlySpend: '$21–$50',
        dailyHours: '0.5–2 小时',
        activeHoldings: ['claude'],
        churnedLast90d: [],
        churnReasons: [],
        holdingFeedback: {},
        primaryAssetId: 'claude',
        stressAction: 'keep',
        votes: { claude: 'bull', 'google-ai': 'neutral' },
        oneLineThesis: '',
        elapsedSeconds: 10,
        bypassMinTimeForDemo: false,
      },
      config,
    );
    expect(fast.antiSybilStatus).toBe('flagged_speed');

    const obs = applySurveySubmission(
      SUBSCRIPTION_ASSETS,
      {
        scenarios: [],
        monthlySpend: '0 元 (纯白嫖)',
        dailyHours: '少于 30 分钟',
        activeHoldings: [],
        churnedLast90d: [],
        churnReasons: [],
        holdingFeedback: {},
        primaryAssetId: 'claude',
        stressAction: 'api',
        votes: { claude: 'bear', 'google-ai': 'bull' },
        oneLineThesis: '',
        elapsedSeconds: 60,
      },
      config,
    );
    expect(obs.identityWeight).toBe(0);
    expect(obs.assets.find((a) => a.id === 'claude')?.score).toBe(
      SUBSCRIPTION_ASSETS.find((a) => a.id === 'claude')?.score,
    );

    const shock = simulateMassThrottleShock(SUBSCRIPTION_ASSETS, 'claude');
    expect(shock.assets.find((a) => a.id === 'claude')?.creditWatch?.severity).toBe('downgrade');
  });
});
