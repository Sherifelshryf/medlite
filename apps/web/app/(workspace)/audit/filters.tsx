'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/icons';

export function AuditFilters({
  entityType,
  entityTypes,
  q,
  label,
  searchPlaceholder,
}: {
  entityType: string;
  entityTypes: { entityType: string; count: number }[];
  q: string;
  label: string;
  searchPlaceholder: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.push(`/audit?${next}`));
  };

  const chip = (active: boolean) =>
    clsx(
      'rounded-lg px-3 py-1.5 text-sm font-semibold transition',
      active ? 'bg-[color:var(--color-brand)] text-white' : 'bg-subtle text-body hover:bg-canvas',
    );

  return (
    <div className={`space-y-3 ${pending ? 'opacity-60' : ''}`}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply('q', String(new FormData(event.currentTarget).get('q') ?? ''));
        }}
        className="relative"
      >
        <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input
          name="q"
          defaultValue={q}
          placeholder={searchPlaceholder}
          className="w-full rounded-lg border border-line bg-surface py-2.5 ps-9 pe-3 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]"
        />
      </form>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => apply('entityType', '')} className={chip(!entityType)}>
          {label}
        </button>
        {entityTypes.map((row) => (
          <button
            key={row.entityType}
            type="button"
            onClick={() => apply('entityType', row.entityType)}
            className={chip(entityType === row.entityType)}
          >
            {row.entityType}
            <span className="ms-1.5 opacity-60">{row.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
