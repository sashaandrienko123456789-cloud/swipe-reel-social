import { useEffect, useState } from 'react';
import { Check, Clapperboard, Heart, Inbox, MessageCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { resolveMediaUrl } from '@/lib/storage';
import { timeAgo } from '@/lib/format';
import { groupConversations, type ChatMessageRow, type ChatPeer, type Conversation } from '@/lib/chats';
import VideoThumb from '@/components/VideoThumb';

type Notice = {
  id: string;
  type: string;
  created_at: string;
  actor: ChatPeer;
  video: { id: string; video_url: string; thumb_url: string | null } | null;
};

type Props = {
  userId: string | null;
  followingIds: Set<string>;
  /** Changes whenever the chat list should be read again. */
  refreshKey: number;
  onFollowBack: (authorId: string) => boolean;
  onLogin: () => void;
  onOpenChat: (peer: ChatPeer) => void;
  onOpenProfile: (userId: string) => void;
  onOpenVideo: (videoId: string) => void;
};

const PEER_FIELDS = 'id, username, display_name, avatar_url';

export default function InboxView({ userId, followingIds, refreshKey, onFollowBack, onLogin, onOpenChat, onOpenProfile, onOpenVideo }: Props) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [chats, setChats] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));

  useEffect(() => {
    if (!userId) {
      setNotices([]);
      setChats([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    Promise.all([
      supabase
        .from('notifications')
        .select(`id, type, created_at, actor:profiles!notifications_actor_id_fkey(${PEER_FIELDS}), video:videos(id, video_url, thumb_url)`)
        .eq('recipient_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('messages')
        .select(`id, body, video_id, created_at, sender_id, recipient_id, sender:profiles!messages_sender_id_fkey(${PEER_FIELDS}), recipient:profiles!messages_recipient_id_fkey(${PEER_FIELDS})`)
        .order('created_at', { ascending: false })
        .limit(300),
    ]).then(async ([noticesRes, messagesRes]) => {
      if (noticesRes.error) console.error('notifications load failed', noticesRes.error);
      if (messagesRes.error) console.error('chats load failed', messagesRes.error);
      const rows = ((noticesRes.data ?? []) as unknown as Notice[]).filter((row) => row.actor);
      const conversations = groupConversations((messagesRes.data ?? []) as unknown as ChatMessageRow[], userId);
      const [hydratedNotices, hydratedChats] = await Promise.all([
        Promise.all(
          rows.map(async (row) => ({
            ...row,
            actor: { ...row.actor, avatar_url: await resolveMediaUrl(row.actor.avatar_url) },
            video: row.video ? { ...row.video, video_url: (await resolveMediaUrl(row.video.video_url)) ?? row.video.video_url, thumb_url: await resolveMediaUrl(row.video.thumb_url) } : null,
          }))
        ),
        Promise.all(conversations.map(async (chat) => ({ ...chat, peer: { ...chat.peer, avatar_url: await resolveMediaUrl(chat.peer.avatar_url) } }))),
      ]);
      if (cancelled) return;
      setNotices(hydratedNotices);
      setChats(hydratedChats);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey]);

  if (!userId) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-neutral-950 px-8 text-center">
        <Inbox className="mb-4 h-12 w-12 text-neutral-600" />
        <p className="mb-1 font-semibold text-white">Входящие</p>
        <p className="text-sm text-neutral-500">Войдите, чтобы видеть сообщения, подписчиков и лайки.</p>
        <button onClick={onLogin} className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-neutral-950">Войти</button>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-neutral-950 px-4 pb-20 pt-14" data-testid="inbox">
      <h1 className="mb-3 text-lg font-black text-white">Входящие</h1>
      {loading && <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-white/20 border-t-white/80" /></div>}

      {!loading && (
        <>
          <section data-testid="inbox-chats">
            <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-neutral-500">Сообщения</h2>
            {chats.length === 0 && (
              <p className="flex items-center gap-2 py-4 text-sm text-neutral-500"><MessageCircle className="h-4 w-4" /> Чатов пока нет. Откройте профиль автора и нажмите «Сообщение».</p>
            )}
            <ul>
              {chats.map((chat) => (
                <li key={chat.peer.id}>
                  <button onClick={() => onOpenChat(chat.peer)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-left">
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-neutral-700">
                      {chat.peer.avatar_url && <img src={chat.peer.avatar_url} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-white">{chat.peer.display_name || `@${chat.peer.username}`}</span>
                      <span className="block truncate text-xs text-neutral-400">{chat.fromMe ? 'Вы: ' : ''}{chat.lastIsVideo ? <><Clapperboard className="mr-1 inline h-3.5 w-3.5" />Видео</> : chat.lastBody}</span>
                    </span>
                    <span className="shrink-0 text-xs text-neutral-500">{timeAgo(chat.lastAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-5" data-testid="inbox-notices">
            <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-neutral-500">Уведомления</h2>
            {notices.length === 0 && <p className="py-4 text-sm text-neutral-500">Здесь появятся новые подписчики и лайки.</p>}
            <ul className="space-y-1">
              {notices.map((notice) => {
                const name = notice.actor.display_name || `@${notice.actor.username}`;
                const isLike = notice.type === 'like';
                const video = notice.video;
                return (
                  <li key={notice.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5" data-testid={isLike ? 'notice-like' : 'notice-follow'}>
                    <button onClick={() => onOpenProfile(notice.actor.id)} aria-label={`Профиль @${notice.actor.username}`} className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-neutral-700">
                      {notice.actor.avatar_url && <img src={notice.actor.avatar_url} alt="" className="h-full w-full object-cover" />}
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm leading-snug text-white">
                        <span className="font-bold">{name}</span>{' '}
                        <span className="text-neutral-300">{isLike ? 'лайкнул(-а) ваше видео' : 'подписался(-ась) на вас'}</span>
                      </p>
                      <p className="flex items-center gap-1 text-xs text-neutral-500">{isLike && <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />}{timeAgo(notice.created_at)}</p>
                    </div>
                    {isLike ? (
                      video ? (
                        <button onClick={() => onOpenVideo(video.id)} aria-label="Открыть видео" className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-neutral-800">
                          <VideoThumb videoUrl={video.video_url} thumbUrl={video.thumb_url} />
                        </button>
                      ) : (
                        <span />
                      )
                    ) : followingIds.has(notice.actor.id) ? (
                      <span className="flex shrink-0 items-center gap-1 rounded-lg bg-neutral-800 px-3 py-2 text-xs font-bold text-neutral-300"><Check className="h-3.5 w-3.5" /> Вы подписаны</span>
                    ) : (
                      <button onClick={() => onFollowBack(notice.actor.id)} className="shrink-0 rounded-lg bg-rose-500 px-3 py-2 text-xs font-bold text-white active:scale-95">Подписаться в ответ</button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
