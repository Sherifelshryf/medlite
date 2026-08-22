'use client';

import { useState, useTransition } from 'react';
import { removeDoctorAction } from '../../actions';

/** Destructive, and the API refuses while they still have upcoming visits. */
export function RemoveDoctorButton({
  id,
  label,
  confirm,
}: {
  id: string;
  label: string;
  confirm: string;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="rounded-lg border border-red-200 bg-[color:var(--color-danger-soft)] py-2.5 text-sm font-bold text-[color:var(--color-danger)] transition hover:bg-red-100"
      >
        {label}
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-red-200 bg-[color:var(--color-danger-soft)] p-3">
      <p className="text-xs font-medium text-[color:var(--color-danger)]">{confirm}</p>
      {error && <p className="text-xs text-[color:var(--color-danger)]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await removeDoctorAction(id);
              if (result?.error) setError(result.error);
              else setAsking(false);
            })
          }
          className="flex-1 rounded-lg bg-[color:var(--color-danger)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
        >
          {pending ? '…' : label}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
