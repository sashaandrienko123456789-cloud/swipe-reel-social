export const CLOUDINARY_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/jqcbfmx0/video/upload';
export const CLOUDINARY_IMAGE_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/jqcbfmx0/image/upload';
export const CLOUDINARY_UPLOAD_PRESET = 'ml_default';

const UPLOAD_SEGMENT = '/video/upload/';
const PLAYBACK_TRANSFORM = 'q_auto:good,f_auto,w_540';
// f_jpg is required: without it this Cloudinary account answers a .jpg link with the video itself.
const COVER_TRANSFORM = 'so_0,w_400,q_auto,f_jpg';

export function isCloudinaryVideo(url: string): boolean {
  return /^https?:\/\/res\.cloudinary\.com\//i.test(url) && url.includes(UPLOAD_SEGMENT);
}

/** Link the player uses: Cloudinary videos are served compressed, others unchanged. */
export function playbackUrl(url: string): string {
  if (!isCloudinaryVideo(url)) return url;
  if (url.includes(`${UPLOAD_SEGMENT}${PLAYBACK_TRANSFORM}/`)) return url;
  return url.replace(UPLOAD_SEGMENT, `${UPLOAD_SEGMENT}${PLAYBACK_TRANSFORM}/`);
}

/** First-frame cover image for a Cloudinary video; null for any other link. */
export function coverUrl(url: string): string | null {
  if (!isCloudinaryVideo(url)) return null;
  const [path = url, query] = url.split('?');
  const withTransform = path.replace(UPLOAD_SEGMENT, `${UPLOAD_SEGMENT}${COVER_TRANSFORM}/`);
  const lastSlash = withTransform.lastIndexOf('/');
  const lastDot = withTransform.lastIndexOf('.');
  const base = lastDot > lastSlash ? withTransform.slice(0, lastDot) : withTransform;
  return `${base}.jpg${query ? `?${query}` : ''}`;
}

/** Makes a plain video tag show its first frame instead of a black box. */
export function firstFrameUrl(url: string): string {
  return url.includes('#') ? url : `${url}#t=0.1`;
}

function uploadToCloudinary(endpoint: string, file: File, onProgress?: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append('file', file);
    body.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    const request = new XMLHttpRequest();
    request.open('POST', endpoint);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error('Cloudinary upload failed'));
    request.onload = () => {
      try {
        const parsed = JSON.parse(request.responseText) as { secure_url?: string };
        if (request.status >= 200 && request.status < 300 && parsed.secure_url) resolve(parsed.secure_url);
        else reject(new Error(`Cloudinary upload failed (${request.status})`));
      } catch {
        reject(new Error('Cloudinary upload failed'));
      }
    };
    request.send(body);
  });
}

/** Videos and music tracks. */
export function uploadVideoToCloudinary(file: File, onProgress?: (percent: number) => void): Promise<string> {
  return uploadToCloudinary(CLOUDINARY_UPLOAD_URL, file, onProgress);
}

/** Photos of a photo post. */
export function uploadImageToCloudinary(file: File, onProgress?: (percent: number) => void): Promise<string> {
  return uploadToCloudinary(CLOUDINARY_IMAGE_UPLOAD_URL, file, onProgress);
}
