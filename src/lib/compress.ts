/** Videos smaller than this are uploaded as they are. */
export const COMPRESS_MIN_BYTES = 4 * 1024 * 1024;
export const COMPRESS_MAX_WIDTH = 540;
export const COMPRESS_FPS = 30;
export const COMPRESS_VIDEO_BITRATE = 1_800_000;

const RECORDER_TYPES = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function shouldCompress(bytes: number): boolean {
  return bytes >= COMPRESS_MIN_BYTES;
}

/** Frame size after compression: at most 540 px wide, same proportions, even numbers. */
export function compressedSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, COMPRESS_MAX_WIDTH / width);
  const even = (value: number) => Math.max(2, Math.round((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',');
}

/** The line shown above the publish button. `after` is null when the video is uploaded as it is. */
export function sizeSummary(before: number, after: number | null): string {
  if (after === null || after >= before) return `Размер: ${formatMb(before)} МБ (без сжатия)`;
  const percent = Math.round((1 - after / before) * 100);
  return `Размер: ${formatMb(before)} МБ → ${formatMb(after)} МБ (сжато на ${percent}%)`;
}

/** Unsupported browsers keep the original; cancellation never starts an upload. */
export async function prepareVideo(file: File, onProgress: (percent: number) => void, signal: AbortSignal,
  encode: typeof compressVideo = compressVideo): Promise<File> {
  if (signal.aborted) throw new DOMException('aborted', 'AbortError');
  if (!shouldCompress(file.size)) return file;
  try {
    const result = await encode(file, onProgress, signal);
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');
    return result.size > 0 && result.size < file.size ? result : file;
  } catch (error) {
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');
    return file;
  }
}

/**
 * Re-records a video in the browser at up to 540 px wide, 30 fps and about 1.8 Mbps, keeping its sound.
 * It plays the video once, so it takes as long as the video lasts. Rejects when the browser cannot do it;
 * the caller then uploads the original file.
 */
export function compressVideo(file: File, onProgress: (percent: number) => void, signal: AbortSignal): Promise<File> {
  return new Promise((resolve, reject) => {
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      reject(new Error('video compression is not supported'));
      return;
    }
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const chunks: Blob[] = [];
    let audioContext: AudioContext | null = null;
    let recorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    let watchdog: number | null = null;
    let raf: number | null = null;
    let frameId: number | null = null;
    let metadataTimer: number | null = null;
    let settled = false;

    const cleanup = () => {
      if (watchdog !== null) window.clearInterval(watchdog);
      if (raf !== null) cancelAnimationFrame(raf);
      if (frameId !== null) video.cancelVideoFrameCallback?.(frameId);
      if (metadataTimer !== null) window.clearTimeout(metadataTimer);
      signal.removeEventListener('abort', abort);
      video.onended = null;
      video.onerror = null;
      video.onloadedmetadata = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      URL.revokeObjectURL(url);
      stream?.getTracks().forEach((track) => track.stop());
      void audioContext?.close().catch(() => undefined);
    };
    const fail = (cause: unknown) => {
      if (settled) return;
      settled = true;
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      } catch {
        // already stopped
      }
      cleanup();
      reject(cause instanceof Error ? cause : new Error('video compression failed'));
    };

    const abort = () => fail(new DOMException('aborted', 'AbortError'));
    if (signal.aborted) {
      fail(new DOMException('aborted', 'AbortError'));
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    // Create and unlock audio inside the publish tap, before metadata introduces an async gap.
    try {
      audioContext = new AudioContext();
      void audioContext.resume().catch(() => undefined);
    } catch (error) {
      fail(error);
      return;
    }

    video.playsInline = true;
    video.preload = 'auto';
    video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(video);
    video.onerror = () => fail(new Error('video cannot be decoded'));
    video.onloadedmetadata = () => {
      if (metadataTimer !== null) window.clearTimeout(metadataTimer);
      video.onloadedmetadata = null;
      void (async () => {
        try {
          if (settled) return;
          if (!video.videoWidth || !video.videoHeight) throw new Error('unknown frame size');
          const size = compressedSize(video.videoWidth, video.videoHeight);
          canvas.width = size.width;
          canvas.height = size.height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('no canvas');
          const draw = () => context.drawImage(video, 0, 0, size.width, size.height);

          // The sound goes straight into the new file and is not heard while compressing.
          if (!audioContext) throw new Error('no audio context');
          const output = audioContext.createMediaStreamDestination();
          audioContext.createMediaElementSource(video).connect(output);
          await Promise.race([audioContext.resume(), new Promise((done) => setTimeout(done, 1500))]);
          if (settled) return;
          if (audioContext.state !== 'running') throw new Error('sound is not allowed without a touch');

          stream = new MediaStream([...canvas.captureStream(COMPRESS_FPS).getVideoTracks(), ...output.stream.getAudioTracks()]);
          const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
          const active = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: COMPRESS_VIDEO_BITRATE, audioBitsPerSecond: 128_000 });
          recorder = active;
          active.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data);
          };
          active.onerror = () => fail(new Error('recorder failed'));
          active.onstop = () => {
            if (settled) return;
            const type = (active.mimeType || mimeType || 'video/webm').split(';')[0] ?? 'video/webm';
            const blob = new Blob(chunks, { type });
            if (blob.size === 0) {
              fail(new Error('empty result'));
              return;
            }
            settled = true;
            cleanup();
            resolve(new File([blob], `flash-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }));
          };

          const frames = video as HTMLVideoElement & { requestVideoFrameCallback?: (callback: () => void) => number };
          const loop = () => {
            if (settled) return;
            draw();
            if (frames.requestVideoFrameCallback) frameId = frames.requestVideoFrameCallback(loop);
            else raf = requestAnimationFrame(loop);
          };
          video.onended = () => {
            draw();
            if (active.state !== 'inactive') active.stop();
          };

          let lastTime = -1;
          let lastMove = Date.now();
          watchdog = window.setInterval(() => {
            if (video.currentTime !== lastTime) {
              lastTime = video.currentTime;
              lastMove = Date.now();
              if (Number.isFinite(video.duration) && video.duration > 0) onProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
            } else if (Date.now() - lastMove > 8000) {
              fail(new Error('video stopped while compressing'));
            }
          }, 500);

          draw();
          active.start(1000);
          await video.play();
          loop();
        } catch (cause) {
          fail(cause);
        }
      })();
    };
    metadataTimer = window.setTimeout(() => fail(new Error('video metadata timeout')), 8000);
    video.src = url;
  });
}
