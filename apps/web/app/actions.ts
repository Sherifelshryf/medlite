'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ApiError, api, apiUpload, login } from '@/lib/api';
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

  const insurer = value('insuranceProvider');
  const insuranceExpiry = value('insuranceExpiry');
  const card = formData.get('insuranceCard');
  const hasCard = card instanceof File && card.size > 0;

  // Both checks run here as well as in the form, because a form control is
  // not a security boundary.
  if (insurer && !insuranceExpiry) {
    return { error: 'Add the insurance expiry date.' };
  }
  if (insurer && !hasCard) {
    return { error: 'Attach a photo or PDF of the insurance card.' };
  }

  const body: Record<string, unknown> = { fullName, mobile };
  for (const key of ['fullNameAr', 'gender', 'chronicConditions'] as const) {
    const found = value(key);
    if (found) body[key] = found;
  }
  if (insurer) {
    body.insuranceProvider = insurer;
    body.insuranceExpiry = new Date(insuranceExpiry!).toISOString();
    const discount = value('insuranceDiscount');
    if (discount) body.insuranceDiscount = Number(discount);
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

  if (hasCard) {
    const upload = new FormData();
    upload.append('file', card as File);
    try {
      await apiUpload(`/patients/${created.id}/documents?kind=INSURANCE_CARD`, upload);
    } catch (error) {
      // The record exists; say so plainly rather than pretending it failed,
      // and let staff attach the card from the record.
      const detail = error instanceof ApiError ? error.message : 'the upload failed';
      return { error: `${fullName} was registered, but the card was not saved: ${detail}` };
    }
  }

  revalidatePath('/patients');
  redirect(`/patients?selected=${created.id}`);
}

/** Attaches a document to an existing patient record. */
export async function uploadPatientDocumentAction(
  _prev: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const patientId = String(formData.get('patientId') ?? '');
  const file = formData.get('file');
  if (!patientId) return { error: 'Missing patient.' };
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose a file to upload.' };

  const kind = String(formData.get('kind') ?? 'INSURANCE_CARD');
  const upload = new FormData();
  upload.append('file', file);

  try {
    await apiUpload(`/patients/${patientId}/documents?kind=${encodeURIComponent(kind)}`, upload);
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not upload the file.' };
  }

  revalidatePath('/patients');
  return {};
}

/** Removes a patient. Deactivation, not deletion: their history is kept. */
export async function removePatientAction(id: string): Promise<{ error?: string }> {
  try {
    await api(`/patients/${id}`, { method: 'DELETE' });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not remove the patient.' };
  }
  revalidatePath('/patients');
  redirect('/patients');
}

/** Marks a visit paid, or reverses it. */
export async function setAppointmentPaidAction(
  id: string,
  paid: boolean,
  method: 'CASH' | 'CARD' = 'CASH',
): Promise<{ error?: string }> {
  try {
    await api(`/appointments/${id}/${paid ? 'paid' : 'unpaid'}`, {
      method: 'POST',
      body: JSON.stringify(paid ? { method } : {}),
    });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not update payment.' };
  }
  revalidatePath('/', 'layout');
  return {};
}

/** Updates or clears a patient's insurance from their record. */
export async function saveInsuranceAction(
  _prev: { error?: string; ok?: boolean } | null,
  form: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const patientId = String(form.get('patientId') ?? '');
  if (!patientId) return { error: 'Missing patient.' };

  const provider = String(form.get('insuranceProvider') ?? '').trim();
  const expiry = String(form.get('insuranceExpiry') ?? '').trim();
  const discount = String(form.get('insuranceDiscount') ?? '').trim();

  if (!provider) return { error: 'Choose an insurer, or use Remove insurance.' };
  if (!expiry) return { error: 'Add the expiry date.' };

  const card = form.get('insuranceCard');
  const hasCard = card instanceof File && card.size > 0;

  try {
    await api(`/patients/${patientId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        insuranceProvider: provider,
        insuranceExpiry: new Date(expiry).toISOString(),
        ...(discount ? { insuranceDiscount: Number(discount) } : {}),
      }),
    });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not save the insurance.' };
  }

  if (hasCard) {
    // The new card replaces what was on file rather than piling up beside it.
    try {
      const existing = await api<{ id: string; kind: string }[]>(
        `/patients/${patientId}/documents`,
      );
      for (const doc of existing.filter((d) => d.kind === 'INSURANCE_CARD')) {
        await api(`/patients/${patientId}/documents/${doc.id}`, { method: 'DELETE' });
      }

      const upload = new FormData();
      upload.append('file', card as File);
      await apiUpload(`/patients/${patientId}/documents?kind=INSURANCE_CARD`, upload);
    } catch (error) {
      const detail = error instanceof ApiError ? error.message : 'the upload failed';
      return { error: `Insurance updated, but the card was not replaced: ${detail}` };
    }
  }

  revalidatePath('/patients');
  return { ok: true };
}

export async function clearInsuranceAction(patientId: string): Promise<{ error?: string }> {
  try {
    await api(`/patients/${patientId}/insurance/clear`, { method: 'POST' });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not remove the insurance.' };
  }
  revalidatePath('/patients');
  return {};
}

export async function deleteDocumentAction(
  patientId: string,
  documentId: string,
): Promise<{ error?: string }> {
  try {
    await api(`/patients/${patientId}/documents/${documentId}`, { method: 'DELETE' });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not remove the file.' };
  }
  revalidatePath('/patients');
  return {};
}

/** Removes a doctor. Deactivation, not deletion: their history is kept. */
export async function removeDoctorAction(id: string): Promise<{ error?: string }> {
  try {
    await api(`/doctors/${id}`, { method: 'DELETE' });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not remove the doctor.' };
  }
  revalidatePath('/doctors');
  return {};
}
