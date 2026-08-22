"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import clsx from "clsx";
import type { Locale } from "@/lib/i18n";
import Link from "next/link";
import {
  PatientIntakeFields,
  type IntakeLabels,
} from "@/components/patient-intake";
import type { PackageAssignment, PatientSummary, Reference, Slot } from "@/lib/types";
import {
  createAppointmentAction,
  createPatientAction,
  loadSlotsAction,
  searchPatientsAction,
} from "./actions";

const field =
  "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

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
  referred: string;
  referredHint: string;
  referringDoctor: string;
  selectDoctor: string;
  intake: IntakeLabels;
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
  insurance: string;
  notes: string;
  useInsurance: string;
  insuranceDiscount: string;
  insuranceExpiredMsg: string;
  noInsuranceOnFile: string;
  usePackage: string;
  packageCovers: string;
  sessions: string;
  selectPatientFirst: string;
  discount: string;
}

export function AppointmentForm({
  reference,
  packages,
  locale,
  labels,
}: {
  reference: Reference;
  packages: PackageAssignment[];
  locale: Locale;
  labels: Labels;
}) {
  const [result, submit, submitting] = useActionState(
    createAppointmentAction,
    null,
  );

  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<PatientSummary[]>([]);
  const [addingPatient, setAddingPatient] = useState(false);

  const [branchId, setBranchId] = useState(reference.branches[0]?.id ?? "");
  const [clinicId, setClinicId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [visitTypeId, setVisitTypeId] = useState(
    reference.visitTypes[0]?.id ?? "",
  );
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, startSlots] = useTransition();
  const slotRequest = useRef(0);
  const [vaccineQty, setVaccineQty] = useState<Record<string, number>>({});
  const [referred, setReferred] = useState(false);
  const [referrerId, setReferrerId] = useState("");
  const [useInsurance, setUseInsurance] = useState(false);
  const [packageId, setPackageId] = useState("");
  const [feeOverride, setFeeOverride] = useState("");

  // Clinics belong to a branch, and a doctor works in a clinic, so each
  // choice narrows the next rather than offering the provider's whole list.
  const clinics = useMemo(
    () => reference.clinics.filter((clinic) => clinic.branchId === branchId),
    [reference.clinics, branchId],
  );
  const doctors = useMemo(
    () =>
      reference.doctors.filter(
        (doctor) => !clinicId || doctor.clinicId === clinicId,
      ),
    [reference.doctors, clinicId],
  );
  const visitType = reference.visitTypes.find(
    (type) => type.id === visitTypeId,
  );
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
  // Insurance and packages both change what is owed, so the summary has to
  // know about them before it can show a total.
  const hasInsurance = Boolean(patient?.insuranceProvider && patient?.insuranceExpiry);
  const insuranceExpired =
    hasInsurance && new Date(patient!.insuranceExpiry!).getTime() < Date.now();
  const insuranceDiscount = Number(patient?.insuranceDiscount ?? 0);

  const patientPackages = packages.filter(
    (row) =>
      row.patient.id === patient?.id && row.isActive && !row.isExpired && row.sessionsRemaining > 0,
  );
  const coveredByPackage = packageId.length > 0;

  const gross = coveredByPackage ? 0 : clinicFee + doctorFee + vaccineFee;
  const discount =
    useInsurance && !insuranceExpired
      ? Math.round(gross * (insuranceDiscount / 100) * 100) / 100
      : 0;
  const computedTotal = Math.max(gross - discount, 0);
  const currency = reference.provider.currency;
  const money = (value: number) => `${value.toLocaleString()} ${currency}`;
  const formatSlot = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale === "ar" ? "ar-EG" : "en-GB", {
      timeZone: reference.provider.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

  useEffect(() => {
    if (!clinics.some((clinic) => clinic.id === clinicId))
      setClinicId(clinics[0]?.id ?? "");
  }, [clinics, clinicId]);

  useEffect(() => {
    if (!doctors.some((doctor) => doctor.id === doctorId))
      setDoctorId(doctors[0]?.id ?? "");
  }, [doctors, doctorId]);

  useEffect(() => {
    if (!givesVaccines) setVaccineQty({});
  }, [givesVaccines]);

  // A different patient means different cover and different entitlements.
  useEffect(() => {
    setUseInsurance(false);
    setPackageId("");
  }, [patient?.id]);

  useEffect(() => {
    const timer = setTimeout(
      async () => setMatches(await searchPatientsAction(query)),
      250,
    );
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setSlot("");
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
    <>
      <form action={submit} className="max-w-3xl space-y-5">
        <input type="hidden" name="patientId" value={patient?.id ?? ""} />
        <input type="hidden" name="scheduledAt" value={slot} />
        <input type="hidden" name="branchId" value={branchId} />
        <input type="hidden" name="clinicId" value={clinicId} />
        <input type="hidden" name="doctorId" value={doctorId} />
        {/* These four are React-controlled selects with no name of their own, so
          their values have to be submitted explicitly. */}
        <input type="hidden" name="visitTypeId" value={visitTypeId} />
        <input type="hidden" name="computedFee" value={String(computedTotal)} />
        <input
          type="hidden"
          name="useInsurance"
          value={useInsurance && !insuranceExpired ? "true" : ""}
        />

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
                          setQuery("");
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
                onClick={() => setAddingPatient(true)}
                className="mt-3 text-sm font-medium text-brand hover:underline"
              >
                + {labels.addPatient}
              </button>
            </>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-3 font-semibold">2 · {labels.branch}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={labels.branch}
              value={branchId}
              onChange={setBranchId}
              options={reference.branches.map((b) => ({
                value: b.id,
                label: b.name,
              }))}
            />
            <Select
              label={labels.clinic}
              value={clinicId}
              onChange={setClinicId}
              options={clinics.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label={labels.doctor}
              value={doctorId}
              onChange={setDoctorId}
              options={doctors.map((d) => ({
                value: d.id,
                label: d.consultationFee
                  ? `${d.fullName} — ${Number(d.consultationFee).toLocaleString()} ${reference.provider.currency}`
                  : d.fullName,
              }))}
            />
            <Select
              label={labels.visitType}
              value={visitTypeId}
              onChange={setVisitTypeId}
              options={reference.visitTypes.map((v) => ({
                value: v.id,
                label: `${v.name} · ${v.durationMin}m`,
              }))}
            />
          </div>

          <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-subtle p-3">
            <input
              type="checkbox"
              checked={referred}
              onChange={(event) => {
                setReferred(event.target.checked);
                if (!event.target.checked) setReferrerId("");
              }}
              className="mt-0.5 accent-[color:var(--color-brand)]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                {labels.referred}
              </span>
              <span className="block text-xs text-muted">
                {labels.referredHint}
              </span>
            </span>
          </label>

          {referred && (
            <label className="mt-3 block">
              <span className="mb-1.5 block text-sm font-medium">
                {labels.referringDoctor}
              </span>
              <select
                name="referredByDoctorId"
                value={referrerId}
                onChange={(event) => setReferrerId(event.target.value)}
                required
                className={field}
              >
                <option value="">{labels.selectDoctor}</option>
                {reference.doctors.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.fullName}
                    {option.specialty ? ` — ${option.specialty}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">
                {labels.priority}
              </span>
              <select name="priority" defaultValue="ROUTINE" className={field}>
                {labels.priorities.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">
                {labels.deliveryMode}
              </span>
              <select
                name="deliveryMode"
                defaultValue="IN_PERSON"
                className={field}
              >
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
                No doctor is assigned to this clinic. Choose another branch or
                clinic.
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
                      "rounded-lg border px-3 py-1.5 text-sm font-medium tabular-nums transition",
                      slot === option.start
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-white hover:border-brand",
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
          <h2 className="mb-4 font-semibold">
            4 · {labels.insurance}
          </h2>

          {givesVaccines && (
            <div className="mb-5">
              <p className="text-sm font-medium">{labels.vaccines}</p>
              <p className="mb-3 text-xs text-muted">{labels.vaccinesHint}</p>

              {reference.vaccines.length === 0 ? (
                <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">
                  {labels.noVaccines}
                </p>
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
                          "flex flex-wrap items-center gap-3 px-4 py-3",
                          quantity > 0 && "bg-[color:var(--color-brand-soft)]",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {vaccine.name}
                          </p>
                          <p className="text-xs text-muted">
                            {money(Number(vaccine.unitPrice ?? 0))} ·{" "}
                            {available} {vaccine.unit}{" "}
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
                          <span className="w-7 text-center text-sm font-bold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              depleted || quantity >= Math.min(available, 10)
                            }
                            onClick={() =>
                              setVaccineQty((current) => ({
                                ...current,
                                [vaccine.id]: quantity + 1,
                              }))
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

              <input
                type="hidden"
                name="vaccines"
                value={JSON.stringify(
                  chosenVaccines.map((line) => ({
                    itemId: line.vaccine.id,
                    quantity: line.quantity,
                  })),
                )}
              />
            </div>
          )}

          {patient ? (
            <>
              {/* Cover and payment are the front desk's business. What was
                  given and what was found is the clinician's, recorded when
                  the visit closes. */}
              <label className="flex items-start gap-2.5 rounded-lg border border-line bg-subtle p-3">
                <input
                  type="checkbox"
                  checked={useInsurance}
                  disabled={!hasInsurance}
                  onChange={(event) => setUseInsurance(event.target.checked)}
                  className="mt-0.5 accent-[color:var(--color-brand)]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{labels.useInsurance}</span>
                  <span className="block text-xs text-muted">
                    {hasInsurance
                      ? `${patient.insuranceProvider} · ${labels.insuranceDiscount} ${insuranceDiscount}%`
                      : labels.noInsuranceOnFile}
                  </span>
                </span>
              </label>

              {useInsurance && insuranceExpired && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm font-medium text-[color:var(--color-danger)]"
                >
                  {labels.insuranceExpiredMsg}
                </p>
              )}

              {patientPackages.length > 0 && (
                <label className="mt-4 block">
                  <span className="mb-1.5 block text-sm font-medium">{labels.usePackage}</span>
                  <select
                    name="patientPackageId"
                    value={packageId}
                    onChange={(event) => setPackageId(event.target.value)}
                    className={field}
                  >
                    <option value="">—</option>
                    {patientPackages.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.package.name} — {option.sessionsRemaining}/{option.sessionsTotal}{' '}
                        {labels.sessions.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">{labels.selectPatientFirst}</p>
          )}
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
            <Line
              label={labels.clinicCharge}
              note={visitType?.name}
              value={money(clinicFee)}
            />
            <Line
              label={labels.doctorCharge}
              note={doctor?.fullName}
              value={money(doctorFee)}
            />
            {coveredByPackage && <Line label={labels.packageCovers} value={money(0)} />}
          {discount > 0 && (
            <Line
              label={labels.discount}
              note={`${patient?.insuranceProvider ?? ""} ${insuranceDiscount}%`}
              value={`− ${money(discount)}`}
            />
          )}
          {chosenVaccines.map((line) => (
              <Line
                key={line.vaccine.id}
                label={line.vaccine.name}
                note={`${line.quantity} × ${money(Number(line.vaccine.unitPrice ?? 0))}`}
                value={money(
                  Number(line.vaccine.unitPrice ?? 0) * line.quantity,
                )}
              />
            ))}

            <div className="flex items-baseline justify-between border-t border-[color:var(--color-brand-ring)] pt-3">
              <dt className="font-bold">{labels.totalDue}</dt>
              <dd className="text-2xl font-bold tracking-tight text-[color:var(--color-brand-dark)]">
                {money(
                  feeOverride === "" ? computedTotal : Number(feeOverride),
                )}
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
            <span className="mt-1 block text-xs text-muted">
              {labels.autoCalculated}
            </span>
          </label>
        </section>

        {result?.error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {result.error}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={
              submitting || !patient || !slot || !doctorId || (useInsurance && insuranceExpired)
            }
            className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
          >
            {submitting ? "…" : labels.create}
          </button>
          <Link
            prefetch={false}
            href="/reservations"
            className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* Outside the booking form on purpose: a form cannot be nested
          inside another, and the inner one is dropped when the page is
          parsed, so its submit never fires. */}
      {addingPatient && (
        <AddPatient
          labels={labels.intake}
          onClose={() => setAddingPatient(false)}
          onCreated={(created) => {
            setPatient(created);
            setAddingPatient(false);
          }}
        />
      )}
    </>
  );
}

function Line({
  label,
  note,
  value,
}: {
  label: string;
  note?: string;
  value: string;
}) {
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
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={field}
      >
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
  type = "text",
  defaultValue = "",
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        className={field}
      />
    </label>
  );
}

function AddPatient({
  onCreated,
  onClose,
  labels,
}: {
  onCreated: (patient: PatientSummary) => void;
  onClose: () => void;
  labels: IntakeLabels;
}) {
  const [state, action, pending] = useActionState(createPatientAction, null);

  useEffect(() => {
    if (state?.patient) onCreated(state.patient);
  }, [state, onCreated]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-semibold">{labels.submit}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-ink"
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        <form action={action} className="space-y-4 p-5">
          <PatientIntakeFields labels={labels} />

          {state?.error && (
            <p
              role="alert"
              className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]"
            >
              {state.error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {pending ? "…" : labels.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
