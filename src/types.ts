export type GlowPosition = {
  x: number;
  y: number;
  size: number;
  visible: boolean;
};

export interface NewsUpdate {
  _id?: string;
  title: string;
  description: string;
  content?: string;
  tag: string;
  date: string;
  image?: string;
  slug: string;
  createdAt?: string;
  updatedAt?: string;
}

export type BlogStatus = 'draft' | 'published';
export type BlogVisibility = 'public' | 'unlisted';

export interface BlogPost {
  _id?: string;
  title: string;
  excerpt?: string;
  category?: string;
  tags: string[];
  blogNumber: number;
  slug: string;
  content: string;
  image?: string;
  readTime?: string;
  authorId?: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar?: string;
  status: BlogStatus;
  visibility: BlogVisibility;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}
