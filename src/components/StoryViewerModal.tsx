import { useEffect, useRef, useState } from 'react';
import { Eye, Play, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { coverUrl, playbackUrl } from '@/lib/cloudinary';
import { filterCss } from '@/lib/filters';
import { isPhotoUrl, photoDisplayUrl } from '@/lib/photos';
import { formatCount, timeAgo } from '@/lib/format';
import { STORY_SECONDS, type Story } from '@/lib/stories';

type Props = {
  /** Active stories of one author, oldest first. */
  stories: Story[];
  /** Signed-in user id, or null for a guest. */
  me: string | null;
  /** Whether the full video of a story can be opened from here. */
  canOpenOriginal: (story: Story) => boolean;
  onOpenOriginal: (story: Story) => void;
  onDeleted: (storyId: string) => void;
  onClose: () => void;
};

/** Fullscreen stories of one author: progress bars on top, tap right or left to move between them. */
export default function StoryViewerModal({ stories, me, canOpenOriginal, onOpenOriginal, onDeleted, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const [views, setViews] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const advancedFor = useRef<string | null>(null);

  const safeIndex = Math.max(0, Math.min(index, stories.length - 1));
  const story = stories[safeIndex];
  const storyId = story?.id;
  const isOwn = Boolean(me && story && story.user_id === me);

  useEffect(() => {
    if (stories.length === 0) onClose();
  }, [stories.length, onClose]);

  useEffect(() => {
    setProgress(0);
    setViews(null);
    setConfirmDelete(false);
    setDeleteError(null);
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    el.play().catch(() => {
      // The browser refused to start with sound: play silently.
      el.muted = true;
      el.play().catch(() => {});
    });
  }, [storyId]);

  // Someone else's story counts one view per person; the author sees the total.
  useEffect(() => {
    if (!storyId || !me) return;
    let cancelled = false;
    if (isOwn) {
      supabase.from('story_views').select('story_id', { count: 'exact', head: true }).eq('story_id', storyId).then(({ count, error }) => {
        if (error) console.error('story views load failed', error);
        if (!cancelled) setViews(count ?? 0);
      });
    } else {
      supabase.from('story_views').upsert({ story_id: storyId }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }).then(({ error }) => {
        if (error) console.error('story view tracking failed', error);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [storyId, me, isOwn]);

  // While the delete question is open the story waits.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (confirmDelete) el.pause();
    else if (el.paused) el.play().catch(() => {});
  }, [confirmDelete]);

  const storyIsPhoto = Boolean(story && isPhotoUrl(story.video_url));

  // A photo story has no video clock: it stays for the story length and then moves on.
  useEffect(() => {
    if (!storyId || !storyIsPhoto || confirmDelete) return;
    const started = performance.now();
    const id = window.setInterval(() => {
      const value = Math.min(1, (performance.now() - started) / (STORY_SECONDS * 1000));
      setProgress(value);
      if (value >= 1) finish(storyId);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyId, storyIsPhoto, confirmDelete]);

  if (!story) return null;

  function go(step: 1 | -1) {
    const next = safeIndex + step;
    if (next < 0) {
      const el = videoRef.current;
      if (el) el.currentTime = 0;
      setProgress(0);
      return;
    }
    if (next >= stories.length) {
      onClose();
      return;
    }
    setIndex(next);
  }

  function finish(id: string) {
    if (advancedFor.current === id) return;
    advancedFor.current = id;
    go(1);
  }

  async function remove() {
    if (!story || !me || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const { error } = await supabase.from('stories').delete().eq('id', story.id).eq('user_id', me);
    setDeleting(false);
    if (error) {
      console.error('story delete failed', error);
      setDeleteError('Не удалось удалить историю. Попробуйте ещё раз.');
      return;
    }
    setConfirmDelete(false);
    onDeleted(story.id);
  }

  const css = filterCss(story.video_url);
  const poster = story.thumb_url ?? coverUrl(story.video_url) ?? undefined;

  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-black" data-testid="story-viewer" role="dialog" aria-label={`История @${story.author.username}`}>
      <div className="relative h-full w-full max-w-[480px] overflow-hidden">
        {storyIsPhoto ? (
          <img key={story.id} src={photoDisplayUrl(story.video_url)} alt="" className="absolute inset-0 h-full w-full object-cover" style={css ? { filter: css } : undefined} />
        ) : (
        <video
          key={story.id}
          ref={videoRef}
          src={playbackUrl(story.video_url)}
          poster={poster}
          playsInline
          autoPlay
          preload="auto"
          onLoadedMetadata={(event) => setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight)}
          onTimeUpdate={(event) => {
            const el = event.currentTarget;
            const length = Math.min(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : STORY_SECONDS, STORY_SECONDS);
            const value = Math.min(1, el.currentTime / length);
            setProgress(value);
            if (value >= 1) finish(story.id);
          }}
          onEnded={() => finish(story.id)}
          className={`absolute inset-0 h-full w-full ${landscape ? 'object-contain' : 'object-cover'}`}
          style={css ? { filter: css } : undefined}
        />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-black/75 to-transparent" />

        <button aria-label="Предыдущая история" className="absolute inset-y-0 left-0 w-1/3 cursor-default" onClick={() => go(-1)} />
        <button aria-label="Следующая история" className="absolute inset-y-0 right-0 w-2/3 cursor-default" onClick={() => go(1)} />

        <div className="absolute inset-x-0 top-0 px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
          <div className="flex gap-1" data-testid="story-progress">
            {stories.map((item, position) => (
              <span key={item.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <span
                  className="block h-full rounded-full bg-linear-to-r from-[#22d3ee] to-[#ec4899]"
                  style={{ width: `${position < safeIndex ? 100 : position === safeIndex ? progress * 100 : 0}%`, transition: position === safeIndex && progress > 0 ? 'width 0.25s linear' : 'none' }}
                />
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-white">
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/60 bg-neutral-700">
              {story.author.avatar_url && <img src={story.author.avatar_url} alt="" className="h-full w-full object-cover" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">@{story.author.username}</span>
              <span className="block text-xs text-white/70">{timeAgo(story.created_at)}</span>
            </span>
            <button onClick={onClose} aria-label="Закрыть историю" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/45 backdrop-blur-md active:bg-black/60">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+20px)]">
          {isOwn ? (
            <div className="flex items-center justify-between gap-3 text-white">
              <span className="flex items-center gap-2 rounded-full bg-black/45 px-4 py-2.5 text-sm font-bold backdrop-blur-md" data-testid="story-views">
                <Eye className="h-5 w-5" /> {views === null ? '…' : formatCount(views)}
                <span className="font-medium text-white/70">просмотров</span>
              </span>
              <button onClick={() => setConfirmDelete(true)} className="flex items-center gap-2 rounded-full bg-rose-500 px-4 py-2.5 text-sm font-bold active:scale-95">
                <Trash2 className="h-4 w-4" /> Удалить
              </button>
            </div>
          ) : (
            canOpenOriginal(story) && (
              <button onClick={() => onOpenOriginal(story)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/15 py-3.5 text-sm font-bold text-white backdrop-blur-md active:bg-white/25">
                <Play className="h-4 w-4 fill-white" /> Открыть оригинал видео
              </button>
            )
          )}
        </div>

        {confirmDelete && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center">
              <p className="text-base font-black text-neutral-950">Удалить историю?</p>
              <p className="mt-1 text-sm text-neutral-500">Она сразу пропадёт у всех. Само видео останется.</p>
              {deleteError && <p className="mt-2 text-sm text-rose-500">{deleteError}</p>}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="rounded-xl bg-neutral-100 py-3 text-sm font-bold text-neutral-800">Отмена</button>
                <button onClick={() => void remove()} disabled={deleting} className="rounded-xl bg-rose-500 py-3 text-sm font-bold text-white disabled:opacity-60">{deleting ? 'Удаляем…' : 'Удалить'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
