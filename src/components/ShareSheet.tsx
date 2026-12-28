import { useEffect, useMemo, useState } from 'react';
import { Check, CircleFadingPlus, Link2, MoreHorizontal, Search, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { resolveMediaUrl } from '@/lib/storage';
import { SHARED_VIDEO_TEXT, videoLink } from '@/lib/share';
import type { ChatPeer } from '@/lib/chats';
import type { Video } from '@/lib/types';

type Props = {
  video: Video;
  /** Signed-in user id, or null for a guest (a guest can only copy the link). */
  me: string | null;
  onClose: () => void;
  onLogin: () => void;
  /** Called after every successful share, so the counter grows. */
  onShared: (videoId: string) => void;
  onStoryAdded: () => void;
};

const PEER_FIELDS = 'id, username, display_name, avatar_url';

async function hydrate(people: ChatPeer[]): Promise<ChatPeer[]> {
  return Promise.all(people.map(async (person) => ({ ...person, avatar_url: await resolveMediaUrl(person.avatar_url) })));
}

export default function ShareSheet({ video, me, onClose, onLogin, onShared, onStoryAdded }: Props) {
  const [friends, setFriends] = useState<ChatPeer[]>([]);
  const [found, setFound] = useState<ChatPeer[]>([]);
  const [loading, setLoading] = useState(Boolean(me));
  const [query, setQuery] = useState('');
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [storyState, setStoryState] = useState<'idle' | 'saving' | 'done'>('idle');
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const link = videoLink(window.location.origin, video.id);

  // Friends: people the user follows and people who follow the user.
  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    Promise.all([
      supabase.from('follows').select(`created_at, person:profiles!follows_following_id_fkey(${PEER_FIELDS})`).eq('follower_id', me).order('created_at', { ascending: false }).limit(100),
      supabase.from('follows').select(`created_at, person:profiles!follows_follower_id_fkey(${PEER_FIELDS})`).eq('following_id', me).order('created_at', { ascending: false }).limit(100),
    ]).then(async ([followingRes, followersRes]) => {
      if (followingRes.error) console.error('share friends load failed', followingRes.error);
      if (followersRes.error) console.error('share friends load failed', followersRes.error);
      const byId = new Map<string, ChatPeer>();
      for (const row of [...(followingRes.data ?? []), ...(followersRes.data ?? [])] as unknown as Array<{ person: ChatPeer | null }>) {
        if (row.person && row.person.id !== me && !byId.has(row.person.id)) byId.set(row.person.id, row.person);
      }
      const people = await hydrate([...byId.values()]);
      if (cancelled) return;
      setFriends(people);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [me]);

  const term = query.trim().replace(/^@/, '').toLowerCase();

  // Search by @username also finds people outside the friends list.
  useEffect(() => {
    if (!me || term.length < 2) {
      setFound([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      supabase
        .from('profiles')
        .select(PEER_FIELDS)
        .ilike('username', `%${term.replace(/[%_\\]/g, '')}%`)
        .neq('id', me)
        .order('username')
        .limit(10)
        .then(async ({ data, error }) => {
          if (error) console.error('share search failed', error);
          const people = await hydrate((data ?? []) as ChatPeer[]);
          if (!cancelled) setFound(people);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [me, term]);

  const people = useMemo(() => {
    if (!term) return friends;
    const matches = friends.filter((person) => person.username.toLowerCase().includes(term) || person.display_name.toLowerCase().includes(term));
    const known = new Set(matches.map((person) => person.id));
    return [...matches, ...found.filter((person) => !known.has(person.id))];
  }, [friends, found, term]);

  function countShare() {
    onShared(video.id);
    if (!me) return;
    supabase.rpc('increment_video_shares', { p_video_id: video.id }).then(({ error }) => {
      if (error) console.error('share count failed', error);
    });
  }

  async function sendTo(person: ChatPeer) {
    if (!me || sending || sentTo.has(person.id)) return;
    setSending(person.id);
    setNote(null);
    const { error } = await supabase.from('messages').insert({ sender_id: me, recipient_id: person.id, body: SHARED_VIDEO_TEXT, video_id: video.id });
    setSending(null);
    if (error) {
      console.error('share to friend failed', error);
      setNote({ text: 'Не удалось отправить видео. Попробуйте ещё раз.', error: true });
      return;
    }
    setSentTo((current) => new Set(current).add(person.id));
    setNote({ text: `Отправлено @${person.username}`, error: false });
    countShare();
  }

  async function addToStory() {
    if (!me) {
      onLogin();
      return;
    }
    if (storyState !== 'idle') return;
    setStoryState('saving');
    setNote(null);
    const { error } = await supabase.from('stories').insert({ user_id: me, video_id: video.id });
    if (error) {
      console.error('story add failed', error);
      setStoryState('idle');
      setNote({ text: 'Не удалось добавить в историю. Попробуйте ещё раз.', error: true });
      return;
    }
    setStoryState('done');
    setNote({ text: 'Опубликовано в вашу историю на 24 часа', error: false });
    onStoryAdded();
    countShare();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setNote({ text: 'Ссылка скопирована', error: false });
      countShare();
    } catch {
      setNote({ text: link, error: false });
    }
  }

  async function shareMore() {
    if (typeof navigator.share !== 'function') {
      await copyLink();
      return;
    }
    try {
      await navigator.share({ title: `Видео @${video.profiles.username} во Flash`, text: video.description ?? '', url: link });
      countShare();
    } catch {
      // the visitor closed the system menu
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex justify-center" data-testid="share-sheet">
      <div className="relative flex h-full w-full max-w-[480px] flex-col justify-end">
        <button aria-label="Закрыть окно «Поделиться»" className="absolute inset-0 cursor-default bg-black/60" onClick={onClose} />
        <div className="relative rounded-t-3xl bg-white pb-5 animate-[slideUp_0.25s_ease-out]">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <p className="text-base font-black text-neutral-950">Поделиться</p>
            <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2">
              <X className="h-5 w-5 text-neutral-600" />
            </button>
          </div>

          {me ? (
            <>
              <label className="mx-5 mb-3 flex items-center gap-2 rounded-full bg-neutral-100 px-4 py-2.5">
                <Search className="h-4 w-4 shrink-0 text-neutral-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Поиск по @username"
                  aria-label="Поиск по @username"
                  className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 outline-hidden placeholder:text-neutral-500"
                />
              </label>
              <div className="flex min-h-[96px] gap-3 overflow-x-auto px-5 pb-3" data-testid="share-friends">
                {loading && <p className="py-6 text-sm text-neutral-400">Загрузка…</p>}
                {!loading && people.length === 0 && (
                  <p className="py-6 text-sm text-neutral-500">{term ? 'Никого не нашли.' : 'Подпишитесь на авторов или найдите друга по @username.'}</p>
                )}
                {people.map((person) => {
                  const sent = sentTo.has(person.id);
                  return (
                    <button key={person.id} onClick={() => void sendTo(person)} disabled={sending === person.id} aria-label={`Отправить @${person.username}`} className="flex w-16 shrink-0 flex-col items-center gap-1.5 active:opacity-70">
                      <span className="relative h-14 w-14">
                        <span className="block h-14 w-14 overflow-hidden rounded-full bg-neutral-200">
                          {person.avatar_url && <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />}
                        </span>
                        {sent && (
                          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white">
                            <Check className="h-6 w-6" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="w-full truncate text-center text-[11px] font-semibold text-neutral-700">{sent ? 'Отправлено' : `@${person.username}`}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="mx-5 mb-3 rounded-2xl bg-neutral-100 px-4 py-3">
              <p className="text-sm text-neutral-700">Войдите, чтобы отправлять видео друзьям и добавлять в историю.</p>
              <button onClick={onLogin} className="mt-2 rounded-full bg-neutral-950 px-4 py-2 text-xs font-bold text-white">Войти</button>
            </div>
          )}

          {note && <p role="status" className={`mx-5 mb-2 truncate text-xs font-semibold ${note.error ? 'text-rose-500' : 'text-emerald-600'}`}>{note.text}</p>}

          <div className="border-t border-neutral-100 px-5 pt-4">
            <button onClick={() => void addToStory()} disabled={storyState !== 'idle'} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-amber-400 via-rose-500 to-fuchsia-600 py-3.5 text-sm font-black text-white disabled:opacity-70">
              {storyState === 'done' ? <Check className="h-5 w-5" strokeWidth={3} /> : <CircleFadingPlus className="h-5 w-5" />}
              {storyState === 'done' ? 'В истории' : storyState === 'saving' ? 'Добавляем…' : 'Добавить в историю'}
            </button>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button onClick={() => void copyLink()} className="flex items-center justify-center gap-2 rounded-2xl bg-neutral-100 py-3 text-sm font-bold text-neutral-800">
                <Link2 className="h-5 w-5" /> Скопировать ссылку
              </button>
              <button onClick={() => void shareMore()} className="flex items-center justify-center gap-2 rounded-2xl bg-neutral-100 py-3 text-sm font-bold text-neutral-800">
                <MoreHorizontal className="h-5 w-5" /> Ещё
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
