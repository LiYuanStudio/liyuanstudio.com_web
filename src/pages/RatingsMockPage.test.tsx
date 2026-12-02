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
import { MARKET_INDICES, SUBSCRIPTION_ASSETS } from '../data/ratings-mock.js';

describe('RatingsMockPage and dynamic scoring engine', () => {
  it('renders composite index, sector indices, and all 7 V1.0 baseline subscriptions', () => {
    render(<RatingsMockPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'AI 订阅信用大盘' })).toBeInTheDocument();
    expect(screen.getAllByText('AI-CRI').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('CODE-IX')).toBeInTheDocument();
    expect(screen.getAllByText('DS-RF0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Google AI').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Claude').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ChatGPT').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Kimi Code').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('智谱 GLM').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('MiniMax M').length).toBeGreaterThanOrEqual(1);
  });

  it('switches to individual subscription detail and displays CreditWatch warning', () => {
    render(<RatingsMockPage />);
    const zhipuButtons = screen.getAllByRole('button', { name: /ZHIP-GL/ });
    fireEvent.click(zhipuButtons[0]);
    expect(screen.getByRole('heading', { level: 2, name: '智谱 GLM Coding Plan' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/强制下调两档/);
    expect(screen.getByText('四大核心信用维度 (满分 100)')).toBeInTheDocument();
  });

  it('toggles color scheme mode and triggers mass shock + reset baseline', () => {
    const { container } = render(<RatingsMockPage />);
    expect(container.querySelector('.color-mode-global')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '红涨青跌' }));
    expect(container.querySelector('.color-mode-cn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '模拟 200 份限流暴雷冲击' }));
    expect(screen.getByRole('status')).toHaveTextContent(/强制下调两档/);

    fireEvent.click(screen.getByRole('button', { name: '恢复 V1.0 基线' }));
    expect(screen.getByRole('status')).toHaveTextContent(/已恢复至 2026 年 11 月 V1.0 首期基线锚点快照/);
  });

  it('opens the 12-question survey drawer and recalculates live ratings on submit', () => {
    render(<RatingsMockPage />);
    fireEvent.click(screen.getByRole('button', { name: '参与 Q4 普查' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'E 多空共识' }));
    fireEvent.click(screen.getByRole('button', { name: '提交普查并实时重算大盘' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/真实持仓 1\.0/);
  });

  it('enforces anti-sybil speed threshold, observer isolation, and Bayesian shrinkage', () => {
    expect(scoreToGrade(89.4)).toBe('AA+');
    expect(scoreToGrade(65)).toBe('BBB-');
    expect(downgradeNotches('BB-', 2)).toBe('B');
    expect(applyBayesianShrinkage(40, 80, 0, 50)).toBe(80);
    expect(applyBayesianShrinkage(40, 80, 50, 50)).toBe(60);

    const config = { priorAnchorN0: 60, halfLifeDays: 30 as const, surveyWeightShare: 0.65 };

    // Speed trap (< 35s without demo bypass)
    const fast = applySurveySubmission(
      SUBSCRIPTION_ASSETS,
      MARKET_INDICES,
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
        elapsedSeconds: 12,
        bypassMinTimeForDemo: false,
      },
      config,
    );
    expect(fast.antiSybilStatus).toBe('flagged_speed');
    expect(fast.acceptedIntoOfficial).toBe(false);

    // Observer weight 0.0 does not move official score
    const obs = applySurveySubmission(
      SUBSCRIPTION_ASSETS,
      MARKET_INDICES,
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
    expect(obs.acceptedIntoOfficial).toBe(false);
    expect(obs.assets.find((a) => a.id === 'claude')?.score).toBe(
      SUBSCRIPTION_ASSETS.find((a) => a.id === 'claude')?.score,
    );

    // Shock simulation forces 2-notch downgrade
    const shock = simulateMassThrottleShock(SUBSCRIPTION_ASSETS, MARKET_INDICES, 'claude');
    const claudeAfter = shock.assets.find((a) => a.id === 'claude')!;
    expect(claudeAfter.dimensions.contractCredit).toBe(
      SUBSCRIPTION_ASSETS.find((a) => a.id === 'claude')!.dimensions.contractCredit - 15,
    );
    expect(claudeAfter.creditWatch?.severity).toBe('downgrade');
  });
});
