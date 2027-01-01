import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Ban, Check, Grid3x3, Images, LoaderCircle, Music, Pause, Play, Sparkles, SwitchCamera, Timer, Upload, Volume2, X, Zap } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { MAX_UPLOAD_SIZE } from '@/lib/storage';
import PhotoMontage from '@/components/PhotoMontage';
import { CAMERA_EFFECTS, EFFECT_TABS, createEffectRenderer, effectsForTab, type EffectId, type EffectRenderer, type EffectTabId } from '@/lib/cameraEffects';
import { uploadImageToCloudinary, uploadVideoToCloudinary } from '@/lib/cloudinary';
import { prepareVideo, shouldCompress, sizeSummary } from '@/lib/compress';
import { SLIDE_SECONDS, pickFromGallery, shrinkPhoto } from '@/lib/photos';
import { VIDEO_FILTERS, withFilter, type VideoFilterId } from '@/lib/filters';
import { DURATION_OPTIONS, TIMER_DELAYS, formatClock, isVideoLengthAllowed, recordLimit, shouldStopRecording } from '@/lib/recording';
import { followVideo } from '@/lib/sound';
import { BUILT_IN_TRACKS, withVolume, type Sound } from '@/lib/tracks';

type Props = {
  profileId: string;
  onClose: () => void;
  onUploaded: () => void;
};

type Stage = 'camera' | 'preview';
type Facing = 'user' | 'environment';

const RECORDER_TYPES = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const RING = 2 * Math.PI * 36;

/** Length of a picked video in seconds; NaN when the phone does not report it within a few seconds. */
function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    let done = false;
    const finish = (value: number) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value);
    };
    // iPhones often never report metadata for a video that is not on the page: do not wait forever.
    const timer = window.setTimeout(() => finish(Number.NaN), 4000);
    probe.preload = 'metadata';
    probe.muted = true;
    probe.playsInline = true;
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(Number.NaN);
    probe.src = url;
    probe.load();
  });
}

export default function UploadModal({ profileId, onClose, onUploaded }: Props) {
  const [stage, setStage] = useState<Stage>('camera');
  const [facing, setFacing] = useState<Facing>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [light, setLight] = useState(false);
  const [screenLight, setScreenLight] = useState(false);
  const [grid, setGrid] = useState(false);
  const [timerDelay, setTimerDelay] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [limit, setLimit] = useState<number>(15);
  const [mode, setMode] = useState<'video' | 'photo'>('video');
  const [effect, setEffect] = useState<EffectId>('none');
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [effectTab, setEffectTab] = useState<EffectTabId>('trend');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [filter, setFilter] = useState<VideoFilterId>('original');
  const [sound, setSound] = useState<Sound | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [volume, setVolume] = useState(100);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [autoEdit, setAutoEdit] = useState(true);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [compressing, setCompressing] = useState(false);
  const [compressedBytes, setCompressedBytes] = useState<number | null>(null);
  const compressionRef = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);

  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingRef = useRef(false);
  const discardRef = useRef(false);
  const startedAtRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  /** The video taken from the gallery, while its length may still be unknown. */
  const pickedVideoRef = useRef<File | null>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const trackAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const ownSoundUrlRef = useRef<string | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<EffectRenderer | null>(null);
  const fxTracksRef = useRef<MediaStreamTrack[]>([]);
  const effectRef = useRef<EffectId>(effect);
  effectRef.current = effect;
  const facingRef = useRef<Facing>(facing);
  facingRef.current = facing;
  const fxOn = effect !== 'none';

  const filterStyle = VIDEO_FILTERS.find((item) => item.id === filter)?.css ?? 'none';
  const activeLimit = recordLimit(limit);

  // Camera stream: opened for the camera screen, reopened when the camera is flipped.
  useEffect(() => {
    if (stage !== 'camera') return;
    let cancelled = false;
    setCameraError(null);
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Камера недоступна в этом браузере. Выберите видео из галереи.');
        return;
      }
      const video = { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video });
        } catch {
          if (!cancelled) setCameraError('Нет доступа к камере. Разрешите доступ в настройках браузера или выберите видео из галереи.');
          return;
        }
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (liveRef.current) {
        liveRef.current.srcObject = stream;
        void liveRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraReady(false);
    };
  }, [stage, facing]);

  // Leaving the screen stops everything that is still running.
  useEffect(() => {
    return () => {
      discardRef.current = true;
      compressionRef.current?.abort();
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      stopTrackAudio();
      previewAudioRef.current?.pause();
      if (ownSoundUrlRef.current) URL.revokeObjectURL(ownSoundUrlRef.current);
    };
  }, []);

  useEffect(() => {
    setCompressedBytes(null);
    if (!videoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    const urls = photoFiles.map((file) => URL.createObjectURL(file));
    setPhotoUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoFiles]);

  // The chosen effect is drawn over the camera on every frame.
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    const video = liveRef.current;
    if (stage !== 'camera' || !fxOn || !canvas || !video) return;
    const renderer = createEffectRenderer(canvas, video, () => ({ effect: effectRef.current, mirror: facingRef.current === 'user' }));
    rendererRef.current = renderer;
    renderer.start();
    return () => {
      renderer.stop();
      rendererRef.current = null;
    };
  }, [stage, fxOn]);

  // Photo preview: there is no video to follow, so the track plays by itself (from the first touch on iPhone).
  useEffect(() => {
    const audio = musicRef.current;
    if (stage !== 'preview' || photoFiles.length === 0 || !audio || !sound || soundOpen) return;
    const start = () => void audio.play().catch(() => undefined);
    start();
    window.addEventListener('pointerdown', start, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', start, { capture: true });
      audio.pause();
    };
  }, [stage, photoFiles.length, sound, soundOpen]);

  // Delayed start: 3 or 10 seconds counted down on screen.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      if (mode === 'photo') void takePhoto();
      else beginRecording();
      return;
    }
    const id = window.setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  function stopTrackAudio() {
    trackAudioRef.current?.pause();
    trackAudioRef.current = null;
  }

  function stopPreviewAudio() {
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    setPreviewingId(null);
  }

  /**
   * Runs inside the tap, so the phone lets the chosen track play once recording starts.
   * The track is only heard while filming; it stays a separate layer, so it can be replaced before publishing.
   */
  function prepareSound() {
    if (!sound) return;
    const element = new Audio(sound.url);
    element.loop = true;
    void element
      .play()
      .then(() => {
        if (!recordingRef.current) {
          element.pause();
          element.currentTime = 0;
        }
      })
      .catch(() => undefined);
    trackAudioRef.current = element;
  }

  // Preview: the chosen track plays in step with the video.
  useEffect(() => {
    const video = previewVideoRef.current;
    const audio = musicRef.current;
    if (stage !== 'preview' || !video || !audio || !sound) return;
    const link = followVideo(video, audio);
    return () => {
      link.dispose();
      audio.pause();
    };
  }, [stage, sound, previewUrl]);

  useEffect(() => {
    if (musicRef.current) musicRef.current.volume = volume / 100;
  }, [volume, sound, stage]);

  function pressRecord() {
    if (recording) {
      stopRecording();
      return;
    }
    if (countdown !== null) {
      setCountdown(null);
      stopTrackAudio();
      return;
    }
    if (!streamRef.current) return;
    setNotice(null);
    stopPreviewAudio();
    setEffectsOpen(false);
    if (mode === 'photo') {
      if (timerDelay > 0) setCountdown(timerDelay);
      else void takePhoto();
      return;
    }
    prepareSound();
    if (timerDelay > 0) setCountdown(timerDelay);
    else beginRecording();
  }

  function beginRecording() {
    const camera = streamRef.current;
    if (!camera || typeof MediaRecorder === 'undefined') {
      setNotice('Запись видео недоступна в этом браузере. Выберите видео из галереи.');
      stopTrackAudio();
      return;
    }
    // With an effect the picture is recorded from the effects canvas, so the effect is in the video.
    const fxCanvas = fxCanvasRef.current;
    const fxTracks = effect !== 'none' && fxCanvas && fxCanvas.width > 0 && typeof fxCanvas.captureStream === 'function' ? fxCanvas.captureStream(30).getVideoTracks() : [];
    fxTracksRef.current = fxTracks;
    const stream = new MediaStream([...(fxTracks.length > 0 ? fxTracks : camera.getVideoTracks()), ...camera.getAudioTracks()]);
    const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined);
    } catch {
      setNotice('Не удалось начать запись. Попробуйте ещё раз.');
      stopTrackAudio();
      return;
    }
    chunksRef.current = [];
    discardRef.current = false;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      fxTracksRef.current.forEach((track) => track.stop());
      fxTracksRef.current = [];
      rendererRef.current?.lock(false);
      if (discardRef.current) return;
      const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0] ?? 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      if (blob.size === 0) {
        setNotice('Видео не записалось. Попробуйте ещё раз.');
        return;
      }
      setVideoFile(new File([blob], `flash-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }));
      setStage('preview');
    };
    recorderRef.current = recorder;
    recordingRef.current = true;
    rendererRef.current?.lock(true);
    rendererRef.current?.spinQuiz();
    recorder.start(1000);
    if (trackAudioRef.current) {
      trackAudioRef.current.currentTime = 0;
      void trackAudioRef.current.play().catch(() => undefined);
    }
    startedAtRef.current = performance.now();
    setElapsed(0);
    setRecording(true);
    tickRef.current = window.setInterval(() => {
      const seconds = (performance.now() - startedAtRef.current) / 1000;
      setElapsed(seconds);
      if (shouldStopRecording(seconds, limit)) stopRecording();
    }, 100);
  }

  function stopRecording() {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    recordingRef.current = false;
    setRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    stopTrackAudio();
  }

  async function toggleLight() {
    const next = !light;
    setLight(next);
    const track = streamRef.current?.getVideoTracks()[0];
    const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
    if (track && capabilities?.torch) {
      try {
        await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
        setScreenLight(false);
        return;
      } catch {
        // fall through to the screen light
      }
    }
    setScreenLight(next);
  }

  function flipCamera() {
    if (recording || countdown !== null) return;
    setLight(false);
    setScreenLight(false);
    setFacing((value) => (value === 'user' ? 'environment' : 'user'));
  }

  function cycleTimer() {
    const index = TIMER_DELAYS.indexOf(timerDelay as (typeof TIMER_DELAYS)[number]);
    setTimerDelay(TIMER_DELAYS[(index + 1) % TIMER_DELAYS.length] ?? 0);
  }

  /** Photo mode: the shutter saves what is on screen, with the chosen effect. */
  async function takePhoto() {
    const video = liveRef.current;
    const fxCanvas = fxCanvasRef.current;
    const out = document.createElement('canvas');
    const context = out.getContext('2d');
    if (!context) return;
    if (effect !== 'none' && fxCanvas && fxCanvas.width > 0) {
      out.width = fxCanvas.width;
      out.height = fxCanvas.height;
      context.drawImage(fxCanvas, 0, 0);
    } else if (video && video.videoWidth > 0 && video.clientWidth > 0 && video.clientHeight > 0) {
      // Same crop as on screen.
      const aspect = video.clientWidth / video.clientHeight;
      let sw = video.videoWidth;
      let sh = sw / aspect;
      if (sh > video.videoHeight) {
        sh = video.videoHeight;
        sw = sh * aspect;
      }
      out.width = Math.round(sw);
      out.height = Math.round(sh);
      if (facing === 'user') {
        context.translate(out.width, 0);
        context.scale(-1, 1);
      }
      context.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, out.width, out.height);
    } else {
      setNotice('Камера ещё не готова. Попробуйте ещё раз.');
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) {
      setNotice('Не удалось сделать фото. Попробуйте ещё раз.');
      return;
    }
    setVideoFile(null);
    setPhotoFiles([new File([blob], `flash-${Date.now()}.jpg`, { type: 'image/jpeg' })]);
    setAutoEdit(true);
    setStage('preview');
  }

  function chooseEffect(next: EffectId) {
    setEffect(next);
    if (next === 'quiz') rendererRef.current?.spinQuiz();
  }

  async function chooseFromGallery(files: File[]) {
    if (files.length === 0) return;
    setNotice(null);
    const picked = pickFromGallery(files);
    if (picked.kind === 'error') {
      setNotice(picked.message);
      return;
    }
    if (picked.kind === 'photos') {
      try {
        const photos = await Promise.all(picked.files.map((file) => shrinkPhoto(file)));
        setVideoFile(null);
        setPhotoFiles(photos);
        setAutoEdit(true);
        setStage('preview');
        if (picked.trimmed) setNotice('В публикации до 5 фото — взяли первые пять.');
      } catch {
        setNotice('Не удалось открыть фото. Выберите JPG, PNG или WebP.');
      }
      return;
    }
    const file = picked.file;
    if (file.size > MAX_UPLOAD_SIZE) {
      setNotice('Видео должно быть меньше 100 МБ.');
      return;
    }
    // Show the preview at once; the length is checked as soon as the phone reports it.
    pickedVideoRef.current = file;
    setPhotoFiles([]);
    setVideoFile(file);
    setStage('preview');
    const duration = await readVideoDuration(file);
    if (pickedVideoRef.current === file) rejectIfTooLong(duration);
  }

  /** Sends a picked video back to the camera screen once its length is known and above the limit. */
  function rejectIfTooLong(duration: number) {
    if (!pickedVideoRef.current || !Number.isFinite(duration) || isVideoLengthAllowed(duration)) return;
    pickedVideoRef.current = null;
    setVideoFile(null);
    setStage('camera');
    setNotice('Видео длиннее 5 минут. Выберите ролик покороче.');
  }

  function togglePreview(track: Sound) {
    if (previewingId === track.id) {
      stopPreviewAudio();
      return;
    }
    previewAudioRef.current?.pause();
    const element = new Audio(track.url);
    element.onended = () => setPreviewingId(null);
    previewAudioRef.current = element;
    setPreviewingId(track.id);
    void element.play().catch(() => setPreviewingId(null));
  }

  function openSoundSheet() {
    previewVideoRef.current?.pause();
    setNotice(null);
    setSoundOpen(true);
  }

  function closeSoundSheet() {
    stopPreviewAudio();
    setSoundOpen(false);
    void previewVideoRef.current?.play().catch(() => undefined);
  }

  function pickSound(next: Sound | null) {
    setSound(next);
    closeSoundSheet();
  }

  function chooseOwnSound(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setNotice('Выберите аудиофайл.');
      closeSoundSheet();
      return;
    }
    if (ownSoundUrlRef.current) URL.revokeObjectURL(ownSoundUrlRef.current);
    const url = URL.createObjectURL(file);
    ownSoundUrlRef.current = url;
    pickSound({ id: 'own', name: file.name.replace(/\.[^.]+$/, '') || 'Мой звук', url, file });
  }

  function retake() {
    if (saving) return;
    pickedVideoRef.current = null;
    setVideoFile(null);
    setPhotoFiles([]);
    setError(null);
    setNotice(null);
    setStage('camera');
  }

  async function publish() {
    if (saving || (!videoFile && photoFiles.length === 0)) return;
    setSaving(true);
    setError(null);
    try {
      setProgress(0);
      let mediaUrl: string;
      let photoLinks: string[] | null = null;
      if (photoFiles.length > 0) {
        const links: string[] = [];
        for (const [index, file] of photoFiles.entries()) {
          links.push(await uploadImageToCloudinary(file, (percent) => setProgress(Math.round((index * 100 + percent) / photoFiles.length))));
        }
        photoLinks = links;
        mediaUrl = links[0] ?? '';
      } else if (videoFile) {
        previewVideoRef.current?.pause();
        musicRef.current?.pause();
        const controller = new AbortController();
        compressionRef.current = controller;
        setCompressing(shouldCompress(videoFile.size));
        const prepared = await prepareVideo(videoFile, setProgress, controller.signal);
        if (controller.signal.aborted) return;
        setCompressedBytes(prepared.size);
        setCompressing(false);
        setProgress(0);
        if (shouldCompress(videoFile.size) && prepared === videoFile) {
          setNotice('Сжать этот ролик не удалось или размер не уменьшился — загружаем оригинал.');
        }
        mediaUrl = await uploadVideoToCloudinary(prepared, setProgress);
        if (controller.signal.aborted) return;
      } else {
        return;
      }
      // A track from the phone is uploaded next to the post; built-in tracks already have a link.
      const trackUrl = sound ? (sound.file ? await uploadVideoToCloudinary(sound.file) : sound.url) : null;
      if (compressionRef.current?.signal.aborted) return;
      const { error: insertError } = await supabase.from('videos').insert({
        user_id: profileId,
        video_url: withFilter(mediaUrl, filter),
        thumb_url: photoLinks ? mediaUrl : null,
        photo_urls: photoLinks,
        auto_edit: photoLinks ? autoEdit : false,
        description: description.trim(),
        music_name: sound?.name ?? 'Оригинальный звук',
        audio_url: trackUrl ? withVolume(trackUrl, volume) : null,
      });
      if (insertError) throw insertError;
      onUploaded();
    } catch (cause) {
      console.error('post upload failed', cause);
      setError('Не удалось опубликовать. Проверьте соединение и попробуйте ещё раз.');
    } finally {
      setCompressing(false);
      setSaving(false);
      setProgress(0);
    }
  }

  const soundSheet = soundOpen && (
    <div className="absolute inset-0 z-10 flex flex-col justify-end bg-black/50" onClick={closeSoundSheet} data-testid="sound-sheet">
      <div className="max-h-[75%] overflow-y-auto rounded-t-2xl bg-neutral-900 px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-4 animate-[slideUp_0.25s_ease-out]" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-base font-bold text-white">Звук</p>
          <button onClick={closeSoundSheet} aria-label="Закрыть выбор звука">
            <X className="h-5 w-5 text-neutral-400" />
          </button>
        </div>

        {sound && (
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-xs text-emerald-300">Сейчас выбран</p>
              <p className="truncate text-sm font-semibold text-white" data-testid="current-sound">{sound.name}</p>
            </div>
            <button onClick={() => pickSound(null)} className="rounded-full bg-neutral-800 px-3 py-1.5 text-xs font-bold text-white">
              Убрать звук
            </button>
          </div>
        )}

        <ul className="space-y-2">
          {BUILT_IN_TRACKS.map((track) => {
            const chosen = sound?.id === track.id;
            return (
              <li key={track.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-neutral-800 px-3 py-2.5">
                <button
                  onClick={() => togglePreview(track)}
                  aria-label={previewingId === track.id ? `Остановить «${track.name}»` : `Прослушать «${track.name}»`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black"
                >
                  {previewingId === track.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{track.name}</p>
                  <p className="truncate text-xs text-neutral-400">{track.mood} · 30 с</p>
                </div>
                <button
                  onClick={() => pickSound(track)}
                  aria-label={`${chosen ? 'Выбран' : sound ? 'Заменить на' : 'Выбрать'} «${track.name}»`}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-white ${chosen ? 'bg-emerald-500' : 'bg-rose-500'}`}
                >
                  {chosen && <Check className="h-3.5 w-3.5" />}
                  {chosen ? 'Выбран' : sound ? 'Заменить' : 'Выбрать'}
                </button>
              </li>
            );
          })}
        </ul>

        <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-600 py-3 text-sm font-semibold text-white">
          <Upload className="h-4 w-4" />
          Загрузить аудио с телефона
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            data-testid="sound-input"
            onChange={(event) => {
              chooseOwnSound(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
      </div>
    </div>
  );

  const isPhotoPost = photoFiles.length > 0;

  if (stage === 'preview') {
    return (
      <div className="absolute inset-0 z-[60] flex flex-col bg-neutral-950" data-testid="upload-preview">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <button onClick={retake} aria-label="Назад к камере">
            <ArrowLeft className="h-6 w-6 text-white" />
          </button>
          <p className="flex-1 text-lg font-bold text-white">Новая публикация</p>
          <button onClick={onClose} aria-label="Закрыть">
            <X className="h-6 w-6 text-neutral-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <button
            onClick={() => !saving && openSoundSheet()}
            data-testid="preview-sound"
            className="mx-auto mb-3 flex h-10 max-w-full items-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-semibold text-white"
          >
            <Music className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="min-w-0 truncate">{sound ? sound.name : 'Добавить звук'}</span>
            {filter !== 'original' && (
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs font-normal text-neutral-300">
                {VIDEO_FILTERS.find((item) => item.id === filter)?.label}
              </span>
            )}
          </button>

          <div className="relative mx-auto aspect-[9/14] max-h-[46vh] overflow-hidden rounded-2xl bg-black" style={isPhotoPost ? { filter: filterStyle } : undefined}>
            {isPhotoPost ? (
              <PhotoMontage photos={photoUrls} playing={!soundOpen} animated={autoEdit} />
            ) : (
              previewUrl && (
                <video
                  ref={previewVideoRef}
                  // "#t" makes iPhones draw the first frame even before playback starts.
                  src={`${previewUrl}#t=0.001`}
                  controls
                  loop
                  playsInline
                  autoPlay
                  preload="auto"
                  muted={Boolean(sound)}
                  onLoadedMetadata={(event) => {
                    const element = event.currentTarget;
                    rejectIfTooLong(element.duration);
                    // Phones refuse to start a video with sound by themselves: start it silent instead.
                    void element.play().catch(() => {
                      element.muted = true;
                      void element.play().catch(() => undefined);
                    });
                  }}
                  data-testid="preview-video"
                  className="h-full w-full object-contain"
                  style={{ filter: filterStyle }}
                />
              )
            )}
          </div>
          {sound && <audio ref={musicRef} src={sound.url} loop preload="auto" data-testid="preview-music" />}

          {isPhotoPost && (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-neutral-900 px-3 py-2.5">
              <p className="min-w-0 text-xs leading-snug text-neutral-400">
                {autoEdit ? 'Фото оживёт: приближение, неон, вспышки и частицы.' : 'Фото будет показано без анимации.'}
                {photoFiles.length > 1 ? ` Кадры меняются каждые ${String(SLIDE_SECONDS).replace('.', ',')} с.` : ''}
              </p>
              <button
                onClick={() => setAutoEdit((value) => !value)}
                aria-pressed={autoEdit}
                className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold text-white ${autoEdit ? 'bg-linear-to-r from-cyan-500 to-fuchsia-500 shadow-[0_0_12px_rgba(168,85,247,0.7)]' : 'bg-neutral-700'}`}
              >
                ✨ Автомонтаж
              </button>
            </div>
          )}

          {sound && (
            <label className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-neutral-900 px-3 py-2.5 text-sm text-white">
              <Volume2 className="h-4 w-4 text-rose-400" />
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
                aria-label="Громкость музыки"
                className="w-full accent-rose-500"
              />
              <span className="w-9 text-right text-xs tabular-nums text-neutral-300">{volume}%</span>
            </label>
          )}
          {sound && !isPhotoPost && <p className="mt-1.5 text-xs text-neutral-500">Музыка заменяет звук самого видео.</p>}
          {notice && <p className="mt-3 text-sm text-rose-400" role="alert">{notice}</p>}

          <label className="mb-1.5 mt-4 block text-sm font-medium text-neutral-300" htmlFor="upload-description">Описание</label>
          <textarea
            id="upload-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder={isPhotoPost ? 'Расскажите о фото, добавьте #хештеги' : 'Расскажите о видео, добавьте #хештеги'}
            className="w-full resize-none rounded-xl bg-neutral-900 px-3 py-3 text-sm text-white placeholder-neutral-600 outline-hidden focus:ring-2 focus:ring-rose-500/50"
          />

          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
        </div>

        <div className="border-t border-white/10 px-4 py-4">
          {videoFile && (
            <p className="mb-3 text-center text-xs text-neutral-300" role="status" data-testid="video-size">
              {compressing ? `Сжатие… ${progress}%` : sizeSummary(videoFile.size, compressedBytes)}
              {!saving && compressedBytes === null && shouldCompress(videoFile.size) && ' · Сожмём перед загрузкой'}
            </p>
          )}
          <button
            onClick={publish}
            disabled={saving || (!videoFile && !isPhotoPost)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white transition-opacity disabled:opacity-40"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {saving ? (compressing ? `Сжатие… ${progress}%` : progress < 100 ? `Загрузка… ${progress}%` : 'Публикуем…') : isPhotoPost ? 'Опубликовать фото' : 'Опубликовать видео'}
          </button>
        </div>
        {soundSheet}
      </div>
    );
  }

  const remaining = activeLimit - elapsed;
  const busy = recording || countdown !== null;
  const photoMode = mode === 'photo';

  const shutter = (
    <button
      onClick={pressRecord}
      disabled={!cameraReady}
      aria-label={recording ? 'Остановить запись' : photoMode ? 'Сделать фото' : 'Начать запись'}
      className="relative flex h-20 w-20 shrink-0 items-center justify-center disabled:opacity-40"
    >
      <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="5" />
        <circle
          cx="40"
          cy="40"
          r="36"
          fill="none"
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={RING}
          strokeDashoffset={recording ? RING * (1 - Math.min(elapsed / activeLimit, 1)) : 0}
        />
      </svg>
      <span className={`transition-all duration-200 ${photoMode ? 'h-[60px] w-[60px] rounded-full bg-white' : recording ? 'h-7 w-7 rounded-md bg-rose-600' : 'h-[60px] w-[60px] rounded-full bg-rose-600'}`} />
    </button>
  );

  const activeEffect = CAMERA_EFFECTS.find((item) => item.id === effect);

  return (
    <div className="absolute inset-0 z-[60] overflow-hidden bg-black" data-testid="camera-screen">
      <video
        ref={liveRef}
        autoPlay
        muted
        playsInline
        data-testid="camera-live"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: filterStyle, transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
      />
      {/* Effects are drawn here over the camera; this canvas is what gets recorded. */}
      <canvas
        ref={fxCanvasRef}
        data-testid="camera-effects-canvas"
        data-effect={effect}
        className={`absolute inset-0 h-full w-full ${fxOn ? '' : 'hidden'}`}
        style={{ filter: filterStyle }}
      />

      {grid && (
        <div className="pointer-events-none absolute inset-0" data-testid="camera-grid">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/50" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/50" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/50" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/50" />
        </div>
      )}

      {screenLight && (
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_90px_50px_rgba(255,255,255,0.92)]" data-testid="screen-light" />
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-linear-to-t from-black/70 to-transparent" />

      {cameraError && (
        <div className="absolute inset-x-8 top-1/3 text-center">
          <p className="text-sm text-neutral-300">{cameraError}</p>
        </div>
      )}

      {countdown !== null && countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-[140px] font-black leading-none text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]" data-testid="start-countdown">{countdown}</span>
        </div>
      )}

      {/* Top: close, add sound */}
      <button onClick={onClose} aria-label="Закрыть" className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/30">
        <X className="h-6 w-6 text-white" />
      </button>
      <button
        onClick={() => !busy && openSoundSheet()}
        className="absolute left-1/2 top-4 flex h-10 max-w-[55%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/40 px-4 text-sm font-semibold text-white backdrop-blur-sm"
      >
        <Music className="h-4 w-4 shrink-0" />
        <span className="truncate">{sound ? sound.name : 'Добавить звук'}</span>
      </button>

      {notice && (
        <p className="absolute left-4 right-16 top-16 rounded-xl bg-black/70 px-3 py-2 text-center text-sm text-white" role="alert">{notice}</p>
      )}

      {/* Right: tools */}
      <div className="absolute right-3 top-16 flex flex-col items-center gap-4">
        <ToolButton label="Свет" active={light} onClick={toggleLight}>
          <Zap className="h-6 w-6" />
        </ToolButton>
        <ToolButton label="Поворот" active={false} onClick={flipCamera}>
          <SwitchCamera className="h-6 w-6" />
        </ToolButton>
        <ToolButton label={timerDelay > 0 ? `${timerDelay} с` : 'Таймер'} active={timerDelay > 0} onClick={() => !busy && cycleTimer()}>
          <Timer className="h-6 w-6" />
        </ToolButton>
        <ToolButton label="Сетка" active={grid} onClick={() => setGrid((value) => !value)}>
          <Grid3x3 className="h-6 w-6" />
        </ToolButton>
      </div>

      {/* Bottom: mode, gallery, effects, record, filters */}
      {!effectsOpen && (
        <div className="absolute inset-x-0 bottom-0 pb-[calc(env(safe-area-inset-bottom)+36px)]" data-testid="camera-bottom">
          <div className="mb-4 flex h-8 items-center justify-center">
            {recording ? (
              <span className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-sm font-bold tabular-nums text-white" data-testid="record-remaining">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                {formatClock(remaining)}
              </span>
            ) : (
              <div className={`flex items-center gap-1 rounded-full bg-black/40 p-1 ${busy ? 'pointer-events-none opacity-60' : ''}`} role="group" aria-label="Режим съёмки">
                {DURATION_OPTIONS.map((option) => {
                  const chosen = !photoMode && limit === option.seconds;
                  return (
                    <button
                      key={option.seconds}
                      onClick={() => {
                        setMode('video');
                        setLimit(option.seconds);
                      }}
                      aria-pressed={chosen}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${chosen ? 'bg-white text-black' : 'text-white/80'}`}
                    >
                      {option.label}
                    </button>
                  );
                })}
                <button onClick={() => setMode('photo')} aria-pressed={photoMode} className={`rounded-full px-3 py-1 text-xs font-bold ${photoMode ? 'bg-white text-black' : 'text-white/80'}`}>
                  Фото
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4">
            <div className={`flex justify-start gap-3 ${busy ? 'pointer-events-none opacity-40' : ''}`}>
              <label className="flex cursor-pointer flex-col items-center gap-1">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-white bg-white/15 text-white">
                  <Images className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">Галерея</span>
                <input
                  type="file"
                  accept="video/*,image/*"
                  multiple
                  className="hidden"
                  data-testid="gallery-input"
                  onChange={(event) => {
                    void chooseFromGallery(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
              </label>
              <button onClick={() => setEffectsOpen(true)} className="flex flex-col items-center gap-1" aria-label="Эффекты">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-lg ${fxOn ? 'border-white' : 'border-white/40 bg-white/15'}`}
                  style={activeEffect ? { backgroundImage: activeEffect.swatch } : undefined}
                >
                  {activeEffect ? <span aria-hidden="true">{activeEffect.icon}</span> : <Sparkles className="h-5 w-5 text-white" />}
                </span>
                <span className="text-[11px] font-semibold text-white">Эффекты</span>
              </button>
            </div>

            {shutter}

            <div className={`scrollbar-hide flex gap-3 overflow-x-auto ${busy ? 'opacity-60' : ''}`} role="group" aria-label="Фильтры">
              {VIDEO_FILTERS.map((item) => (
                <button key={item.id} onClick={() => setFilter(item.id)} aria-pressed={filter === item.id} className="flex shrink-0 flex-col items-center gap-1">
                  <span
                    className={`h-11 w-11 rounded-full border-2 bg-linear-to-br from-sky-400 via-rose-400 to-amber-300 ${filter === item.id ? 'border-white' : 'border-white/30'}`}
                    style={{ filter: item.css }}
                  />
                  <span className={`text-[11px] font-semibold ${filter === item.id ? 'text-white' : 'text-white/70'}`}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Effects sheet: tabs, a grid of four in a row, and the shutter floating above it. */}
      {effectsOpen && (
        <div className="absolute inset-0 z-[5] flex flex-col" data-testid="effects-sheet">
          <button className="min-h-0 flex-1" aria-label="Закрыть эффекты" onClick={() => setEffectsOpen(false)} />
          <div className="flex justify-center pb-3">{shutter}</div>
          <div className="flex h-[42%] min-h-[290px] flex-col rounded-t-2xl bg-neutral-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md animate-[slideUp_0.25s_ease-out]">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-white/10 px-3">
              <div className="scrollbar-hide flex gap-1 overflow-x-auto" role="tablist" aria-label="Категории эффектов">
                {EFFECT_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={effectTab === tab.id}
                    onClick={() => setEffectTab(tab.id)}
                    className={`shrink-0 border-b-2 px-3 py-3 text-sm font-bold ${effectTab === tab.id ? 'border-white text-white' : 'border-transparent text-white/55'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button onClick={() => setEffectsOpen(false)} aria-label="Свернуть эффекты" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <X className="h-5 w-5 text-white" />
              </button>
            </div>
            <div className="grid flex-1 grid-cols-4 content-start gap-x-2 gap-y-3 overflow-y-auto px-3 py-3" role="group" aria-label="Эффекты">
              <button onClick={() => chooseEffect('none')} aria-pressed={effect === 'none'} className="flex min-w-0 flex-col items-center gap-1">
                <span className={`flex aspect-square w-full items-center justify-center rounded-xl border-2 bg-white/10 ${effect === 'none' ? 'border-white' : 'border-transparent'}`}>
                  <Ban className="h-6 w-6 text-white/80" />
                </span>
                <span className={`w-full truncate text-center text-[11px] font-semibold ${effect === 'none' ? 'text-white' : 'text-white/70'}`}>Без эффекта</span>
              </button>
              {effectsForTab(effectTab).map((item) => (
                <button key={item.id} onClick={() => chooseEffect(item.id)} aria-pressed={effect === item.id} className="flex min-w-0 flex-col items-center gap-1">
                  <span
                    className={`flex aspect-square w-full items-center justify-center rounded-xl border-2 text-2xl ${effect === item.id ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]' : 'border-transparent'}`}
                    style={{ backgroundImage: item.swatch }}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                  </span>
                  <span className={`w-full truncate text-center text-[11px] font-semibold ${effect === item.id ? 'text-white' : 'text-white/70'}`}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {soundSheet}
    </div>
  );
}

function ToolButton({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className="flex flex-col items-center gap-0.5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-full ${active ? 'bg-white text-black' : 'bg-black/30 text-white'}`}>{children}</span>
      <span className="text-[10px] font-semibold text-white drop-shadow">{label}</span>
    </button>
  );
}
