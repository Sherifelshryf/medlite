'use client';

import { useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { BLOOD_TYPES } from '@/components/patient-intake';
import { saveMedicalDetailsAction } from '../../actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export interface MedicalDetailsLabels {
  edit: string;
  allergies: string;
  bloodType: string;
  bloodTypeUnknown: string;
  chronicConditions: string;
  save: string;
  cancel: string;
}

/**
 * Edits what the desk learns about a patient after registration. Emptying a
 * field and saving clears it.
 */
export function MedicalDetailsControls({
  patientId,
  allergies,
  bloodType,
  chronicConditions,
  labels,
}: {
  patientId: string;
  allergies: string | null;
  bloodType: string | null;
  chronicConditions: string | null;
  labels: MedicalDetailsLabels;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveMedicalDetailsAction, null);

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold transition hover:bg-subtle"
      >
        <Icon name="pulse" className="h-3.5 w-3.5" />
        {labels.edit}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-md rounded-xl bg-surface shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-semibold">{labels.edit}</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close">
                ✕
              </button>
            </header>

            <form action={action} className="space-y-4 p-5">
              <input type="hidden" name="patientId" value={patientId} />

              <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.allergies}</span>
                  <input name="allergies" defaultValue={allergies ?? ''} maxLength={500} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.bloodType}</span>
                  <select name="bloodType" defaultValue={bloodType ?? ''} className={field}>
                    <option value="">{labels.bloodTypeUnknown}</option>
                    {BLOOD_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.chronicConditions}</span>
                <input
                  name="chronicConditions"
                  defaultValue={chronicConditions ?? ''}
                  maxLength={500}
                  className={field}
                />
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
