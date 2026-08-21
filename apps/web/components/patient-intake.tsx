'use client';

import { useState } from 'react';

/**
 * The intake field set, shared by the standalone registration page and the
 * inline "add patient" step inside the booking form, so a patient registered
 * mid-booking is not a thinner record than one registered deliberately.
 */
export interface IntakeLabels {
  fullName: string;
  fullNameAr: string;
  gender: string;
  dateOfBirth: string;
  nationalId: string;
  mobile: string;
  chronicConditions: string;
  insurance: string;
  insuranceExpiry: string;
  insuranceCard: string;
  insuranceHint: string;
  female: string;
  male: string;
  other: string;
  selectOne: string;
  noInsurance: string;
}

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

/** Insurers seen in Egyptian private practice; free text stays available. */
const INSURERS = [
  'Misr Insurance',
  'Med-Right Egypt',
  'Bupa Egypt',
  'AXA Egypt',
  'MetLife Egypt',
  'Allianz Egypt',
  'GIG Egypt',
];

export function PatientIntakeFields({
  labels,
  compact = false,
}: {
  labels: IntakeLabels;
  compact?: boolean;
}) {
  // Cover that cannot be dated or evidenced cannot be checked at the desk, so
  // choosing an insurer makes both the expiry and the card mandatory.
  const [insurer, setInsurer] = useState('');
  const insured = insurer.length > 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={labels.fullName} required>
          <input name="fullName" required placeholder="e.g. Fatima Al-Zahra" className={field} />
        </Labelled>
        <Labelled label={labels.fullNameAr}>
          {/* Explicitly RTL so the Arabic spelling reads correctly even while
              the rest of the interface is in English. */}
          <input name="fullNameAr" dir="rtl" placeholder="مثال: فاطمة الزهراء" className={field} />
        </Labelled>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={labels.gender}>
          <select name="gender" defaultValue="" className={field}>
            <option value="">{labels.selectOne}</option>
            <option value="Female">{labels.female}</option>
            <option value="Male">{labels.male}</option>
            <option value="Other">{labels.other}</option>
          </select>
        </Labelled>
        <Labelled label={labels.dateOfBirth}>
          {/* Date of birth rather than a typed age: age is derived, and a
              stored number silently goes stale. */}
          <input name="dateOfBirth" type="date" className={field} />
        </Labelled>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={labels.nationalId}>
          <input
            name="nationalId"
            inputMode="numeric"
            maxLength={14}
            placeholder="14-digit national ID"
            className={field}
          />
        </Labelled>
        <Labelled label={labels.mobile} required>
          <input name="mobile" required placeholder="01X XXXX XXXX" className={field} />
        </Labelled>
      </div>

      {!compact && (
        <Labelled label={labels.chronicConditions}>
          <input name="chronicConditions" placeholder="e.g. Hypertension, Asthma" className={field} />
        </Labelled>
      )}

      <div className="rounded-lg border border-line bg-subtle p-4">
        <Labelled label={labels.insurance}>
          <select
            name="insuranceProvider"
            value={insurer}
            onChange={(event) => setInsurer(event.target.value)}
            className={field}
          >
            <option value="">{labels.noInsurance}</option>
            {INSURERS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Labelled>

        {insured && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Labelled label={labels.insuranceExpiry} required>
              <input name="insuranceExpiry" type="date" required className={field} />
            </Labelled>
            <Labelled label={labels.insuranceCard} required>
              <input
                name="insuranceCard"
                type="file"
                required
                accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-sm file:me-3 file:rounded-md file:border-0 file:bg-[color:var(--color-brand-soft)] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[color:var(--color-brand)]"
              />
            </Labelled>
            <p className="text-xs text-muted sm:col-span-2">{labels.insuranceHint}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Labelled({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label} {required && <span className="text-[color:var(--color-danger)]">*</span>}
      </span>
      {children}
    </label>
  );
}
