import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Heart, Music2, Play, Plus } from 'lucide-react';
import { NeonAvatarButton, NeonBookmarkIcon, NeonCommentIcon, NeonHeartIcon, NeonShareIcon } from '@/components/NeonButtons';
import { formatCount } from '@/lib/format';
import { coverUrl, playbackUrl } from '@/lib/cloudinary';
import { filterCss } from '@/lib/filters';
import PhotoMontage from '@/components/PhotoMontage';
import { isPhotoUrl, photoDisplayUrl } from '@/lib/photos';
import { isMuted, justUnlocked, playMusicAlone, playMusicWith, registerActiveVideo, setMuted, unlockSound, useMuted } from '@/lib/sound';
import type { FeedLoad } from '@/lib/swipe';
import { soundSrc, soundVolume } from '@/lib/tracks';
import { createTapHandler } from '@/lib/taps';
import type { Video } from '@/lib/types';

type Props = {
  video: Video;
  active: boolean;
  /** How much of the video to load: all of it, its first data, or only the cover picture. */
  load?: FeedLoad | undefined;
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
  /** The author has an active story: the avatar gets the story ring and opens the story. */
  hasStory?: boolean | undefined;
  onOpenStory?: ((authorId: string) => void) | undefined;
  onShare?: ((video: Video) => void) | undefined;
  extraAction?: ReactNode | undefined;
};

type FollowAnim = 'idle' | 'done' | 'fading';

export default function VideoCard({
  video,
  active,
  load = 'auto',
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
  hasStory = false,
  onOpenStory,
  onShare,
  extraAction,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const muted = useMuted();
  const [userPaused, setUserPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [wide, setWide] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [burst, setBurst] = useState(0);
  const [followAnim, setFollowAnim] = useState<FollowAnim>('idle');
  const wasActive = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;
  const userPausedRef = useRef(false);
  userPausedRef.current = userPaused;
  // A video with a chosen track plays silently: the track replaces its own sound.
  const hasMusic = Boolean(video.audio_url);
  // A photo post shows its photos (animated when it was published with auto-edit) instead of a video.
  const photoList = video.photo_urls && video.photo_urls.length > 0 ? video.photo_urls : isPhotoUrl(video.video_url) ? [video.video_url] : null;
  const photoKey = photoList ? photoList.join('|') : '';
  const photos = useMemo(() => (photoKey ? photoKey.split('|').map(photoDisplayUrl) : null), [photoKey]);
  const isPhoto = photos !== null;
  const photoRef = useRef(isPhoto);
  photoRef.current = isPhoto;
  const photoMusic = useRef<ReturnType<typeof playMusicAlone> | null>(null);
  const showVideo = !isPhoto && load !== 'none';

  // Latest values for the tap handler, which is created once.
  const latest = useRef({ liked, video, onLike });
  latest.current = { liked, video, onLike };

  const taps = useMemo(
    () =>
      createTapHandler({
        onSingle: () => {
          if (photoRef.current) {
            // A photo post pauses and resumes its animation and its track.
            const next = !userPausedRef.current;
            userPausedRef.current = next;
            setUserPaused(next);
            if (next) photoMusic.current?.pause();
            else photoMusic.current?.start();
            return;
          }
          const el = videoRef.current;
          if (!el) return;
          if (el.paused) {
            userPausedRef.current = false;
            setUserPaused(false);
            void el.play().catch(() => {});
          } else {
            userPausedRef.current = true;
            setUserPaused(true);
            el.pause();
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
    const playSilently = () => {
      el.muted = true;
      setMuted(true);
      void el.play().catch(() => {});
    };
    const applySound = () => {
      if (hasMusic || isMuted()) {
        el.muted = true;
        return;
      }
      el.muted = false;
      // A browser that refuses sound stops the video: keep it running without sound until the next touch.
      if (el.paused && !userPausedRef.current) playSilently();
    };
    if (wasActive.current) {
      applySound();
      if (!userPausedRef.current && el.paused) void el.play().catch(() => {});
      return;
    }
    wasActive.current = true;
    userPausedRef.current = false;
    setUserPaused(false);
    try {
      el.currentTime = 0;
    } catch {
      // not seekable yet
    }
    // iPhone Safari only starts a silent video by itself: start silent, then turn the sound on.
    el.muted = true;
    const touched = navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
    setMuted(!touched);
    el.play()
      .then(() => {
        if (videoRef.current === el && activeRef.current) applySound();
      })
      .catch(() => {
        if (videoRef.current === el && activeRef.current && !userPausedRef.current) playSilently();
      });
  }, [active, muted, hasMusic, showVideo]);

  // A video that leaves the feed gives its connection and memory back.
  useEffect(() => {
    if (!showVideo) return;
    const el = videoRef.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
    };
  }, [showVideo]);

  // The first touch anywhere gives the video on screen its sound back.
  useEffect(() => {
    const el = videoRef.current;
    if (!active || !el) return;
    return registerActiveVideo({ el, hasMusic, mayPlay: () => !userPausedRef.current });
  }, [active, hasMusic, showVideo]);

  useEffect(() => {
    const el = videoRef.current;
    if (!active || !el || !video.audio_url) return;
    return playMusicWith(el, soundSrc(video.audio_url), soundVolume(video.audio_url));
  }, [active, video.audio_url, showVideo]);

  // Photo post: the track plays by itself while the post is on screen.
  useEffect(() => {
    if (!isPhoto || !active) return;
    userPausedRef.current = false;
    setUserPaused(false);
    setMuted(false);
    if (!video.audio_url) return;
    const player = playMusicAlone(soundSrc(video.audio_url), soundVolume(video.audio_url), () => !userPausedRef.current);
    photoMusic.current = player;
    return () => {
      player.dispose();
      photoMusic.current = null;
    };
  }, [isPhoto, active, video.audio_url]);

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
    if (muted) unlockSound();
    if (justUnlocked()) {
      // The touch that turned the sound on does not also pause the video.
      taps.tap(true);
      return;
    }
    taps.tap();
  }

  /** Starts the video again whenever the phone stopped it by itself (slow network, Safari quirks). */
  function resume(el: HTMLVideoElement) {
    if (!activeRef.current || userPausedRef.current || !el.paused) return;
    void el.play().catch(() => {});
  }

  function measure(el: HTMLVideoElement) {
    if (el.videoWidth > 0 && el.videoHeight > 0) setWide(el.videoWidth >= el.videoHeight);
  }

  function handleFollow() {
    if (followAnim !== 'idle') return;
    if (onFollow(video.user_id)) setFollowAnim('done');
  }

  const showFollowBadge = !isOwn && (followAnim !== 'idle' || !following);
  const parts = (video.description ?? '').split(/(#[^\s#]+)/g);
  const poster = video.thumb_url ?? coverUrl(video.video_url) ?? undefined;
  const css = filterCss(video.video_url);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-testid="video-card" data-active={active}>
      {!loaded && !poster && !photos && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white/80" />
        </div>
      )}
      {photos ? (
        <div className="absolute inset-0" style={css ? { filter: css } : undefined}>
          <PhotoMontage photos={photos} playing={active && !userPaused} animated={Boolean(video.auto_edit)} />
        </div>
      ) : (
        <>
          {/* Horizontal and square videos are shown whole, over their own blurred cover instead of black bars. */}
          {wide && poster && (
            <img src={poster} alt="" aria-hidden="true" data-testid="video-backdrop" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl" style={css ? { filter: css } : undefined} />
          )}
          {showVideo ? (
            <video
              ref={videoRef}
              src={playbackUrl(video.video_url)}
              poster={poster}
              playsInline
              webkit-playsinline="true"
              disablePictureInPicture
              autoPlay={active}
              loop
              muted
              preload={load === 'auto' ? 'auto' : 'metadata'}
              onLoadedMetadata={(event) => measure(event.currentTarget)}
              onResize={(event) => measure(event.currentTarget)}
              onLoadedData={(event) => {
                setLoaded(true);
                measure(event.currentTarget);
                resume(event.currentTarget);
              }}
              onCanPlay={(event) => {
                setBuffering(false);
                resume(event.currentTarget);
              }}
              onStalled={(event) => resume(event.currentTarget)}
              onWaiting={() => setBuffering(true)}
              onPlaying={() => setBuffering(false)}
              onPause={(event) => {
                // Only a tap pauses the video on screen: anything else gets it going again, silently if needed.
                const el = event.currentTarget;
                if (!activeRef.current || userPausedRef.current || el.ended || document.hidden) return;
                if (!el.muted) {
                  el.muted = true;
                  setMuted(true);
                }
                void el.play().catch(() => {});
              }}
              className={`absolute inset-0 h-full w-full ${wide ? 'object-contain' : 'object-cover'}`}
              style={css ? { filter: css } : undefined}
            />
          ) : (
            poster && <img src={poster} alt="" className={`absolute inset-0 h-full w-full ${wide ? 'object-contain' : 'object-cover'}`} style={css ? { filter: css } : undefined} />
          )}
        </>
      )}
      {active && buffering && !userPaused && showVideo && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="buffering">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-white/90" />
        </div>
      )}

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

      <div className="pointer-events-none absolute bottom-[calc(var(--nav-h)+20px)] left-4 right-20 text-white">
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

      <div className="absolute bottom-[calc(var(--nav-h)+20px)] right-1.5 flex flex-col items-center gap-4 text-white">
        <div className="relative mb-2 h-12 w-12">
          <NeonAvatarButton avatarUrl={video.profiles.avatar_url} story={hasStory} label={hasStory ? `История @${video.profiles.username}` : `Профиль @${video.profiles.username}`} onClick={() => (hasStory && onOpenStory ? onOpenStory(video.user_id) : onOpenProfile(video.user_id))} />
          {showFollowBadge && (
            <button
              onClick={handleFollow}
              aria-label={followAnim === 'idle' ? 'Подписаться' : 'Вы подписаны'}
              className={`absolute -bottom-2.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-linear-to-br from-[#38bdf8] to-[#8b5cf6] text-white shadow-[0_0_6px_rgba(99,102,241,0.9)] transition-all duration-300 ${
                followAnim === 'fading' ? 'scale-50 opacity-0' : 'scale-100 opacity-100'
              }`}
            >
              {followAnim === 'idle' ? <Plus className="h-3.5 w-3.5" strokeWidth={3} /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
          )}
        </div>
        <button onClick={() => onLike(video)} aria-label="Нравится" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <NeonHeartIcon className="h-9 w-9" active={liked} />
          <span className="text-xs font-medium">{formatCount(video.likes_count)}</span>
        </button>
        <button onClick={() => onOpenComments(video)} aria-label="Комментарии" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <NeonCommentIcon className="h-9 w-9" />
          <span className="text-xs font-medium">{formatCount(video.comments_count)}</span>
        </button>
        <button onClick={() => onSave(video)} className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <NeonBookmarkIcon className="h-9 w-9" active={saved} />
          <span className="text-xs font-medium">Сохранить</span>
        </button>
        {onShare && (
          <button onClick={() => onShare(video)} aria-label="Поделиться" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
            <NeonShareIcon className="h-9 w-9" />
            <span className="text-xs font-medium">Поделиться</span>
          </button>
        )}
        {extraAction}
      </div>
    </div>
  );
}
