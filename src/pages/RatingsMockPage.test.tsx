import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { RatingsMockPage, getRatingAssetPath } from './RatingsMockPage.js';
import {
  applyBayesianShrinkage,
  applySurveySubmission,
  downgradeNotches,
  scoreToGrade,
  simulateMassThrottleShock,
} from '../lib/ratings-engine.js';
import { SUBSCRIPTION_ASSETS } from '../data/ratings-mock.js';
import { getSitePages } from '../site/pages.js';
import { siteFixture } from '../test/site-fixture.js';

describe('RatingsMockPage composite and dedicated sub-board routes', () => {
  it('renders composite K-line board with dedicated links to all 7 subscription sub-boards', () => {
    render(<RatingsMockPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'AI 订阅信用大盘' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '小时K' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '日K' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '周K' })).toBeInTheDocument();

    for (const asset of SUBSCRIPTION_ASSETS) {
      const link = screen.getByRole('link', { name: new RegExp(asset.ticker) });
      expect(link).toHaveAttribute('href', getRatingAssetPath(asset.id));
    }
  });

  it('keeps the exact 3 top-bar nav items unchanged and links the brand back to homepage', () => {
    render(<RatingsMockPage />);

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'LiYuan Studio 首页' })).toHaveAttribute('href', '/');

    const navigation = within(screen.getByRole('navigation', { name: '主导航' }));
    const navLinks = navigation.getAllByRole('link');
    expect(navLinks.map((link) => link.textContent)).toEqual(['产品', '动态', '博客']);
    expect(navigation.getByRole('link', { name: '产品' })).toHaveAttribute('href', '/products/');
    expect(navigation.getByRole('link', { name: '产品' })).toHaveAttribute('aria-current', 'page');
    expect(navigation.getByRole('link', { name: '动态' })).toHaveAttribute('href', '/release/');
    expect(navigation.getByRole('link', { name: '博客' })).toHaveAttribute('href', '/blog/');
  });

  it('registers /ratings/ and all 7 /ratings/<slug>/ static routes in getSitePages', () => {
    const paths = getSitePages(siteFixture).map((p) => p.pathname);
    expect(paths).toContain('/ratings/');
    for (const asset of SUBSCRIPTION_ASSETS) {
      expect(paths).toContain(`/ratings/${asset.id}/`);
    }
  });

  it('renders dedicated sub-board page with back-to-composite link and CreditWatch alert', () => {
    render(<RatingsMockPage assetSlug="zhipu-glm" />);
    expect(screen.getByRole('heading', { level: 1, name: '智谱 GLM Coding Plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← 信用大盘' })).toHaveAttribute('href', '/ratings/');
    expect(screen.getByRole('alert')).toHaveTextContent(/强制下调两档/);
    expect(screen.getByText('算力折现 PE')).toBeInTheDocument();
    expect(screen.getByText('90D 留存率')).toBeInTheDocument();
  });

  it('switches between 小时K, 日K, and 周K cleanly', () => {
    render(<RatingsMockPage assetSlug="google-ai" />);
    fireEvent.click(screen.getByRole('tab', { name: '小时K' }));
    expect(screen.getByRole('tab', { name: '小时K' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: '周K' }));
    expect(screen.getByRole('tab', { name: '周K' })).toHaveAttribute('aria-selected', 'true');
  });

  it('toggles color scheme, triggers shock demo, and resets baseline', () => {
    const { container } = render(<RatingsMockPage assetSlug="claude" />);
    expect(container.querySelector('.color-mode-cn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '青涨红跌' }));
    expect(container.querySelector('.color-mode-global')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '模拟 Claude 限流冲击' }));
    expect(screen.getByRole('status')).toHaveTextContent(/强降两档/);

    fireEvent.click(screen.getByRole('button', { name: '恢复基线' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('submits the 12-question survey drawer without exposing risk-control internals', () => {
    render(<RatingsMockPage assetSlug="google-ai" />);
    fireEvent.click(screen.getByRole('button', { name: '参与普查' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/防刷|权重|跳过 35s/);

    fireEvent.click(screen.getByRole('tab', { name: '未来预期' }));
    fireEvent.click(screen.getByRole('button', { name: '提交问卷' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/感谢参与/);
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
