'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from '@/components/icons';

export function DoctorFilters({
  q,
  clinicId,
  clinics,
  labels,
}: {
  q: string;
  clinicId: string;
  clinics: { value: string; label: string }[];
  labels: { search: string; allDepartments: string };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.push(`/doctors?${next}`));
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

      <select defaultValue={clinicId} onChange={(e) => apply('clinicId', e.target.value)} className={field}>
        <option value="">{labels.allDepartments}</option>
        {clinics.map((clinic) => (
          <option key={clinic.value} value={clinic.value}>
            {clinic.label}
          </option>
        ))}
      </select>
    </div>
  );
}
