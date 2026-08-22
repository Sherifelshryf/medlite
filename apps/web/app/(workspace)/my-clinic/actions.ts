'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, api } from '@/lib/api';

type Result = { error?: string; ok?: boolean };

const fail = (error: unknown, fallback: string): Result => ({
  error: error instanceof ApiError ? error.message : fallback,
});

export async function saveClinicalAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = String(form.get('appointmentId') ?? '');
  if (!id) return { error: 'Missing appointment.' };

  try {
    await api(`/appointments/${id}/clinical`, {
      method: 'POST',
      body: JSON.stringify({
        notes: String(form.get('notes') ?? ''),
        medication: String(form.get('medication') ?? ''),
      }),
    });
  } catch (error) {
    return fail(error, 'Could not save the notes.');
  }

  revalidatePath('/my-clinic');
  return { ok: true };
}

/**
 * Ends the visit. Notes, prescription, and consumables go together in one
 * call so the clinician is asked for what they used before the appointment
 * closes, rather than being expected to remember afterwards.
 */
export async function completeVisitAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = String(form.get('appointmentId') ?? '');
  if (!id) return { error: 'Missing appointment.' };

  let items: { itemId: string; quantity: number }[] = [];
  const raw = String(form.get('items') ?? '');
  if (raw) {
    try {
      items = JSON.parse(raw);
    } catch {
      return { error: 'Could not read the selected items.' };
    }
  }

  try {
    const notes = String(form.get('notes') ?? '').trim();
    const medication = String(form.get('medication') ?? '').trim();

    await api(`/appointments/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        // Only send what was written: an empty box means "unchanged", not
        // "erase what is already on the record".
        ...(notes ? { notes } : {}),
        ...(medication ? { medication } : {}),
        ...(items.length ? { items } : {}),
      }),
    });
  } catch (error) {
    return fail(error, 'Could not complete the visit.');
  }

  revalidatePath('/my-clinic');
  return { ok: true };
}
