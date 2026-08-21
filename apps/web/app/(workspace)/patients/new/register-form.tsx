'use client';

import { useActionState } from 'react';
import { registerPatientAction } from '../../../actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export function RegisterPatientForm({
  labels,
}: {
  labels: {
    fullName: string;
    mobile: string;
    age: string;
    insurance: string;
    referredBy: string;
    submit: string;
  };
}) {
  const [state, action, pending] = useActionState(registerPatientAction, null);

  return (
    <form action={action} className="card max-w-2xl space-y-4 p-5">
      <Field name="fullName" label={labels.fullName} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="mobile" label={labels.mobile} required />
        <Field name="ageYears" label={labels.age} type="number" />
        <Field name="insuranceProvider" label={labels.insurance} />
        <Field name="referredByText" label={labels.referredBy} />
      </div>

      {/* The API reports duplicates by mobile number; show that, not a generic error. */}
      {state?.error && (
        <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)] disabled:opacity-60"
      >
        {pending ? '…' : labels.submit}
      </button>
    </form>
  );
}

function Field({
  name,
  label,
  type = 'text',
  required,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label} {required && <span className="text-[color:var(--color-danger)]">*</span>}
      </span>
      <input name={name} type={type} required={required} className={field} />
    </label>
  );
}
