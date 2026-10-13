'use client';

import { useActionState, useEffect, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import type { AppointmentStatus } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui';
import { saveVitalsAction } from './actions';

export interface Vitals {
  heightCm: string | null;
  weightKg: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
}

export interface PastVisit extends Vitals {
  id: string;
  scheduledAt: string;
  status: AppointmentStatus;
  diagnosis: string | null;
  medication: string | null;
  notes: string | null;
  doctor: { fullName: string };
  visitType: { name: string } | null;
}

export interface PatientRecordLabels {
  medicalHistory: string;
  allergies: string;
  chronicConditions: string;
  bloodType: string;
  noneRecorded: string;
  vitals: string;
  optional: string;
  heightCm: string;
  weightKg: string;
  bloodPressure: string;
  bmi: string;
  saveVitals: string;
  vitalsSaved: string;
  lastRecorded: string;
  previousVisits: string;
  noPreviousVisits: string;
  showAllVisits: string;
  showFewerVisits: string;
  diagnosis: string;
  medications: string;
}

/** Enough to see a pattern without pushing today's work off the screen. */
const RECENT_VISITS = 5;

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

const bp = (v: Vitals) => (v.bpSystolic && v.bpDiastolic ? `${v.bpSystolic}/${v.bpDiastolic}` : '');
const num = (value: string | null) => (value === null ? '' : String(Number(value)));

function bmiOf(height: string, weight: string): string | null {
  const h = Number(height) / 100;
  const w = Number(weight);
  if (!h || !w) return null;
  return (w / (h * h)).toFixed(1);
}

/**
 * What a doctor needs before speaking to the patient: what to avoid, what is
 * long-standing, what was found last time. Vitals for today sit here too, all
 * optional, so taking a weight is one box and one click.
 */
export function PatientRecord({
  appointment,
  patient,
  visits,
  locale,
  timeZone,
  labels,
}: {
  appointment: Vitals & { id: string; status: AppointmentStatus };
  patient: { allergies: string | null; chronicConditions: string | null; bloodType: string | null };
  visits: PastVisit[];
  locale: Locale;
  timeZone: string;
  labels: PatientRecordLabels;
}) {
  const [height, setHeight] = useState(num(appointment.heightCm));
  const [weight, setWeight] = useState(num(appointment.weightKg));
  const [pressure, setPressure] = useState(bp(appointment));
  const [state, action, saving] = useActionState(saveVitalsAction, null);
  const [allVisits, setAllVisits] = useState(false);
  const shownVisits = allVisits ? visits : visits.slice(0, RECENT_VISITS);

  useEffect(() => {
    setHeight(num(appointment.heightCm));
    setWeight(num(appointment.weightKg));
    setPressure(bp(appointment));
    // Each appointment brings its own readings.
  }, [appointment.id, appointment.heightCm, appointment.weightKg, appointment.bpSystolic, appointment.bpDiastolic]);

  // The latest earlier reading of each, shown as a hint rather than copied in:
  // a height carries over, a blood pressure does not.
  const last = {
    height: visits.find((v) => v.heightCm)?.heightCm ?? null,
    weight: visits.find((v) => v.weightKg)?.weightKg ?? null,
    pressure: visits.find((v) => v.bpSystolic) ?? null,
  };

  const cancelled = appointment.status === 'CANCELLED';
  const bmi = bmiOf(height, weight);
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return (
    <Card className="self-start">
      <CardHeader icon="pulse" title={labels.medicalHistory} />

      <div className="space-y-5 p-5">
        <div className="grid gap-2 sm:grid-cols-3">
          <Fact label={labels.allergies} value={patient.allergies} empty={labels.noneRecorded} tone="danger" />
          <Fact
            label={labels.chronicConditions}
            value={patient.chronicConditions}
            empty={labels.noneRecorded}
            tone="warn"
          />
          <Fact label={labels.bloodType} value={patient.bloodType} empty="—" tone="plain" />
        </div>

        <form action={action} className="space-y-2.5">
          <input type="hidden" name="appointmentId" value={appointment.id} />
          <p className="flex items-baseline gap-2 text-sm font-semibold">
            {labels.vitals}
            <span className="text-xs font-normal text-muted">{labels.optional}</span>
            {bmi && (
              <span className="ms-auto text-xs font-normal text-muted">
                {labels.bmi} <strong className="text-ink tabular-nums">{bmi}</strong>
              </span>
            )}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Reading
              name="heightCm"
              label={labels.heightCm}
              value={height}
              onChange={setHeight}
              hint={last.height ? `${labels.lastRecorded}: ${num(last.height)}` : ''}
              disabled={cancelled}
              inputMode="decimal"
            />
            <Reading
              name="weightKg"
              label={labels.weightKg}
              value={weight}
              onChange={setWeight}
              hint={last.weight ? `${labels.lastRecorded}: ${num(last.weight)}` : ''}
              disabled={cancelled}
              inputMode="decimal"
            />
            <Reading
              name="bloodPressure"
              label={labels.bloodPressure}
              value={pressure}
              onChange={setPressure}
              hint={last.pressure ? `${labels.lastRecorded}: ${bp(last.pressure)}` : '120/80'}
              disabled={cancelled}
              inputMode="numeric"
            />
          </div>

          {state?.error && (
            <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              {state.error}
            </p>
          )}
          {state?.ok && (
            <p className="rounded-lg bg-[color:var(--color-brand-soft)] px-3 py-2 text-sm font-medium text-[color:var(--color-brand)]">
              {labels.vitalsSaved}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || cancelled}
            className="w-full rounded-lg border border-line px-4 py-2 text-sm font-bold transition hover:bg-subtle disabled:opacity-50"
          >
            {saving ? '…' : labels.saveVitals}
          </button>
        </form>

        <div>
          <p className="mb-2 text-sm font-semibold">{labels.previousVisits}</p>
          {visits.length === 0 ? (
            <p className="rounded-lg bg-subtle px-3 py-4 text-center text-sm text-muted">{labels.noPreviousVisits}</p>
          ) : (
            <ol className="space-y-2">
              {shownVisits.map((visit) => {
                const readings = [
                  visit.heightCm && `${num(visit.heightCm)} cm`,
                  visit.weightKg && `${num(visit.weightKg)} kg`,
                  bp(visit) && `${bp(visit)} mmHg`,
                ].filter(Boolean);
                return (
                  <li key={visit.id} className="rounded-lg border border-line p-3">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
                      <span className="font-bold text-ink tabular-nums">{date(visit.scheduledAt)}</span>
                      <span>{visit.doctor.fullName}</span>
                      {visit.visitType && <span>· {visit.visitType.name}</span>}
                    </p>
                    <p className="mt-1.5 text-sm">
                      <span className="text-muted">{labels.diagnosis}: </span>
                      <span className="font-semibold">{visit.diagnosis || '—'}</span>
                    </p>
                    {visit.medication && (
                      <p className="mt-0.5 text-sm">
                        <span className="text-muted">{labels.medications}: </span>
                        {visit.medication}
                      </p>
                    )}
                    {visit.notes && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{visit.notes}</p>}
                    {readings.length > 0 && (
                      <p className="mt-1 text-xs text-muted tabular-nums">{readings.join(' · ')}</p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {visits.length > RECENT_VISITS && (
            <button
              type="button"
              onClick={() => setAllVisits((current) => !current)}
              className="mt-2 text-xs font-bold text-[color:var(--color-brand)] hover:underline"
            >
              {allVisits ? labels.showFewerVisits : labels.showAllVisits.replace('{n}', String(visits.length))}
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}

function Reading({
  name,
  label,
  value,
  onChange,
  hint,
  disabled,
  inputMode,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint: string;
  disabled: boolean;
  inputMode: 'decimal' | 'numeric';
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-xs text-muted">{label}</span>
      <input
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={hint}
        inputMode={inputMode}
        autoComplete="off"
        disabled={disabled}
        className={`${field} tabular-nums`}
      />
    </label>
  );
}

function Fact({
  label,
  value,
  empty,
  tone,
}: {
  label: string;
  value: string | null;
  empty: string;
  tone: 'danger' | 'warn' | 'plain';
}) {
  // Only a recorded value earns the colour; "none recorded" stays quiet.
  const styles = value
    ? {
        danger: 'border-red-200 bg-[color:var(--color-danger-soft)]',
        warn: 'border-amber-200 bg-[color:var(--color-warn-soft)]',
        plain: 'border-line bg-subtle',
      }[tone]
    : 'border-line bg-subtle';

  return (
    <div className={`min-w-0 rounded-lg border p-2.5 ${styles}`}>
      <p className="text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
      <p className={`mt-0.5 text-sm ${value ? 'font-bold' : 'text-muted'}`}>{value ?? empty}</p>
    </div>
  );
}
