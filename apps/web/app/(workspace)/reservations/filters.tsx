'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from '@/components/icons';

/** Filters write to the URL, so a filtered day is shareable and back works. */
export function Filters({
  date,
  status,
  doctorId,
  q,
  statuses,
  doctors,
  labels,
}: {
  date: string;
  status: string;
  doctorId: string;
  q: string;
  statuses: { value: string; label: string }[];
  doctors: { value: string; label: string }[];
  labels: { date: string; allStatuses: string; allDoctors: string; search: string };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    // A new filter invalidates whichever row was open.
    next.delete('selected');
    startTransition(() => router.push(`/reservations?${next}`));
  };

  const field =
    'rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${pending ? 'opacity-60' : ''}`}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply('q', String(new FormData(event.currentTarget).get('q') ?? ''));
        }}
        className="relative min-w-56 flex-1"
      >
        <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input name="q" defaultValue={q} placeholder={labels.search} className={`w-full ps-9 ${field}`} />
      </form>

      <input
        type="date"
        defaultValue={date}
        aria-label={labels.date}
        onChange={(event) => apply('date', event.target.value)}
        className={field}
      />

      <select defaultValue={status} onChange={(e) => apply('status', e.target.value)} className={field}>
        <option value="">{labels.allStatuses}</option>
        {statuses.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <select defaultValue={doctorId} onChange={(e) => apply('doctorId', e.target.value)} className={field}>
        <option value="">{labels.allDoctors}</option>
        {doctors.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
