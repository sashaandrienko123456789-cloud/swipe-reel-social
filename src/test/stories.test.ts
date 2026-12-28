import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { followedStoryAuthors, groupStories, isStoryActive, type Story } from '@/lib/stories';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-28T12:00:00Z');

function story(id: string, userId: string, hoursAgo: number): Story {
  const created = NOW - hoursAgo * HOUR;
  return {
    id,
    user_id: userId,
    video_id: `video-${id}`,
    created_at: new Date(created).toISOString(),
    expires_at: new Date(created + 24 * HOUR).toISOString(),
    video_url: 'https://example.com/v.mp4',
    thumb_url: null,
    author: { id: userId, username: userId, display_name: userId, avatar_url: null },
  };
}

describe('stories', () => {
  it('stay active for 24 hours after publishing and not longer', () => {
    expect(isStoryActive(story('a', 'anna', 23.9), NOW)).toBe(true);
    expect(isStoryActive(story('b', 'anna', 24), NOW)).toBe(false);
    expect(isStoryActive(story('c', 'anna', 30), NOW)).toBe(false);
  });

  it('groups only active stories by author, oldest first', () => {
    const groups = groupStories([story('new', 'anna', 1), story('old', 'anna', 5), story('gone', 'anna', 25), story('expired', 'oleg', 26)], NOW);
    expect(groups.get('anna')?.map((item) => item.id)).toEqual(['old', 'new']);
    expect(groups.has('oleg')).toBe(false);
  });

  it('lists followed authors with an active story, freshest first, without the user', () => {
    const groups = groupStories([story('1', 'me', 1), story('2', 'anna', 6), story('3', 'oleg', 2), story('4', 'stranger', 1)], NOW);
    const authors = followedStoryAuthors(groups, 'me', new Set(['anna', 'oleg', 'me']));
    expect(authors.map((author) => author.id)).toEqual(['oleg', 'anna']);
  });
});
