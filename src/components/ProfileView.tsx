import { useRef, useState } from 'react';
import { MessageCircle, Play, Plus, X } from 'lucide-react';
import { NeonBookmarkIcon, NeonEyeIcon, NeonFrameIcon, NeonGridIcon, NeonHeartTabIcon, NeonMenuIcon, NeonPencilIcon } from '@/components/NeonButtons';
import { formatCount } from '@/lib/format';
import VideoThumb from '@/components/VideoThumb';
import { DEFAULT_BANNER_URL } from '@/lib/identity';
import type { Profile, ProfileVisitor } from '@/lib/types';
import type { ProfileVideo } from '@/components/ProfileVideoViewer';

type Props = {
  profile: Profile;
  isMe: boolean;
  isFollowing: boolean;
  followers: number;
  following: number;
  likesTotal: number;
  videos: ProfileVideo[];
  likedVideos: ProfileVideo[];
  savedVideos: ProfileVideo[];
  visitors: ProfileVisitor[];
  onFollow: () => void;
  onClose: () => void;
  onLogout: () => void;
  onEdit: () => void;
  onEditStatus?: (() => void) | undefined;
  onOpenVisitors: () => void;
  onOpenVideo: (list: 'posts' | 'saved' | 'liked', videoId: string) => void;
  onOpenFollowList: (kind: 'followers' | 'following') => void;
  onMessage?: (() => void) | undefined;
  /** The person has an active story: the avatar gets the story ring and opens it. */
  hasStory?: boolean | undefined;
  onOpenStory?: (() => void) | undefined;
  onUpdateMedia?: ((kind: 'avatar' | 'banner', file: File) => Promise<void>) | undefined;
};

const ROUND_BUTTON = 'relative flex h-[34px] w-[34px] items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md active:bg-black/60';
const SPINNER = 'h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white';

export default function ProfileView({
  profile,
  isMe,
  isFollowing,
  followers,
  following,
  likesTotal,
  videos,
  likedVideos,
  savedVideos,
  visitors,
  onFollow,
  onClose,
  onLogout,
  onEdit,
  onEditStatus,
  onOpenVisitors,
  onOpenVideo,
  onOpenFollowList,
  onMessage,
  hasStory = false,
  onOpenStory,
  onUpdateMedia,
}: Props) {
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'posts' | 'saved' | 'liked'>('posts');
  const [menuOpen, setMenuOpen] = useState(false);
  const [updatingMedia, setUpdatingMedia] = useState<'avatar' | 'banner' | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const shownTab = isMe ? tab : 'posts';
  const listVideos = shownTab === 'posts' ? videos : shownTab === 'saved' ? savedVideos : likedVideos;
  const emptyText = shownTab === 'posts' ? 'Пока нет видео' : shownTab === 'saved' ? 'В избранном пока пусто' : 'Нет понравившихся видео';
  const status = profile.status?.trim();
  const newVisitors = visitors.filter((visitor) => !visitor.is_seen).length;

  async function selectMedia(kind: 'avatar' | 'banner', file: File | undefined) {
    if (!file || !onUpdateMedia) return;
    setMediaError(null);
    setUpdatingMedia(kind);
    try {
      await onUpdateMedia(kind, file);
    } catch {
      setMediaError('Не удалось обновить изображение. Попробуйте ещё раз.');
    } finally {
      setUpdatingMedia(null);
    }
  }

  const showStory = hasStory && Boolean(onOpenStory);
  const avatar = showStory ? (
    <span data-story="true" className="story-ring block h-[82px] w-[82px] rounded-full p-[4px]">
      <span className="block h-full w-full overflow-hidden rounded-full border-2 border-white bg-neutral-200">
        {profile.avatar_url && <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />}
      </span>
    </span>
  ) : (
    <span className="block h-[82px] w-[82px] overflow-hidden rounded-full border-[3px] border-white bg-neutral-200 shadow-md">
      {profile.avatar_url && <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />}
    </span>
  );

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-white animate-[slideUp_0.25s_ease-out]">
      <div className="relative flex-1 overflow-y-auto overscroll-none pb-(--nav-h)">
        <div className="relative h-[130px] bg-neutral-950">
          <img src={profile.banner_url || DEFAULT_BANNER_URL} alt="Обложка профиля" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-linear-to-b from-transparent via-transparent to-white" />
          <div className="absolute inset-x-0 top-0 z-30 flex items-start justify-between px-3 pt-3">
            {isMe ? (
              <button onClick={onEdit} aria-label="Редактировать профиль" className={ROUND_BUTTON}>
                <NeonPencilIcon className="h-5 w-5" />
              </button>
            ) : (
              <button onClick={onClose} aria-label="Закрыть" className={ROUND_BUTTON}>
                <X className="h-5 w-5" />
              </button>
            )}
            {isMe && (
              <div className="flex items-center gap-2">
                <button onClick={onOpenVisitors} aria-label="Просмотры профиля" className={ROUND_BUTTON}>
                  <NeonEyeIcon className="h-5 w-5" />
                  {newVisitors > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                      {formatCount(newVisitors)}
                    </span>
                  )}
                </button>
                <button onClick={() => bannerInputRef.current?.click()} aria-label="Изменить обложку" className={ROUND_BUTTON}>
                  {updatingMedia === 'banner' ? <span className={SPINNER} /> : <NeonFrameIcon className="h-5 w-5" />}
                </button>
                <div className="relative">
                  <button onClick={() => setMenuOpen((open) => !open)} aria-label="Меню" aria-expanded={menuOpen} className={ROUND_BUTTON}>
                    <NeonMenuIcon className="h-5 w-5" />
                  </button>
                  {menuOpen && (
                    <>
                      <button aria-label="Закрыть меню" className="fixed inset-0 cursor-default" onClick={() => setMenuOpen(false)} />
                      <div className="absolute right-0 top-10 w-40 overflow-hidden rounded-xl border border-neutral-100 bg-white shadow-xl">
                        <button onClick={() => { setMenuOpen(false); onLogout(); }} className="block w-full px-4 py-3 text-left text-sm font-semibold text-rose-500 active:bg-neutral-50">
                          Выйти
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          {isMe && <input ref={bannerInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => selectMedia('banner', event.target.files?.[0])} />}
          {isMe && <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => selectMedia('avatar', event.target.files?.[0])} />}
        </div>

        <div className="relative z-10 -mt-7 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-black leading-tight tracking-tight text-neutral-950">{profile.display_name}</h1>
            <p className="mt-0.5 truncate text-xs text-neutral-500">@{profile.username}</p>
            <div className="mt-2.5 flex items-start gap-4">
              <Stat value={following} label="Подписки" onClick={() => onOpenFollowList('following')} />
              <Stat value={followers} label="Подписчики" onClick={() => onOpenFollowList('followers')} />
              <Stat value={likesTotal} label="Лайки" />
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end">
            {isMe ? (
              <button onClick={onEditStatus} aria-label="Изменить статус" className="mb-1 max-w-[150px] truncate rounded-2xl rounded-br-sm bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-900 shadow-md">
                {status || 'Что нового...'}
              </button>
            ) : (
              status && <span className="mb-1 max-w-[150px] truncate rounded-2xl rounded-br-sm bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-900 shadow-md">{status}</span>
            )}
            {isMe ? (
              <span className="relative block">
                <button onClick={() => (showStory ? onOpenStory?.() : avatarInputRef.current?.click())} aria-label={showStory ? 'Открыть вашу историю' : 'Изменить аватарку'} className="block rounded-full">
                  {avatar}
                </button>
                <button onClick={() => avatarInputRef.current?.click()} aria-label="Изменить аватарку" tabIndex={showStory ? 0 : -1} className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-sky-400 text-white ring-2 ring-white">
                  {updatingMedia === 'avatar' ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Plus className="h-4 w-4" strokeWidth={3} />}
                </button>
              </span>
            ) : showStory ? (
              <button onClick={() => onOpenStory?.()} aria-label={`История @${profile.username}`} className="block rounded-full">
                {avatar}
              </button>
            ) : (
              avatar
            )}
          </div>
        </div>

        <div className="px-4">
          {profile.bio && <p className="my-2 text-sm leading-snug text-neutral-800">{profile.bio}</p>}
          {mediaError && <p className="my-2 text-sm text-rose-500">{mediaError}</p>}
          {!isMe && (
            <div className="my-2 flex gap-2">
              <button onClick={onFollow} className={`flex-1 rounded-lg py-2 text-sm font-bold ${isFollowing ? 'bg-neutral-100 text-neutral-800' : 'bg-rose-500 text-white'}`}>{isFollowing ? 'Вы подписаны' : 'Подписаться'}</button>
              {onMessage && <button onClick={onMessage} className="flex items-center gap-1.5 rounded-lg border border-neutral-200 px-4 py-2 text-sm font-bold text-neutral-800"><MessageCircle className="h-4 w-4" /> Сообщение</button>}
            </div>
          )}
        </div>

        <div className={`grid border-b border-neutral-200 text-neutral-400 ${isMe ? 'grid-cols-3' : 'grid-cols-1'}`}>
          <TabButton label="Видео" active={shownTab === 'posts'} onClick={() => setTab('posts')} icon={<NeonGridIcon className="h-6 w-6" active={shownTab === 'posts'} />} />
          {isMe && <TabButton label="Избранное" active={shownTab === 'saved'} onClick={() => setTab('saved')} icon={<span className={shownTab === 'saved' ? '' : 'opacity-55'}><NeonBookmarkIcon className="h-6 w-6" active={shownTab === 'saved'} /></span>} />}
          {isMe && <TabButton label="Понравившиеся" active={shownTab === 'liked'} onClick={() => setTab('liked')} icon={<NeonHeartTabIcon className="h-6 w-6" active={shownTab === 'liked'} />} />}
        </div>
        <div className="grid grid-cols-3 gap-[1px] bg-white">
          {listVideos.map((video) => (
            <button key={video.id} data-testid="profile-video-tile" onClick={() => onOpenVideo(shownTab, video.id)} className="relative aspect-[3/4] overflow-hidden bg-neutral-100">
              <VideoThumb videoUrl={video.video_url} thumbUrl={video.thumb_url} alt={video.description ?? ''} />
              <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/60 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-bold text-white">
                <Play className="h-3 w-3" /> {formatCount(video.views_count)}
              </span>
            </button>
          ))}
          {listVideos.length === 0 && <p className="col-span-3 py-12 text-center text-sm text-neutral-400">{emptyText}</p>}
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label, onClick }: { value: number; label: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="block text-[15px] font-black leading-tight text-neutral-950">{formatCount(value)}</span>
      <span className="block text-[11px] leading-tight text-neutral-500">{label}</span>
    </>
  );
  if (onClick) return <button onClick={onClick} aria-label={`${label}: ${value}`} className="text-left active:opacity-60">{content}</button>;
  return <div>{content}</div>;
}

function TabButton({ active = false, onClick, icon, label }: { active?: boolean; onClick?: () => void; icon: React.ReactNode; label: string }) {
  return <button onClick={onClick} aria-label={label} aria-pressed={active} className={`flex h-10 items-center justify-center border-b-2 transition-colors ${active ? 'border-neutral-950 text-neutral-950' : 'border-transparent'}`}>{icon}</button>;
}
