'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import clsx from 'clsx';

export function AuditFilters({
  entityType,
  entityTypes,
  label,
}: {
  entityType: string;
  entityTypes: { entityType: string; count: number }[];
  label: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set('entityType', value);
    else next.delete('entityType');
    startTransition(() => router.push(`/audit?${next}`));
  };

  const chip = (active: boolean) =>
    clsx(
      'rounded-lg px-3 py-1.5 text-sm font-semibold transition',
      active ? 'bg-[color:var(--color-brand)] text-white' : 'bg-subtle text-body hover:bg-canvas',
    );

  return (
    <div className={`flex flex-wrap gap-2 ${pending ? 'opacity-60' : ''}`}>
      <button type="button" onClick={() => apply('')} className={chip(!entityType)}>
        {label}
      </button>
      {entityTypes.map((row) => (
        <button
          key={row.entityType}
          type="button"
          onClick={() => apply(row.entityType)}
          className={chip(entityType === row.entityType)}
        >
          {row.entityType}
          <span className="ms-1.5 opacity-60">{row.count}</span>
        </button>
      ))}
    </div>
  );
}
