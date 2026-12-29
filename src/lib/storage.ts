import { supabase } from '@/lib/supabase';

export const MEDIA_BUCKET = 'user-media';
export const MAX_UPLOAD_SIZE = 100 * 1024 * 1024;

const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function extensionFor(type: string, fallback: string): string {
  const extensions: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  return extensions[type] ?? fallback;
}

export function validateVideoFile(file: File): string | null {
  if (!VIDEO_TYPES.has(file.type)) return 'Выберите видео MP4, WebM или MOV.';
  if (file.size > MAX_UPLOAD_SIZE) return 'Видео должно быть меньше 100 МБ.';
  return null;
}

export function validateImageFile(file: File): string | null {
  if (!IMAGE_TYPES.has(file.type)) return 'Выберите изображение JPG, PNG или WebP.';
  if (file.size > 10 * 1024 * 1024) return 'Изображение должно быть меньше 10 МБ.';
  return null;
}

export async function uploadMedia(file: File, folder: string): Promise<string> {
  const extension = extensionFor(file.type, 'bin');
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });

  if (error) throw error;
  return path;
}

const SIGNED_SECONDS = 60 * 60;
// Signed links are remembered while they are valid, so an avatar is asked for once and
// keeps the same address: the browser shows it from its cache instead of an empty circle.
const signedLinks = new Map<string, { link: Promise<string | null>; until: number }>();

export async function resolveMediaUrl(value: string | null): Promise<string | null> {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const known = signedLinks.get(value);
  if (known && known.until > Date.now()) return known.link;
  const link = supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(value, SIGNED_SECONDS)
    .then(({ data, error }) => {
      if (error) {
        // A refused link is asked for again after a minute, not on every screen.
        signedLinks.set(value, { link, until: Date.now() + 60_000 });
        return null;
      }
      return data.signedUrl;
    });
  signedLinks.set(value, { link, until: Date.now() + (SIGNED_SECONDS - 600) * 1000 });
  return link;
}

/** Forgets the remembered links, for example when another person signs in. */
export function forgetMediaLinks() {
  signedLinks.clear();
}
