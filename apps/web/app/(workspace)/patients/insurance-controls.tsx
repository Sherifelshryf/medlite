'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { Icon } from '@/components/icons';
import { clearInsuranceAction, deleteDocumentAction, saveInsuranceAction } from '../../actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

const INSURERS = [
  'Misr Insurance',
  'Med-Right Egypt',
  'Bupa Egypt',
  'AXA Egypt',
  'MetLife Egypt',
  'Allianz Egypt',
  'GIG Egypt',
];

export interface InsuranceLabels {
  update: string;
  remove: string;
  insurance: string;
  expiry: string;
  discount: string;
  save: string;
  cancel: string;
  selectOne: string;
  replaceCard: string;
  replaceCardHint: string;
}

export function InsuranceControls({
  patientId,
  provider,
  expiry,
  discount,
  labels,
}: {
  patientId: string;
  provider: string | null;
  expiry: string | null;
  discount: string | null;
  labels: InsuranceLabels;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveInsuranceAction, null);
  const [clearing, startClear] = useTransition();

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  // Today's date is the floor: cover that has already lapsed is not current,
  // and the API refuses it anyway.
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold transition hover:bg-subtle"
      >
        <Icon name="shield" className="h-3.5 w-3.5" />
        {labels.update}
      </button>

      {provider && (
        <button
          type="button"
          disabled={clearing}
          onClick={() => startClear(() => void clearInsuranceAction(patientId))}
          className="rounded-lg border border-red-200 bg-[color:var(--color-danger-soft)] px-3 py-1.5 text-xs font-bold text-[color:var(--color-danger)] transition hover:bg-red-100 disabled:opacity-50"
        >
          {clearing ? '…' : labels.remove}
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-md rounded-xl bg-surface shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-semibold">{labels.update}</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close">
                ✕
              </button>
            </header>

            <form action={action} className="space-y-4 p-5">
              <input type="hidden" name="patientId" value={patientId} />

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.insurance}</span>
                <select name="insuranceProvider" defaultValue={provider ?? ''} required className={field}>
                  <option value="">{labels.selectOne}</option>
                  {INSURERS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.expiry}</span>
                  <input
                    name="insuranceExpiry"
                    type="date"
                    min={today}
                    defaultValue={expiry ? expiry.slice(0, 10) : ''}
                    required
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.discount} (%)</span>
                  <input
                    name="insuranceDiscount"
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    defaultValue={discount ? String(Number(discount)) : ''}
                    className={field}
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.replaceCard}</span>
                <input
                  name="insuranceCard"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-sm file:me-3 file:rounded-md file:border-0 file:bg-[color:var(--color-brand-soft)] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[color:var(--color-brand)]"
                />
                <span className="mt-1 block text-xs text-muted">{labels.replaceCardHint}</span>
              </label>

              {state?.error && (
                <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
                  {state.error}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
                  {labels.cancel}
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {pending ? '…' : labels.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function RemoveDocumentButton({
  patientId,
  documentId,
  label,
}: {
  patientId: string;
  documentId: string;
  label: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => void deleteDocumentAction(patientId, documentId))}
      className="text-xs font-bold text-[color:var(--color-danger)] hover:underline disabled:opacity-50"
    >
      {pending ? '…' : label}
    </button>
  );
}
