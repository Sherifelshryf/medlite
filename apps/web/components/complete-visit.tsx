'use client';

import { useActionState, useEffect, useState } from 'react';
import { completeVisitAction } from '@/app/(workspace)/my-clinic/actions';

export interface StockLine {
  id: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface CompleteLabels {
  completeVisit: string;
  clinicalNotes: string;
  medications: string;
  whatWasUsed: string;
  addUsedItem: string;
  reviewBeforeClosing: string;
  nothingUsed: string;
  inStock: string;
  cancel: string;
}

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

/**
 * Closing a visit always asks the same three things — findings, prescription,
 * and what came off the shelf — wherever it is done from. A clinician who
 * completes from the day's queue should not be asked less than one working
 * from their own list.
 */
export function CompleteVisitDialog({
  appointmentId,
  patientName,
  notes: initialNotes = '',
  medication: initialMedication = '',
  stock,
  canRecordStock,
  labels,
  onClose,
}: {
  appointmentId: string;
  patientName: string;
  notes?: string;
  medication?: string;
  stock: StockLine[];
  canRecordStock: boolean;
  labels: CompleteLabels;
  onClose: () => void;
}) {
  const [used, setUsed] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [notes, setNotes] = useState(initialNotes);
  const [medication, setMedication] = useState(initialMedication);
  const [state, action, pending] = useActionState(completeVisitAction, null);

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  const lines = Object.entries(used)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));

  const matches = query.trim().length
    ? stock.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    : stock;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 className="font-semibold">{labels.completeVisit}</h2>
            <p className="text-xs text-muted">{patientName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Close">
            ✕
          </button>
        </header>

        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="appointmentId" value={appointmentId} />
          <input type="hidden" name="items" value={JSON.stringify(lines)} />

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.clinicalNotes}</span>
            <textarea
              name="notes"
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className={`${field} resize-y`}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.medications}</span>
            <textarea
              name="medication"
              rows={2}
              value={medication}
              onChange={(event) => setMedication(event.target.value)}
              className={`${field} resize-y`}
            />
          </label>

          {canRecordStock && (
            <>
              <div>
                <p className="text-sm font-semibold">{labels.whatWasUsed}</p>
                <p className="mt-0.5 text-xs text-muted">{labels.reviewBeforeClosing}</p>
              </div>

              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={labels.addUsedItem}
                className={field}
              />

              <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {matches.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">—</li>}
                {matches.map((item) => {
                  const quantity = used[item.id] ?? 0;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-center gap-3 px-4 py-2.5 ${
                        quantity > 0 ? 'bg-[color:var(--color-brand-soft)]' : ''
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{item.name}</span>
                        <span className="text-xs text-muted">
                          {item.quantity} {item.unit} {labels.inStock}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={quantity === 0}
                          onClick={() =>
                            setUsed((current) => ({ ...current, [item.id]: Math.max(0, quantity - 1) }))
                          }
                          className="grid h-7 w-7 place-items-center rounded border border-line text-lg leading-none disabled:opacity-40"
                          aria-label={`Fewer ${item.name}`}
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-bold tabular-nums">{quantity}</span>
                        <button
                          type="button"
                          disabled={quantity >= item.quantity}
                          onClick={() => setUsed((current) => ({ ...current, [item.id]: quantity + 1 }))}
                          className="grid h-7 w-7 place-items-center rounded border border-line text-lg leading-none disabled:opacity-40"
                          aria-label={`More ${item.name}`}
                        >
                          +
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {state?.error && (
            <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              {state.error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
              {labels.cancel}
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              {pending ? '…' : lines.length === 0 ? labels.nothingUsed : labels.completeVisit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
