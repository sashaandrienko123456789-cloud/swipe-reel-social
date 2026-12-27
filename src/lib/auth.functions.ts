import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { signInByUsername } from './username-login.server';

const input = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(200),
});

/** Sign-in by @username: returns session tokens only when the password is right. */
export const loginWithUsername = createServerFn({ method: 'POST' })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => signInByUsername(data.username, data.password));
