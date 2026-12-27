/** Usernames are 3–24 characters: latin letters, digits, "_" and ".". */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,24}$/;

/** Strips the leading "@" and spaces and lowercases what the person typed. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export type LoginIdentifier =
  | { kind: 'email'; email: string }
  | { kind: 'username'; username: string };

/** The sign-in field takes either an email or a @username. */
export function parseLoginIdentifier(raw: string): LoginIdentifier {
  const value = raw.trim();
  if (!value.startsWith('@') && /^[^\s@]+@[^\s@]+$/.test(value)) {
    return { kind: 'email', email: value };
  }
  return { kind: 'username', username: normalizeUsername(value) };
}
