import { FormEvent, useState } from 'react';
import { Eye, EyeOff, LoaderCircle, LockKeyhole, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Props = {
  onClose: () => void;
};

type Mode = 'login' | 'signup';

export default function AuthModal({ onClose }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const result =
        mode === 'login'
          ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
          : await supabase.auth.signUp({
              email: email.trim(),
              password,
              options: { data: { display_name: displayName.trim() }, emailRedirectTo: window.location.origin },
            });

      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) {
        setNotice('Аккаунт создан. Мы отправили письмо — подтвердите email по ссылке из него, затем войдите.');
      }
    } catch (cause) {
      console.error('authentication failed', cause);
      // Show the exact reason the sign-in service returned, so the cause is visible.
      const reason = cause instanceof Error ? cause.message : String(cause);
      setError(`${mode === 'login' ? 'Не удалось войти' : 'Не удалось создать аккаунт'}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="w-full rounded-t-3xl bg-white px-5 pb-7 pt-4 shadow-2xl sm:max-w-md sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xl font-black text-neutral-950">
              {mode === 'login' ? 'С возвращением' : 'Создать аккаунт'}
            </p>
            <p className="mt-1 text-sm text-neutral-500">Войдите, чтобы пользоваться всеми функциями</p>
          </div>
          <button onClick={onClose} aria-label="Закрыть" className="rounded-full bg-neutral-100 p-2">
            <X className="h-5 w-5 text-neutral-600" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-neutral-100 p-1">
          <button
            onClick={() => { setMode('login'); setError(null); setNotice(null); }}
            className={`rounded-lg py-2.5 text-sm font-bold ${mode === 'login' ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-500'}`}
          >
            Войти
          </button>
          <button
            onClick={() => { setMode('signup'); setError(null); setNotice(null); }}
            className={`rounded-lg py-2.5 text-sm font-bold ${mode === 'signup' ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-500'}`}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'signup' && (
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Ваше имя"
              className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm outline-hidden focus:border-cyan-400"
              maxLength={60}
            />
          )}
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            placeholder="Email"
            required
            autoComplete="email"
            className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm outline-hidden focus:border-cyan-400"
          />
          <div className="relative">
            <input
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type={showPassword ? 'text' : 'password'}
              placeholder="Пароль"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full rounded-xl border border-neutral-200 py-3 pl-4 pr-12 text-sm outline-hidden focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-neutral-500"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
          {notice && <p className="text-sm text-emerald-600">{notice}</p>}
          <button
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'Войти в аккаунт' : 'Зарегистрироваться'}
          </button>
        </form>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-neutral-400">
          <LockKeyhole className="h-3.5 w-3.5" /> Данные защищены вашим аккаунтом
        </p>
      </div>
    </div>
  );
}
