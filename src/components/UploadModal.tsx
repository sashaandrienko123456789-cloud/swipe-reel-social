import { useEffect, useState } from 'react';
import { Check, Film, Link2, LoaderCircle, Upload, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { validateVideoFile } from '@/lib/storage';
import { uploadVideoToCloudinary } from '@/lib/cloudinary';

type Props = {
  profileId: string;
  onClose: () => void;
  onUploaded: () => void;
};

type UploadMode = 'file' | 'link';

export default function UploadModal({ profileId, onClose, onUploaded }: Props) {
  const [mode, setMode] = useState<UploadMode>('file');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [music, setMusic] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!videoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  function chooseFile(file: File | undefined) {
    if (!file) return;
    const validationError = validateVideoFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setMode('file');
    setVideoFile(file);
  }

  async function save() {
    if (saving) return;
    if (mode === 'file' && !videoFile) {
      setError('Выберите видео перед публикацией.');
      return;
    }
    if (mode === 'link' && !/^https?:\/\//.test(videoUrl.trim())) {
      setError('Добавьте корректную ссылку на видео.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let uploadedVideoUrl = videoUrl.trim();
      if (videoFile) {
        setProgress(0);
        uploadedVideoUrl = await uploadVideoToCloudinary(videoFile, setProgress);
      }

      const { error: insertError } = await supabase.from('videos').insert({
        user_id: profileId,
        video_url: uploadedVideoUrl,
        thumb_url: null,
        description: description.trim(),
        music_name: music.trim() || 'Оригинальный звук',
      });

      if (insertError) throw insertError;
      onUploaded();
    } catch (cause) {
      console.error('video upload failed', cause);
      setError('Не удалось опубликовать видео. Проверьте файл и попробуйте ещё раз.');
    } finally {
      setSaving(false);
      setProgress(0);
    }
  }

  return (
    <div className="absolute inset-0 z-40 bg-neutral-950 flex flex-col animate-[slideUp_0.25s_ease-out]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div>
          <p className="font-bold text-lg text-white">Новая публикация</p>
          <p className="text-xs text-neutral-500">Видео появится в вашей сетке профиля</p>
        </div>
        <button onClick={onClose} aria-label="Закрыть">
          <X className="w-6 h-6 text-neutral-400" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-neutral-900 p-1">
          <ModeButton active={mode === 'file'} onClick={() => setMode('file')} icon={<Upload className="h-4 w-4" />}>
            Загрузить файл
          </ModeButton>
          <ModeButton active={mode === 'link'} onClick={() => setMode('link')} icon={<Link2 className="h-4 w-4" />}>
            Вставить ссылку
          </ModeButton>
        </div>

        {mode === 'file' ? (
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              chooseFile(event.dataTransfer.files[0]);
            }}
            className="relative overflow-hidden rounded-2xl border border-dashed border-neutral-700 bg-neutral-900/70"
          >
            {previewUrl ? (
              <div className="relative aspect-[9/12] max-h-[420px] bg-black">
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
                <button
                  onClick={() => setVideoFile(null)}
                  className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white"
                  aria-label="Удалить выбранный файл"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="absolute bottom-0 inset-x-0 flex items-center gap-2 bg-linear-to-t from-black/80 to-transparent px-3 pb-3 pt-8 text-xs text-white">
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span className="truncate">{videoFile?.name}</span>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
                  <Film className="h-8 w-8" />
                </div>
                <span className="text-base font-bold text-white">Выберите видео</span>
                <span className="mt-1 text-sm text-neutral-500">MP4, WebM или MOV до 100 МБ</span>
                <span className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-neutral-950">
                  Открыть файлы
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                />
              </label>
            )}
          </div>
        ) : (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-300">Ссылка на MP4</label>
            <input
              value={videoUrl}
              onChange={(event) => setVideoUrl(event.target.value)}
              placeholder="https://example.com/video.mp4"
              className="w-full rounded-xl bg-neutral-900 px-3 py-3 text-sm text-white placeholder-neutral-600 outline-hidden focus:ring-2 focus:ring-rose-500/50"
            />
          </div>
        )}

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-300">Описание</label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="Расскажите о видео, добавьте #хештеги"
              className="w-full resize-none rounded-xl bg-neutral-900 px-3 py-3 text-sm text-white placeholder-neutral-600 outline-hidden focus:ring-2 focus:ring-rose-500/50"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-300">Звук</label>
            <input
              value={music}
              onChange={(event) => setMusic(event.target.value)}
              placeholder="Оригинальный звук"
              className="w-full rounded-xl bg-neutral-900 px-3 py-3 text-sm text-white placeholder-neutral-600 outline-hidden focus:ring-2 focus:ring-rose-500/50"
            />
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-rose-400">{error}</p>}
      </div>

      <div className="border-t border-white/10 px-4 py-4">
        <button
          onClick={save}
          disabled={saving || (mode === 'file' ? !videoFile : !videoUrl.trim())}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white transition-opacity disabled:opacity-40"
        >
          {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {saving
            ? mode === 'file' && progress < 100
              ? `Загрузка видео… ${progress}%`
              : 'Публикуем…'
            : 'Опубликовать видео'}
        </button>
      </div>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition-colors ${
        active ? 'bg-white text-neutral-950' : 'text-neutral-500'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
