'use client';

import { useActionState, useState } from 'react';
import clsx from 'clsx';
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

interface Labels {
  startVisit: string;
  completeVisit: string;
  clinicalNotes: string;
  medications: string;
  itemsUsed: string;
  addUsedItem: string;
  saveNotes: string;
  patient: string;
  details: string;
  quantity: string;
  inStock: string;
}

/**
 * Where a clinician actually works: read the patient, write findings, and say
 * what was used. Completing the visit asks for consumables in the same step,
 * because anything asked for afterwards does not get recorded.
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
  labels: Labels;
}) {
  const [used, setUsed] = useState<Record<string, number>>({});
  const [picker, setPicker] = useState('');
  const [saveState, saveAction, saving] = useActionState(saveClinicalAction, null);
  const [doneState, doneAction, completing] = useActionState(completeVisitAction, null);

  const finished = appointment.status === 'DONE' || appointment.status === 'CANCELLED';
  const notStarted = appointment.status === 'SCHEDULED' || appointment.status === 'WAITING';

  const lines = Object.entries(used)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));

  const when = new Date(appointment.scheduledAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const field =
    'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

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
          <a
            href={`/patients?selected=${appointment.patient.id}`}
            className="ms-auto text-xs font-bold text-[color:var(--color-brand)] hover:underline"
          >
            {labels.patient} →
          </a>
        </div>

        {/* One button for the next step, matching the API's transition rules. */}
        {notStarted && (
          <StartButton id={appointment.id} label={labels.startVisit} />
        )}

        <form action={finished ? saveAction : doneAction} className="space-y-4">
          <input type="hidden" name="appointmentId" value={appointment.id} />
          <input type="hidden" name="items" value={JSON.stringify(lines)} />

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.clinicalNotes}</span>
            <textarea
              name="notes"
              rows={4}
              defaultValue={appointment.notes ?? ''}
              disabled={appointment.status === 'CANCELLED'}
              className={`${field} resize-y`}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.medications}</span>
            <textarea
              name="medication"
              rows={2}
              defaultValue={appointment.medication ?? ''}
              disabled={appointment.status === 'CANCELLED'}
              className={`${field} resize-y`}
            />
          </label>

          {canRecord && !finished && (
            <div>
              <p className="mb-1.5 text-sm font-semibold">{labels.itemsUsed}</p>

              <select
                value={picker}
                onChange={(event) => {
                  const id = event.target.value;
                  if (id) setUsed((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }));
                  setPicker('');
                }}
                className={field}
              >
                <option value="">{labels.addUsedItem}</option>
                {stock.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {item.quantity} {item.unit} {labels.inStock}
                  </option>
                ))}
              </select>

              {lines.length > 0 && (
                <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
                  {lines.map((line) => {
                    const item = stock.find((s) => s.id === line.itemId);
                    if (!item) return null;
                    return (
                      <li key={line.itemId} className="flex items-center gap-3 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setUsed((current) => ({
                                ...current,
                                [line.itemId]: Math.max(0, line.quantity - 1),
                              }))
                            }
                            className="grid h-7 w-7 place-items-center rounded border border-line text-lg leading-none"
                            aria-label={`Fewer ${item.name}`}
                          >
                            −
                          </button>
                          <span className="w-6 text-center text-sm font-bold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={line.quantity >= item.quantity}
                            onClick={() =>
                              setUsed((current) => ({ ...current, [line.itemId]: line.quantity + 1 }))
                            }
                            className="grid h-7 w-7 place-items-center rounded border border-line text-lg leading-none disabled:opacity-40"
                            aria-label={`More ${item.name}`}
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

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

          {(saveState?.error || doneState?.error) && (
            <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              {saveState?.error ?? doneState?.error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || completing || appointment.status === 'CANCELLED'}
            className={clsx(
              'w-full rounded-lg px-4 py-2.5 text-sm font-bold transition disabled:opacity-50',
              finished
                ? 'border border-line hover:bg-subtle'
                : 'bg-[color:var(--color-brand)] text-white hover:bg-[color:var(--color-brand-dark)]',
            )}
          >
            {saving || completing ? '…' : finished ? labels.saveNotes : labels.completeVisit}
          </button>
        </form>
      </div>
    </Card>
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
