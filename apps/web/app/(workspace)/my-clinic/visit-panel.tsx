'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import type { AppointmentDetail } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Card, CardHeader, Code, StatusPill } from '@/components/ui';
import { advanceAppointmentAction } from '../../actions';
import { completeVisitAction, saveClinicalAction } from './actions';

interface StockLine {
  id: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface VisitLabels {
  startVisit: string;
  completeVisit: string;
  clinicalNotes: string;
  diagnosis: string;
  medications: string;
  itemsUsed: string;
  addUsedItem: string;
  saveNotes: string;
  patient: string;
  details: string;
  quantity: string;
  inStock: string;
  confirmCompletion: string;
  whatWasUsed: string;
  nothingUsed: string;
  reviewBeforeClosing: string;
  notesSaved: string;
  cancel: string;
}

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

/**
 * Where a clinician works. Saving findings and closing the visit are separate
 * actions: notes get written throughout, and closing is a deliberate step that
 * asks what came off the shelf before it commits.
 */
export function VisitPanel({
  appointment,
  stock,
  locale,
  timeZone,
  canRecord,
  labels,
}: {
  appointment: AppointmentDetail;
  stock: StockLine[];
  locale: Locale;
  timeZone: string;
  canRecord: boolean;
  labels: VisitLabels;
}) {
  // Held here rather than in the form so the completion dialog can submit the
  // same text the clinician has been typing.
  const [notes, setNotes] = useState(appointment.notes ?? '');
  const [medication, setMedication] = useState(appointment.medication ?? '');
  const [diagnosis, setDiagnosis] = useState(appointment.diagnosis ?? '');
  const [closing, setClosing] = useState(false);

  const [saveState, saveAction, saving] = useActionState(saveClinicalAction, null);

  useEffect(() => {
    setNotes(appointment.notes ?? '');
    setMedication(appointment.medication ?? '');
    setDiagnosis(appointment.diagnosis ?? '');
  }, [appointment.id, appointment.notes, appointment.medication, appointment.diagnosis]);

  const cancelled = appointment.status === 'CANCELLED';
  const finished = appointment.status === 'DONE' || cancelled;
  const notStarted = appointment.status === 'SCHEDULED' || appointment.status === 'WAITING';

  const when = new Date(appointment.scheduledAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return (
    <Card className="self-start">
      <CardHeader
        icon="stethoscope"
        title={appointment.patient.fullName}
        subtitle={`${when} · ${appointment.clinic.name}`}
        action={<StatusPill status={appointment.status} locale={locale} />}
      />

      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Code>{appointment.patient.code}</Code>
          <span className="text-sm text-muted">{appointment.patient.mobile}</span>
          <Link
            prefetch={false}
            href={`/patients?selected=${appointment.patient.id}`}
            className="ms-auto text-xs font-bold text-[color:var(--color-brand)] hover:underline"
          >
            {labels.patient} →
          </Link>
        </div>

        {notStarted && <StartButton id={appointment.id} label={labels.startVisit} />}

        {/* Notes save on their own, at any point in the visit. */}
        <form action={saveAction} className="space-y-4">
          <input type="hidden" name="appointmentId" value={appointment.id} />

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.diagnosis}</span>
            <input
              name="diagnosis"
              value={diagnosis}
              maxLength={1000}
              onChange={(event) => setDiagnosis(event.target.value)}
              disabled={cancelled}
              className={field}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.clinicalNotes}</span>
            <textarea
              name="notes"
              rows={5}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={cancelled}
              className={`${field} resize-y`}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.medications}</span>
            <textarea
              name="medication"
              rows={3}
              value={medication}
              onChange={(event) => setMedication(event.target.value)}
              disabled={cancelled}
              className={`${field} resize-y`}
            />
          </label>

          {saveState?.error && (
            <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              {saveState.error}
            </p>
          )}
          {saveState?.ok && (
            <p className="rounded-lg bg-[color:var(--color-brand-soft)] px-3 py-2 text-sm font-medium text-[color:var(--color-brand)]">
              {labels.notesSaved}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || cancelled}
            className="w-full rounded-lg border border-line px-4 py-2.5 text-sm font-bold transition hover:bg-subtle disabled:opacity-50"
          >
            {saving ? '…' : labels.saveNotes}
          </button>
        </form>

        {appointment.inventoryUsages && appointment.inventoryUsages.length > 0 && (
          <div className="rounded-lg bg-subtle p-3">
            <p className="mb-1.5 text-[11px] font-bold tracking-wide text-faint uppercase">
              {labels.itemsUsed}
            </p>
            <ul className="space-y-1">
              {appointment.inventoryUsages.map((usage) => (
                <li key={usage.id} className="flex justify-between text-sm">
                  <span>{usage.item.name}</span>
                  <span className="font-semibold tabular-nums">
                    {Number(usage.quantity)} {usage.item.unit}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!finished && (
          <button
            type="button"
            onClick={() => setClosing(true)}
            className="w-full rounded-lg bg-[color:var(--color-brand)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[color:var(--color-brand-dark)]"
          >
            {labels.completeVisit}
          </button>
        )}
      </div>

      {closing && (
        <CompleteDialog
          appointment={appointment}
          stock={stock}
          notes={notes}
          medication={medication}
          diagnosis={diagnosis}
          canRecord={canRecord}
          labels={labels}
          onClose={() => setClosing(false)}
        />
      )}
    </Card>
  );
}

/**
 * Closing a visit asks what was used before it commits, rather than expecting
 * the clinician to remember afterwards.
 */
function CompleteDialog({
  appointment,
  stock,
  notes,
  medication,
  diagnosis,
  canRecord,
  labels,
  onClose,
}: {
  appointment: AppointmentDetail;
  stock: StockLine[];
  notes: string;
  medication: string;
  diagnosis: string;
  canRecord: boolean;
  labels: VisitLabels;
  onClose: () => void;
}) {
  const [used, setUsed] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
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
            <h2 className="font-semibold">{labels.confirmCompletion}</h2>
            <p className="text-xs text-muted">{appointment.patient.fullName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Close">
            ✕
          </button>
        </header>

        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="appointmentId" value={appointment.id} />
          <input type="hidden" name="notes" value={notes} />
          <input type="hidden" name="medication" value={medication} />
          <input type="hidden" name="diagnosis" value={diagnosis} />
          <input type="hidden" name="items" value={JSON.stringify(lines)} />

          {canRecord ? (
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

              <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {matches.length === 0 && (
                  <li className="px-4 py-6 text-center text-sm text-muted">—</li>
                )}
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
          ) : (
            <p className="text-sm text-muted">{labels.reviewBeforeClosing}</p>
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

function StartButton({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await advanceAppointmentAction(id, 'IN_CLINIC');
        setBusy(false);
      }}
      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[color:var(--color-info)] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
    >
      <Icon name="play" className="h-4 w-4" />
      {busy ? '…' : label}
    </button>
  );
}
