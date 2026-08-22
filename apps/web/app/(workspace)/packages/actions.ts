'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, api } from '@/lib/api';

type Result = { error?: string; ok?: boolean };

const fail = (error: unknown, fallback: string): Result => ({
  error: error instanceof ApiError ? error.message : fallback,
});

const text = (form: FormData, key: string): string | undefined => {
  const raw = form.get(key);
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value.length ? value : undefined;
};

export async function savePackageAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = text(form, 'id');
  const name = text(form, 'name');
  const sessions = text(form, 'sessionCount');
  const price = text(form, 'price');

  if (!name) return { error: 'Enter a package name.' };
  if (!sessions || Number(sessions) < 1) return { error: 'A package needs at least one session.' };
  if (price === undefined) return { error: 'Enter a price.' };

  const body: Record<string, unknown> = {
    name,
    sessionCount: Number(sessions),
    price: Number(price),
  };
  for (const key of ['nameAr', 'description', 'clinicId', 'doctorId'] as const) {
    const value = text(form, key);
    if (value) body[key] = value;
  }
  const validity = text(form, 'validityDays');
  if (validity) body.validityDays = Number(validity);

  try {
    await api(id ? `/packages/${id}` : '/packages', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return fail(error, 'Could not save the package.');
  }

  revalidatePath('/packages');
  return { ok: true };
}

export async function removePackageAction(id: string): Promise<Result> {
  try {
    await api(`/packages/${id}`, { method: 'DELETE' });
  } catch (error) {
    return fail(error, 'Could not remove the package.');
  }
  revalidatePath('/packages');
  return { ok: true };
}

/** Sells a package to a patient, producing the invoice. */
export async function assignPackageAction(_prev: Result | null, form: FormData): Promise<Result> {
  const patientId = text(form, 'patientId');
  const packageId = text(form, 'packageId');
  if (!patientId) return { error: 'Choose a patient.' };
  if (!packageId) return { error: 'Choose a package.' };

  const body: Record<string, unknown> = { patientId, packageId };
  const amount = text(form, 'amount');
  if (amount) body.amount = Number(amount);
  if (form.get('markPaid') === 'on') {
    body.markPaid = true;
    body.paymentMethod = text(form, 'paymentMethod') ?? 'CASH';
  }

  try {
    await api('/packages/assignments', { method: 'POST', body: JSON.stringify(body) });
  } catch (error) {
    return fail(error, 'Could not sell the package.');
  }

  revalidatePath('/packages');
  return { ok: true };
}

export async function setInvoicePaidAction(
  id: string,
  paid: boolean,
  method: 'CASH' | 'CARD' = 'CASH',
): Promise<Result> {
  try {
    await api(`/packages/assignments/${id}/${paid ? 'paid' : 'unpaid'}`, {
      method: 'POST',
      body: JSON.stringify(paid ? { method } : {}),
    });
  } catch (error) {
    return fail(error, 'Could not update payment.');
  }
  revalidatePath('/packages');
  return { ok: true };
}
