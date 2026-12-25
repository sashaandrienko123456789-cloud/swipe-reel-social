import { useCallback, useEffect, useRef, useState } from 'react';
import { X, SendHorizonal, Heart } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { resolveMediaUrl } from '@/lib/storage';
import { formatCount, timeAgo } from '@/lib/format';
import type { Video } from '@/lib/types';

type CommentRow = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  profiles: { username: string; avatar_url: string | null } | null;
};

async function withAvatar(row: CommentRow): Promise<CommentRow> {
  if (!row.profiles) return row;
  return { ...row, profiles: { ...row.profiles, avatar_url: await resolveMediaUrl(row.profiles.avatar_url) } };
}

type Props = {
  video: Video;
  currentUserId: string;
  onClose: () => void;
  onCountChange: (videoId: string, count: number) => void;
};

export default function CommentsPanel({ video, currentUserId, onClose, onCountChange }: Props) {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());
  const [sheetOffset, setSheetOffset] = useState(0);
  const touchStartY = useRef<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [commentsRes, likesRes] = await Promise.all([
      supabase
        .from('comments')
        .select('id, body, created_at, user_id, profiles!comments_user_id_fkey(username, avatar_url)')
        .eq('video_id', video.id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('comment_likes').select('comment_id').eq('user_id', currentUserId),
    ]);
    if (commentsRes.error) {
      console.error('comments load failed', commentsRes.error);
      setError('Не удалось загрузить комментарии.');
    } else {
      const rows = await Promise.all((commentsRes.data as unknown as CommentRow[]).map(withAvatar));
      setComments(rows);
      setError(null);
      // The list holds at most 100 comments; a shorter list is the exact count.
      if (rows.length < 100) onCountChange(video.id, rows.length);
    }
    setLikedComments(new Set((likesRes.data ?? []).map((row: { comment_id: string }) => row.comment_id)));
    setLoading(false);
  }, [currentUserId, video.id, onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const { data, error: sendError } = await supabase
      .from('comments')
      .insert({ video_id: video.id, user_id: currentUserId, body })
      .select('id, body, created_at, user_id, profiles!comments_user_id_fkey(username, avatar_url)')
      .single();
    if (!sendError && data) {
      const added = await withAvatar(data as unknown as CommentRow);
      setComments((current) => [added, ...current]);
      onCountChange(video.id, Math.max(video.comments_count, comments.length) + 1);
      setText('');
    } else {
      console.error('comment send failed', sendError);
      setError('Не удалось отправить комментарий.');
    }
    setSending(false);
  }

  async function toggleCommentLike(id: string) {
    const liked = likedComments.has(id);
    setLikedComments((prev) => {
      const next = new Set(prev);
      if (liked) next.delete(id);
      else next.add(id);
      return next;
    });
    const result = liked
      ? await supabase.from('comment_likes').delete().eq('comment_id', id).eq('user_id', currentUserId)
      : await supabase.from('comment_likes').insert({ comment_id: id });
    if (result.error) {
      console.error('comment like update failed', result.error);
      setLikedComments((prev) => {
        const next = new Set(prev);
        if (liked) next.add(id);
        else next.delete(id);
        return next;
      });
    }
  }

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleTouchMove(event: React.TouchEvent<HTMLDivElement>) {
    if (touchStartY.current === null) return;
    const delta = (event.touches[0]?.clientY ?? touchStartY.current) - touchStartY.current;
    if (delta > 0) setSheetOffset(Math.min(delta, 220));
  }

  function handleTouchEnd() {
    if (sheetOffset > 90) onClose();
    else setSheetOffset(0);
    touchStartY.current = null;
  }

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <button
        aria-label="Закрыть комментарии"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />
      <div
        data-testid="comments-sheet"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ transform: `translateY(${sheetOffset}px)` }}
        className="relative max-h-[75%] min-h-[42%] flex flex-col rounded-t-[28px] bg-white shadow-2xl transition-transform duration-200 animate-[slideUp_0.25s_ease-out]"
      >
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-neutral-200" />
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
          <span className="font-semibold text-neutral-900">
            Комментарии: {formatCount(Math.max(video.comments_count, comments.length))}
          </span>
          <button onClick={onClose} aria-label="Закрыть">
            <X className="w-6 h-6 text-neutral-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {loading && (
            <p className="text-sm text-neutral-400 text-center py-6">Загрузка…</p>
          )}
          {!loading && comments.length === 0 && (
            <p className="text-sm text-neutral-400 text-center py-6">
              Будьте первым, кто оставит комментарий!
            </p>
          )}
          {comments.map((c) => (
            <div key={c.id} className="flex gap-3">
              <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-neutral-200">
                {c.profiles?.avatar_url && (
                  <img
                    src={c.profiles.avatar_url}
                    alt={c.profiles.username}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-neutral-500">
                  {c.profiles?.username ?? 'user'}
                  <span className="ml-2 font-normal text-neutral-400">
                    {timeAgo(c.created_at)}
                  </span>
                </p>
                <p className="text-sm text-neutral-900 break-words">{c.body}</p>
              </div>
              <button
                onClick={() => void toggleCommentLike(c.id)}
                className="flex flex-col items-center gap-0.5 pt-1"
                aria-label="Нравится"
              >
                <Heart
                  className={`w-4 h-4 ${
                    likedComments.has(c.id) ? 'text-rose-500 fill-rose-500' : 'text-neutral-300'
                  }`}
                />
                <span className="text-[10px] text-neutral-400">
                  {likedComments.has(c.id) ? 1 : 0}
                </span>
              </button>
            </div>
          ))}
        </div>

        {error && <p className="px-4 pb-1 text-xs text-rose-500">{error}</p>}
        <div className="flex items-center gap-2 px-3 py-3 border-t border-neutral-100">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="Добавить комментарий…"
            aria-label="Комментарий"
            className="flex-1 rounded-full bg-neutral-100 px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-rose-300"
          />
          <button
            onClick={send}
            disabled={!text.trim() || sending}
            className="p-2.5 rounded-full bg-rose-500 text-white disabled:opacity-40 transition-opacity"
            aria-label="Отправить"
          >
            <SendHorizonal className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
