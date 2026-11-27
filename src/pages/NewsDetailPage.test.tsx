import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StaticSiteContext } from '../site/context.js';
import { getNewsSlugFromPath, NewsDetailPage } from './NewsDetailPage.js';
import { expectNoAccessibilityViolations } from '../test/accessibility.js';
import type { PublicNews } from '../lib/public-content.js';

function renderDetail(slug: string | undefined, news: PublicNews[]) {
  return render(
    <StaticSiteContext.Provider
      value={{
        pathname: slug ? `/release/${slug}/` : '/release/',
        content: { version: 1, news, posts: [], authors: [] },
      }}
    >
      <NewsDetailPage slug={slug} />
    </StaticSiteContext.Provider>,
  );
}

describe('NewsDetailPage', () => {
  afterEach(() => {
    document.title = '';
  });

  it('renders a separate title, summary, and sanitized Markdown body', () => {
    const { container } = renderDetail('papyrus-desktop-ba13', [
      {
        title: 'Papyrus Desktop BA13 发布',
        description: '本次更新的摘要。',
        content: '## 主要更新\n\n- 会话历史\n\n<script>alert("x")</script>',
        tag: 'Papyrus Desktop',
        date: '2026-07-20',
        slug: 'papyrus-desktop-ba13',
      },
    ]);

    expect(screen.getByRole('heading', { name: 'Papyrus Desktop BA13 发布' })).toBeInTheDocument();
    expect(screen.getByText('本次更新的摘要。')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '主要更新' })).toBeInTheDocument();
    expect(screen.getByText('会话历史')).toBeInTheDocument();
    expect(container.querySelector('script')).not.toBeInTheDocument();
    expect(document.title).toBe('Papyrus Desktop BA13 发布 | LiYuan Studio');
  });

  it('falls back to the summary when content is empty', () => {
    renderDetail('legacy-update', [
      {
        title: 'Legacy update',
        description: 'Legacy summary',
        content: '',
        tag: 'News',
        date: '2026-01-01',
        slug: 'legacy-update',
      },
    ]);

    expect(screen.getAllByText('Legacy summary')).toHaveLength(2);
  });

  it('keeps safe links and hardens external Markdown links', () => {
    renderDetail('safe-links', [
      {
        title: '链接安全',
        description: '链接测试',
        content: [
          '[外部官网](https://example.com/docs)',
          '[站内产品](/products/)',
          '[邮件联系](mailto:hello@example.com)',
          '[危险链接](javascript:alert(1))',
        ].join('\n\n'),
        tag: '安全',
        date: '2026-07-30',
        slug: 'safe-links',
      },
    ]);

    const externalLink = screen.getByRole('link', { name: '外部官网' });
    expect(externalLink).toHaveAttribute('href', 'https://example.com/docs');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const internalLink = screen.getByRole('link', { name: '站内产品' });
    expect(internalLink).toHaveAttribute('href', '/products/');
    expect(internalLink).not.toHaveAttribute('target');

    const mailLink = screen.getByRole('link', { name: '邮件联系' });
    expect(mailLink).toHaveAttribute('href', 'mailto:hello@example.com');

    expect(screen.getByText('危险链接').closest('a')).not.toHaveAttribute('href');
  });

  it('shows invalid-address and missing states cleanly', () => {
    const { unmount } = renderDetail(undefined, []);
    expect(screen.getByRole('alert')).toHaveTextContent('动态地址无效。');
    unmount();

    renderDetail('missing-update', []);
    expect(screen.getByRole('alert')).toHaveTextContent('动态不存在或已下线。');
  });

  it('has no automated accessibility violations', async () => {
    const { container } = renderDetail('accessible-news', [
      {
        title: '无障碍动态',
        description: '动态摘要',
        content: '## 更新内容\n\n支持键盘浏览。',
        tag: '网站',
        date: '2026-07-21',
        slug: 'accessible-news',
      },
    ]);

    await expectNoAccessibilityViolations(container);
  });

  it('parses only valid news detail paths', () => {
    expect(getNewsSlugFromPath('/news/Product-Update/')).toBe('product-update');
    expect(getNewsSlugFromPath('/release/Product-Update/')).toBe('product-update');
    expect(getNewsSlugFromPath('/news/')).toBeNull();
    expect(getNewsSlugFromPath('/news/bad_slug/')).toBeNull();
  });
});
