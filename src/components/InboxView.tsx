import { useEffect, useState } from 'react';
import { Check, Clapperboard, Heart, Inbox, MessageCircle, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { resolveMediaUrl } from '@/lib/storage';
import { timeAgo } from '@/lib/format';
import { groupConversations, type ChatMessageRow, type ChatPeer, type Conversation } from '@/lib/chats';
import VideoThumb from '@/components/VideoThumb';
import StoryAvatar from '@/components/StoryAvatar';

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
  myAvatarUrl: string | null;
  /** The user has an active story. */
  hasMyStory: boolean;
  /** People the user follows who have an active story. */
  storyAuthors: ChatPeer[];
  onOpenStory: (userId: string) => void;
  /** Changes whenever the chat list should be read again. */
  refreshKey: number;
  /** Called each time the lists have finished loading. */
  onLoaded?: (() => void) | undefined;
  onFollowBack: (authorId: string) => boolean;
  onLogin: () => void;
  onOpenChat: (peer: ChatPeer) => void;
  onOpenProfile: (userId: string) => void;
  onOpenVideo: (videoId: string) => void;
};

const PEER_FIELDS = 'id, username, display_name, avatar_url';
const NOTICE_LIMIT = 25;

type NoticeRow = Omit<Notice, 'actor'> & { actor_id: string };
type MessageRow = Omit<ChatMessageRow, 'sender' | 'recipient'>;

// The last loaded inbox stays in memory, so opening the tab again shows it at once while it refreshes.
let remembered: { userId: string; notices: Notice[]; chats: Conversation[] } | null = null;

export default function InboxView({ userId, followingIds, myAvatarUrl, hasMyStory, storyAuthors, onOpenStory, refreshKey, onLoaded, onFollowBack, onLogin, onOpenChat, onOpenProfile, onOpenVideo }: Props) {
  const known = userId && remembered?.userId === userId ? remembered : null;
  const [notices, setNotices] = useState<Notice[]>(known?.notices ?? []);
  const [chats, setChats] = useState<Conversation[]>(known?.chats ?? []);
  const [loading, setLoading] = useState(Boolean(userId) && !known);
  const [storyHint, setStoryHint] = useState(false);

  useEffect(() => {
    if (!userId) {
      remembered = null;
      setNotices([]);
      setChats([]);
      setLoading(false);
      onLoaded?.();
      return;
    }
    let cancelled = false;
    Promise.all([
      supabase
        .from('notifications')
        .select('id, type, created_at, actor_id, video:videos(id, video_url, thumb_url)')
        .eq('recipient_id', userId)
        .order('created_at', { ascending: false })
        .limit(NOTICE_LIMIT),
      supabase
        .from('messages')
        .select('id, body, video_id, created_at, sender_id, recipient_id')
        .order('created_at', { ascending: false })
        .limit(300),
    ]).then(async ([noticesRes, messagesRes]) => {
      if (noticesRes.error) console.error('notifications load failed', noticesRes.error);
      if (messagesRes.error) console.error('chats load failed', messagesRes.error);
      const noticeRows = (noticesRes.data ?? []) as unknown as NoticeRow[];
      const messageRows = (messagesRes.data ?? []) as unknown as MessageRow[];
      // Everyone mentioned in the lists is read in one request.
      const peerIds = [...new Set([...noticeRows.map((row) => row.actor_id), ...messageRows.flatMap((row) => [row.sender_id, row.recipient_id])])].filter((id) => id !== userId);
      const peers = new Map<string, ChatPeer>();
      if (peerIds.length > 0) {
        const peersRes = await supabase.from('profiles').select(PEER_FIELDS).in('id', peerIds);
        if (peersRes.error) console.error('inbox profiles load failed', peersRes.error);
        for (const peer of (peersRes.data ?? []) as ChatPeer[]) peers.set(peer.id, peer);
      }
      const rows = noticeRows.flatMap((row) => {
        const actor = peers.get(row.actor_id);
        return actor ? [{ id: row.id, type: row.type, created_at: row.created_at, video: row.video, actor }] : [];
      });
      const conversations = groupConversations(
        messageRows.map((row) => ({ ...row, sender: peers.get(row.sender_id) ?? null, recipient: peers.get(row.recipient_id) ?? null })),
        userId
      );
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
      if (!noticesRes.error && !messagesRes.error) remembered = { userId, notices: hydratedNotices, chats: hydratedChats };
      if (cancelled) return;
      setNotices(hydratedNotices);
      setChats(hydratedChats);
      setLoading(false);
      onLoaded?.();
    });
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey, onLoaded]);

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
    <div className="h-full overflow-y-auto overscroll-none bg-neutral-950 px-4 pb-[calc(var(--nav-h)+24px)] pt-14" data-testid="inbox">
      <h1 className="mb-3 text-lg font-black text-white">Входящие</h1>
      <div className="scrollbar-hide -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 pt-2" data-testid="stories-row">
        <button onClick={() => (hasMyStory ? onOpenStory(userId) : setStoryHint((shown) => !shown))} aria-label={hasMyStory ? 'Открыть вашу историю' : 'Ваша история: пока нет'} className="flex w-16 shrink-0 flex-col items-center gap-1.5 active:opacity-70">
          <span className="relative h-14 w-14">
            <StoryAvatar avatarUrl={myAvatarUrl} story={hasMyStory} />
            {!hasMyStory && (
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-linear-to-br from-[#22d3ee] to-[#ec4899] text-white ring-2 ring-neutral-950">
                <Plus className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
            )}
          </span>
          <span className="w-full truncate text-center text-[11px] font-semibold text-neutral-300">Ваша история</span>
        </button>
        {storyAuthors.map((author) => (
          <button key={author.id} onClick={() => onOpenStory(author.id)} aria-label={`История @${author.username}`} className="flex w-16 shrink-0 flex-col items-center gap-1.5 active:opacity-70">
            <StoryAvatar avatarUrl={author.avatar_url} story />
            <span className="w-full truncate text-center text-[11px] font-semibold text-neutral-300">@{author.username}</span>
          </button>
        ))}
      </div>
      {storyHint && !hasMyStory && <p role="status" className="mb-3 rounded-xl bg-neutral-900 px-3 py-2 text-xs text-neutral-300">Чтобы опубликовать историю, откройте видео, нажмите «Поделиться» и выберите «Добавить в историю».</p>}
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
