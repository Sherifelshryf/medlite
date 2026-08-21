'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { PatientIntakeFields, type IntakeLabels } from '@/components/patient-intake';
import { registerPatientAction } from '../../../actions';

export function RegisterPatientForm({
  labels,
  submitLabel,
  cancelHref,
}: {
  labels: IntakeLabels;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState(registerPatientAction, null);

  return (
    <form action={action} className="card max-w-3xl space-y-5 p-6">
      <PatientIntakeFields labels={labels} />

      {/* The API reports duplicates by mobile number; surface that, not a
          generic failure. */}
      {state?.error && (
        <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
        <Link prefetch={false} href={cancelHref} className="rounded-lg px-4 py-2.5 text-sm font-semibold text-muted hover:text-ink">
          Cancel
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)] disabled:opacity-60"
        >
          {pending ? '…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
