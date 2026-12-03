import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, Footer, News, Blog, MaskedHeading, clamp, lerp, easeInOutCubic } from './App.js';
import type { BlogPost, NewsUpdate } from './types.js';
import { StaticSiteContext } from './site/context.js';
import { expectNoAccessibilityViolations } from './test/accessibility.js';

function renderApp(news: NewsUpdate[] = [], posts: BlogPost[] = []) {
  return render(
    <StaticSiteContext.Provider
      value={{
        pathname: '/',
        content: {
          version: 1,
          news: news.map((n) => ({ ...n, content: n.content ?? '' })),
          posts: posts.map((p) => ({
            ...p,
            excerpt: p.excerpt ?? '',
            category: p.category ?? '',
            status: 'published',
            visibility: 'public',
          })),
          authors: [],
        },
      }}
    >
      <App />
    </StaticSiteContext.Provider>,
  );
}

describe('App (static public homepage)', () => {
  it('renders the hero, products, news and blog sections without account UI', () => {
    const { container } = renderApp();

    expect(container.querySelector('#hero-title')).toBeInTheDocument();
    expect(container.querySelector('#hero-title')).toHaveClass('fixed-blue-period');
    const products = screen.getByRole('region', { name: '产品' });
    const productCards = within(products).getAllByRole('article');
    expect(productCards).toHaveLength(2);
    expect(within(productCards[0]).getByRole('heading', { name: 'AI 订阅信用大盘' })).toBeInTheDocument();
    expect(within(productCards[0]).getByRole('link', { name: '查看详情 →' })).toHaveAttribute('href', '/ratings/');
    expect(within(productCards[1]).getByRole('heading', { name: 'Papyrus Desktop' })).toBeInTheDocument();
    expect(within(productCards[1]).getByRole('link', { name: '查看详情 →' })).toHaveAttribute('href', '/products/papyrusdesktop/');
    expect(container.querySelector('#news-title')).toBeInTheDocument();
    expect(container.querySelector('#blog-title')).toBeInTheDocument();
    expect(screen.getByText('敬请期待')).toBeInTheDocument();
    expect(screen.getByText('暂无博客内容。')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /登录|注册|工作台/ })).not.toBeInTheDocument();
  });

  it('links the primary navigation and section CTAs strictly to public hubs', () => {
    renderApp();
    const navigation = within(screen.getByRole('navigation', { name: '主导航' }));

    expect(navigation.getByRole('link', { name: '产品' })).toHaveAttribute('href', '/products/');
    expect(navigation.getByRole('link', { name: '动态' })).toHaveAttribute('href', '/release/');
    expect(navigation.getByRole('link', { name: '博客' })).toHaveAttribute('href', '/blog/');
    expect(navigation.getAllByRole('link')).toHaveLength(4); // brand + 3 hubs

    const sectionLinks = screen.getAllByRole('link', { name: /查看更多/ });
    expect(sectionLinks.map((link) => link.getAttribute('href'))).toEqual(['/release/', '/blog/']);
  });

  it('opens and closes the mobile navigation accessibly', async () => {
    const user = userEvent.setup();
    renderApp();

    const menuButton = screen.getByRole('button', { name: '打开主菜单' });
    const menu = document.querySelector('#main-nav-menu');

    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menu).not.toHaveClass('nav-menu-open');

    await user.click(menuButton);

    expect(screen.getByRole('button', { name: '关闭主菜单' })).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toHaveClass('nav-menu-open');
    expect(within(menu as HTMLElement).getByRole('link', { name: '产品' })).toHaveAttribute('href', '/products/');
    expect(within(menu as HTMLElement).getByRole('link', { name: '博客' })).toHaveAttribute('href', '/blog/');

    await user.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: '打开主菜单' })).toHaveAttribute('aria-expanded', 'false');
    expect(menu).not.toHaveClass('nav-menu-open');
    expect(menuButton).toHaveFocus();
  });

  it('closes the mobile navigation when clicking outside it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: '打开主菜单' }));
    expect(document.querySelector('#main-nav-menu')).toHaveClass('nav-menu-open');

    await user.click(screen.getByRole('heading', { name: '打造「有生机的科技」' }));

    expect(document.querySelector('#main-nav-menu')).not.toHaveClass('nav-menu-open');
  });

  it('settles the navigation when the products section reaches the header', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: '主导航' });
    const products = document.querySelector('#products');
    if (!products) throw new Error('Missing products section');
    const productsRect = vi.spyOn(products, 'getBoundingClientRect');

    productsRect.mockReturnValue({ top: 20 } as DOMRect);
    window.dispatchEvent(new Event('scroll'));
    expect(nav).toHaveClass('nav-settled');

    productsRect.mockReturnValue({ top: 1000 } as DOMRect);
    window.dispatchEvent(new Event('scroll'));
    expect(nav).not.toHaveClass('nav-settled');
  });

  it('has no automated accessibility violations in the loaded empty state', async () => {
    const { container } = renderApp();
    await expectNoAccessibilityViolations(container);
  });
});

describe('utilities', () => {
  it('clamp restricts values to the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('lerp interpolates between values', () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 1)).toBe(10);
    expect(lerp(0, 10, 0.5)).toBe(5);
  });

  it('easeInOutCubic produces correct easing', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625);
    expect(easeInOutCubic(0.75)).toBeCloseTo(0.9375);
  });
});

describe('Footer', () => {
  it('renders brand, links and copyright', () => {
    render(<Footer />);
    expect(screen.getByRole('link', { name: 'LiYuan Studio 首页' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'AI 订阅信用大盘' })).toHaveAttribute('href', '/ratings/');
    expect(screen.getByText('打造「有生机的科技」')).toBeInTheDocument();
    expect(screen.getByLabelText('GitHub')).toBeInTheDocument();
    expect(screen.getByText(/© \d{4} LiYuan Studio/)).toBeInTheDocument();
  });
});

describe('News component', () => {
  it('renders heading and empty placeholder', () => {
    render(<News items={[]} />);
    expect(screen.getByRole('heading', { name: '最新动态' })).toBeInTheDocument();
    expect(screen.getByText('敬请期待')).toBeInTheDocument();
  });

  it('renders news cards and limits preview to 3 items', () => {
    const items = Array.from({ length: 4 }, (_, index) => ({
      slug: `news-${index + 1}`,
      title: `News ${index + 1}`,
      description: `Summary ${index + 1}`,
      tag: '产品',
      date: `2026-06-0${index + 1}`,
    }));
    render(<News items={items} />);

    expect(screen.getByText('News 1')).toBeInTheDocument();
    expect(screen.getByText('News 3')).toBeInTheDocument();
    expect(screen.queryByText('News 4')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '阅读全文' })[0]).toHaveAttribute('href', '/release/news-1/');
  });
});

describe('Blog component', () => {
  const SAMPLE_POSTS: BlogPost[] = Array.from({ length: 4 }, (_, index) => ({
    title: `Blog ${index + 1}`,
    excerpt: `Summary ${index + 1}`,
    category: 'Tech',
    readTime: '4 min',
    blogNumber: 50 + index,
    slug: `blog-${index + 1}`,
    content: `Body ${index + 1}`,
    tags: [],
    authorUsername: 'LA',
    authorDisplayName: 'LA',
    status: 'published',
    visibility: 'public',
    publishedAt: '2026-06-21T00:00:00.000Z',
  }));

  it('renders static blog cards and limits homepage preview to 3 posts', () => {
    render(<Blog posts={SAMPLE_POSTS} />);
    expect(screen.getByRole('heading', { name: '博客' })).toBeInTheDocument();
    expect(screen.getByText('Blog 1')).toBeInTheDocument();
    expect(screen.getByText('Blog 3')).toBeInTheDocument();
    expect(screen.queryByText('Blog 4')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '阅读' })[0]).toHaveAttribute('href', '/LA/50/');
  });

  it('shows empty status when no posts exist', () => {
    render(<Blog posts={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('暂无博客内容。');
  });
});

describe('MaskedHeading', () => {
  it('renders the heading text once', () => {
    render(<MaskedHeading as="h2">Heading</MaskedHeading>);
    expect(screen.getAllByText('Heading')).toHaveLength(1);
  });

  it('supports custom classes for the fixed blue period', () => {
    const { container } = render(
      <MaskedHeading as="h1" className="fixed-blue-period">
        Hero
      </MaskedHeading>,
    );
    expect(container.querySelector('.masked-heading')).toHaveClass('fixed-blue-period');
  });

  it('supports function refs', () => {
    const fnRef = vi.fn();
    render(
      <MaskedHeading as="h2" ref={fnRef}>
        Function Ref
      </MaskedHeading>,
    );
    expect(fnRef).toHaveBeenCalled();
  });
});
