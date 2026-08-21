'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ApiError, api, login } from '@/lib/api';
import type { AppointmentStatus } from '@/lib/types';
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

/**
 * Moves an appointment to its next state. The API owns which transitions are
 * legal, so this only reports back when one is refused.
 */
export async function advanceAppointmentAction(
  id: string,
  status: AppointmentStatus,
): Promise<{ error?: string }> {
  try {
    await api(`/appointments/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not update the appointment.' };
  }
  revalidatePath('/', 'layout');
  return {};
}

export async function cancelAppointmentAction(id: string, reason?: string): Promise<{ error?: string }> {
  try {
    await api(`/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not cancel the appointment.' };
  }
  revalidatePath('/', 'layout');
  return {};
}

/** Registers a patient from the intake form and opens their new record. */
export async function registerPatientAction(
  _prev: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const value = (key: string): string | undefined => {
    const raw = formData.get(key);
    const text = typeof raw === 'string' ? raw.trim() : '';
    return text.length ? text : undefined;
  };

  const fullName = value('fullName');
  const mobile = value('mobile');
  if (!fullName || fullName.length < 2) return { error: 'Enter the patient name.' };
  if (!mobile || mobile.length < 6) return { error: 'Enter a valid mobile number.' };

  const body: Record<string, unknown> = { fullName, mobile };
  for (const key of [
    'fullNameAr',
    'gender',
    'nationalId',
    'bloodType',
    'allergies',
    'chronicConditions',
    'insuranceProvider',
    'insuranceNumber',
  ] as const) {
    const found = value(key);
    if (found) body[key] = found;
  }

  // Age is derived from the date of birth rather than typed, so it cannot
  // silently go stale.
  const dob = value('dateOfBirth');
  if (dob) {
    body.dateOfBirth = dob;
    const born = new Date(dob);
    const now = new Date();
    let age = now.getFullYear() - born.getFullYear();
    const monthDelta = now.getMonth() - born.getMonth();
    if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < born.getDate())) age -= 1;
    if (age >= 0 && age <= 130) body.ageYears = age;
  }

  let created: { id: string };
  try {
    created = await api<{ id: string }>('/patients', { method: 'POST', body: JSON.stringify(body) });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not register the patient.' };
  }

  revalidatePath('/patients');
  redirect(`/patients?selected=${created.id}`);
}
