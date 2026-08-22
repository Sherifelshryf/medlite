'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/icons';
import { PaymentDialog, type PaymentLabels } from '@/components/payment-dialog';
import { setAppointmentPaidAction, urgentNoticesAction } from '../actions';
import type { Notice } from '@/lib/types';

/** Often enough to catch the doctor before the patient leaves the building. */
const POLL_MS = 20_000;

export interface AlertLabels {
  title: string;
  hint: string;
  takePayment: string;
  later: string;
}

/**
 * A doctor who cannot close an unpaid visit has no way to fix it themselves.
 * The block is raised on the server and lands here, in front of whoever takes
 * the money, as a dialog rather than a line in the bell — the patient is
 * still in the building for only so long.
 */
export function PaymentAlerts({
  initial,
  labels,
  paymentLabels,
}: {
  initial: Notice[];
  labels: AlertLabels;
  paymentLabels: PaymentLabels;
}) {
  const router = useRouter();
  const [alerts, setAlerts] = useState(initial);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [paying, setPaying] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      void urgentNoticesAction().then(setAlerts);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  // "Later" hides this one alert; a new one still interrupts.
  const current = alerts.find((alert) => !dismissed.includes(alert.id));
  if (!current) return null;

  if (paying === current.id && current.actionId) {
    return (
      <PaymentDialog
        labels={paymentLabels}
        onClose={() => setPaying(null)}
        onChoose={async (method) => {
          const result = await setAppointmentPaidAction(current.actionId!, true, method);
          if (!result.error) {
            setAlerts((rows) => rows.filter((row) => row.id !== current.id));
            router.refresh();
          }
          return result;
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-surface shadow-xl">
        <header className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]">
            <Icon name="warning" className="h-5 w-5" />
          </span>
          <h2 className="font-bold">{labels.title}</h2>
        </header>

        <div className="space-y-3 p-5">
          <p className="text-sm text-muted">{labels.hint}</p>

          <div className="rounded-lg border border-line bg-subtle px-4 py-3">
            <p className="font-semibold">{current.title}</p>
            <p className="mt-0.5 text-sm text-muted">{current.detail}</p>
          </div>
        </div>

        <footer className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <button
            type="button"
            onClick={() => setDismissed((rows) => [...rows, current.id])}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-muted"
          >
            {labels.later}
          </button>
          <button
            type="button"
            onClick={() => setPaying(current.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-bold text-white"
          >
            <Icon name="cash" className="h-4 w-4" />
            {labels.takePayment}
          </button>
        </footer>
      </div>
    </div>
  );
}
