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
        diagnosis: String(form.get('diagnosis') ?? ''),
      }),
    });
  } catch (error) {
    return fail(error, 'Could not save the notes.');
  }

  revalidatePath('/my-clinic');
  return { ok: true };
}

/** An empty box clears the value; anything else must be a number. */
const reading = (value: FormDataEntryValue | null): number | null | 'invalid' => {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : 'invalid';
};

/**
 * Vitals are optional and saved on their own, so a doctor can jot a weight
 * down without touching the notes. Blood pressure is typed the way it is said:
 * 120/80.
 */
export async function saveVitalsAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = String(form.get('appointmentId') ?? '');
  if (!id) return { error: 'Missing appointment.' };

  const heightCm = reading(form.get('heightCm'));
  const weightKg = reading(form.get('weightKg'));
  if (heightCm === 'invalid' || weightKg === 'invalid') {
    return { error: 'Height and weight must be numbers.' };
  }

  let bpSystolic: number | null = null;
  let bpDiastolic: number | null = null;
  const bp = String(form.get('bloodPressure') ?? '').trim();
  if (bp) {
    const match = bp.match(/^(\d{2,3})\s*[/\-]\s*(\d{2,3})$/);
    if (!match) return { error: 'Write blood pressure as two numbers, for example 120/80.' };
    bpSystolic = Number(match[1]);
    bpDiastolic = Number(match[2]);
  }

  try {
    await api(`/appointments/${id}/clinical`, {
      method: 'POST',
      body: JSON.stringify({
        heightCm: heightCm === null ? null : Math.round(heightCm * 10) / 10,
        weightKg: weightKg === null ? null : Math.round(weightKg * 10) / 10,
        bpSystolic,
        bpDiastolic,
      }),
    });
  } catch (error) {
    return fail(error, 'Could not save the vitals.');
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
    const diagnosis = String(form.get('diagnosis') ?? '').trim();

    await api(`/appointments/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        // Only send what was written: an empty box means "unchanged", not
        // "erase what is already on the record".
        ...(notes ? { notes } : {}),
        ...(medication ? { medication } : {}),
        ...(diagnosis ? { diagnosis } : {}),
        ...(items.length ? { items } : {}),
      }),
    });
  } catch (error) {
    return fail(error, 'Could not complete the visit.');
  }

  revalidatePath('/my-clinic');
  return { ok: true };
}
