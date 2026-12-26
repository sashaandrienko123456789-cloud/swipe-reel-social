export const VIDEO_FILTERS = [
  { id: 'original', label: 'Оригинал', css: 'none' },
  { id: 'warm', label: 'Тёплый', css: 'sepia(0.3) saturate(1.4) hue-rotate(-10deg)' },
  { id: 'bw', label: 'Ч/Б', css: 'grayscale(1) contrast(1.1)' },
  { id: 'vintage', label: 'Винтаж', css: 'sepia(0.6) contrast(0.9) brightness(1.05) saturate(0.85)' },
  { id: 'vivid', label: 'Яркий', css: 'saturate(1.7) contrast(1.15)' },
] as const;

export type VideoFilterId = (typeof VIDEO_FILTERS)[number]['id'];

const PARAM = 'fx';

/** Remembers the chosen filter inside the video link, so every feed can show it. */
export function withFilter(url: string, filterId: VideoFilterId): string {
  if (filterId === 'original') return url;
  return `${url}${url.includes('?') ? '&' : '?'}${PARAM}=${filterId}`;
}

/** CSS filter saved in a video link, or undefined for an unfiltered video. */
export function filterCss(url: string): string | undefined {
  const match = /[?&]fx=([a-z]+)/.exec(url);
  if (!match) return undefined;
  const found = VIDEO_FILTERS.find((filter) => filter.id === match[1]);
  return found && found.id !== 'original' ? found.css : undefined;
}
