import clsx from 'clsx';
import type { ReactNode } from 'react';
import { STATUS_LABEL } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';

/** A status badge always means the same thing, in both languages. */
const STATUS_STYLE: Record<string, string> = {
  SCHEDULED: 'bg-blue-50 text-[color:var(--color-status-scheduled)]',
  WAITING: 'bg-amber-50 text-[color:var(--color-status-waiting)]',
  IN_CLINIC: 'bg-purple-50 text-[color:var(--color-status-clinic)]',
  DONE: 'bg-emerald-50 text-[color:var(--color-status-done)]',
  CANCELLED: 'bg-red-50 text-[color:var(--color-status-cancelled)]',
  NO_SHOW: 'bg-neutral-100 text-muted',
};

export function StatusBadge({ status, locale }: { status: string; locale: Locale }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
        STATUS_STYLE[status] ?? 'bg-neutral-100 text-muted',
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS_LABEL[status]?.[locale] ?? status}
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx('rounded-2xl border border-line bg-surface', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            {title && <h2 className="font-semibold tracking-tight">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="px-5 py-12 text-center text-sm text-muted">{message}</p>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-dark">
      {initials}
    </span>
  );
}
