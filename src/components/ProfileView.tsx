import { useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Camera,
  Eye,
  Grid3X3,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  X,
} from 'lucide-react';
import { formatCount } from '@/lib/format';
import VideoThumb from '@/components/VideoThumb';
import { DEFAULT_BANNER_URL } from '@/lib/identity';
import type { Profile, ProfileVisitor } from '@/lib/types';
import type { ProfileVideo } from '@/components/ProfileVideoViewer';

const DEFAULT_BANNER = DEFAULT_BANNER_URL;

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
  onUpdateMedia?: ((kind: 'avatar' | 'banner', file: File) => Promise<void>) | undefined;
};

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
  onUpdateMedia,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [scrollY, setScrollY] = useState(0);
  const [tab, setTab] = useState<'posts' | 'saved' | 'liked'>('posts');
  const [menuOpen, setMenuOpen] = useState(false);
  const [updatingMedia, setUpdatingMedia] = useState<'avatar' | 'banner' | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const compactBar = Math.min(scrollY / 70, 1);
  const shownTab = isMe ? tab : 'posts';
  const listVideos = shownTab === 'posts' ? videos : shownTab === 'saved' ? savedVideos : likedVideos;
  const emptyText = shownTab === 'posts' ? 'Пока нет видео' : shownTab === 'saved' ? 'В избранном пока пусто' : 'Нет понравившихся видео';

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

  return (
    <div className="fixed inset-0 z-20 bg-white flex flex-col animate-[slideUp_0.25s_ease-out]">
      <div
        ref={scrollRef}
        onScroll={(event) => setScrollY(event.currentTarget.scrollTop)}
        className="relative flex-1 overflow-y-auto pb-14"
      >
        <div className="relative h-[180px] overflow-hidden bg-neutral-950">
          <img
            src={profile.banner_url || DEFAULT_BANNER}
            alt="Обложка профиля"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-b from-black/55 via-black/5 to-black/75" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-b from-transparent to-white" />
          <div className="absolute top-0 inset-x-0 flex items-center justify-between px-4 py-3 text-white">
            <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-black/30 p-1">
              <X className="h-6 w-6" />
            </button>
            <div className="flex items-center gap-2">
              {isMe && (
                <button onClick={onOpenVisitors} className="flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-1.5" aria-label="Просмотры профиля">
                  <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white/20">
                    {visitors[0]?.profile.avatar_url ? <img src={visitors[0].profile.avatar_url} alt="" className="h-full w-full object-cover" /> : <Eye className="h-4 w-4" />}
                  </span>
                  <span className="text-xs font-bold">{visitors.length}</span>
                </button>
              )}
              {isMe && (
                <button onClick={() => bannerInputRef.current?.click()} className="rounded-full bg-black/35 p-2" aria-label="Изменить баннер">
                  {updatingMedia === 'banner' ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Camera className="h-5 w-5" />}
                </button>
              )}
              <button className="rounded-full bg-black/35 p-2" aria-label="Ещё">
                <MoreHorizontal className="h-5 w-5" />
              </button>
            </div>
          </div>
          {isMe && <input ref={bannerInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => selectMedia('banner', event.target.files?.[0])} />}
          {isMe && <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => selectMedia('avatar', event.target.files?.[0])} />}
        </div>

        <div
          className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-neutral-100 bg-white/95 px-5 backdrop-blur"
          style={{ opacity: compactBar, pointerEvents: compactBar > 0.9 ? 'auto' : 'none' }}
        >
          <p className="truncate text-sm font-black text-neutral-950">{profile.display_name}</p>
          <div className="relative">
            <button onClick={() => setMenuOpen((open) => !open)} aria-label="Меню" className="rounded-full p-1.5 hover:bg-neutral-100">
              <MoreHorizontal className="h-5 w-5 text-neutral-800" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-10 w-48 overflow-hidden rounded-xl border border-neutral-100 bg-white shadow-xl">
                {isMe ? (
                  <>
                    <button onClick={() => { setMenuOpen(false); onEdit(); }} className="block w-full px-4 py-3 text-left text-sm font-semibold text-neutral-800 hover:bg-neutral-50">Редактировать профиль</button>
                    <button onClick={() => { setMenuOpen(false); onLogout(); }} className="block w-full px-4 py-3 text-left text-sm font-semibold text-rose-500 hover:bg-neutral-50">Выйти</button>
                  </>
                ) : (
                  <button onClick={() => { setMenuOpen(false); onFollow(); }} className="block w-full px-4 py-3 text-left text-sm font-semibold text-neutral-800 hover:bg-neutral-50">{isFollowing ? 'Отписаться' : 'Подписаться'}</button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="relative rounded-t-[30px] bg-white px-5 pb-5 pt-5">
          <div className="relative flex items-start justify-between">
            <div className="pt-12">
              <div className="flex items-center gap-1.5">
                <h1 className="text-3xl font-black tracking-tight text-neutral-950">{profile.display_name}</h1>
                <BadgeCheck className="h-5 w-5 fill-cyan-500/15 text-cyan-500" />
              </div>
              <p className="mt-0.5 text-sm font-semibold text-neutral-500">@{profile.username}</p>
            </div>
            {isMe && (
              <button onClick={() => avatarInputRef.current?.click()} className="absolute -top-[76px] right-5 flex flex-col items-center" aria-label="Изменить аватарку">
                <span onClick={(event) => { event.stopPropagation(); onEditStatus?.(); }} className="mb-2 max-w-[180px] truncate rounded-2xl rounded-br-sm bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 shadow-lg" role="button" tabIndex={0} aria-label="Изменить статус">
                  {profile.status?.trim() || 'Что нового...'}
                </span>
                <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-neutral-200 shadow-2xl">
                  {profile.avatar_url && <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />}
                </span>
                <span className={`-mt-6 ml-10 flex h-8 w-8 items-center justify-center self-end rounded-full bg-cyan-400 text-neutral-950 ring-4 ring-white ${updatingMedia === 'avatar' ? 'animate-pulse' : ''}`}>
                  {updatingMedia === 'avatar' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-950/30 border-t-neutral-950" /> : <Pencil className="h-4 w-4" />}
                </span>
              </button>
            )}
            {!isMe && (
              <>
                <div className="absolute -top-[76px] right-5 h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-neutral-200 shadow-2xl">
                  {profile.avatar_url && <img src={profile.avatar_url} alt={profile.username} className="h-full w-full object-cover" />}
                </div>
                <div className="mt-14 flex flex-col items-end gap-2">
                  <button onClick={onFollow} className={`rounded-lg px-6 py-2.5 text-sm font-bold ${isFollowing ? 'bg-neutral-100 text-neutral-800' : 'bg-rose-500 text-white'}`}>{isFollowing ? 'Вы подписаны' : 'Подписаться'}</button>
                  {onMessage && <button onClick={onMessage} className="flex items-center gap-1.5 rounded-lg border border-neutral-200 px-4 py-2 text-sm font-bold text-neutral-800"><MessageCircle className="h-4 w-4" /> Сообщение</button>}
                </div>
              </>
            )}
          </div>

          <div className="mt-5 flex items-start justify-between border-y border-neutral-100 py-4">
            <Stat value={following} label="Подписки" onClick={() => onOpenFollowList('following')} />
            <Stat value={followers} label="Подписчики" onClick={() => onOpenFollowList('followers')} />
            <Stat value={likesTotal} label="Отметки нравится" />
          </div>
          {profile.bio && <p className="mt-4 max-w-md text-[15px] font-semibold leading-6 text-neutral-800">{profile.bio}</p>}
          {mediaError && <p className="mt-3 text-sm text-rose-500">{mediaError}</p>}
          {isMe && (
            <div className="mt-4 flex gap-2">
              <button onClick={onEdit} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3 text-sm font-bold text-white"><Pencil className="h-4 w-4" /> Редактировать профиль</button>
              <button onClick={onLogout} className="rounded-xl border border-neutral-200 px-4 py-3 text-sm font-bold text-neutral-700">Выйти</button>
            </div>
          )}
        </div>

        <div className="border-t border-neutral-200">
          <div className={`grid border-b border-neutral-200 text-neutral-400 ${isMe ? 'grid-cols-3' : 'grid-cols-1'}`}>
            <TabButton label="Видео" active={shownTab === 'posts'} onClick={() => setTab('posts')} icon={<Grid3X3 className="h-5 w-5" />} />
            {isMe && <TabButton label="Избранное" active={shownTab === 'saved'} onClick={() => setTab('saved')} icon={<Bookmark className={`h-5 w-5 ${shownTab === 'saved' ? 'fill-amber-400 text-amber-400' : ''}`} />} />}
            {isMe && <TabButton label="Понравившиеся" active={shownTab === 'liked'} onClick={() => setTab('liked')} icon={<Heart className={`h-5 w-5 ${shownTab === 'liked' ? 'fill-rose-500 text-rose-500' : ''}`} />} />}
          </div>
          <div className="grid grid-cols-3 gap-0.5 bg-white p-0.5">
            {listVideos.map((video) => (
              <button key={video.id} data-testid="profile-video-tile" onClick={() => onOpenVideo(shownTab, video.id)} className="group relative aspect-[0.73] overflow-hidden bg-neutral-100">
                <VideoThumb videoUrl={video.video_url} thumbUrl={video.thumb_url} alt={video.description ?? ''} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/60 to-transparent px-2 pb-1.5 pt-5 text-xs font-bold text-white"><Play className="h-3.5 w-3.5 fill-white" /> {formatCount(video.views_count)}</div>
              </button>
            ))}
            {listVideos.length === 0 && <p className="col-span-3 py-12 text-center text-sm text-neutral-400">{emptyText}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label, onClick }: { value: number; label: string; onClick?: () => void }) {
  if (onClick) return <button onClick={onClick} aria-label={`${label}: ${value}`} className="min-w-0 flex-1 text-center first:text-left last:text-right active:opacity-60"><p className="text-xl font-black tracking-tight text-neutral-950">{formatCount(value)}</p><p className="mt-0.5 truncate text-xs font-medium text-neutral-500">{label}</p></button>;
  return <div className="min-w-0 flex-1 text-center first:text-left last:text-right"><p className="text-xl font-black tracking-tight text-neutral-950">{formatCount(value)}</p><p className="mt-0.5 truncate text-xs font-medium text-neutral-500">{label}</p></div>;
}

function TabButton({ active = false, onClick, icon, label }: { active?: boolean; onClick?: () => void; icon: React.ReactNode; label: string }) {
  return <button onClick={onClick} aria-label={label} aria-pressed={active} className={`flex h-12 items-center justify-center border-b-2 transition-colors ${active ? 'border-neutral-950 text-neutral-950' : 'border-transparent'}`}>{icon}</button>;
}
