import { coverUrl, firstFrameUrl } from '@/lib/cloudinary';

type Props = { videoUrl: string; thumbUrl?: string | null | undefined; alt?: string | undefined; className?: string | undefined };

/** First frame of a video: a Cloudinary cover image, or the video itself parked on its first frame. */
export default function VideoThumb({ videoUrl, thumbUrl, alt = '', className = 'h-full w-full object-cover' }: Props) {
  const cover = coverUrl(videoUrl);
  if (cover) return <img src={cover} alt={alt} loading="lazy" className={className} />;
  return <video src={firstFrameUrl(videoUrl)} poster={thumbUrl ?? undefined} preload="metadata" muted playsInline className={className} />;
}
