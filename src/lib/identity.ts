import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from './types';

export const DEFAULT_BANNER_URL =
  'https://images.pexels.com/photos/15306306/pexels-photo-15306306.jpeg?auto=compress&cs=tinysrgb&h=650&w=940';
export const DEFAULT_AVATAR_URL =
  'https://images.pexels.com/photos/20272960/pexels-photo-20272960.jpeg?auto=compress&cs=tinysrgb&h=650&w=940';

function initialUsername(user: User): string {
  const localPart = user.email?.split('@')[0] ?? 'user';
  const clean = localPart.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18);
  return `${clean || 'user'}_${user.id.slice(0, 6)}`;
}

export async function ensureProfile(user: User): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;
  if (data) return data as Profile;

  const insert = {
    id: user.id,
    username: initialUsername(user),
    display_name: user.user_metadata?.['display_name'] || user.email?.split('@')[0] || 'Мой профиль',
    avatar_url: DEFAULT_AVATAR_URL,
    banner_url: DEFAULT_BANNER_URL,
    bio: 'Снимаю моменты, которые хочется пересматривать.',
  };
  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert(insert)
    .select()
    .maybeSingle();

  if (insertError) throw insertError;
  if (!created) throw new Error('Profile was not created');
  return created as Profile;
}
