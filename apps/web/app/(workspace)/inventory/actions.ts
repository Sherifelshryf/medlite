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

export async function saveItemAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = text(form, 'id');
  const name = text(form, 'name');
  if (!name) return { error: 'Enter an item name.' };

  const body: Record<string, unknown> = { name };
  for (const key of ['nameAr', 'sku', 'unit', 'location', 'batchNumber', 'categoryId'] as const) {
    const value = text(form, key);
    if (value) body[key] = value;
  }
  for (const key of ['unitPrice', 'reorderLevel'] as const) {
    const value = text(form, key);
    if (value) body[key] = Number(value);
  }
  const expiry = text(form, 'expiresAt');
  if (expiry) body.expiresAt = new Date(expiry).toISOString();

  // Opening stock is only meaningful when the item is being created; after
  // that quantity moves through restock or a counted adjustment.
  if (!id) {
    const opening = text(form, 'quantity');
    if (opening) body.quantity = Number(opening);
  }

  try {
    await api(id ? `/inventory/${id}` : '/inventory', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return fail(error, 'Could not save the item.');
  }

  revalidatePath('/inventory');
  return { ok: true };
}

export async function restockAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = text(form, 'id');
  const quantity = Number(text(form, 'quantity') ?? 0);
  if (!id || quantity <= 0) return { error: 'Enter how much arrived.' };

  const body: Record<string, unknown> = { quantity };
  const reason = text(form, 'reason');
  if (reason) body.reason = reason;
  const batch = text(form, 'batchNumber');
  if (batch) body.batchNumber = batch;
  const expiry = text(form, 'expiresAt');
  if (expiry) body.expiresAt = new Date(expiry).toISOString();

  try {
    await api(`/inventory/${id}/restock`, { method: 'POST', body: JSON.stringify(body) });
  } catch (error) {
    return fail(error, 'Could not record the restock.');
  }

  revalidatePath('/inventory');
  return { ok: true };
}

export async function adjustAction(_prev: Result | null, form: FormData): Promise<Result> {
  const id = text(form, 'id');
  const quantity = text(form, 'quantity');
  const reason = text(form, 'reason');
  if (!id || quantity === undefined) return { error: 'Enter the counted quantity.' };
  if (!reason || reason.length < 3) return { error: 'Say why the count changed.' };

  try {
    await api(`/inventory/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ quantity: Number(quantity), reason }),
    });
  } catch (error) {
    return fail(error, 'Could not adjust the count.');
  }

  revalidatePath('/inventory');
  return { ok: true };
}

export async function archiveAction(id: string, archived: boolean): Promise<Result> {
  try {
    await api(`/inventory/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST' });
  } catch (error) {
    return fail(error, 'Could not update the item.');
  }
  revalidatePath('/inventory');
  return { ok: true };
}
