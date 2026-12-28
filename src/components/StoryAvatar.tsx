import type { ReactNode } from 'react';

type Props = {
  avatarUrl: string | null;
  /** Shimmering neon ring: the person has an active story. */
  story: boolean;
  /** Tailwind size classes of the whole circle, ring included. */
  className?: string | undefined;
  /** Classes of the inner picture, used when there is no story ring. */
  plainClassName?: string | undefined;
  children?: ReactNode | undefined;
};

/** Round avatar; with `story` it sits inside a flowing cyan-pink neon ring. */
export default function StoryAvatar({ avatarUrl, story, className = 'h-14 w-14', plainClassName = 'bg-neutral-700', children }: Props) {
  const picture = avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : children;
  if (!story) {
    return <span data-story="false" className={`flex items-center justify-center overflow-hidden rounded-full ${plainClassName} ${className}`}>{picture}</span>;
  }
  return (
    <span data-story="true" className={`story-ring block rounded-full p-[3px] ${className}`}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-black bg-neutral-700">{picture}</span>
    </span>
  );
}
