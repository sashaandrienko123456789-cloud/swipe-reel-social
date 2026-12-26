import energy from '@/assets/tracks/energy_pop.mp3.asset.json';
import lofi from '@/assets/tracks/lofi_chill.mp3.asset.json';
import summer from '@/assets/tracks/summer_acoustic.mp3.asset.json';
import night from '@/assets/tracks/night_trap.mp3.asset.json';

/** `file` is set only for a track picked from the phone: it is uploaded when the video is published. */
export type Sound = { id: string; name: string; url: string; file?: File };

/** The chosen music volume travels with the track link as `#vol=<percent>`; full volume adds nothing. */
export function withVolume(url: string, percent: number): string {
  const base = soundSrc(url);
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return value >= 100 ? base : `${base}#vol=${value}`;
}

/** Volume from 0 to 1 saved on a track link; 1 when none was saved. */
export function soundVolume(url: string): number {
  const match = /#vol=(\d{1,3})$/.exec(url);
  return match ? Math.min(100, Number(match[1])) / 100 : 1;
}

export function soundSrc(url: string): string {
  return url.split('#')[0] ?? url;
}

export const BUILT_IN_TRACKS: (Sound & { mood: string })[] = [
  { id: 'energy', name: 'Энергия', mood: 'Танцевальный поп', url: energy.url },
  { id: 'lofi', name: 'Лоу-фай вечер', mood: 'Спокойный бит', url: lofi.url },
  { id: 'summer', name: 'Лето', mood: 'Акустика', url: summer.url },
  { id: 'night', name: 'Ночной город', mood: 'Трэп', url: night.url },
];
