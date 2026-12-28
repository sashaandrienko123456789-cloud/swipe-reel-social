export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  status: string | null;
  created_at: string;
};

export type ProfileVisitor = {
  id: string;
  viewed_at: string;
  is_seen: boolean;
  profile: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
};

export type Video = {
  id: string;
  user_id: string;
  video_url: string;
  thumb_url: string | null;
  description: string | null;
  music_name: string | null;
  audio_url: string | null;
  /** Photo post: its photos in order. Empty or missing for a video. */
  photo_urls?: string[] | null;
  /** Photo post published with auto-edit: shown as an animated clip. */
  auto_edit?: boolean;
  views_count: number;
  shares_count: number;
  created_at: string;
  profiles: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    banner_url: string | null;
  };
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  followed_by_me: boolean;
};
