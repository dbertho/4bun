export type SocialSource = {
  provider: 'bluesky';
  uri: string;
  url: string;
};

export type BunnyMetadata = {
  userName?: string;
  caption?: string;
  source?: SocialSource;
};

export type BunnyImage = {
  file: string;
  url: string;
  userName: string;
  caption: string;
  source?: SocialSource;
};

export type GalleryPage = {
  items: BunnyImage[];
  nextCursor: string | null;
};
