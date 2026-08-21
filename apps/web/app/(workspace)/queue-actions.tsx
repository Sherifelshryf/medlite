'use client';

import { useTransition } from 'react';
import clsx from 'clsx';
import { Icon, type IconName } from '@/components/icons';
import { advanceAppointmentAction } from '../actions';
import type { AppointmentStatus } from '@/lib/types';

/**
 * One button that always shows the next step for this appointment, mirroring
 * the API's transition rules. Reception never has to pick from a status menu.
 */
const NEXT_STEP: Partial<
  Record<AppointmentStatus, { to: AppointmentStatus; labelKey: 'checkIn' | 'startVisit' | 'complete'; icon: IconName; tone: string }>
> = {
  SCHEDULED: {
    to: 'WAITING',
    labelKey: 'checkIn',
    icon: 'check',
    tone: 'border border-[color:var(--color-warn)]/30 bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)] hover:bg-amber-100',
  },
  WAITING: {
    to: 'IN_CLINIC',
    labelKey: 'startVisit',
    icon: 'play',
    tone: 'bg-[color:var(--color-info)] text-white hover:brightness-110',
  },
  IN_CLINIC: {
    to: 'DONE',
    labelKey: 'complete',
    icon: 'check',
    tone: 'bg-[color:var(--color-brand)] text-white hover:bg-[color:var(--color-brand-dark)]',
  },
};

export function QueueAction({
  id,
  status,
  labels,
  className,
}: {
  id: string;
  status: AppointmentStatus;
  labels: { checkIn: string; startVisit: string; complete: string };
  className?: string;
}) {
  const [pending, start] = useTransition();
  const step = NEXT_STEP[status];
  if (!step) return null;

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => void advanceAppointmentAction(id, step.to))}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition disabled:opacity-50',
        step.tone,
        className,
      )}
    >
      <Icon name={step.icon} className="h-3.5 w-3.5" />
      {pending ? '…' : labels[step.labelKey]}
    </button>
  );
}
