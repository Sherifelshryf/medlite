import clsx from 'clsx';
import type { ReactNode } from 'react';
import { DELIVERY_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';
import { Icon, type IconName } from './icons';

/* Status colour is fixed across the whole product: a pill, a dot, and a queue
   row all say the same thing about the same appointment. */
const STATUS_STYLE: Record<string, string> = {
  SCHEDULED: 'bg-slate-100 text-slate-600',
  WAITING: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  IN_CLINIC: 'bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]',
  DONE: 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]',
  CANCELLED: 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]',
  NO_SHOW: 'bg-slate-100 text-slate-500',
};

export function StatusPill({
  status,
  locale,
  dot = true,
}: {
  status: string;
  locale: Locale;
  dot?: boolean;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap',
        STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-600',
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {STATUS_LABEL[status]?.[locale] ?? status}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx('card', className)}>{children}</section>;
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <span className="text-brand">
            <Icon name={icon} className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

/** Big page title block, presented as a card the way the rest of the UI is. */
export function PageHeaderCard({
  title,
  subtitle,
  chip,
  action,
}: {
  title: string;
  subtitle?: string;
  chip?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 px-6 py-5">
      <div className="min-w-0">
        {chip && <div className="mb-1.5">{chip}</div>}
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  unit,
  note,
  noteTone = 'muted',
  icon,
  iconTone = 'brand',
  progress,
}: {
  label: string;
  value: string | number;
  unit?: string;
  note?: string;
  noteTone?: 'muted' | 'brand' | 'info' | 'warn';
  icon: IconName;
  iconTone?: 'brand' | 'info' | 'violet' | 'warn';
  progress?: number;
}) {
  const iconStyles = {
    brand: 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]',
    info: 'bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]',
    violet: 'bg-[color:var(--color-violet-soft)] text-[color:var(--color-violet)]',
    warn: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  }[iconTone];

  const noteStyles = {
    muted: 'text-muted',
    brand: 'text-[color:var(--color-brand)]',
    info: 'text-[color:var(--color-info)]',
    warn: 'text-[color:var(--color-warn)]',
  }[noteTone];

  return (
    <article className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', iconStyles)}>
          <Icon name={icon} className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="text-2xl font-bold tracking-tight">
          {value}
          {unit && <span className="ms-1 text-sm font-medium text-muted">{unit}</span>}
        </p>
        {note && <p className={clsx('text-xs font-semibold', noteStyles)}>{note}</p>}
      </div>

      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas">
          <div
            className="h-full rounded-full bg-[color:var(--color-brand)]"
            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
          />
        </div>
      )}
    </article>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name
    .replace(/^Dr\.?\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <span
      className={clsx(
        'grid shrink-0 place-items-center rounded-full bg-[color:var(--color-brand-soft)] font-semibold text-[color:var(--color-brand-dark)] ring-1 ring-[color:var(--color-brand-ring)]',
        size === 'sm' ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-xs',
      )}
    >
      {initials}
    </span>
  );
}

/** Monospace reference code, e.g. a patient's file number. */
export function Code({ children }: { children: ReactNode }) {
  return (
    <span className="mono rounded bg-canvas px-1.5 py-0.5 font-medium text-muted">{children}</span>
  );
}

export function EmptyState({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="px-5 py-14 text-center">
      <p className="text-sm font-medium text-body">{message}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/* Triage is only worth shouting about when it is not routine. */
const PRIORITY_STYLE: Record<string, string> = {
  URGENT: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  EMERGENCY: 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]',
  FOLLOW_UP: 'bg-[color:var(--color-violet-soft)] text-[color:var(--color-violet)]',
};

export function PriorityBadge({ priority, locale }: { priority: string; locale: Locale }) {
  if (priority === 'ROUTINE') return null;
  return (
    <span
      className={clsx(
        'rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase whitespace-nowrap',
        PRIORITY_STYLE[priority] ?? 'bg-slate-100 text-slate-600',
      )}
    >
      {PRIORITY_LABEL[priority]?.[locale] ?? priority}
    </span>
  );
}

export function DeliveryTag({ mode, locale }: { mode: string; locale: Locale }) {
  if (mode === 'IN_PERSON') return null;
  return (
    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-muted ring-1 ring-line">
      {DELIVERY_LABEL[mode]?.[locale] ?? mode}
    </span>
  );
}
