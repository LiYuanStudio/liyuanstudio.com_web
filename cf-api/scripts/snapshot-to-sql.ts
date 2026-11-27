import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parsePublicContent } from '../../src/lib/public-content.js';

function sqlValue(value: string | number | null | undefined): string {
  if (value === undefined || value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

const { values } = parseArgs({
  options: {
    snapshot: { type: 'string', default: '.site-content/public.json' },
    out: { type: 'string', default: '.site-content/d1-import.sql' },
  },
});

const raw = JSON.parse(await readFile(resolve(values.snapshot), 'utf8'));
const content = parsePublicContent(raw);
const now = new Date().toISOString();
const statements: string[] = [
  '-- Generated idempotent Cloudflare D1 import from public content snapshot',
];

for (const author of content.authors) {
  statements.push(
    `INSERT INTO authors (username, display_name, avatar, bio, created_at, updated_at)
VALUES (${sqlValue(author.username)}, ${sqlValue(author.displayName)}, ${sqlValue(author.avatar ?? '')}, ${sqlValue(author.bio)}, ${sqlValue(now)}, ${sqlValue(now)})
ON CONFLICT(username) DO UPDATE SET
  display_name = excluded.display_name,
  avatar = excluded.avatar,
  bio = excluded.bio,
  updated_at = excluded.updated_at;`,
  );
}

for (const item of content.news) {
  statements.push(
    `INSERT INTO news (id, slug, title, description, content, tag, date, image, created_at, updated_at)
VALUES (${sqlValue(randomUUID())}, ${sqlValue(item.slug)}, ${sqlValue(item.title)}, ${sqlValue(item.description)}, ${sqlValue(item.content)}, ${sqlValue(item.tag)}, ${sqlValue(item.date)}, ${sqlValue(item.image ?? null)}, ${sqlValue(now)}, ${sqlValue(now)})
ON CONFLICT(slug) DO UPDATE SET
  title = excluded.title,
  description = excluded.description,
  content = excluded.content,
  tag = excluded.tag,
  date = excluded.date,
  image = excluded.image,
  updated_at = excluded.updated_at;`,
  );
}

for (const post of content.posts) {
  statements.push(
    `INSERT INTO blog_posts (
  id, blog_number, slug, title, excerpt, category, tags_json, content, image, read_time,
  author_username, status, visibility, published_at, created_at, updated_at
)
VALUES (
  ${sqlValue(randomUUID())}, ${sqlValue(post.blogNumber)}, ${sqlValue(post.slug)}, ${sqlValue(post.title)},
  ${sqlValue(post.excerpt)}, ${sqlValue(post.category)}, ${sqlValue(JSON.stringify(post.tags))}, ${sqlValue(post.content)},
  ${sqlValue(post.image ?? null)}, ${sqlValue(post.readTime ?? null)}, ${sqlValue(post.authorUsername)},
  'published', 'public', ${sqlValue(post.publishedAt ?? now)}, ${sqlValue(post.createdAt ?? now)}, ${sqlValue(post.updatedAt ?? now)}
)
ON CONFLICT(blog_number) DO UPDATE SET
  slug = excluded.slug,
  title = excluded.title,
  excerpt = excluded.excerpt,
  category = excluded.category,
  tags_json = excluded.tags_json,
  content = excluded.content,
  image = excluded.image,
  read_time = excluded.read_time,
  author_username = excluded.author_username,
  status = excluded.status,
  visibility = excluded.visibility,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at;`,
  );
}

const outPath = resolve(values.out);
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, statements.join('\n\n') + '\n', 'utf8');
console.log(`已生成 D1 导入 SQL：${content.authors.length} 位作者，${content.news.length} 条动态，${content.posts.length} 篇博客 -> ${outPath}`);
