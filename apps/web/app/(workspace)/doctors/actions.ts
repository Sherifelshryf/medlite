'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, api } from '@/lib/api';

type Result = { error?: string; ok?: boolean };

const text = (form: FormData, key: string): string | undefined => {
  const raw = form.get(key);
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value.length ? value : undefined;
};

export async function saveDoctorAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = text(form, 'id');
  const fullName = text(form, 'fullName');
  if (!fullName) return { error: 'Enter the doctor’s name.' };

  const loginEmail = text(form, 'loginEmail');
  const loginPassword = text(form, 'loginPassword');
  if (loginEmail && !loginPassword) {
    return { error: 'Set a temporary password for the sign-in.' };
  }
  if (loginPassword && loginPassword.length < 12) {
    return { error: 'The password must be at least 12 characters.' };
  }

  const body: Record<string, unknown> = { fullName };
  for (const key of [
    'fullNameAr',
    'specialty',
    'clinicId',
    'phone',
    'email',
    'employmentType',
    'licenceNumber',
    'room',
  ] as const) {
    const value = text(form, key);
    if (value) body[key] = value;
  }

  const fee = text(form, 'consultationFee');
  if (fee) body.consultationFee = Number(fee);

  // A sign-in is only created on the way in; changing it later is a user
  // management concern, not a doctor record one.
  if (!id && loginEmail && loginPassword) {
    body.loginEmail = loginEmail;
    body.loginPassword = loginPassword;
  }

  try {
    await api(id ? `/doctors/${id}` : '/doctors', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : 'Could not save the doctor.',
    };
  }

  revalidatePath('/doctors');
  return { ok: true };
}
