import { parsePublicContent, type PublicAuthor, type PublicContent, type PublicNews, type PublicPost } from '../../src/lib/public-content.js';

export interface NewsRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  content: string;
  tag: string;
  date: string;
  image?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthorRecord {
  username: string;
  displayName: string;
  avatar: string;
  bio: string;
  createdAt: string;
  updatedAt: string;
}

export interface BlogRecord {
  id: string;
  blogNumber: number;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  tags: string[];
  content: string;
  image?: string;
  readTime?: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar?: string;
  status: 'draft' | 'published';
  visibility: 'public' | 'unlisted';
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRecord {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'tester';
  createdAt: string;
  updatedAt: string;
}

export class ValidationError extends Error {
  status: 400 | 404 | 409;
  constructor(message: string, status: 400 | 404 | 409 = 400) {
    super(message);
    this.status = status;
  }
}

const SLUG_RE = /^[a-zA-Z0-9-]{2,100}$/;
const BLOG_SLUG_RE = /^[a-zA-Z0-9-]{2,64}$/;
const USERNAME_RE = /^[a-zA-Z0-9_-]{2,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVED_USERNAMES = new Set([
  'api', 'admin', 'blog', 'news', 'release', 'products', 'profile', 'me',
  'login', 'register', 'forgot-password', 'reset-password', 'static-site',
  'site-content', 'assets', 'brand', 'icons', 'images', 'png', '404',
]);

function requireText(value: unknown, label: string, max: number, optional = false): string {
  if (optional && (value === undefined || value === null || value === '')) return '';
  if (typeof value !== 'string') throw new ValidationError(`${label}格式无效`);
  const trimmed = value.trim();
  if (!optional && !trimmed) throw new ValidationError(`${label}不能为空`);
  if (trimmed.length > max) throw new ValidationError(`${label}长度不能超过 ${max} 个字符`);
  return trimmed;
}

function validateImageUrl(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const candidate = requireText(value, '图片地址', 400_000);
  if (/^\/(?!\/)/.test(candidate) || /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(candidate)) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new ValidationError('图片地址必须是安全的 HTTP(S) 或站内路径');
    }
    return candidate;
  } catch {
    throw new ValidationError('图片地址无效');
  }
}

function deriveSlug(input: string, maxLen: number): string {
  const normalized = input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
  if (normalized.length >= 2) return normalized;
  return `item-${Date.now().toString(36)}`;
}

function estimateReadTime(content: string): string {
  const plain = content.replace(/[#>*_`[\]()!~|-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const minutes = Math.max(1, Math.ceil(plain.length / 400));
  return `${minutes} 分钟阅读`;
}

function deriveExcerpt(content: string): string {
  const plain = content.replace(/[#>*_`[\]()!~|-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.slice(0, 160);
}

export function validateEmail(value: unknown): string {
  const email = requireText(value, '邮箱', 160).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ValidationError('邮箱格式无效');
  return email;
}

export function validatePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw new ValidationError('密码长度需在 10 到 128 位之间');
  }
  return value;
}

function mapNewsRow(row: Record<string, unknown>): NewsRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    description: String(row.description ?? ''),
    content: String(row.content ?? ''),
    tag: String(row.tag ?? ''),
    date: String(row.date),
    image: row.image ? String(row.image) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAuthorRow(row: Record<string, unknown>): AuthorRecord {
  return {
    username: String(row.username),
    displayName: String(row.display_name),
    avatar: String(row.avatar ?? ''),
    bio: String(row.bio ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function parseTagsJson(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

function mapBlogRow(row: Record<string, unknown>): BlogRecord {
  return {
    id: String(row.id),
    blogNumber: Number(row.blog_number),
    slug: String(row.slug),
    title: String(row.title),
    excerpt: String(row.excerpt ?? ''),
    category: String(row.category ?? ''),
    tags: parseTagsJson(row.tags_json),
    content: String(row.content),
    image: row.image ? String(row.image) : undefined,
    readTime: row.read_time ? String(row.read_time) : undefined,
    authorUsername: String(row.author_username),
    authorDisplayName: String(row.author_display_name ?? row.author_username),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : undefined,
    status: row.status === 'published' ? 'published' : 'draft',
    visibility: row.visibility === 'unlisted' ? 'unlisted' : 'public',
    publishedAt: row.published_at ? String(row.published_at) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed/i.test(error.message);
}

// --- Public reads ---

export async function listNews(db: D1Database): Promise<NewsRecord[]> {
  const { results } = await db
    .prepare('SELECT id, slug, title, description, content, tag, date, image, created_at, updated_at FROM news ORDER BY date DESC, created_at DESC')
    .all<Record<string, unknown>>();
  return results.map(mapNewsRow);
}

export async function getNewsBySlug(db: D1Database, slug: string): Promise<NewsRecord | null> {
  const row = await db
    .prepare('SELECT id, slug, title, description, content, tag, date, image, created_at, updated_at FROM news WHERE slug = ?')
    .bind(slug)
    .first<Record<string, unknown>>();
  return row ? mapNewsRow(row) : null;
}

export async function listAuthors(db: D1Database): Promise<AuthorRecord[]> {
  const { results } = await db
    .prepare('SELECT username, display_name, avatar, bio, created_at, updated_at FROM authors ORDER BY username ASC')
    .all<Record<string, unknown>>();
  return results.map(mapAuthorRow);
}

export async function listBlogPosts(db: D1Database, onlyPublic: boolean): Promise<BlogRecord[]> {
  const whereClause = onlyPublic ? "WHERE b.status = 'published' AND b.visibility = 'public'" : '';
  const { results } = await db
    .prepare(
      `SELECT b.id, b.blog_number, b.slug, b.title, b.excerpt, b.category, b.tags_json,
              b.content, b.image, b.read_time, b.author_username,
              a.display_name AS author_display_name, a.avatar AS author_avatar,
              b.status, b.visibility, b.published_at, b.created_at, b.updated_at
       FROM blog_posts b
       JOIN authors a ON a.username = b.author_username
       ${whereClause}
       ORDER BY COALESCE(b.published_at, b.created_at) DESC, b.blog_number DESC`,
    )
    .all<Record<string, unknown>>();
  return results.map(mapBlogRow);
}

export async function getPublicBlogPost(db: D1Database, authorUsername: string, blogNumber: number): Promise<BlogRecord | null> {
  const row = await db
    .prepare(
      `SELECT b.id, b.blog_number, b.slug, b.title, b.excerpt, b.category, b.tags_json,
              b.content, b.image, b.read_time, b.author_username,
              a.display_name AS author_display_name, a.avatar AS author_avatar,
              b.status, b.visibility, b.published_at, b.created_at, b.updated_at
       FROM blog_posts b
       JOIN authors a ON a.username = b.author_username
       WHERE b.author_username = ? AND b.blog_number = ? AND b.status = 'published' AND b.visibility = 'public'`,
    )
    .bind(authorUsername, blogNumber)
    .first<Record<string, unknown>>();
  return row ? mapBlogRow(row) : null;
}

export async function exportPublicSiteContent(db: D1Database): Promise<PublicContent> {
  const [newsRows, blogRows, authorRows] = await Promise.all([
    listNews(db),
    listBlogPosts(db, true),
    listAuthors(db),
  ]);

  const news: PublicNews[] = newsRows.map((item) => ({
    title: item.title,
    description: item.description,
    content: item.content,
    tag: item.tag,
    date: item.date,
    image: item.image,
    slug: item.slug,
  }));

  const posts: PublicPost[] = blogRows.map((post) => ({
    title: post.title,
    excerpt: post.excerpt,
    category: post.category,
    tags: post.tags,
    blogNumber: post.blogNumber,
    slug: post.slug,
    content: post.content,
    image: post.image,
    readTime: post.readTime,
    authorUsername: post.authorUsername,
    authorDisplayName: post.authorDisplayName,
    authorAvatar: post.authorAvatar || undefined,
    status: 'published',
    visibility: 'public',
    publishedAt: post.publishedAt,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  }));

  const authors: PublicAuthor[] = authorRows.map((author) => ({
    username: author.username,
    displayName: author.displayName,
    avatar: author.avatar || undefined,
    bio: author.bio,
  }));

  return parsePublicContent({ version: 1, news, posts, authors });
}

// --- Admin writes: News ---

export async function createNews(db: D1Database, raw: Record<string, unknown>): Promise<NewsRecord> {
  const title = requireText(raw.title, '标题', 200);
  const description = requireText(raw.description, '摘要', 2000, true);
  const content = requireText(raw.content, '正文', 100_000, true);
  const tag = requireText(raw.tag, '标签', 100, true) || '动态';
  const date = requireText(raw.date, '日期', 100, true) || new Date().toISOString().slice(0, 10);
  const image = validateImageUrl(raw.image) ?? null;
  const rawSlug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim().toLowerCase() : deriveSlug(title, 80);
  if (!SLUG_RE.test(rawSlug)) throw new ValidationError('动态 Slug 仅支持 2-100 位字母、数字和连字符');

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO news (id, slug, title, description, content, tag, date, image, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, rawSlug, title, description, content, tag, date, image, now, now)
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ValidationError('该动态 Slug 已存在', 409);
    throw error;
  }

  return (await getNewsBySlug(db, rawSlug))!;
}

export async function updateNews(db: D1Database, slug: string, raw: Record<string, unknown>): Promise<NewsRecord> {
  const existing = await getNewsBySlug(db, slug);
  if (!existing) throw new ValidationError('动态不存在', 404);

  const title = raw.title !== undefined ? requireText(raw.title, '标题', 200) : existing.title;
  const description = raw.description !== undefined ? requireText(raw.description, '摘要', 2000, true) : existing.description;
  const content = raw.content !== undefined ? requireText(raw.content, '正文', 100_000, true) : existing.content;
  const tag = raw.tag !== undefined ? requireText(raw.tag, '标签', 100, true) : existing.tag;
  const date = raw.date !== undefined ? requireText(raw.date, '日期', 100) : existing.date;
  const image = raw.image !== undefined ? (validateImageUrl(raw.image) ?? null) : (existing.image ?? null);
  const nextSlug = raw.slug !== undefined ? requireText(raw.slug, 'Slug', 100).toLowerCase() : existing.slug;
  if (!SLUG_RE.test(nextSlug)) throw new ValidationError('动态 Slug 仅支持 2-100 位字母、数字和连字符');

  const now = new Date().toISOString();
  try {
    await db
      .prepare(
        `UPDATE news SET slug = ?, title = ?, description = ?, content = ?, tag = ?, date = ?, image = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(nextSlug, title, description, content, tag, date, image, now, existing.id)
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ValidationError('目标动态 Slug 已存在', 409);
    throw error;
  }

  return (await getNewsBySlug(db, nextSlug))!;
}

export async function deleteNews(db: D1Database, slug: string): Promise<void> {
  const result = await db.prepare('DELETE FROM news WHERE slug = ?').bind(slug).run();
  if (!result.meta.changes) throw new ValidationError('动态不存在', 404);
}

// --- Admin writes: Authors ---

export async function upsertAuthor(db: D1Database, raw: Record<string, unknown>, targetUsername?: string): Promise<AuthorRecord> {
  const username = targetUsername ?? requireText(raw.username, '用户名', 32);
  if (!USERNAME_RE.test(username) || RESERVED_USERNAMES.has(username.toLowerCase())) {
    throw new ValidationError('作者用户名无效或与保留路径冲突');
  }
  const displayName = requireText(raw.displayName, '显示名称', 40);
  const avatar = validateImageUrl(raw.avatar) ?? '';
  const bio = requireText(raw.bio, '个人简介', 120, true);
  const now = new Date().toISOString();

  if (targetUsername) {
    const result = await db
      .prepare('UPDATE authors SET display_name = ?, avatar = ?, bio = ?, updated_at = ? WHERE username = ?')
      .bind(displayName, avatar, bio, now, targetUsername)
      .run();
    if (!result.meta.changes) throw new ValidationError('作者不存在', 404);
  } else {
    try {
      await db
        .prepare('INSERT INTO authors (username, display_name, avatar, bio, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(username, displayName, avatar, bio, now, now)
        .run();
    } catch (error) {
      if (isUniqueConstraintError(error)) throw new ValidationError('该作者用户名已存在', 409);
      throw error;
    }
  }

  const row = await db
    .prepare('SELECT username, display_name, avatar, bio, created_at, updated_at FROM authors WHERE username = ?')
    .bind(username)
    .first<Record<string, unknown>>();
  return mapAuthorRow(row!);
}

export async function deleteAuthor(db: D1Database, username: string): Promise<void> {
  const postCount = await db
    .prepare('SELECT COUNT(*) AS count FROM blog_posts WHERE author_username = ?')
    .bind(username)
    .first<{ count: number }>();
  if ((postCount?.count ?? 0) > 0) {
    throw new ValidationError('该作者名下仍有博客文章，请先迁移或删除文章', 409);
  }
  const result = await db.prepare('DELETE FROM authors WHERE username = ?').bind(username).run();
  if (!result.meta.changes) throw new ValidationError('作者不存在', 404);
}

// --- Admin writes: Blog Posts ---

function parseTagsInput(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,，]/u)
      : [];
  const tags = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  if (tags.length > 8) throw new ValidationError('标签最多 8 个');
  for (const tag of tags) {
    if (tag.length > 20) throw new ValidationError('单个标签长度不能超过 20 个字符');
  }
  return Array.from(new Set(tags));
}

async function getBlogById(db: D1Database, id: string): Promise<BlogRecord | null> {
  const row = await db
    .prepare(
      `SELECT b.id, b.blog_number, b.slug, b.title, b.excerpt, b.category, b.tags_json,
              b.content, b.image, b.read_time, b.author_username,
              a.display_name AS author_display_name, a.avatar AS author_avatar,
              b.status, b.visibility, b.published_at, b.created_at, b.updated_at
       FROM blog_posts b
       JOIN authors a ON a.username = b.author_username
       WHERE b.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  return row ? mapBlogRow(row) : null;
}

export async function createBlogPost(db: D1Database, raw: Record<string, unknown>): Promise<BlogRecord> {
  const title = requireText(raw.title, '标题', 80);
  const content = requireText(raw.content, '正文', 100_000);
  const excerpt = requireText(raw.excerpt, '摘要', 200, true) || deriveExcerpt(content);
  const category = requireText(raw.category, '分类', 32, true);
  const tags = parseTagsInput(raw.tags);
  const image = validateImageUrl(raw.image) ?? null;
  const readTime = requireText(raw.readTime, '阅读时长', 32, true) || estimateReadTime(content);
  const authorUsername = requireText(raw.authorUsername, '作者用户名', 32);
  const status = raw.status === 'published' ? 'published' : 'draft';
  const visibility = raw.visibility === 'unlisted' ? 'unlisted' : 'public';
  const slug = typeof raw.slug === 'string' && raw.slug.trim()
    ? raw.slug.trim().toLowerCase()
    : deriveSlug(title, 64);
  if (!BLOG_SLUG_RE.test(slug)) throw new ValidationError('博客 Slug 仅支持 2-64 位字母、数字和连字符');

  const authorExists = await db.prepare('SELECT username FROM authors WHERE username = ?').bind(authorUsername).first();
  if (!authorExists) throw new ValidationError('指定的作者不存在', 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const publishedAt = status === 'published' ? now : null;

  // Allocate next blog_number atomically in SQL. 在 SQL 中原子分配下一个文章编号。
  try {
    await db
      .prepare(
        `INSERT INTO blog_posts (
          id, blog_number, slug, title, excerpt, category, tags_json, content, image, read_time,
          author_username, status, visibility, published_at, created_at, updated_at
        )
        SELECT ?, COALESCE(MAX(blog_number), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        FROM blog_posts`,
      )
      .bind(
        id, slug, title, excerpt, category, JSON.stringify(tags), content, image, readTime,
        authorUsername, status, visibility, publishedAt, now, now,
      )
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ValidationError('该作者下已存在相同的博客 Slug', 409);
    throw error;
  }

  return (await getBlogById(db, id))!;
}

export async function updateBlogPost(db: D1Database, id: string, raw: Record<string, unknown>): Promise<BlogRecord> {
  const existing = await getBlogById(db, id);
  if (!existing) throw new ValidationError('博客文章不存在', 404);

  const title = raw.title !== undefined ? requireText(raw.title, '标题', 80) : existing.title;
  const content = raw.content !== undefined ? requireText(raw.content, '正文', 100_000) : existing.content;
  const excerpt = raw.excerpt !== undefined
    ? (requireText(raw.excerpt, '摘要', 200, true) || deriveExcerpt(content))
    : existing.excerpt;
  const category = raw.category !== undefined ? requireText(raw.category, '分类', 32, true) : existing.category;
  const tags = raw.tags !== undefined ? parseTagsInput(raw.tags) : existing.tags;
  const image = raw.image !== undefined ? (validateImageUrl(raw.image) ?? null) : (existing.image ?? null);
  const readTime = raw.readTime !== undefined
    ? (requireText(raw.readTime, '阅读时长', 32, true) || estimateReadTime(content))
    : (existing.readTime ?? estimateReadTime(content));
  const authorUsername = raw.authorUsername !== undefined
    ? requireText(raw.authorUsername, '作者用户名', 32)
    : existing.authorUsername;
  const status = raw.status !== undefined ? (raw.status === 'published' ? 'published' : 'draft') : existing.status;
  const visibility = raw.visibility !== undefined
    ? (raw.visibility === 'unlisted' ? 'unlisted' : 'public')
    : existing.visibility;
  const slug = raw.slug !== undefined ? requireText(raw.slug, 'Slug', 64).toLowerCase() : existing.slug;
  if (!BLOG_SLUG_RE.test(slug)) throw new ValidationError('博客 Slug 仅支持 2-64 位字母、数字和连字符');

  if (authorUsername !== existing.authorUsername) {
    const authorExists = await db.prepare('SELECT username FROM authors WHERE username = ?').bind(authorUsername).first();
    if (!authorExists) throw new ValidationError('指定的作者不存在', 400);
  }

  const now = new Date().toISOString();
  const publishedAt = status === 'published' ? (existing.publishedAt ?? now) : existing.publishedAt ?? null;

  try {
    await db
      .prepare(
        `UPDATE blog_posts
         SET slug = ?, title = ?, excerpt = ?, category = ?, tags_json = ?, content = ?, image = ?,
             read_time = ?, author_username = ?, status = ?, visibility = ?, published_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        slug, title, excerpt, category, JSON.stringify(tags), content, image,
        readTime, authorUsername, status, visibility, publishedAt, now, id,
      )
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ValidationError('该作者下已存在相同的博客 Slug', 409);
    throw error;
  }

  return (await getBlogById(db, id))!;
}

export async function deleteBlogPost(db: D1Database, id: string): Promise<void> {
  const result = await db.prepare('DELETE FROM blog_posts WHERE id = ?').bind(id).run();
  if (!result.meta.changes) throw new ValidationError('博客文章不存在', 404);
}

// --- Admins ---

export async function listAdmins(db: D1Database): Promise<AdminRecord[]> {
  const { results } = await db
    .prepare('SELECT id, email, display_name, role, created_at, updated_at FROM admins ORDER BY created_at ASC')
    .all<Record<string, unknown>>();
  return results.map((row) => ({
    id: String(row.id),
    email: String(row.email),
    displayName: String(row.display_name),
    role: row.role === 'tester' ? 'tester' : 'admin',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}
