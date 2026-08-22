'use client';

import { useState, useTransition } from 'react';
import { Icon } from '@/components/icons';

export interface PaymentLabels {
  howWasItPaid: string;
  cash: string;
  card: string;
  cardGoesToBank: string;
  cancel: string;
}

/**
 * Asks how the money was taken. Card settles to the bank, so recording it as
 * cash would leave the register short by that amount at close — which is
 * exactly the mistake the day's cash sheet exists to catch.
 */
export function PaymentDialog({
  onChoose,
  onClose,
  labels,
}: {
  onChoose: (method: 'CASH' | 'CARD') => Promise<{ error?: string } | void>;
  onClose: () => void;
  labels: PaymentLabels;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const choose = (method: 'CASH' | 'CARD') =>
    start(async () => {
      const result = await onChoose(method);
      if (result && 'error' in result && result.error) setError(result.error);
      else onClose();
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-xl bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-semibold">{labels.howWasItPaid}</h2>
          <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Close">
            ✕
          </button>
        </header>

        <div className="space-y-3 p-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => choose('CASH')}
              className="grid place-items-center gap-1.5 rounded-lg border border-line py-4 text-sm font-bold transition hover:border-[color:var(--color-brand)] hover:bg-[color:var(--color-brand-soft)] disabled:opacity-50"
            >
              <Icon name="wallet" className="h-5 w-5" />
              {labels.cash}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => choose('CARD')}
              className="grid place-items-center gap-1.5 rounded-lg border border-line py-4 text-sm font-bold transition hover:border-[color:var(--color-info)] hover:bg-[color:var(--color-info-soft)] disabled:opacity-50"
            >
              <Icon name="package" className="h-5 w-5" />
              {labels.card}
            </button>
          </div>

          <p className="text-xs text-muted">{labels.cardGoesToBank}</p>

          {error && (
            <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
