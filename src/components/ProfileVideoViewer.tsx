import { useEffect, useState } from 'react';
import { ChevronLeft, Trash2, X } from 'lucide-react';
import SwipeFeed from '@/components/SwipeFeed';
import VideoCard from '@/components/VideoCard';
import { feedLoad } from '@/lib/swipe';
import type { Video } from '@/lib/types';

export type ProfileVideo = {
  id: string;
  video_url: string;
  thumb_url: string | null;
  views_count: number;
  description: string | null;
  likes_count?: number;
  comments_count?: number;
};

type Props = {
  videos: Video[];
  initialIndex: number;
  currentUserId: string | null;
  followingIds: Set<string>;
  onBack: () => void;
  onLike: (video: Video) => void;
  onSave: (video: Video) => void;
  onFollow: (authorId: string) => boolean;
  onOpenComments: (video: Video) => void;
  onDelete: (videoId: string) => Promise<void>;
};

/** Fullscreen player for a profile: swipe up and down through all of its videos. */
export default function ProfileVideoViewer({ videos, initialIndex, currentUserId, followingIds, onBack, onLike, onSave, onFollow, onOpenComments, onDelete }: Props) {
  const [index, setIndex] = useState(initialIndex);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex]);

  const safeIndex = Math.max(0, Math.min(index, videos.length - 1));
  const video = videos[safeIndex];

  async function confirmVideoDelete() {
    if (!video || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(video.id);
    } catch (cause) {
      console.error('profile video delete failed', cause);
      setDeleteError('Не удалось удалить видео. Попробуйте ещё раз.');
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black" data-testid="profile-viewer">
      <div className="relative h-full w-full max-w-[480px]">
        <SwipeFeed
          items={videos}
          index={safeIndex}
          onIndexChange={setIndex}
          renderItem={(item, active, offset) => (
            <VideoCard
              video={item}
              active={active}
              load={feedLoad(offset)}
              liked={item.liked_by_me}
              saved={item.saved_by_me}
              isOwn={item.user_id === currentUserId}
              following={followingIds.has(item.user_id)}
              onLike={onLike}
              onSave={onSave}
              onOpenComments={onOpenComments}
              onTagClick={() => {}}
              onFollow={onFollow}
              onOpenProfile={onBack}
              extraAction={
                item.user_id === currentUserId ? (
                  <button onClick={() => setConfirmDelete(true)} className="flex flex-col items-center gap-1 text-white active:scale-90" aria-label="Удалить видео">
                    <Trash2 className="h-7 w-7" />
                    <span className="text-xs font-medium">Удалить</span>
                  </button>
                ) : undefined
              }
            />
          )}
        />
        <button onClick={onBack} aria-label="Назад в профиль" className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-full bg-black/50 px-3 py-2 text-sm font-semibold text-white backdrop-blur-sm">
          <ChevronLeft className="h-5 w-5" />
          Назад
        </button>
        <span className="absolute right-3 top-4 z-20 rounded-full bg-black/50 px-2.5 py-1 text-xs font-semibold text-white" data-testid="viewer-position">
          {safeIndex + 1}/{videos.length}
        </span>
        {confirmDelete && (
          <div className="absolute inset-0 z-30 flex items-end bg-black/60 p-4 sm:items-center sm:justify-center">
            <div className="w-full rounded-3xl bg-white p-5 sm:max-w-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-black text-neutral-950">Удалить видео?</h2>
                <button onClick={() => setConfirmDelete(false)} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2"><X className="h-5 w-5 text-neutral-600" /></button>
              </div>
              <p className="text-sm leading-6 text-neutral-600">Ролик исчезнет из профиля и общей ленты. Это действие нельзя отменить.</p>
              {deleteError && <p className="mt-3 text-sm text-rose-500">{deleteError}</p>}
              <div className="mt-5 flex gap-2">
                <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="flex-1 rounded-xl bg-neutral-100 py-3 text-sm font-bold text-neutral-800">Отмена</button>
                <button onClick={() => void confirmVideoDelete()} disabled={deleting} className="flex-1 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white disabled:opacity-50">{deleting ? 'Удаляем…' : 'Удалить'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
