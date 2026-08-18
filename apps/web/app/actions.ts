'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ApiError, api, login } from '@/lib/api';
import { clearSession, readRefreshToken } from '@/lib/session';
import { readLocale, writeLocale } from '@/lib/locale';

export async function signInAction(_prev: string | null, formData: FormData): Promise<string | null> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) return 'Enter your email and password.';

  try {
    await login(email, password);
  } catch (error) {
    if (error instanceof ApiError) {
      return error.status === 429
        ? 'Too many attempts. Wait a minute and try again.'
        : 'Invalid email or password.';
    }
    return 'Could not reach the server. Try again.';
  }

  redirect('/');
}

export async function signOutAction(): Promise<void> {
  const refreshToken = await readRefreshToken();
  if (refreshToken) {
    await api('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      retry: false,
    }).catch(() => undefined);
  }
  await clearSession();
  redirect('/login');
}

export async function toggleLocaleAction(): Promise<void> {
  const current = await readLocale();
  await writeLocale(current === 'en' ? 'ar' : 'en');
  revalidatePath('/', 'layout');
}
