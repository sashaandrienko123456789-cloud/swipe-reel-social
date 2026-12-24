import { useEffect, useState } from 'react';
import { Check, Inbox } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { resolveMediaUrl } from '@/lib/storage';
import { timeAgo } from '@/lib/format';

type Actor = { id: string; username: string; display_name: string; avatar_url: string | null };
type Notice = { id: string; created_at: string; actor: Actor };

type Props = {
  userId: string | null;
  followingIds: Set<string>;
  onFollowBack: (authorId: string) => boolean;
  onLogin: () => void;
};

export default function InboxView({ userId, followingIds, onFollowBack, onLogin }: Props) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));

  useEffect(() => {
    if (!userId) {
      setNotices([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    supabase
      .from('notifications')
      .select('id, created_at, actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url)')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(async ({ data, error }) => {
        if (error) console.error('notifications load failed', error);
        const rows = (data ?? []) as unknown as Notice[];
        const hydrated = await Promise.all(
          rows.filter((row) => row.actor).map(async (row) => ({ ...row, actor: { ...row.actor, avatar_url: await resolveMediaUrl(row.actor.avatar_url) } }))
        );
        if (cancelled) return;
        setNotices(hydrated);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!userId) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-neutral-950 px-8 text-center">
        <Inbox className="mb-4 h-12 w-12 text-neutral-600" />
        <p className="mb-1 font-semibold text-white">Входящие</p>
        <p className="text-sm text-neutral-500">Войдите, чтобы видеть новых подписчиков.</p>
        <button onClick={onLogin} className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-neutral-950">Войти</button>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-neutral-950 px-4 pb-20 pt-14" data-testid="inbox">
      <h1 className="mb-3 text-lg font-black text-white">Входящие</h1>
      {loading && <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-white/20 border-t-white/80" /></div>}
      {!loading && notices.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center">
          <Inbox className="mb-4 h-12 w-12 text-neutral-600" />
          <p className="text-sm text-neutral-500">Здесь появятся новые подписчики.</p>
        </div>
      )}
      <ul className="space-y-1">
        {notices.map((notice) => {
          const followsBack = followingIds.has(notice.actor.id);
          return (
            <li key={notice.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5">
              <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-neutral-700">
                {notice.actor.avatar_url && <img src={notice.actor.avatar_url} alt="" className="h-full w-full object-cover" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{notice.actor.display_name || `@${notice.actor.username}`}</p>
                <p className="truncate text-xs text-neutral-400">подписался(-ась) на вас · {timeAgo(notice.created_at)}</p>
              </div>
              {followsBack ? (
                <span className="flex shrink-0 items-center gap-1 rounded-lg bg-neutral-800 px-3 py-2 text-xs font-bold text-neutral-300"><Check className="h-3.5 w-3.5" /> Вы подписаны</span>
              ) : (
                <button onClick={() => onFollowBack(notice.actor.id)} className="shrink-0 rounded-lg bg-rose-500 px-3 py-2 text-xs font-bold text-white active:scale-95">Подписаться в ответ</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
