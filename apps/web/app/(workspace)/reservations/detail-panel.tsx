'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { Locale } from '@/lib/i18n';
import type { AppointmentDetail } from '@/lib/types';
import { Card, CardHeader, Code, EmptyState, StatusPill } from '@/components/ui';
import { advanceAppointmentAction, cancelAppointmentAction } from '../../actions';

interface Labels {
  details: string;
  selectRow: string;
  doctor: string;
  clinic: string;
  branch: string;
  visitType: string;
  date: string;
  chiefComplaint: string;
  payment: string;
  insurance: string;
  cancelAppointment: string;
  markNoShow: string;
  markNoShowConfirm: string;
  patient: string;
  referredBy: string;
}

export function DetailPanel({
  appointment,
  locale,
  timeZone,
  currency,
  labels,
}: {
  appointment: AppointmentDetail | null;
  locale: Locale;
  timeZone: string;
  currency: string;
  labels: Labels;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmingNoShow, setConfirmingNoShow] = useState(false);

  if (!appointment) {
    return (
      <Card>
        <CardHeader icon="calendar" title={labels.details} />
        <EmptyState message={labels.selectRow} />
      </Card>
    );
  }

  const when = new Date(appointment.scheduledAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const rows = [
    { label: labels.doctor, value: appointment.doctor.fullName },
    ...(appointment.referredBy
      ? [{ label: labels.referredBy, value: appointment.referredBy.fullName }]
      : []),
    { label: labels.clinic, value: `${appointment.clinic.name} · ${appointment.branch.name}` },
    { label: labels.visitType, value: appointment.visitType?.name ?? '—' },
    { label: labels.date, value: when },
  ];

  const cancellable = !['CANCELLED', 'DONE'].includes(appointment.status);
  // A patient who never arrived did not cancel, and a clinic that cannot tell
  // the two apart cannot see its own no-show rate. Only worth offering while
  // they are still expected: once they are in the room they clearly turned up.
  const noShowable = ['SCHEDULED', 'WAITING'].includes(appointment.status);

  return (
    <Card className="self-start">
      <CardHeader
        icon="calendar"
        title={appointment.patient.fullName}
        subtitle={appointment.patient.mobile}
        action={<StatusPill status={appointment.status} locale={locale} />}
      />

      <div className="space-y-4 p-5">
        <Link prefetch={false}
          href={`/patients?selected=${appointment.patient.id}`}
          className="inline-flex items-center gap-2 text-xs font-bold text-[color:var(--color-brand)] hover:underline"
        >
          <Code>{appointment.patient.code}</Code>
          {labels.patient} →
        </Link>

        <dl className="divide-y divide-line rounded-lg bg-subtle px-3">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-xs font-medium text-muted">{row.label}</dt>
              <dd className="text-end text-sm font-semibold">{row.value}</dd>
            </div>
          ))}
        </dl>

        {(appointment.notes || appointment.medication || appointment.vaccination) && (
          <div>
            <p className="mb-1.5 text-[11px] font-bold tracking-wide text-faint uppercase">
              {labels.chiefComplaint}
            </p>
            <div className="space-y-1 rounded-lg border border-line p-3 text-sm">
              {appointment.notes && <p>{appointment.notes}</p>}
              {appointment.medication && (
                <p className="text-muted">Medication: {appointment.medication}</p>
              )}
              {appointment.vaccination && (
                <p className="text-muted">Vaccination: {appointment.vaccination}</p>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 rounded-lg border border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)] px-4 py-3">
          <div>
            <p className="text-lg font-bold text-[color:var(--color-brand-dark)]">
              {appointment.fee ? Number(appointment.fee).toLocaleString() : '—'}
              <span className="ms-1 text-xs font-semibold">{currency}</span>
            </p>
            <p className="text-[11px] font-medium text-[color:var(--color-brand)]">
              {appointment.insuranceProvider ?? labels.payment}
            </p>
          </div>
          <span className="rounded-md bg-white px-2 py-1 text-[11px] font-bold text-[color:var(--color-brand)]">
            {appointment.status === 'DONE' ? '✓' : '•'} {appointment.visitType?.name ?? ''}
          </span>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            {error}
          </p>
        )}

        {cancellable &&
          (confirming ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{labels.cancelAppointment}?</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const result = await cancelAppointmentAction(appointment.id);
                      if (result.error) setError(result.error);
                      setConfirming(false);
                    })
                  }
                  className="flex-1 rounded-lg bg-[color:var(--color-danger)] px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  {pending ? '…' : labels.cancelAppointment}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="rounded-lg border border-line px-3 py-2 text-sm font-semibold"
                >
                  ✕
                </button>
              </div>
            </div>
          ) : (
            /* Cancelling is destructive, so it asks first. */
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="w-full rounded-lg border border-red-200 bg-[color:var(--color-danger-soft)] px-3 py-2.5 text-sm font-bold text-[color:var(--color-danger)] transition hover:bg-red-100"
            >
              {labels.cancelAppointment}
            </button>
          ))}

        {noShowable && !confirming &&
          (confirmingNoShow ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{labels.markNoShowConfirm}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const result = await advanceAppointmentAction(appointment.id, 'NO_SHOW');
                      if (result?.error) setError(result.error);
                      setConfirmingNoShow(false);
                    })
                  }
                  className="flex-1 rounded-lg bg-slate-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  {pending ? '…' : labels.markNoShow}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingNoShow(false)}
                  className="rounded-lg border border-line px-3 py-2 text-sm font-semibold"
                >
                  ✕
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingNoShow(true)}
              className="w-full rounded-lg border border-line px-3 py-2.5 text-sm font-bold text-muted transition hover:bg-subtle"
            >
              {labels.markNoShow}
            </button>
          ))}
      </div>
    </Card>
  );
}
