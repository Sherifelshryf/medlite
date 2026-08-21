'use client';

import { useActionState } from 'react';
import { uploadPatientDocumentAction } from '../../actions';

/** Lets staff attach a card to a record that does not have one yet. */
export function UploadDocument({
  patientId,
  label,
}: {
  patientId: string;
  label: string;
}) {
  const [state, action, pending] = useActionState(uploadPatientDocumentAction, null);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="kind" value="INSURANCE_CARD" />

      <div className="flex flex-wrap items-center gap-2">
        <input
          name="file"
          type="file"
          required
          accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm file:me-3 file:rounded-md file:border-0 file:bg-[color:var(--color-brand-soft)] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[color:var(--color-brand)]"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[color:var(--color-brand)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)] disabled:opacity-60"
        >
          {pending ? '…' : label}
        </button>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-[color:var(--color-danger)]">
          {state.error}
        </p>
      )}
    </form>
  );
}
