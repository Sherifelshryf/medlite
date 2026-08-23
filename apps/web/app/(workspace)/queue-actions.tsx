'use client';

import { useState, useTransition } from 'react';
import clsx from 'clsx';
import { Icon, type IconName } from '@/components/icons';
import { CompleteVisitDialog, type CompleteLabels, type StockLine } from '@/components/complete-visit';
import { PaymentDialog, type PaymentLabels } from '@/components/payment-dialog';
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
  confirmLabels,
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
  confirmLabels?: ConfirmLabels;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [closing, setClosing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const step = NEXT_STEP[status];
  if (!step) return null;
  // Reception moves the queue along but cannot close a visit.
  if (step.clinical && !canComplete) return null;

  const button = (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        step.clinical
          ? completeLabels
            ? setClosing(true)
            : setConfirming(true)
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

  if (!step.clinical) return button;

  return (
    <>
      {button}

      {/* A plain confirmation for anyone completing without the clinical
          step, so a misclick does not close a visit. */}
      {confirming && confirmLabels && (
        <ConfirmDialog
          labels={confirmLabels}
          error={error}
          pending={pending}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            start(async () => {
              const result = await advanceAppointmentAction(id, step.to);
              if (result?.error) setError(result.error);
              else setConfirming(false);
            })
          }
        />
      )}

      {closing && completeLabels && (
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
  method,
  coveredByPackage = false,
  sessions,
  labels,
  paymentLabels,
}: {
  id: string;
  paid: boolean;
  method?: 'CASH' | 'CARD' | null;
  coveredByPackage?: boolean;
  /** How many of the package's sessions are left, and of how many. */
  sessions?: { remaining: number; total: number };
  labels: {
    paid: string;
    unpaid: string;
    cash: string;
    card: string;
    paidByPackage: string;
    sessions: string;
  };
  paymentLabels: PaymentLabels;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  // Nothing to collect: the session was bought when the package was sold.
  // The count says which session of how many this is, so the patient can be
  // told what they have left without opening the packages screen.
  if (coveredByPackage) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-[color:var(--color-violet-soft)] px-2 py-1 text-[11px] font-bold whitespace-nowrap text-[color:var(--color-violet)]">
        <Icon name="package" className="h-3 w-3" />
        {labels.paidByPackage}
        {sessions && (
          <span className="rounded bg-[color:var(--color-violet)]/15 px-1.5 py-0.5 tabular-nums">
            {sessions.remaining}/{sessions.total} {labels.sessions}
          </span>
        )}
      </span>
    );
  }

  const toggle = (
    <button
      type="button"
      disabled={pending}
      title={error ?? undefined}
      onClick={() =>
        // Marking paid asks how; reversing it needs no question.
        paid
          ? start(async () => {
              const result = await setAppointmentPaidAction(id, false);
              setError(result.error ?? null);
            })
          : setAsking(true)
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
      {paid ? `${labels.paid}${method === 'CARD' ? ` · ${labels.card}` : method === 'CASH' ? ` · ${labels.cash}` : ''}` : labels.unpaid}
    </button>
  );

  return (
    <>
      {toggle}
      {asking && (
        <PaymentDialog
          labels={paymentLabels}
          onClose={() => setAsking(false)}
          onChoose={(chosen) => setAppointmentPaidAction(id, true, chosen)}
        />
      )}
    </>
  );
}

export interface ConfirmLabels {
  title: string;
  hint: string;
  confirm: string;
  cancel: string;
}

function ConfirmDialog({
  labels,
  error,
  pending,
  onConfirm,
  onClose,
}: {
  labels: ConfirmLabels;
  error: string | null;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-xl bg-surface p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="font-semibold">{labels.title}</h2>
        <p className="mt-1 text-sm text-muted">{labels.hint}</p>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
            {labels.cancel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
          >
            {pending ? '…' : labels.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
