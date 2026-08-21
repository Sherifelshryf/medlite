'use client';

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
  bloodType: string;
  nationalId: string;
  mobile: string;
  allergies: string;
  chronicConditions: string;
  insurance: string;
  policyNumber: string;
  female: string;
  male: string;
  other: string;
  selectOne: string;
}

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function PatientIntakeFields({
  labels,
  compact = false,
}: {
  labels: IntakeLabels;
  compact?: boolean;
}) {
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

      <div className="grid gap-4 sm:grid-cols-3">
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
        <Labelled label={labels.bloodType}>
          <select name="bloodType" defaultValue="" className={field}>
            <option value="">{labels.selectOne}</option>
            {BLOOD_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </Labelled>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={labels.nationalId}>
          <input name="nationalId" placeholder="784-XXXX-XXXXXXX-X" className={field} />
        </Labelled>
        <Labelled label={labels.mobile} required>
          <input name="mobile" required placeholder="+971 50 000 0000" className={field} />
        </Labelled>
      </div>

      {!compact && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Labelled label={labels.allergies}>
            <input name="allergies" placeholder="e.g. Penicillin, Peanuts" className={field} />
          </Labelled>
          <Labelled label={labels.chronicConditions}>
            <input name="chronicConditions" placeholder="e.g. Hypertension, Asthma" className={field} />
          </Labelled>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label={labels.insurance}>
          <input name="insuranceProvider" placeholder="e.g. Daman, Cigna, AXA" className={field} />
        </Labelled>
        <Labelled label={labels.policyNumber}>
          <input name="insuranceNumber" placeholder="e.g. DAM-8821-POL" className={field} />
        </Labelled>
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
