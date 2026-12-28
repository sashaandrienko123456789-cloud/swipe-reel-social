import { supabase } from '@/integrations/supabase/client';
import { resolveMediaUrl } from '@/lib/storage';
import type { ChatPeer } from '@/lib/chats';

/** A story shows at most this many seconds of its video; the full video opens from the story. */
export const STORY_SECONDS = 15;

export type Story = {
  id: string;
  user_id: string;
  video_id: string;
  created_at: string;
  expires_at: string;
  video_url: string;
  thumb_url: string | null;
  author: ChatPeer;
};

/** A story is shown for 24 hours: until its `expires_at`. */
export function isStoryActive(story: { expires_at: string }, now: number = Date.now()): boolean {
  return Date.parse(story.expires_at) > now;
}

/** Active stories per author, each author's stories oldest first (the order they are watched in). */
export function groupStories(stories: Story[], now: number = Date.now()): Map<string, Story[]> {
  const groups = new Map<string, Story[]>();
  const active = stories.filter((story) => isStoryActive(story, now)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  for (const story of active) {
    const list = groups.get(story.user_id);
    if (list) list.push(story);
    else groups.set(story.user_id, [story]);
  }
  return groups;
}

/** People the user follows who have an active story, the freshest story first; never the user. */
export function followedStoryAuthors(groups: Map<string, Story[]>, me: string | null, followingIds: Set<string>): ChatPeer[] {
  const rows: Array<{ author: ChatPeer; latest: number }> = [];
  for (const [authorId, list] of groups) {
    const last = list[list.length - 1];
    if (!last || authorId === me || !followingIds.has(authorId)) continue;
    rows.push({ author: last.author, latest: Date.parse(last.created_at) });
  }
  return rows.sort((a, b) => b.latest - a.latest).map((row) => row.author);
}

type StoryRow = {
  id: string;
  user_id: string;
  video_id: string;
  created_at: string;
  expires_at: string;
  author: ChatPeer | null;
  video: { video_url: string; thumb_url: string | null } | null;
};

/** Reads every story that has not expired yet. */
export async function loadActiveStories(): Promise<Story[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('id, user_id, video_id, created_at, expires_at, author:profiles!stories_user_id_fkey(id, username, display_name, avatar_url), video:videos!stories_video_id_fkey(video_url, thumb_url)')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(300);
  if (error) {
    console.error('stories load failed', error);
    return [];
  }
  const rows = ((data ?? []) as unknown as StoryRow[]).filter((row) => row.author && row.video);
  const avatars = new Map<string, Promise<string | null>>();
  const avatarFor = (author: ChatPeer) => {
    const known = avatars.get(author.id);
    if (known) return known;
    const pending = resolveMediaUrl(author.avatar_url);
    avatars.set(author.id, pending);
    return pending;
  };
  const stories = await Promise.all(
    rows.map(async (row): Promise<Story | null> => {
      const author = row.author;
      const video = row.video;
      if (!author || !video) return null;
      const [videoUrl, thumbUrl, avatarUrl] = await Promise.all([resolveMediaUrl(video.video_url), resolveMediaUrl(video.thumb_url), avatarFor(author)]);
      if (!videoUrl) return null;
      return { id: row.id, user_id: row.user_id, video_id: row.video_id, created_at: row.created_at, expires_at: row.expires_at, video_url: videoUrl, thumb_url: thumbUrl, author: { ...author, avatar_url: avatarUrl } };
    })
  );
  return stories.filter((story): story is Story => story !== null);
}
