'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';

/**
 * Search-first, as the brief asks: results narrow as reception types, with a
 * short debounce so a full name does not fire a request per keystroke.
 */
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
    <input
      value={value}
      autoFocus
      onChange={(event) => setValue(event.target.value)}
      placeholder={placeholder}
      className={`w-full max-w-md rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${
        pending ? 'opacity-60' : ''
      }`}
    />
  );
}
