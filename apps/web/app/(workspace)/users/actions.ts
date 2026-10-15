'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, api, login } from '@/lib/api';
import { getMe } from '@/lib/format';

type Result = { error?: string; ok?: boolean };

/**
 * Sets a staff member's password. The API ends every session the old password
 * opened, so when administrators change their own, this signs them straight
 * back in with the new one rather than dropping them at the next refresh.
 */
export async function setPasswordAction(_prev: Result | null, form: FormData): Promise<Result> {
  const userId = String(form.get('userId') ?? '');
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');

  if (!userId) return { error: 'Missing user.' };
  if (password.length < 12) return { error: 'The password must be at least 12 characters.' };
  if (password !== confirm) return { error: 'The two passwords do not match.' };

  const me = await getMe();
  try {
    await api(`/users/${userId}/password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not set the password.' };
  }

  if (me.userId === userId) {
    try {
      await login(me.email, password);
    } catch {
      return { error: 'Password changed. Sign in again with the new one.' };
    }
  }

  revalidatePath('/users');
  return { ok: true };
}
