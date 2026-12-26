export function formatCount(n: number): string {
  if (n >= 1_000_000) {
    const v = (n / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${v}M`;
  }
  if (n >= 1_000) {
    const v = (n / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${v}K`;
  }
  return String(n);
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} д`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} нед`;
  const months = Math.floor(days / 30);
  return `${months} мес`;
}

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** Visit time for the profile guests list: «Сегодня в 12:30», «Вчера в 09:05», «3 дек в 18:00». */
export function formatVisitTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const clock = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return `Сегодня в ${clock}`;
  if (days === 1) return `Вчера в ${clock}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''} в ${clock}`;
}
