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

  useEffect(() => {
    if (!clinics.some((clinic) => clinic.id === clinicId)) setClinicId(clinics[0]?.id ?? '');
  }, [clinics, clinicId]);

  useEffect(() => {
    if (!doctors.some((doctor) => doctor.id === doctorId)) setDoctorId(doctors[0]?.id ?? '');
  }, [doctors, doctorId]);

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
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">4 · {labels.chiefComplaint}</h2>
        <textarea
          name="notes"
          rows={3}
          placeholder="e.g. Routine blood pressure check, follow-up ultrasound, fever…"
          className={`${field} resize-y`}
        />
      </section>

      {/* Remaining fields stay folded away until they are relevant. */}
      <details className="rounded-2xl border border-line bg-surface p-5">
        <summary className="cursor-pointer font-semibold">
          5 · Fees, medication, vaccination &amp; insurance
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Text name="fee" label={`${labels.fee} (${reference.provider.currency})`}
            defaultValue={visitType?.defaultFee ?? ''} type="number" />
          <Text name="medication" label="Medication" />
          <Text name="vaccination" label="Vaccination" />
          <Text name="insuranceProvider" label="Insurance"
            defaultValue={patient?.insuranceProvider ?? ''} />
          <Text name="insuranceExpiry" label="Insurance expiry" type="date" />
        </div>
      </details>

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
