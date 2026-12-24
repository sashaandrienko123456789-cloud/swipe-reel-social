import { Eye, X } from 'lucide-react';
import { timeAgo } from '@/lib/format';
import type { ProfileVisitor } from '@/lib/types';

type Props = {
  visitors: ProfileVisitor[];
  onClose: () => void;
};

export default function ProfileViewsModal({ visitors, onClose }: Props) {
  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div className="flex max-h-[72%] w-full flex-col rounded-t-3xl bg-white sm:max-w-md sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
          <div>
            <p className="text-lg font-black text-neutral-950">Просмотры профиля</p>
            <p className="text-xs text-neutral-500">Кто заходил на вашу страницу</p>
          </div>
          <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2">
            <X className="h-5 w-5 text-neutral-600" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-3">
          {visitors.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <Eye className="mb-3 h-10 w-10 text-neutral-300" />
              <p className="font-semibold text-neutral-800">Пока никто не заходил</p>
              <p className="mt-1 text-sm text-neutral-500">Здесь появятся ваши гости.</p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {visitors.map((visitor) => (
                <div key={visitor.id} className="flex items-center gap-3 py-3">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-neutral-200">
                    {visitor.profile.avatar_url && (
                      <img src={visitor.profile.avatar_url} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-neutral-900">{visitor.profile.display_name}</p>
                    <p className="truncate text-xs text-neutral-500">@{visitor.profile.username}</p>
                  </div>
                  <span className="shrink-0 text-xs text-neutral-400">{timeAgo(visitor.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
