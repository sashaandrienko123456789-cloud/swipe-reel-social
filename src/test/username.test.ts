import { describe, expect, it } from 'vitest';
import { isValidUsername, normalizeUsername, parseLoginIdentifier } from '@/lib/username';
import { setRememberMe, shouldForgetSession } from '@/lib/remember';

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe('sign-in field', () => {
  it('treats an address as email and @name or a bare name as username', () => {
    expect(parseLoginIdentifier(' you@example.com ')).toEqual({ kind: 'email', email: 'you@example.com' });
    expect(parseLoginIdentifier('@Kate_Travels')).toEqual({ kind: 'username', username: 'kate_travels' });
    expect(parseLoginIdentifier('max_energy')).toEqual({ kind: 'username', username: 'max_energy' });
  });

  it('accepts only 3–24 latin letters, digits, "_" and "."', () => {
    expect(isValidUsername(normalizeUsername('@ocean.daily'))).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('имя')).toBe(false);
    expect(isValidUsername('with space')).toBe(false);
  });
});

describe('remember me', () => {
  it('keeps a remembered sign-in when the app is opened again', () => {
    const local = memoryStore();
    setRememberMe(true, { local, session: memoryStore() });
    expect(shouldForgetSession({ local, session: memoryStore() })).toBe(false);
  });

  it('ends a not-remembered sign-in in a new tab, but not in the same one', () => {
    const local = memoryStore();
    const sameTab = memoryStore();
    setRememberMe(false, { local, session: sameTab });
    expect(shouldForgetSession({ local, session: sameTab })).toBe(false);
    expect(shouldForgetSession({ local, session: memoryStore() })).toBe(true);
  });
});
