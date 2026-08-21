'use client';

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import clsx from 'clsx';
import type { Locale } from '@/lib/i18n';
import type { PatientSummary, Reference, Slot } from '@/lib/types';
import {
  createAppointmentAction,
  createPatientAction,
  loadSlotsAction,
  searchPatientsAction,
} from './actions';

const field =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

interface Labels {
  patient: string;
  date: string;
  branch: string;
  clinic: string;
  doctor: string;
  visitType: string;
  fee: string;
  addPatient: string;
  search: string;
  create: string;
  priority: string;
  deliveryMode: string;
  chiefComplaint: string;
  priorities: { value: string; label: string }[];
  deliveryModes: { value: string; label: string }[];
  vaccines: string;
  vaccinesHint: string;
  inStock: string;
  outOfStock: string;
  noVaccines: string;
  feeSummary: string;
  clinicCharge: string;
  doctorCharge: string;
  vaccineCharge: string;
  totalDue: string;
  overrideFee: string;
  autoCalculated: string;
  medication: string;
  vaccination: string;
  insurance: string;
  insuranceExpiry: string;
  notes: string;
}

export function AppointmentForm({
  reference,
  locale,
  labels,
}: {
  reference: Reference;
  locale: Locale;
  labels: Labels;
}) {
  const [result, submit, submitting] = useActionState(createAppointmentAction, null);

  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<PatientSummary[]>([]);
  const [addingPatient, setAddingPatient] = useState(false);

  const [branchId, setBranchId] = useState(reference.branches[0]?.id ?? '');
  const [clinicId, setClinicId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitTypeId, setVisitTypeId] = useState(reference.visitTypes[0]?.id ?? '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, startSlots] = useTransition();
  const slotRequest = useRef(0);
  const [vaccineQty, setVaccineQty] = useState<Record<string, number>>({});
  const [feeOverride, setFeeOverride] = useState('');

  // Clinics belong to a branch, and a doctor works in a clinic, so each
  // choice narrows the next rather than offering the provider's whole list.
  const clinics = useMemo(
    () => reference.clinics.filter((clinic) => clinic.branchId === branchId),
    [reference.clinics, branchId],
  );
  const doctors = useMemo(
    () => reference.doctors.filter((doctor) => !clinicId || doctor.clinicId === clinicId),
    [reference.doctors, clinicId],
  );
  const visitType = reference.visitTypes.find((type) => type.id === visitTypeId);
  const duration = visitType?.durationMin ?? 30;
  const doctor = reference.doctors.find((d) => d.id === doctorId);
  const givesVaccines = visitType?.requiresVaccine ?? false;

  // The charge is built from what has actually been chosen, so the total
  // cannot drift from the appointment it belongs to.
  const clinicFee = Number(visitType?.defaultFee ?? 0);
  const doctorFee = Number(doctor?.consultationFee ?? 0);
  const chosenVaccines = givesVaccines
    ? reference.vaccines
        .map((vaccine) => ({ vaccine, quantity: vaccineQty[vaccine.id] ?? 0 }))
        .filter((line) => line.quantity > 0)
    : [];
  const vaccineFee = chosenVaccines.reduce(
    (sum, line) => sum + Number(line.vaccine.unitPrice ?? 0) * line.quantity,
    0,
  );
  const computedTotal = clinicFee + doctorFee + vaccineFee;
  const currency = reference.provider.currency;
  const money = (value: number) => `${value.toLocaleString()} ${currency}`;
  const formatSlot = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
      timeZone: reference.provider.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

  useEffect(() => {
    if (!clinics.some((clinic) => clinic.id === clinicId)) setClinicId(clinics[0]?.id ?? '');
  }, [clinics, clinicId]);

  useEffect(() => {
    if (!doctors.some((doctor) => doctor.id === doctorId)) setDoctorId(doctors[0]?.id ?? '');
  }, [doctors, doctorId]);

  useEffect(() => {
    if (!givesVaccines) setVaccineQty({});
  }, [givesVaccines]);

  useEffect(() => {
    const timer = setTimeout(async () => setMatches(await searchPatientsAction(query)), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setSlot('');
    setSlots([]);

    if (!doctorId || !date) return;

    // Discard a response that arrives after the selection has moved on;
    // otherwise the form can offer times belonging to a different doctor.
    const request = ++slotRequest.current;
    startSlots(async () => {
      const found = await loadSlotsAction(doctorId, date, duration);
      if (slotRequest.current === request) setSlots(found);
    });
  }, [doctorId, date, duration]);

  return (
    <form action={submit} className="max-w-3xl space-y-5">
      <input type="hidden" name="patientId" value={patient?.id ?? ''} />
      <input type="hidden" name="scheduledAt" value={slot} />
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="clinicId" value={clinicId} />
      <input type="hidden" name="doctorId" value={doctorId} />
      {/* These four are React-controlled selects with no name of their own, so
          their values have to be submitted explicitly. */}
      <input type="hidden" name="visitTypeId" value={visitTypeId} />
      <input type="hidden" name="computedFee" value={String(computedTotal)} />

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">1 · {labels.patient}</h2>

        {patient ? (
          <div className="flex items-center justify-between rounded-lg bg-brand-soft px-4 py-3">
            <div>
              <p className="font-medium">{patient.fullName}</p>
              <p className="text-sm text-muted">
                {patient.code} · {patient.mobile}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPatient(null)}
              className="text-sm font-medium text-brand-dark hover:underline"
            >
              ✕
            </button>
          </div>
        ) : (
          <>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={labels.search}
              className={field}
            />
            {matches.length > 0 && (
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
                {matches.map((match) => (
                  <li key={match.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPatient(match);
                        setMatches([]);
                        setQuery('');
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-start text-sm hover:bg-canvas"
                    >
                      <span className="font-medium">{match.fullName}</span>
                      <span className="text-muted">{match.mobile}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={() => setAddingPatient((open) => !open)}
              className="mt-3 text-sm font-medium text-brand hover:underline"
            >
              + {labels.addPatient}
            </button>

            {addingPatient && (
              <AddPatient
                onCreated={(created) => {
                  setPatient(created);
                  setAddingPatient(false);
                }}
              />
            )}
          </>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">2 · {labels.branch}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={labels.branch} value={branchId} onChange={setBranchId}
            options={reference.branches.map((b) => ({ value: b.id, label: b.name }))} />
          <Select label={labels.clinic} value={clinicId} onChange={setClinicId}
            options={clinics.map((c) => ({ value: c.id, label: c.name }))} />
          <Select label={labels.doctor} value={doctorId} onChange={setDoctorId}
            options={doctors.map((d) => ({
              value: d.id,
              label: d.consultationFee
                ? `${d.fullName} — ${Number(d.consultationFee).toLocaleString()} ${reference.provider.currency}`
                : d.fullName,
            }))} />
          <Select label={labels.visitType} value={visitTypeId} onChange={setVisitTypeId}
            options={reference.visitTypes.map((v) => ({ value: v.id, label: `${v.name} · ${v.durationMin}m` }))} />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">{labels.priority}</span>
            <select name="priority" defaultValue="ROUTINE" className={field}>
              {labels.priorities.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">{labels.deliveryMode}</span>
            <select name="deliveryMode" defaultValue="IN_PERSON" className={field}>
              {labels.deliveryModes.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">3 · {labels.date}</h2>
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={`${field} max-w-xs`}
        />

        <div className="mt-4">
          {!doctorId ? (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
              No doctor is assigned to this clinic. Choose another branch or clinic.
            </p>
          ) : loadingSlots ? (
            <p className="text-sm text-muted">…</p>
          ) : slots.length === 0 ? (
            <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">
              The doctor has no free time on this date.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {slots.map((option) => (
                <button
                  key={option.start}
                  type="button"
                  onClick={() => setSlot(option.start)}
                  className={clsx(
                    'rounded-lg border px-3 py-1.5 text-sm font-medium tabular-nums transition',
                    slot === option.start
                      ? 'border-brand bg-brand text-white'
                      : 'border-line bg-white hover:border-brand',
                  )}
                >
                  {/* Formatted from the instant, not the API's 24-hour label. */}
                  {formatSlot(option.start)}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Clinical detail comes before the note, and the note before the money:
          the total is only meaningful once everything that feeds it is set. */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-4 font-semibold">4 · Medication, vaccination &amp; insurance</h2>

        {givesVaccines && (
          <div className="mb-5">
            <p className="text-sm font-medium">{labels.vaccines}</p>
            <p className="mb-3 text-xs text-muted">{labels.vaccinesHint}</p>

            {reference.vaccines.length === 0 ? (
              <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">{labels.noVaccines}</p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                {reference.vaccines.map((vaccine) => {
                  const available = Number(vaccine.quantity);
                  const quantity = vaccineQty[vaccine.id] ?? 0;
                  const depleted = available <= 0;

                  return (
                    <li
                      key={vaccine.id}
                      className={clsx(
                        'flex flex-wrap items-center gap-3 px-4 py-3',
                        quantity > 0 && 'bg-[color:var(--color-brand-soft)]',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{vaccine.name}</p>
                        <p className="text-xs text-muted">
                          {money(Number(vaccine.unitPrice ?? 0))} · {available} {vaccine.unit}{' '}
                          {depleted ? labels.outOfStock : labels.inStock}
                        </p>
                      </div>

                      {/* Stock caps the stepper, so a dose that cannot be given
                          cannot be charged for either. */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={quantity === 0}
                          onClick={() =>
                            setVaccineQty((current) => ({
                              ...current,
                              [vaccine.id]: Math.max(0, quantity - 1),
                            }))
                          }
                          className="grid h-8 w-8 place-items-center rounded-lg border border-line text-lg leading-none disabled:opacity-40"
                          aria-label={`Fewer ${vaccine.name}`}
                        >
                          −
                        </button>
                        <span className="w-7 text-center text-sm font-bold tabular-nums">{quantity}</span>
                        <button
                          type="button"
                          disabled={depleted || quantity >= Math.min(available, 10)}
                          onClick={() =>
                            setVaccineQty((current) => ({ ...current, [vaccine.id]: quantity + 1 }))
                          }
                          className="grid h-8 w-8 place-items-center rounded-lg border border-line text-lg leading-none disabled:opacity-40"
                          aria-label={`More ${vaccine.name}`}
                        >
                          +
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <input type="hidden" name="vaccines" value={JSON.stringify(chosenVaccines.map((line) => ({ itemId: line.vaccine.id, quantity: line.quantity })))} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Text name="medication" label={labels.medication} />
          {!givesVaccines && <Text name="vaccination" label={labels.vaccination} />}
          <Text
            name="insuranceProvider"
            label={labels.insurance}
            defaultValue={patient?.insuranceProvider ?? ''}
          />
          <Text name="insuranceExpiry" label={labels.insuranceExpiry} type="date" />
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">5 · {labels.notes}</h2>
        <textarea
          name="notes"
          rows={3}
          placeholder="e.g. Routine blood pressure check, follow-up ultrasound, fever…"
          className={`${field} resize-y`}
        />
      </section>

      {/* The total sits last, once everything that feeds it has been chosen. */}
      <section className="rounded-2xl border border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)] p-5">
        <h2 className="mb-4 font-semibold">6 · {labels.feeSummary}</h2>

        <dl className="space-y-2 text-sm">
          <Line label={labels.clinicCharge} note={visitType?.name} value={money(clinicFee)} />
          <Line label={labels.doctorCharge} note={doctor?.fullName} value={money(doctorFee)} />
          {chosenVaccines.map((line) => (
            <Line
              key={line.vaccine.id}
              label={line.vaccine.name}
              note={`${line.quantity} × ${money(Number(line.vaccine.unitPrice ?? 0))}`}
              value={money(Number(line.vaccine.unitPrice ?? 0) * line.quantity)}
            />
          ))}

          <div className="flex items-baseline justify-between border-t border-[color:var(--color-brand-ring)] pt-3">
            <dt className="font-bold">{labels.totalDue}</dt>
            <dd className="text-2xl font-bold tracking-tight text-[color:var(--color-brand-dark)]">
              {money(feeOverride === '' ? computedTotal : Number(feeOverride))}
            </dd>
          </div>
        </dl>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-semibold text-[color:var(--color-brand-dark)]">
            {labels.overrideFee}
          </span>
          <input
            name="fee"
            type="number"
            min={0}
            step="0.01"
            value={feeOverride}
            onChange={(event) => setFeeOverride(event.target.value)}
            placeholder={String(computedTotal)}
            className={`${field} max-w-48`}
          />
          <span className="mt-1 block text-xs text-muted">{labels.autoCalculated}</span>
        </label>
      </section>

      {result?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {result.error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={submitting || !patient || !slot || !doctorId}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
        >
          {submitting ? '…' : labels.create}
        </button>
        <a href="/app/reservations" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium">
          Cancel
        </a>
      </div>
    </form>
  );
}

function Line({ label, note, value }: { label: string; note?: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="min-w-0">
        <span className="font-medium">{label}</span>
        {note && <span className="ms-1.5 text-xs text-muted">{note}</span>}
      </dt>
      <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={field}>
        {options.length === 0 && <option value="">—</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Text({
  name,
  label,
  type = 'text',
  defaultValue = '',
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input name={name} type={type} defaultValue={defaultValue} className={field} />
    </label>
  );
}

function AddPatient({ onCreated }: { onCreated: (patient: PatientSummary) => void }) {
  const [state, action, pending] = useActionState(createPatientAction, null);

  useEffect(() => {
    if (state?.patient) onCreated(state.patient);
  }, [state, onCreated]);

  return (
    <div className="mt-4 space-y-3 rounded-lg border border-line bg-canvas p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium">Full name</span>
          <input name="fullName" form="add-patient" required className={field} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Age</span>
          <input name="ageYears" form="add-patient" type="number" className={field} />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium">Mobile</span>
          <input name="mobile" form="add-patient" required className={field} />
        </label>
      </div>

      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}

      {/* A separate form element, because it cannot nest inside the booking form. */}
      <form id="add-patient" action={action}>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : 'Add patient'}
        </button>
      </form>
    </div>
  );
}
