import { FormEvent, useEffect, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import type { Profile } from '@/lib/types';

type Values = {
  display_name: string;
  username: string;
  bio: string;
};

type Props = {
  profile: Profile;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (values: Values) => void;
};

export default function EditProfileModal({ profile, saving, error, onClose, onSave }: Props) {
  const [values, setValues] = useState<Values>({
    display_name: profile.display_name,
    username: profile.username,
    bio: profile.bio ?? '',
  });

  useEffect(() => {
    setValues({
      display_name: profile.display_name,
      username: profile.username,
      bio: profile.bio ?? '',
    });
  }, [profile]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      display_name: values.display_name.trim(),
      username: values.username.trim().toLowerCase(),
      bio: values.bio.trim(),
    });
  }

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div className="w-full rounded-t-3xl bg-white px-5 pb-6 pt-4 sm:max-w-md sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between">
          <p className="text-lg font-black text-neutral-950">Редактировать профиль</p>
          <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2">
            <X className="h-5 w-5 text-neutral-600" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-bold text-neutral-500">
            Имя
            <input
              value={values.display_name}
              onChange={(event) => setValues({ ...values, display_name: event.target.value })}
              required
              maxLength={60}
              className="mt-1.5 w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm font-normal text-neutral-900 outline-hidden focus:border-cyan-400"
            />
          </label>
          <label className="block text-xs font-bold text-neutral-500">
            Username
            <input
              value={values.username}
              onChange={(event) => setValues({ ...values, username: event.target.value })}
              required
              minLength={3}
              maxLength={24}
              pattern="[a-zA-Z0-9._]+"
              className="mt-1.5 w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm font-normal text-neutral-900 outline-hidden focus:border-cyan-400"
            />
          </label>
          <label className="block text-xs font-bold text-neutral-500">
            Описание
            <textarea
              value={values.bio}
              onChange={(event) => setValues({ ...values, bio: event.target.value })}
              rows={3}
              maxLength={160}
              className="mt-1.5 w-full resize-none rounded-xl border border-neutral-200 px-4 py-3 text-sm font-normal text-neutral-900 outline-hidden focus:border-cyan-400"
            />
          </label>
          {error && <p className="text-sm text-rose-500">{error}</p>}
          <button
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Сохранить изменения
          </button>
        </form>
      </div>
    </div>
  );
}
