import { useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { useStaticSite } from '../site/context.js';
import { matchNewsContentPath, matchReleaseContentPath } from '../lib/news-path.js';
import type { NewsUpdate } from '../types.js';
import { SiteFooter } from '../components/SiteFooter.js';
import './news-detail.css';

const MARKDOWN_SANITIZE_SCHEMA = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  tagNames: (defaultSchema.tagNames ?? []).filter((tag) => tag !== 'iframe' && tag !== 'script'),
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), 'target', 'rel'],
    img: ['src', 'alt', 'title'],
  },
};

export function getNewsSlugFromPath(pathname: string): string | null {
  return matchReleaseContentPath(pathname) ?? matchNewsContentPath(pathname);
}

export function NewsMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA]]}
      components={{
        a({ href, children, node: _node, ...props }) {
          const isExternal = Boolean(href && /^https?:\/\//i.test(href));
          return (
            <a
              {...props}
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
            >
              {children}
            </a>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

export function NewsDetailPage({
  slug: slugOverride,
  item: itemOverride,
}: {
  slug?: string;
  item?: NewsUpdate | null;
} = {}) {
  const site = useStaticSite();
  const slug = slugOverride ?? getNewsSlugFromPath(site?.pathname ?? window.location.pathname);
  const item = itemOverride !== undefined
    ? itemOverride
    : (slug ? site?.content.news.find((entry) => entry.slug === slug) ?? null : null);

  useEffect(() => {
    if (item) {
      document.title = `${item.title} | LiYuan Studio`;
    }
  }, [item]);

  return (
    <div className="news-detail-page ly-dot-surface">
      <nav className="news-detail-nav" aria-label="动态导航">
        <a className="news-detail-brand" href="/">
          <img src="/brand/liyuan-wordmark.svg" alt="LiYuan Studio" />
        </a>
        <a className="news-detail-back" href="/release/">返回最新动态</a>
      </nav>

      <main className="news-detail-main" id="main-content" tabIndex={-1}>
        {!item ? (
          <div className="news-detail-empty" role="alert">
            <h1>无法加载动态</h1>
            <p>{slug ? '动态不存在或已下线。' : '动态地址无效。'}</p>
            <a href="/release/">返回最新动态</a>
          </div>
        ) : (
          <article>
            <header className="news-detail-header">
              <span className="news-detail-tag">{item.tag}</span>
              <h1>{item.title}</h1>
              <p className="news-detail-date">{item.date}</p>
              <p className="news-detail-summary">{item.description}</p>
            </header>
            <div className="news-detail-content">
              <NewsMarkdown content={item.content?.trim() || item.description} />
            </div>
          </article>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
