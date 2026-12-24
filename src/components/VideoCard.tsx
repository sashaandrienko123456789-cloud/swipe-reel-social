import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Check, Heart, MessageCircle, Music2, Play, Plus } from 'lucide-react';
import { formatCount } from '@/lib/format';
import { coverUrl, playbackUrl } from '@/lib/cloudinary';
import { setMuted, useMuted } from '@/lib/sound';
import { createTapHandler } from '@/lib/taps';
import type { Video } from '@/lib/types';

type Props = {
  video: Video;
  active: boolean;
  liked: boolean;
  saved: boolean;
  isOwn: boolean;
  following: boolean;
  onLike: (video: Video) => void;
  onSave: (video: Video) => void;
  onOpenComments: (video: Video) => void;
  onTagClick: (tag: string) => void;
  /** Returns false when the follow could not start (for example, the visitor is signed out). */
  onFollow: (authorId: string) => boolean;
  onOpenProfile: (authorId: string) => void;
  extraAction?: ReactNode | undefined;
};

type FollowAnim = 'idle' | 'done' | 'fading';

export default function VideoCard({
  video,
  active,
  liked,
  saved,
  isOwn,
  following,
  onLike,
  onSave,
  onOpenComments,
  onTagClick,
  onFollow,
  onOpenProfile,
  extraAction,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const muted = useMuted();
  const [userPaused, setUserPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [burst, setBurst] = useState(0);
  const [followAnim, setFollowAnim] = useState<FollowAnim>('idle');
  const wasActive = useRef(false);

  // Latest values for the tap handler, which is created once.
  const latest = useRef({ liked, video, onLike });
  latest.current = { liked, video, onLike };

  const taps = useMemo(
    () =>
      createTapHandler({
        onSingle: () => {
          const el = videoRef.current;
          if (!el) return;
          if (el.paused) {
            void el.play().catch(() => {});
            setUserPaused(false);
          } else {
            el.pause();
            setUserPaused(true);
          }
        },
        onDouble: () => {
          // Double tap only likes: it never pauses and never removes a like.
          const current = latest.current;
          if (!current.liked) current.onLike(current.video);
          setBurst((value) => value + 1);
        },
      }),
    []
  );

  useEffect(() => () => taps.cancel(), [taps]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (!active) {
      wasActive.current = false;
      el.pause();
      el.muted = true;
      return;
    }
    if (!wasActive.current) {
      wasActive.current = true;
      setUserPaused(false);
      try {
        el.currentTime = 0;
      } catch {
        // not seekable yet
      }
    }
    el.muted = muted;
    el.play().catch(() => {
      // The browser refused to start with sound: fall back to silent playback.
      if (el.muted) return;
      el.muted = true;
      setMuted(true);
      el.play().catch(() => {});
    });
  }, [active, muted]);

  useEffect(() => {
    if (burst === 0) return;
    const timer = setTimeout(() => setBurst(0), 800);
    return () => clearTimeout(timer);
  }, [burst]);

  useEffect(() => {
    if (followAnim === 'idle') return;
    const timer = setTimeout(() => setFollowAnim(followAnim === 'done' ? 'fading' : 'idle'), followAnim === 'done' ? 700 : 300);
    return () => clearTimeout(timer);
  }, [followAnim]);

  function handleTap() {
    if (muted) {
      // First touch turns the sound on for this and every following video; it does not pause.
      const el = videoRef.current;
      if (el) {
        el.muted = false;
        void el.play().catch(() => {});
      }
      setMuted(false);
      taps.tap(true);
      return;
    }
    taps.tap();
  }

  function handleFollow() {
    if (followAnim !== 'idle') return;
    if (onFollow(video.user_id)) setFollowAnim('done');
  }

  const showFollowBadge = !isOwn && (followAnim !== 'idle' || !following);
  const parts = (video.description ?? '').split(/(#[^\s#]+)/g);
  const poster = video.thumb_url ?? coverUrl(video.video_url) ?? undefined;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-testid="video-card" data-active={active}>
      {!loaded && !poster && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white/80" />
        </div>
      )}
      <video
        ref={videoRef}
        src={playbackUrl(video.video_url)}
        poster={poster}
        playsInline
        autoPlay
        loop
        muted={!active || muted}
        preload="auto"
        onLoadedData={(event) => {
          setLoaded(true);
          setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight);
        }}
        onLoadedMetadata={(event) => setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight)}
        onResize={(event) => setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight)}
        className={`absolute inset-0 h-full w-full ${landscape ? 'object-contain' : 'object-cover'}`}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-linear-to-t from-black/70 via-black/30 to-transparent" />

      <div className="absolute inset-0" data-testid="video-tap-area" onClick={handleTap} />

      {active && userPaused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="pause-icon">
          <Play className="h-20 w-20 fill-white/70 text-white/70" />
        </div>
      )}

      {burst > 0 && (
        <div key={burst} className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="like-burst">
          <Heart className="h-32 w-32 animate-[likeBurst_0.8s_ease-out_forwards] fill-rose-500 text-rose-500 drop-shadow-2xl" />
        </div>
      )}

      <div className="pointer-events-none absolute bottom-20 left-4 right-20 text-white">
        <p className="mb-1 text-[15px] font-semibold">@{video.profiles.username}</p>
        <p className="mb-2 text-sm leading-snug">
          {parts.map((part, i) =>
            part.startsWith('#') ? (
              <button key={i} onClick={() => onTagClick(part.slice(1))} className="pointer-events-auto font-semibold hover:underline">
                {part}
              </button>
            ) : (
              <span key={i}>{part}</span>
            )
          )}
        </p>
        <div className="flex items-center gap-2 text-sm">
          <Music2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{video.music_name}</span>
        </div>
      </div>

      <div className="absolute bottom-20 right-3 flex flex-col items-center gap-5 text-white">
        <div className="relative mb-2 h-12 w-12">
          <button
            onClick={() => onOpenProfile(video.user_id)}
            aria-label={`Профиль @${video.profiles.username}`}
            className="h-12 w-12 overflow-hidden rounded-full border-2 border-white bg-neutral-700"
          >
            {video.profiles.avatar_url && <img src={video.profiles.avatar_url} alt="" className="h-full w-full object-cover" />}
          </button>
          {showFollowBadge && (
            <button
              onClick={handleFollow}
              aria-label={followAnim === 'idle' ? 'Подписаться' : 'Вы подписаны'}
              className={`absolute -bottom-2.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-rose-500 text-white shadow-md transition-all duration-300 ${
                followAnim === 'fading' ? 'scale-50 opacity-0' : 'scale-100 opacity-100'
              }`}
            >
              {followAnim === 'idle' ? <Plus className="h-3.5 w-3.5" strokeWidth={3} /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
          )}
        </div>
        <button onClick={() => onLike(video)} aria-label="Нравится" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <Heart className={`h-8 w-8 transition-colors ${liked ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
          <span className="text-xs font-medium">{formatCount(video.likes_count)}</span>
        </button>
        <button onClick={() => onOpenComments(video)} aria-label="Комментарии" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <MessageCircle className="h-8 w-8" />
          <span className="text-xs font-medium">{formatCount(video.comments_count)}</span>
        </button>
        <button onClick={() => onSave(video)} className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <Bookmark className={`h-8 w-8 transition-colors ${saved ? 'fill-amber-400 text-amber-400' : 'text-white'}`} />
          <span className="text-xs font-medium">Сохранить</span>
        </button>
        {extraAction}
      </div>
    </div>
  );
}
