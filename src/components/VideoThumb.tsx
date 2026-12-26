import { coverUrl, firstFrameUrl } from '@/lib/cloudinary';
import { filterCss } from '@/lib/filters';

type Props = { videoUrl: string; thumbUrl?: string | null | undefined; alt?: string | undefined; className?: string | undefined };

/** First frame of a video: a Cloudinary cover image, or the video itself parked on its first frame. */
export default function VideoThumb({ videoUrl, thumbUrl, alt = '', className = 'h-full w-full object-cover' }: Props) {
  const cover = coverUrl(videoUrl);
  const css = filterCss(videoUrl);
  const style = css ? { filter: css } : undefined;
  if (cover) return <img src={cover} alt={alt} loading="lazy" className={className} style={style} />;
  return <video src={firstFrameUrl(videoUrl)} poster={thumbUrl ?? undefined} preload="metadata" muted playsInline className={className} style={style} />;
}
