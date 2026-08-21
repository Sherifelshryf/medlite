'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from '@/components/icons';

export function InventoryFilters({
  q,
  categoryId,
  stock,
  archived,
  categories,
  labels,
}: {
  q: string;
  categoryId: string;
  stock: string;
  archived: boolean;
  categories: { value: string; label: string }[];
  labels: {
    search: string;
    allCategories: string;
    allStock: string;
    inStock: string;
    low: string;
    out: string;
    archived: string;
  };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    // A changed filter invalidates whichever row was open.
    next.delete('selected');
    startTransition(() => router.push(`/inventory?${next}`));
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

      <select defaultValue={categoryId} onChange={(e) => apply('categoryId', e.target.value)} className={field}>
        <option value="">{labels.allCategories}</option>
        {categories.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>

      <select defaultValue={stock} onChange={(e) => apply('stock', e.target.value)} className={field}>
        <option value="">{labels.allStock}</option>
        <option value="in_stock">{labels.inStock}</option>
        <option value="low">{labels.low}</option>
        <option value="out">{labels.out}</option>
      </select>

      <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={archived}
          onChange={(e) => apply('archived', e.target.checked ? 'true' : '')}
          className="accent-[color:var(--color-brand)]"
        />
        {labels.archived}
      </label>
    </div>
  );
}
