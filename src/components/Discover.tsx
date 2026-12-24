import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { formatCount } from '@/lib/format';
import type { Video } from '@/lib/types';

type Props = {
  videos: Video[];
  onOpenProfile: (id: string) => void;
  onLike: (video: Video) => void;
};

export default function Discover({ videos, onOpenProfile, onLike }: Props) {
  const [query, setQuery] = useState('');

  const trending = useMemo(() => {
    const tagCount = new Map<string, number>();
    videos.forEach((v) => {
      ((v.description ?? '').match(/#[^\s#]+/g) ?? []).forEach((t) =>
        tagCount.set(t, (tagCount.get(t) ?? 0) + 1)
      );
    });
    return [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [videos]);

  const results = useMemo(() => {
    if (!query.trim()) return videos;
    const q = query.toLowerCase();
    return videos.filter(
      (v) =>
        (v.description ?? '').toLowerCase().includes(q) ||
        v.profiles.username.toLowerCase().includes(q) ||
        v.profiles.display_name.toLowerCase().includes(q)
    );
  }, [videos, query]);

  const creators = useMemo(() => {
    const map = new Map<string, Video['profiles']>();
    videos.forEach((v) => map.set(v.profiles.id, v.profiles));
    return [...map.values()];
  }, [videos]);

  return (
    <div className="h-full bg-neutral-950 overflow-y-auto pt-14 pb-16">
      <div className="px-4 pb-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск видео и авторов"
            className="w-full bg-neutral-900 rounded-full pl-10 pr-10 py-2.5 text-sm text-white placeholder-neutral-500 outline-hidden focus:ring-2 focus:ring-rose-500/50"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2"
              aria-label="Очистить"
            >
              <X className="w-4 h-4 text-neutral-500" />
            </button>
          )}
        </div>
      </div>

      {trending.length > 0 && (
        <div className="px-4 pb-4">
          <p className="text-white font-semibold text-sm mb-2">Тренды</p>
          <div className="flex flex-wrap gap-2">
            {trending.map(([tag, count]) => (
              <button
                key={tag}
                onClick={() => setQuery(tag.slice(1))}
                className="px-3 py-1.5 rounded-full bg-neutral-900 text-rose-400 text-xs font-medium hover:bg-neutral-800 transition-colors"
              >
                {tag} · {formatCount(count * 13700)}
              </button>
            ))}
          </div>
        </div>
      )}

      {!query && (
        <div className="px-4 pb-4">
          <p className="text-white font-semibold text-sm mb-2">Авторы</p>
          <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-1">
            {creators.map((c) => (
              <button
                key={c.id}
                onClick={() => onOpenProfile(c.id)}
                className="flex flex-col items-center gap-1 shrink-0 w-16"
              >
                <div className="w-14 h-14 rounded-full overflow-hidden bg-neutral-800 ring-2 ring-rose-500/60">
                  {c.avatar_url && (
                    <img
                      src={c.avatar_url}
                      alt={c.username}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <span className="text-[10px] text-white/70 truncate w-full text-center">
                  {c.username}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="px-4">
        <p className="text-white font-semibold text-sm mb-2">
          {query ? 'Результаты' : 'Популярное'}
        </p>
        {results.length === 0 ? (
          <p className="text-neutral-500 text-sm py-8 text-center">Ничего не найдено</p>
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {results.map((v) => (
              <button
                key={v.id}
                onClick={() => onLike(v)}
                className="relative aspect-[9/14] bg-neutral-900 overflow-hidden group"
              >
                {v.thumb_url ? (
                  <img
                    src={v.thumb_url}
                    alt=""
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-neutral-700 text-xs">
                    Видео
                  </div>
                )}
                <div className="absolute bottom-1 left-1 flex items-center gap-1 text-[10px] font-semibold text-white drop-shadow">
                  <Search className="w-3 h-3" /> {formatCount(v.views_count)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
