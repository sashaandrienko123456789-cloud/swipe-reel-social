/** A photo post holds at most this many photos. */
export const MAX_PHOTOS = 5;
/** With several photos the frame changes this often. */
export const SLIDE_SECONDS = 2.5;

export const MONTAGE_TRANSITIONS = ['flash', 'zoom', 'dissolve'] as const;
export type MontageTransition = (typeof MONTAGE_TRANSITIONS)[number];

/** Transition used when slide number `slide` comes in: flash, zoom and dissolve take turns. */
export function transitionFor(slide: number): MontageTransition {
  return MONTAGE_TRANSITIONS[(Math.max(slide, 1) - 1) % MONTAGE_TRANSITIONS.length] ?? 'dissolve';
}

export type GalleryPick<T> =
  | { kind: 'video'; file: T }
  | { kind: 'photos'; files: T[]; trimmed: boolean }
  | { kind: 'error'; message: string };

/** The gallery gives one video, one photo or a series of up to 5 photos. */
export function pickFromGallery<T extends { type: string; name?: string }>(files: T[]): GalleryPick<T> {
  const videos = files.filter((file) => galleryKind(file) === 'video');
  const photos = files.filter((file) => galleryKind(file) === 'photo');
  if (videos.length === 0 && photos.length === 0) return { kind: 'error', message: 'Выберите видео или фото.' };
  if (videos.length > 0 && photos.length > 0) return { kind: 'error', message: 'Выберите одно видео или до 5 фото.' };
  const video = videos[0];
  if (video) return videos.length > 1 ? { kind: 'error', message: 'Можно выбрать только одно видео.' } : { kind: 'video', file: video };
  return { kind: 'photos', files: photos.slice(0, MAX_PHOTOS), trimmed: photos.length > MAX_PHOTOS };
}

/** Phones sometimes hand over a file without a type: then the file name decides. */
function galleryKind(file: { type: string; name?: string }): 'video' | 'photo' | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'photo';
  if (file.type) return null;
  const name = file.name?.toLowerCase() ?? '';
  if (/\.(mov|mp4|m4v|webm|3gp)$/.test(name)) return 'video';
  if (/\.(jpe?g|png|webp|heic|heif)$/.test(name)) return 'photo';
  return null;
}

const IMAGE_SEGMENT = '/image/upload/';
const PHOTO_TRANSFORM = 'q_auto,f_auto,w_1080';

/** True when a post's media link points at a photo, not a video. */
export function isPhotoUrl(url: string): boolean {
  return url.includes(IMAGE_SEGMENT) || /\.(jpe?g|png|webp)([?#]|$)/i.test(url);
}

/** Link the feed shows: Cloudinary photos are served compressed, others unchanged. */
export function photoDisplayUrl(url: string): string {
  if (!/^https?:\/\/res\.cloudinary\.com\//i.test(url) || !url.includes(IMAGE_SEGMENT)) return url;
  if (url.includes(`${IMAGE_SEGMENT}${PHOTO_TRANSFORM}/`)) return url;
  return url.replace(IMAGE_SEGMENT, `${IMAGE_SEGMENT}${PHOTO_TRANSFORM}/`);
}

/** Shrinks a phone photo to a JPEG of at most `maxSide` pixels before it is uploaded. Browser only. */
export async function shrinkPhoto(file: File, maxSide = 1600): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('photo could not be opened'));
      element.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
