'use client';

import { useActionState } from 'react';
import { signInAction } from '../actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export function LoginForm({
  labels,
}: {
  labels: { email: string; password: string; signIn: string };
}) {
  const [error, action, pending] = useActionState(signInAction, null);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{labels.email}</span>
        <input name="email" type="email" autoComplete="username" required className={field} />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{labels.password}</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={field}
        />
      </label>

      {/* Validation shows next to the form rather than after a reload. */}
      {error && (
        <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)] disabled:opacity-60"
      >
        {pending ? '…' : labels.signIn}
      </button>
    </form>
  );
}
