import { FormEvent, ReactNode, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AtSign, Eye, EyeOff, LoaderCircle, Lock, Mail, User, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { lovable } from '@/integrations/lovable';
import { loginWithUsername } from '@/lib/auth.functions';
import { setRememberMe } from '@/lib/remember';
import { isValidUsername, normalizeUsername, parseLoginIdentifier } from '@/lib/username';

type Props = {
  onClose: () => void;
};

type Mode = 'login' | 'signup' | 'reset';

const FIELD =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-11 text-[15px] text-white placeholder:text-neutral-500 outline-hidden transition focus:border-sky-400/70 focus:bg-white/[0.05]';

function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-neutral-200">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-neutral-400">
          {icon}
        </span>
        {children}
      </span>
    </label>
  );
}

export function FlashLogo() {
  return (
    <div className="text-center">
      <div className="mx-auto h-16 w-16 rounded-2xl bg-linear-to-br from-cyan-400 via-sky-500 to-fuchsia-500 p-[1.5px] shadow-[0_0_28px_rgba(125,90,255,0.45)]">
        <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-[#14151f]">
          <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
            <defs>
              <linearGradient id="auth-bolt" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#22d3ee" />
                <stop offset="1" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <path d="M13.5 2 4.5 13.5h6L9.5 22l10-12.5h-6.5Z" fill="url(#auth-bolt)" />
          </svg>
        </div>
      </div>
      <p className="mt-4 text-3xl font-extrabold tracking-tight text-white">Flash</p>
      <p className="mt-1 text-sm tracking-wide text-neutral-400">короткие видео</p>
    </div>
  );
}

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="relative w-full max-w-sm">
      <div className="pointer-events-none absolute -inset-6 rounded-[3rem] bg-linear-to-br from-sky-500/20 via-purple-600/20 to-pink-500/20 blur-2xl" />
      <div className="relative rounded-3xl bg-linear-to-br from-sky-400/50 via-purple-500/50 to-pink-500/50 p-px shadow-[0_0_40px_rgba(120,80,255,0.18)]">
        <div className="rounded-[23px] bg-[#12131a] px-5 pb-6 pt-7">{children}</div>
      </div>
    </div>
  );
}

export default function AuthModal({ onClose }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const usernameLogin = useServerFn(loginWithUsername);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function login() {
    const who = parseLoginIdentifier(identifier);
    if (who.kind === 'email') {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: who.email, password });
      if (signInError) throw signInError;
    } else {
      if (!who.username) throw new Error('Введите email или @username');
      const result = await usernameLogin({ data: { username: who.username, password } });
      if (!result.ok) throw new Error(result.error);
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (sessionError) throw sessionError;
    }
    setRememberMe(remember);
  }

  async function signup() {
    const handle = normalizeUsername(username);
    if (!isValidUsername(handle)) {
      throw new Error('@username: от 3 до 24 символов — латинские буквы, цифры, «_» и «.»');
    }
    const { data: taken, error: lookupError } = await supabase
      .from('profiles')
      .select('id')
      .ilike('username', handle.replace(/[\\_%]/g, '\\$&'))
      .limit(1);
    if (lookupError) throw lookupError;
    if (taken && taken.length > 0) throw new Error(`Имя @${handle} уже занято`);

    const result = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: displayName.trim(), username: handle },
        emailRedirectTo: window.location.origin,
      },
    });
    if (result.error) throw result.error;
    if (result.data.session) {
      setRememberMe(true);
    } else {
      setNotice('Аккаунт создан. Мы отправили письмо — подтвердите email по ссылке из него, затем войдите.');
    }
  }

  async function sendReset() {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (resetError) throw resetError;
    setNotice('Если такой email зарегистрирован, мы отправили на него ссылку для сброса пароля.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') await login();
      else if (mode === 'signup') await signup();
      else await sendReset();
    } catch (cause) {
      console.error('authentication failed', cause);
      // Show the exact reason the sign-in service returned, so the cause is visible.
      const reason = cause instanceof Error ? cause.message : String(cause);
      const prefix =
        mode === 'login' ? 'Не удалось войти' : mode === 'signup' ? 'Не удалось создать аккаунт' : 'Не удалось отправить письмо';
      setError(`${prefix}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: 'google' | 'apple') {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) throw result.error;
      if (!result.redirected) setRememberMe(true);
    } catch (cause) {
      console.error('social sign-in failed', cause);
      const reason = cause instanceof Error ? cause.message : String(cause);
      setError(`Не удалось войти через ${provider === 'google' ? 'Google' : 'Apple'}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  const passwordField = (
    <Field label="Пароль" icon={<Lock className="h-[18px] w-[18px]" />}>
      <input
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        type={showPassword ? 'text' : 'password'}
        placeholder={mode === 'login' ? 'Введите пароль' : 'Не короче 6 символов'}
        required
        minLength={6}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        className={`${FIELD} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShowPassword((shown) => !shown)}
        aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
        aria-pressed={showPassword}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-neutral-400"
      >
        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </Field>
  );

  const emailField = (
    <Field label="Email" icon={<Mail className="h-[18px] w-[18px]" />}>
      <input
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        type="email"
        placeholder="you@example.com"
        required
        autoComplete="email"
        className={`${FIELD} pr-4`}
      />
    </Field>
  );

  return (
    <div className="absolute inset-0 z-50 overflow-y-auto bg-[#0a0a0f]">
      <button
        onClick={onClose}
        aria-label="Закрыть"
        className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-neutral-300"
      >
        <X className="h-5 w-5" />
      </button>
      <div className="flex min-h-full items-center justify-center px-4 py-10">
        <AuthCard>
          <FlashLogo />

          {mode !== 'reset' ? (
            <div role="tablist" className="mt-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
              {(['login', 'signup'] as const).map((item) => (
                <button
                  key={item}
                  role="tab"
                  aria-selected={mode === item}
                  onClick={() => switchMode(item)}
                  className={`rounded-xl py-2.5 text-[15px] transition ${
                    mode === item
                      ? 'border border-white/15 bg-white/15 font-bold text-white shadow-sm'
                      : 'border border-transparent font-medium text-neutral-400'
                  }`}
                >
                  {item === 'login' ? 'Вход' : 'Регистрация'}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-6 text-center">
              <p className="text-lg font-bold text-white">Сброс пароля</p>
              <p className="mt-1 text-sm text-neutral-400">Укажите email аккаунта — пришлём ссылку для нового пароля.</p>
            </div>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            {mode === 'login' && (
              <Field label="Email или имя пользователя" icon={<User className="h-[18px] w-[18px]" />}>
                <input
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="you@example.com или @username"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  className={`${FIELD} pr-4`}
                />
              </Field>
            )}
            {mode === 'signup' && (
              <>
                <Field label="Имя" icon={<User className="h-[18px] w-[18px]" />}>
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Как вас зовут"
                    required
                    maxLength={60}
                    autoComplete="name"
                    className={`${FIELD} pr-4`}
                  />
                </Field>
                <Field label="Имя пользователя" icon={<AtSign className="h-[18px] w-[18px]" />}>
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="username"
                    required
                    maxLength={25}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    className={`${FIELD} pr-4`}
                  />
                </Field>
              </>
            )}
            {mode !== 'login' && emailField}
            {mode !== 'reset' && passwordField}

            {mode === 'login' && (
              <div className="flex items-center justify-between gap-3 text-sm">
                <label className="flex items-center gap-2.5 text-neutral-200">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-[18px] w-[18px] rounded-md accent-sky-400"
                  />
                  Запомнить меня
                </label>
                <button type="button" onClick={() => switchMode('reset')} className="font-medium text-sky-400">
                  Забыли пароль?
                </button>
              </div>
            )}

            {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
            {notice && <p role="status" className="text-sm text-emerald-400">{notice}</p>}

            <button
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-cyan-400 via-sky-500 to-purple-500 py-3.5 text-base font-semibold text-white shadow-[0_8px_24px_rgba(56,130,246,0.3)] disabled:opacity-60"
            >
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Войти' : mode === 'signup' ? 'Создать аккаунт' : 'Отправить ссылку'}
            </button>

            {mode === 'reset' && (
              <button type="button" onClick={() => switchMode('login')} className="block w-full text-center text-sm font-medium text-sky-400">
                Вернуться ко входу
              </button>
            )}
          </form>

          {mode !== 'reset' && (
            <>
              <div className="mt-6 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/10" />
                <span className="text-sm text-neutral-400">Или войти через</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void social('google')}
                  aria-label="Войти через Google"
                  className="flex h-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] disabled:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
                    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
                    <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
                    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void social('apple')}
                  aria-label="Войти через Apple"
                  className="flex h-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] disabled:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="#fff" aria-hidden="true">
                    <path d="M17.05 12.54c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.39.81 1.4-.03 2.29-1.27 3.14-2.53.99-1.45 1.4-2.85 1.42-2.92-.03-.01-2.72-1.04-2.74-4.13ZM14.47 4.9c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.18 1.15.09 2.32-.58 3.04-1.45Z" />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setError(null); setNotice('Вход через Telegram пока недоступен — войдите по email, @username или через Google.'); }}
                  aria-label="Войти через Telegram"
                  className="flex h-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] disabled:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
                    <circle cx="12" cy="12" r="12" fill="#29A9EB" />
                    <path fill="#fff" d="m5.4 11.7 11.2-4.3c.5-.2 1 .1.8.9l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2 0-.3-.3-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9Z" />
                  </svg>
                </button>
              </div>
            </>
          )}
        </AuthCard>
      </div>
    </div>
  );
}
