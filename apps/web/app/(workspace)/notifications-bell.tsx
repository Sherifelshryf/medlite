'use client';

import Link from 'next/link';
import { useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/icons';
import type { Notice } from '@/lib/types';

const KIND_ICON = {
  UPCOMING: 'clock',
  NEW_PATIENT: 'users',
  INSURANCE: 'shield',
  STOCK: 'box',
  PAYMENT_DUE: 'cash',
} as const;

const SEVERITY = {
  info: 'bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]',
  warn: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  danger: 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]',
};

/**
 * What the bell holds depends on the job: a clinician's own day, an
 * administrator's cover and stock, the front desk's stock. The server decides
 * which; this only renders them.
 */
export function NotificationsBell({
  items,
  labels,
  timeZone,
  locale,
}: {
  items: Notice[];
  labels: { notifications: string; empty: string; kinds: Record<Notice['kind'], string> };
  timeZone: string;
  locale: string;
}) {
  const [open, setOpen] = useState(false);
  const urgent = items.some((item) => item.severity === 'danger');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`${items.length} ${labels.notifications}`}
        aria-expanded={open}
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-muted transition hover:bg-subtle"
      >
        <Icon name="bell" className="h-4 w-4" />
        {items.length > 0 && (
          <span
            className={clsx(
              'absolute -top-1 -end-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white',
              urgent ? 'bg-[color:var(--color-danger)]' : 'bg-[color:var(--color-warn)]',
            )}
          >
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Click anywhere to dismiss, rather than trapping focus in a panel. */}
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div className="absolute end-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
            <header className="border-b border-line px-4 py-2.5">
              <p className="text-sm font-semibold">{labels.notifications}</p>
            </header>

            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">{labels.empty}</p>
            ) : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      prefetch={false}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition hover:bg-subtle"
                    >
                      <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', SEVERITY[item.severity])}>
                        <Icon name={KIND_ICON[item.kind]} className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold tracking-wide text-faint uppercase">
                          {labels.kinds[item.kind]}
                        </span>
                        <span className="block truncate text-sm font-semibold">{item.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {item.detail}
                          {item.at && item.kind === 'UPCOMING'
                            ? ` · ${new Date(item.at).toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
                                timeZone,
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}`
                            : ''}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
