'use client';

import { useActionState, useEffect, useState } from 'react';
import type { DoctorRow } from '@/lib/types';
import { Icon } from '@/components/icons';
import { saveDoctorAction } from './actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export interface DoctorDialogLabels {
  addDoctor: string;
  editDoctor: string;
  doctorName: string;
  specialty: string;
  clinic: string;
  employment: string;
  fullTime: string;
  partTime: string;
  consultationFee: string;
  room: string;
  signIn: string;
  tempPassword: string;
  loginHint: string;
  openAllHours: string;
  save: string;
  cancel: string;
}

export function DoctorDialog({
  mode,
  doctor,
  clinics,
  currency,
  labels,
}: {
  mode: 'create' | 'edit';
  doctor?: DoctorRow;
  clinics: { id: string; name: string }[];
  currency: string;
  labels: DoctorDialogLabels;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveDoctorAction, null);

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          mode === 'create'
            ? 'inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]'
            : 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line py-2.5 text-sm font-semibold transition hover:bg-subtle'
        }
      >
        <Icon name={mode === 'create' ? 'plus' : 'stethoscope'} className="h-3.5 w-3.5" />
        {mode === 'create' ? labels.addDoctor : labels.editDoctor}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => setOpen(false)}>
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-surface shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-semibold">{mode === 'create' ? labels.addDoctor : labels.editDoctor}</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close">
                ✕
              </button>
            </header>

            <form action={action} className="space-y-4 p-5">
              {doctor && <input type="hidden" name="id" value={doctor.id} />}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={labels.doctorName} name="fullName" defaultValue={doctor?.fullName} required />
                <Field label={labels.specialty} name="specialty" defaultValue={doctor?.specialty ?? ''} />

                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.clinic}</span>
                  <select name="clinicId" defaultValue={doctor?.clinic?.id ?? ''} className={field}>
                    <option value="">—</option>
                    {clinics.map((clinic) => (
                      <option key={clinic.id} value={clinic.id}>
                        {clinic.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">{labels.employment}</span>
                  <select name="employmentType" defaultValue={doctor?.employmentType ?? 'FULL_TIME'} className={field}>
                    <option value="FULL_TIME">{labels.fullTime}</option>
                    <option value="PART_TIME">{labels.partTime}</option>
                  </select>
                </label>

                <Field
                  label={`${labels.consultationFee} (${currency})`}
                  name="consultationFee"
                  type="number"
                  defaultValue={doctor?.consultationFee ? String(Number(doctor.consultationFee)) : ''}
                />
                <Field label={labels.room} name="room" defaultValue={doctor?.room ?? ''} />
              </div>

              {mode === 'create' && (
                <div className="rounded-lg border border-line bg-subtle p-4">
                  <p className="mb-3 text-xs text-muted">{labels.loginHint}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={labels.signIn} name="loginEmail" type="email" />
                    <Field label={labels.tempPassword} name="loginPassword" type="text" />
                  </div>
                </div>
              )}

              {/* Schedule is left to the clinic default on creation, which is
                  round-the-clock; there is no per-day editor yet. */}
              <p className="text-xs text-muted">{labels.openAllHours}</p>

              {state?.error && (
                <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
                  {state.error}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
                  {labels.cancel}
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {pending ? '…' : labels.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function Field({
  label,
  name,
  type = 'text',
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label} {required && <span className="text-[color:var(--color-danger)]">*</span>}
      </span>
      <input
        name={name}
        type={type}
        step={type === 'number' ? '0.01' : undefined}
        defaultValue={defaultValue}
        required={required}
        className={field}
      />
    </label>
  );
}
