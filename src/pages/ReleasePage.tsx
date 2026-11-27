import { useEffect } from 'react';
import { useStaticSite } from '../site/context.js';
import {
  CollageCard,
  CollageGrid,
  ContentHubLayout,
  type HubTone,
} from '../components/ContentHub.js';
import { matchReleaseContentPath } from '../lib/news-path.js';
import type { NewsUpdate } from '../types.js';
import { NewsDetailPage } from './NewsDetailPage.js';

const TONES: HubTone[] = ['blue', 'green', 'pink', 'orange', 'ink', 'sand'];

function ReleaseIndex({ items: itemsProp }: { items?: NewsUpdate[] }) {
  const site = useStaticSite();
  const items = itemsProp ?? site?.content.news ?? [];

  useEffect(() => {
    document.title = '动态 | LiYuan Studio';
  }, []);

  return (
    <ContentHubLayout
      current="release"
      title="动态"
      description="产品更新、品牌动向与团队成长的一线消息。"
    >
      {items.length === 0 && <p className="hub-status">敬请期待</p>}
      <CollageGrid>
        {items.map((item, index) => (
          <CollageCard
            key={item._id || item.slug}
            href={`/release/${encodeURIComponent(item.slug)}/`}
            title={item.title}
            eyebrow={item.tag || 'News'}
            description={item.description}
            meta={item.date}
            image={item.image}
            tone={TONES[index % TONES.length]}
            ariaLabel={`阅读动态：${item.title}`}
          />
        ))}
      </CollageGrid>
    </ContentHubLayout>
  );
}

export function ReleasePage({ items }: { items?: NewsUpdate[] } = {}) {
  const site = useStaticSite();
  const slug = matchReleaseContentPath(site?.pathname ?? window.location.pathname);
  return slug ? <NewsDetailPage slug={slug} /> : <ReleaseIndex items={items} />;
}
