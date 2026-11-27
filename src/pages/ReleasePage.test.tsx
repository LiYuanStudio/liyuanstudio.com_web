import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StaticSiteContext } from '../site/context.js';
import { ReleasePage } from './ReleasePage.js';
import { expectNoAccessibilityViolations } from '../test/accessibility.js';
import type { PublicNews } from '../lib/public-content.js';

function renderRelease(pathname: string, news: PublicNews[] = []) {
  return render(
    <StaticSiteContext.Provider
      value={{
        pathname,
        content: { version: 1, news, posts: [], authors: [] },
      }}
    >
      <ReleasePage />
    </StaticSiteContext.Provider>,
  );
}

describe('ReleasePage', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/release/');
    document.title = '';
  });

  afterEach(() => {
    document.title = '';
  });

  it('renders release cards with canonical detail links and selects navigation item', async () => {
    const { container } = renderRelease('/release/', [
      {
        slug: 'product-update',
        title: '产品更新',
        description: '本次更新的主要内容。',
        content: '## 更新内容',
        tag: '产品',
        date: '2026-07-25',
        image: 'https://images.example.com/release.png',
      },
      {
        slug: 'studio-news',
        title: '工作室动态',
        description: '工作室的最新消息。',
        content: '',
        tag: '品牌',
        date: '2026-07-24',
      },
    ]);

    expect(document.title).toBe('动态 | LiYuan Studio');
    const navigation = within(screen.getByRole('navigation', { name: '主导航' }));
    expect(navigation.getByRole('link', { name: '动态' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('产品更新')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '阅读动态：产品更新' })).toHaveAttribute('href', '/release/product-update/');
    expect(screen.getByRole('link', { name: '阅读动态：工作室动态' })).toHaveAttribute('href', '/release/studio-news/');
    expect(container.querySelector('img[src="https://images.example.com/release.png"]')).toBeInTheDocument();
    await expectNoAccessibilityViolations(container);
  });

  it('renders empty state when no news exist', () => {
    renderRelease('/release/', []);
    expect(screen.getByText('敬请期待')).toBeInTheDocument();
  });

  it('delegates canonical detail paths to the news detail page', () => {
    renderRelease('/release/product-update/', [
      {
        slug: 'product-update',
        title: '产品更新',
        description: '完整动态摘要。',
        content: '## 更新内容',
        tag: '产品',
        date: '2026-07-25',
      },
    ]);

    expect(screen.getByRole('heading', { name: '产品更新' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '更新内容' })).toBeInTheDocument();
  });
});
