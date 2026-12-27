import { FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, LoaderCircle, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AuthCard, FlashLogo } from '@/components/AuthModal';

/** Opened from the link in the reset email: lets the person set a new password. */
export default function ResetPasswordView() {
  const [ready, setReady] = useState<'checking' | 'ok' | 'invalid'>('checking');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let mounted = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted && session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) setReady('ok');
    });
    supabase.auth.getSession().then(({ data: current }) => {
      if (mounted) setReady((state) => (state === 'ok' || current.session ? 'ok' : 'invalid'));
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError(`Не удалось сохранить пароль: ${updateError.message}`);
    else setDone(true);
  }

  return (
    <div className="fixed inset-0 overflow-y-auto bg-[#0a0a0f]">
      <div className="flex min-h-full items-center justify-center px-4 py-10">
        <AuthCard>
          <FlashLogo />
          <p className="mt-6 text-center text-lg font-bold text-white">Новый пароль</p>

          {ready === 'checking' && (
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-neutral-400">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Проверяем ссылку…
            </p>
          )}
          {ready === 'invalid' && (
            <p role="alert" className="mt-4 text-center text-sm text-rose-400">
              Ссылка недействительна или устарела. Запросите сброс пароля ещё раз на экране входа.
            </p>
          )}
          {ready === 'ok' && !done && (
            <form onSubmit={submit} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-neutral-200">Пароль</span>
                <span className="relative block">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-neutral-400">
                    <Lock className="h-[18px] w-[18px]" />
                  </span>
                  <input
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Не короче 6 символов"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-11 pr-12 text-[15px] text-white placeholder:text-neutral-500 outline-hidden focus:border-sky-400/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-neutral-400"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </span>
              </label>
              {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
              <button
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-cyan-400 via-sky-500 to-purple-500 py-3.5 text-base font-semibold text-white disabled:opacity-60"
              >
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
                Сохранить пароль
              </button>
            </form>
          )}
          {done && <p role="status" className="mt-4 text-center text-sm text-emerald-400">Пароль изменён, вы вошли в аккаунт.</p>}

          <a href="/" className="mt-5 block text-center text-sm font-medium text-sky-400">
            {done ? 'Открыть Flash' : 'На главную'}
          </a>
        </AuthCard>
      </div>
    </div>
  );
}
