'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Icon } from '@/components/icons';

/** Search-first: results narrow as reception types, debounced by 300ms. */
export function PatientSearch({ initial, placeholder }: { initial: string; placeholder: string }) {
  const [value, setValue] = useState(initial);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (value === initial) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (value) params.set('q', value);
      startTransition(() => router.push(`/patients?${params}`));
    }, 300);
    return () => clearTimeout(timer);
  }, [value, initial, router]);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">
        <Icon name="search" className="h-4 w-4" />
      </span>
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-line bg-surface py-2.5 ps-9 pe-3 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)] ${
          pending ? 'opacity-60' : ''
        }`}
      />
    </div>
  );
}
