/** Text stored with a message that carries a shared video. */
export const SHARED_VIDEO_TEXT = 'Видео';

const PARAM = 'v';

/** Link that opens the app on one video. */
export function videoLink(origin: string, videoId: string): string {
  return `${origin}/?${PARAM}=${videoId}`;
}

/** Video id from an opened share link, or null. */
export function sharedVideoId(search: string): string | null {
  const value = new URLSearchParams(search).get(PARAM);
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}
