import { useEffect, useState } from 'react';
import { Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { resolveMediaUrl } from '@/lib/storage';

type Person = { id: string; username: string; display_name: string; avatar_url: string | null };

type Props = {
  profileId: string;
  kind: 'followers' | 'following';
  currentUserId: string | null;
  followingIds: Set<string>;
  onToggleFollow: (userId: string) => void;
  onOpenProfile: (userId: string) => void;
  onClose: () => void;
};

export default function FollowListModal({ profileId, kind, currentUserId, followingIds, onToggleFollow, onOpenProfile, onClose }: Props) {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    const query =
      kind === 'followers'
        ? supabase
            .from('follows')
            .select('created_at, person:profiles!follows_follower_id_fkey(id, username, display_name, avatar_url)')
            .eq('following_id', profileId)
        : supabase
            .from('follows')
            .select('created_at, person:profiles!follows_following_id_fkey(id, username, display_name, avatar_url)')
            .eq('follower_id', profileId);
    query
      .order('created_at', { ascending: false })
      .limit(200)
      .then(async ({ data, error }) => {
        if (error) console.error('follow list load failed', error);
        const rows = (data ?? []) as unknown as Array<{ person: Person | null }>;
        const hydrated = await Promise.all(
          rows
            .map((row) => row.person)
            .filter((person): person is Person => Boolean(person))
            .map(async (person) => ({ ...person, avatar_url: await resolveMediaUrl(person.avatar_url) }))
        );
        if (cancelled) return;
        setPeople(hydrated);
        setFailed(Boolean(error));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, profileId]);

  const title = kind === 'followers' ? 'Подписчики' : 'Подписки';

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" data-testid="follow-list">
      <div className="flex max-h-[72%] min-h-[40%] w-full flex-col rounded-t-3xl bg-white sm:max-w-md sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
          <p className="text-lg font-black text-neutral-950">{title}</p>
          <button onClick={onClose} aria-label="Закрыть список" className="rounded-full bg-neutral-100 p-2">
            <X className="h-5 w-5 text-neutral-600" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-2">
          {loading && <p className="py-8 text-center text-sm text-neutral-400">Загрузка…</p>}
          {!loading && failed && <p className="py-8 text-center text-sm text-rose-500">Не удалось загрузить список.</p>}
          {!loading && !failed && people.length === 0 && (
            <div className="flex flex-col items-center py-10 text-center">
              <Users className="mb-3 h-10 w-10 text-neutral-300" />
              <p className="text-sm text-neutral-500">{kind === 'followers' ? 'Пока нет подписчиков' : 'Пока нет подписок'}</p>
            </div>
          )}
          <ul className="divide-y divide-neutral-100">
            {people.map((person) => {
              const following = followingIds.has(person.id);
              return (
                <li key={person.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                  <button onClick={() => onOpenProfile(person.id)} className="flex min-w-0 items-center gap-3 text-left">
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-neutral-200">
                      {person.avatar_url && <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-neutral-900">{person.display_name}</span>
                      <span className="block truncate text-xs text-neutral-500">@{person.username}</span>
                    </span>
                  </button>
                  {person.id !== currentUserId && (
                    <button
                      onClick={() => onToggleFollow(person.id)}
                      className={`shrink-0 rounded-lg px-4 py-2 text-xs font-bold ${following ? 'bg-neutral-100 text-neutral-800' : 'bg-rose-500 text-white'}`}
                    >
                      {following ? 'Вы подписаны' : 'Подписаться'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
