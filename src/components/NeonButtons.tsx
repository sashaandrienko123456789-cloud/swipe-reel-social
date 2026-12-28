import { useId, type CSSProperties, type ReactNode } from 'react';

const CYAN = '#22d3ee';
const PINK = '#f472b6';
const HOT = '#ec4899';
const LIKED = '#ff007f';
const VIOLET = '#8b5cf6';
const LILAC = '#c084fc';
const SKY = '#38bdf8';

type IconProps = { className?: string | undefined; active?: boolean | undefined };

const BOLT = 'M4 0 L0 6 H2.7 L1.6 10.5 L6.2 4 H3.4 Z';

function glow(color: string, radius = 3): CSSProperties {
  return { filter: `drop-shadow(0 0 ${radius}px ${color})` };
}

function useGradientId(): string {
  return `neon${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/** Small lightning bolt, 6×10.5 units before scaling. */
function Bolt({ x, y, s = 1, fill, rotate = 0 }: { x: number; y: number; s?: number; fill: string; rotate?: number }) {
  return (
    <path
      d={BOLT}
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`}
      fill={fill}
      stroke="#ffffff"
      strokeOpacity={0.55}
      strokeWidth={0.35}
      strokeLinejoin="round"
    />
  );
}

/** The same outline drawn twice, the second one smaller, for the double neon contour. */
function Double({ d, outer, inner, cx = 16, cy = 16, scale = 0.72, width = 1.6 }: { d: string; outer: string; inner: string; cx?: number; cy?: number; scale?: number; width?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={outer} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      <path
        d={d}
        fill="none"
        stroke={inner}
        strokeWidth={width}
        strokeLinejoin="round"
        strokeLinecap="round"
        transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

/** `pressed` is the «on» look of a feed action: a strong glow in that colour and a slight enlargement. */
function Icon({ className, active = true, glowColor, pressed, children }: IconProps & { glowColor: string; pressed?: string | undefined; children: ReactNode }) {
  const filter = pressed ? { filter: `drop-shadow(0 0 4px ${pressed}) drop-shadow(0 0 10px ${pressed})` } : glow(glowColor, active ? 3 : 1.5);
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      data-pressed={pressed ? 'true' : 'false'}
      className={`${className ?? ''} ${pressed ? 'scale-110' : ''}`}
      style={{ overflow: 'visible', opacity: active ? 1 : 0.8, transition: 'opacity 0.2s, scale 0.2s, filter 0.2s', ...filter }}
    >
      {children}
    </svg>
  );
}

function Gradient({ id, stops, vertical = false }: { id: string; stops: string[]; vertical?: boolean }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2="1">
        {stops.map((color, index) => (
          <stop key={color + index} offset={stops.length === 1 ? 0 : index / (stops.length - 1)} stopColor={color} />
        ))}
      </linearGradient>
    </defs>
  );
}

const HOME = 'M4.5 14.5 L16 4.5 L27.5 14.5 V26 a2 2 0 0 1 -2 2 H6.5 a2 2 0 0 1 -2 -2 Z';
const PERSON = 'M16 5 a5 5 0 1 0 0.01 0 Z M5.5 27.5 c0 -6 4.5 -9.5 10.5 -9.5 s10.5 3.5 10.5 9.5';
const FRIENDS = 'M12 6.5 a4 4 0 1 0 0.01 0 Z M3.5 26.5 c0 -5 3.5 -8 8.5 -8 s8.5 3 8.5 8 M21 8 a3.3 3.3 0 1 1 0 6.6 M23.5 18.6 c3.2 0.8 5 3.4 5 7.4';
const ENVELOPE = 'M6 8 H26 a2.5 2.5 0 0 1 2.5 2.5 V22.5 a2.5 2.5 0 0 1 -2.5 2.5 H6 a2.5 2.5 0 0 1 -2.5 -2.5 V10.5 A2.5 2.5 0 0 1 6 8 Z M4.5 10.5 L16 18.5 L27.5 10.5';
const HEART = 'M16 27.5 C6 20.5 3 15.5 3 11 A6.5 6.5 0 0 1 16 8.5 A6.5 6.5 0 0 1 29 11 C29 15.5 26 20.5 16 27.5 Z';
const BUBBLE = 'M16 4 A11 11 0 1 1 9.5 23.9 L4.5 26.5 L6.3 20.6 A11 11 0 0 1 16 4 Z';
const BOOKMARK = 'M9 4 H23 a2 2 0 0 1 2 2 V28 L16 21.5 L7 28 V6 a2 2 0 0 1 2 -2 Z';
const SHARE = 'M18 5.5 L28.5 15 L18 24.5 V18.8 C11 18.8 6.5 21.2 3.5 26.5 C4.2 17.2 9 11.6 18 11.1 Z';

/* ---------- Bottom menu ---------- */

export function NeonHomeIcon({ className, active }: IconProps) {
  return (
    <Icon className={className} active={active} glowColor={CYAN}>
      <Double d={HOME} outer={CYAN} inner={PINK} cy={17.5} />
      <Bolt x={13.4} y={13.2} s={0.85} fill={HOT} />
    </Icon>
  );
}

export function NeonFriendsIcon({ className, active }: IconProps) {
  return (
    <Icon className={className} active={active} glowColor={CYAN}>
      <Double d={FRIENDS} outer={CYAN} inner={LILAC} cx={15} cy={17} scale={0.7} />
      <Bolt x={25.5} y={1} s={0.8} fill={LILAC} />
    </Icon>
  );
}

export function NeonInboxIcon({ className, active }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} active={active} glowColor={CYAN}>
      <Gradient id={id} stops={[HOT, LILAC]} />
      <Double d={ENVELOPE} outer={CYAN} inner="#67e8f9" cy={16.5} scale={0.74} />
      <Bolt x={23.5} y={0.5} s={0.95} fill={`url(#${id})`} />
    </Icon>
  );
}

export function NeonProfileIcon({ className, active }: IconProps) {
  return (
    <Icon className={className} active={active} glowColor={CYAN}>
      <Double d={PERSON} outer={CYAN} inner={LILAC} cy={17} scale={0.68} />
      <Bolt x={25} y={5} s={0.85} fill={HOT} />
    </Icon>
  );
}

/** Two-part create button: cyan left half, violet-to-pink right half, white plus on the seam. */
export function NeonCreateButton({ className = 'h-9 w-14' }: { className?: string | undefined }) {
  const id = useGradientId();
  return (
    <svg viewBox="0 0 64 40" fill="none" aria-hidden="true" className={className} style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={VIOLET} />
          <stop offset="1" stopColor={HOT} />
        </linearGradient>
      </defs>
      <path
        d="M13 5 H37 L29 33 H14 L3 39.5 L8 28 V10 a5 5 0 0 1 5 -5 Z"
        fill="rgba(34, 211, 238, 0.25)"
        stroke={CYAN}
        strokeWidth="2.2"
        strokeLinejoin="round"
        style={glow(CYAN, 4)}
      />
      <path
        d="M31 7 H50 L61 0.5 L56 12 V30 a5 5 0 0 1 -5 5 H23 Z"
        fill={`url(#${id})`}
        fillOpacity="0.85"
        stroke={PINK}
        strokeWidth="2.2"
        strokeLinejoin="round"
        style={glow(HOT, 4)}
      />
      <path d="M32 12.5 V27.5 M24.5 20 H39.5" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Header ---------- */

/** «⚡ Flash» mark: its gradient keeps flowing, and runs faster and brighter while `busy`. */
export function NeonFlashLogo({ busy = false }: { busy?: boolean | undefined }) {
  const shimmer = `flash-shimmer ${busy ? 'flash-shimmer-busy' : ''}`;
  return (
    <span data-testid="flash-logo" data-busy={busy} className={`flex items-center gap-1 ${busy ? 'flash-logo-busy' : ''}`} style={busy ? undefined : glow('rgba(168, 85, 247, 0.65)', 5)}>
      <span aria-hidden="true" className={`flash-bolt h-6 w-3.5 ${shimmer}`} />
      <span className={`bg-clip-text text-xl font-bold text-transparent ${shimmer}`}>Flash</span>
    </span>
  );
}

/* ---------- Feed actions ---------- */

type AvatarProps = { avatarUrl: string | null; label: string; onClick: () => void; story?: boolean | undefined };

/** Author avatar inside a neon ring with a bolt at the top right; with `story` the ring shimmers. */
export function NeonAvatarButton({ avatarUrl, label, onClick, story = false }: AvatarProps) {
  const id = useGradientId();
  return (
    <span className="relative block h-12 w-12">
      <button
        onClick={onClick}
        aria-label={label}
        data-story={story}
        className={`block h-12 w-12 rounded-full ${story ? 'story-ring p-[3.5px]' : 'bg-linear-to-br from-[#22d3ee] via-[#8b5cf6] to-[#ec4899] p-[2.5px]'}`}
        style={story ? undefined : { boxShadow: '0 0 8px rgba(34, 211, 238, 0.7), 0 0 14px rgba(236, 72, 153, 0.5)' }}
      >
        <span className="block h-full w-full overflow-hidden rounded-full border border-black/60 bg-neutral-700">
          {avatarUrl && <img src={avatarUrl} alt="" className="h-full w-full object-cover" />}
        </span>
      </button>
      <svg viewBox="0 0 8 12" aria-hidden="true" className="pointer-events-none absolute -right-1.5 -top-1.5 h-5 w-3.5" style={{ overflow: 'visible', ...glow(HOT, 3) }}>
        <Gradient id={id} stops={[SKY, HOT]} />
        <Bolt x={0.8} y={0.6} fill={`url(#${id})`} />
      </svg>
    </span>
  );
}

export function NeonHeartIcon({ className, active: liked = false }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} glowColor={HOT} pressed={liked ? LIKED : undefined}>
      <Gradient id={id} stops={[PINK, HOT, VIOLET]} />
      <path d={HEART} fill={liked ? LIKED : 'none'} fillOpacity={0.95} stroke={liked ? LIKED : `url(#${id})`} strokeWidth={1.9} strokeLinejoin="round" />
      <Bolt x={24} y={0.5} s={0.95} fill="#fbcfe8" />
    </Icon>
  );
}

export function NeonCommentIcon({ className }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} glowColor={SKY}>
      <Gradient id={id} stops={[SKY, VIOLET]} />
      <path d={BUBBLE} fill="none" stroke={`url(#${id})`} strokeWidth={1.9} strokeLinejoin="round" />
      <circle cx="11" cy="15" r="1.5" fill="#ffffff" />
      <circle cx="16" cy="15" r="1.5" fill="#ffffff" />
      <circle cx="21" cy="15" r="1.5" fill="#ffffff" />
      <Bolt x={24} y={0} s={0.95} fill="#bae6fd" />
    </Icon>
  );
}

export function NeonBookmarkIcon({ className, active: saved = false }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} glowColor={CYAN} pressed={saved ? CYAN : undefined}>
      <Gradient id={id} stops={[CYAN, HOT]} vertical />
      <path d={BOOKMARK} fill={saved ? `url(#${id})` : 'none'} fillOpacity={0.95} stroke={`url(#${id})`} strokeWidth={1.9} strokeLinejoin="round" />
      <Bolt x={13.2} y={7.5} s={0.95} fill="#ffffff" />
    </Icon>
  );
}

export function NeonShareIcon({ className }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} glowColor={CYAN}>
      <Gradient id={id} stops={[CYAN, HOT]} />
      <path d={SHARE} fill="none" stroke={`url(#${id})`} strokeWidth={1.9} strokeLinejoin="round" />
      <Bolt x={5} y={3} s={0.85} fill={PINK} />
    </Icon>
  );
}

/* ---------- Profile ---------- */

export function NeonPencilIcon({ className }: IconProps) {
  return (
    <Icon className={className} glowColor={CYAN}>
      <path d="M20.5 6 l5.5 5.5 L11.5 26 H6 V20.5 Z M17.5 9 l5.5 5.5" stroke={CYAN} strokeWidth={1.9} strokeLinejoin="round" strokeLinecap="round" />
      <Bolt x={3} y={3} s={0.95} fill={HOT} />
    </Icon>
  );
}

export function NeonEyeIcon({ className }: IconProps) {
  return (
    <Icon className={className} glowColor={CYAN}>
      <path d="M3 16 C7 9 11.5 6.5 16 6.5 S25 9 29 16 C25 23 20.5 25.5 16 25.5 S7 23 3 16 Z" stroke={CYAN} strokeWidth={1.9} strokeLinejoin="round" />
      <Bolt x={13} y={10.8} fill={HOT} />
    </Icon>
  );
}

export function NeonFrameIcon({ className }: IconProps) {
  return (
    <Icon className={className} glowColor={CYAN}>
      <path d="M7 7 H25 a3 3 0 0 1 3 3 V23 a3 3 0 0 1 -3 3 H7 a3 3 0 0 1 -3 -3 V10 a3 3 0 0 1 3 -3 Z" stroke={CYAN} strokeWidth={1.9} strokeLinejoin="round" />
      <path d="M5 22.5 l6 -5.5 4.5 4 3.5 -3 8 6.5" stroke={LILAC} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <Bolt x={21.5} y={1.5} s={1.05} fill={HOT} />
    </Icon>
  );
}

export function NeonMenuIcon({ className }: IconProps) {
  const id = useGradientId();
  return (
    <Icon className={className} glowColor={CYAN}>
      <Gradient id={id} stops={[CYAN, LILAC]} />
      <path d="M5 9 H27 M5 16 H27 M5 23 H19" stroke={`url(#${id})`} strokeWidth={2.2} strokeLinecap="round" />
      <Bolt x={22.5} y={18.5} s={0.85} fill={HOT} />
    </Icon>
  );
}

export function NeonGridIcon({ className, active }: IconProps) {
  const cells = [5, 13.5, 22];
  return (
    <Icon className={className} active={active} glowColor={CYAN}>
      {cells.map((y) => cells.map((x) => <rect key={`${x}-${y}`} x={x} y={y} width={5.5} height={5.5} rx={1.2} stroke="#06b6d4" strokeWidth={1.6} />))}
      <Bolt x={25} y={0} s={0.8} fill={HOT} />
    </Icon>
  );
}

export function NeonHeartTabIcon({ className, active }: IconProps) {
  return (
    <Icon className={className} active={active} glowColor={HOT}>
      <Double d={HEART} outer={HOT} inner={PINK} cy={17} scale={0.68} />
      <Bolt x={24.5} y={0.5} s={0.85} fill={VIOLET} />
    </Icon>
  );
}
