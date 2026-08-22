'use client';

import { useState, useTransition } from 'react';
import clsx from 'clsx';
import { Icon, type IconName } from '@/components/icons';
import { CompleteVisitDialog, type CompleteLabels, type StockLine } from '@/components/complete-visit';
import { advanceAppointmentAction, setAppointmentPaidAction } from '../actions';
import type { AppointmentStatus } from '@/lib/types';

/**
 * One button showing the next step for this appointment, mirroring the API's
 * transition rules. Completing is a clinician's action, so the button only
 * appears for someone who may take it.
 */
const NEXT_STEP: Partial<
  Record<
    AppointmentStatus,
    { to: AppointmentStatus; labelKey: 'checkIn' | 'startVisit' | 'complete'; icon: IconName; tone: string; clinical?: boolean }
  >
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
    clinical: true,
  },
};

export function QueueAction({
  id,
  status,
  patientName,
  labels,
  canComplete = true,
  stock = [],
  canRecordStock = false,
  completeLabels,
  className,
}: {
  id: string;
  status: AppointmentStatus;
  patientName: string;
  labels: { checkIn: string; startVisit: string; complete: string };
  canComplete?: boolean;
  stock?: StockLine[];
  canRecordStock?: boolean;
  completeLabels?: CompleteLabels;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [closing, setClosing] = useState(false);
  const step = NEXT_STEP[status];
  if (!step) return null;
  // Reception moves the queue along but cannot close a visit.
  if (step.clinical && !canComplete) return null;

  const button = (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        step.clinical && completeLabels
          ? setClosing(true)
          : start(() => void advanceAppointmentAction(id, step.to))
      }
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

  if (!step.clinical || !completeLabels) return button;

  return (
    <>
      {button}
      {closing && (
        <CompleteVisitDialog
          appointmentId={id}
          patientName={patientName}
          stock={stock}
          canRecordStock={canRecordStock}
          labels={completeLabels}
          onClose={() => setClosing(false)}
        />
      )}
    </>
  );
}

/** Payment is a front-desk concern, kept separate from clinical progress. */
export function PaidToggle({
  id,
  paid,
  labels,
}: {
  id: string;
  paid: boolean;
  labels: { paid: string; unpaid: string };
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <button
      type="button"
      disabled={pending}
      title={error ?? undefined}
      onClick={() =>
        start(async () => {
          const result = await setAppointmentPaidAction(id, !paid);
          setError(result.error ?? null);
        })
      }
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold whitespace-nowrap transition disabled:opacity-50',
        paid
          ? 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]'
          : 'border border-line text-muted hover:bg-subtle',
      )}
    >
      <span
        className={clsx(
          'grid h-3.5 w-3.5 place-items-center rounded-sm border',
          paid ? 'border-current bg-current text-white' : 'border-current',
        )}
      >
        {paid && <Icon name="check" className="h-2.5 w-2.5 text-white" />}
      </span>
      {paid ? labels.paid : labels.unpaid}
    </button>
  );
}
