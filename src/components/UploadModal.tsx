import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Grid3x3, Images, LoaderCircle, Music, Pause, Play, SwitchCamera, Timer, Upload, Volume2, X, Zap } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { MAX_UPLOAD_SIZE } from '@/lib/storage';
import { uploadVideoToCloudinary } from '@/lib/cloudinary';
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

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(probe.duration);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(Number.NaN);
    };
    probe.src = url;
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
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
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
  const musicRef = useRef<HTMLAudioElement>(null);
  const trackAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const ownSoundUrlRef = useRef<string | null>(null);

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
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      stopTrackAudio();
      previewAudioRef.current?.pause();
      if (ownSoundUrlRef.current) URL.revokeObjectURL(ownSoundUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!videoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  // Delayed start: 3 or 10 seconds counted down on screen.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      beginRecording();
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
    const stream = new MediaStream([...camera.getVideoTracks(), ...camera.getAudioTracks()]);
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

  async function chooseFromGallery(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    if (!file.type.startsWith('video/')) {
      setNotice('Выберите видеофайл.');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE) {
      setNotice('Видео должно быть меньше 100 МБ.');
      return;
    }
    const duration = await readVideoDuration(file);
    if (!isVideoLengthAllowed(duration)) {
      setNotice(Number.isFinite(duration) ? 'Видео длиннее 5 минут. Выберите ролик покороче.' : 'Не удалось определить длительность видео. Выберите другой файл.');
      return;
    }
    setVideoFile(file);
    setStage('preview');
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
    setVideoFile(null);
    setError(null);
    setStage('camera');
  }

  async function publish() {
    if (saving || !videoFile) return;
    setSaving(true);
    setError(null);
    try {
      setProgress(0);
      const uploadedUrl = await uploadVideoToCloudinary(videoFile, setProgress);
      // A track from the phone is uploaded next to the video; built-in tracks already have a link.
      const trackUrl = sound ? (sound.file ? await uploadVideoToCloudinary(sound.file) : sound.url) : null;
      const { error: insertError } = await supabase.from('videos').insert({
        user_id: profileId,
        video_url: withFilter(uploadedUrl, filter),
        thumb_url: null,
        description: description.trim(),
        music_name: sound?.name ?? 'Оригинальный звук',
        audio_url: trackUrl ? withVolume(trackUrl, volume) : null,
      });
      if (insertError) throw insertError;
      onUploaded();
    } catch (cause) {
      console.error('video upload failed', cause);
      setError('Не удалось опубликовать видео. Проверьте соединение и попробуйте ещё раз.');
    } finally {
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

          <div className="mx-auto aspect-[9/14] max-h-[46vh] overflow-hidden rounded-2xl bg-black">
            {previewUrl && (
              <video
                ref={previewVideoRef}
                src={previewUrl}
                controls
                loop
                playsInline
                autoPlay
                muted={Boolean(sound)}
                data-testid="preview-video"
                className="h-full w-full object-contain"
                style={{ filter: filterStyle }}
              />
            )}
          </div>
          {sound && <audio ref={musicRef} src={sound.url} loop preload="auto" data-testid="preview-music" />}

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
          {sound && <p className="mt-1.5 text-xs text-neutral-500">Музыка заменяет звук самого видео.</p>}
          {notice && <p className="mt-3 text-sm text-rose-400" role="alert">{notice}</p>}

          <label className="mb-1.5 mt-4 block text-sm font-medium text-neutral-300" htmlFor="upload-description">Описание</label>
          <textarea
            id="upload-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder="Расскажите о видео, добавьте #хештеги"
            className="w-full resize-none rounded-xl bg-neutral-900 px-3 py-3 text-sm text-white placeholder-neutral-600 outline-hidden focus:ring-2 focus:ring-rose-500/50"
          />

          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
        </div>

        <div className="border-t border-white/10 px-4 py-4">
          <button
            onClick={publish}
            disabled={saving || !videoFile}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white transition-opacity disabled:opacity-40"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {saving ? (progress < 100 ? `Загрузка видео… ${progress}%` : 'Публикуем…') : 'Опубликовать видео'}
          </button>
        </div>
        {soundSheet}
      </div>
    );
  }

  const remaining = activeLimit - elapsed;
  const busy = recording || countdown !== null;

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

      {/* Bottom: duration, gallery, record, filters */}
      <div className="absolute inset-x-0 bottom-0 pb-[calc(env(safe-area-inset-bottom)+36px)]" data-testid="camera-bottom">
        <div className="mb-4 flex h-8 items-center justify-center">
          {recording ? (
            <span className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-sm font-bold tabular-nums text-white" data-testid="record-remaining">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              {formatClock(remaining)}
            </span>
          ) : (
            <div className="flex items-center gap-1 rounded-full bg-black/40 p-1" role="group" aria-label="Длительность">
              {DURATION_OPTIONS.map((option) => (
                <button
                  key={option.seconds}
                  onClick={() => setLimit(option.seconds)}
                  aria-pressed={limit === option.seconds}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${limit === option.seconds ? 'bg-white text-black' : 'text-white/80'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4">
          <div className="flex justify-start">
            <label className={`flex cursor-pointer flex-col items-center gap-1 ${busy ? 'pointer-events-none opacity-40' : ''}`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-white bg-white/15 text-white">
                <Images className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-semibold text-white">Галерея</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                data-testid="gallery-input"
                onChange={(event) => {
                  void chooseFromGallery(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
          </div>

          <button
            onClick={pressRecord}
            disabled={!cameraReady}
            aria-label={recording ? 'Остановить запись' : 'Начать запись'}
            className="relative flex h-20 w-20 items-center justify-center disabled:opacity-40"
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
            <span className={`bg-rose-600 transition-all duration-200 ${recording ? 'h-7 w-7 rounded-md' : 'h-[60px] w-[60px] rounded-full'}`} />
          </button>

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
