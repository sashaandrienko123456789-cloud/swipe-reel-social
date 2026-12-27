import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export type UsernameLoginResult =
  | { ok: true; access_token: string; refresh_token: string }
  | { ok: false; error: string };

// Same answer for an unknown username and a wrong password, so usernames cannot be probed.
const INVALID = 'Invalid login credentials';

/**
 * Signs in with @username + password. The email behind the username is resolved here,
 * on the server, and is never sent to the browser before the password is accepted.
 */
export async function signInByUsername(username: string, password: string): Promise<UsernameLoginResult> {
  const url = process.env['SUPABASE_URL']!;
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
  const supabasePublic = createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  });

  const { data: matches, error: lookupError } = await supabasePublic
    .from('profiles')
    .select('id')
    .ilike('username', username.replace(/[\\_%]/g, '\\$&'))
    .limit(2);
  if (lookupError) {
    console.error('username lookup failed', lookupError);
    return { ok: false, error: 'Сервис входа временно недоступен' };
  }
  const profileId = matches?.length === 1 ? matches[0]?.id : undefined;
  if (!profileId) return { ok: false, error: INVALID };

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: account, error: accountError } = await supabaseAdmin.auth.admin.getUserById(profileId);
  const email = account?.user?.email;
  if (accountError || !email) return { ok: false, error: INVALID };

  const { data, error } = await supabasePublic.auth.signInWithPassword({ email, password });
  if (error || !data.session) return { ok: false, error: error?.message ?? INVALID };
  return { ok: true, access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
