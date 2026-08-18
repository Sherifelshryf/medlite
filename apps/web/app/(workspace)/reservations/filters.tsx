'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

/**
 * Filters write straight to the URL, so a filtered day is shareable and the
 * back button behaves the way staff expect.
 */
export function Filters({
  date,
  status,
  q,
  statuses,
  labels,
}: {
  date: string;
  status: string;
  q: string;
  statuses: { value: string; label: string }[];
  labels: { date: string; allStatuses: string; search: string };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.push(`/reservations?${next}`));
  };

  const field = 'rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand';

  return (
    <div className={`flex flex-wrap gap-2 ${pending ? 'opacity-60' : ''}`}>
      <input
        type="date"
        defaultValue={date}
        aria-label={labels.date}
        onChange={(event) => apply('date', event.target.value)}
        className={field}
      />

      <select
        defaultValue={status}
        onChange={(event) => apply('status', event.target.value)}
        className={field}
      >
        <option value="">{labels.allStatuses}</option>
        {statuses.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply('q', new FormData(event.currentTarget).get('q') as string);
        }}
        className="min-w-56 flex-1"
      >
        <input
          name="q"
          defaultValue={q}
          placeholder={labels.search}
          className={`w-full ${field}`}
        />
      </form>
    </div>
  );
}
