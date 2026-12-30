import type { SocialSource } from '@/types/bunny';

export type SocialImage = {
  downloadUrl: string;
  alt: string;
  source: SocialSource;
};

export type SocialPost = {
  userName: string;
  caption: string;
  images: SocialImage[];
};

export interface SocialProvider {
  readonly name: string;
  fetchLatestPosts(): Promise<SocialPost[]>;
}
