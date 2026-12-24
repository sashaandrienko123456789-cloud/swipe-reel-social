import { FormEvent, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';

type Props = {
  initialStatus: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (status: string) => void;
};

export default function StatusModal({ initialStatus, saving, error, onClose, onSave }: Props) {
  const [status, setStatus] = useState(initialStatus);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(status.trim());
  }

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div className="w-full rounded-t-3xl bg-white px-5 pb-6 pt-4 sm:max-w-md sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between">
          <p className="text-lg font-black text-neutral-950">Мой статус</p>
          <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2">
            <X className="h-5 w-5 text-neutral-600" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-bold text-neutral-500">
            Что нового?
            <textarea
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              rows={3}
              maxLength={80}
              autoFocus
              placeholder="Поделитесь новостью…"
              className="mt-1.5 w-full resize-none rounded-xl border border-neutral-200 px-4 py-3 text-sm font-normal text-neutral-900 outline-hidden focus:border-cyan-400"
            />
          </label>
          {error && <p className="text-sm text-rose-500">{error}</p>}
          <button
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Сохранить статус
          </button>
        </form>
      </div>
    </div>
  );
}
