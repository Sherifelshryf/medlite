'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import type { PackageRow, PatientSummary } from '@/lib/types';
import { Icon } from '@/components/icons';
import { PatientPicker } from '@/components/patient-picker';
import { PaymentDialog, type PaymentLabels } from '@/components/payment-dialog';
import {
  assignPackageAction,
  removePackageAction,
  savePackageAction,
  setInvoicePaidAction,
} from './actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export interface PackageLabels {
  addPackage: string;
  editPackage: string;
  name: string;
  clinic: string;
  doctor: string;
  sessions: string;
  price: string;
  validity: string;
  days: string;
  save: string;
  cancel: string;
  assign: string;
  patient: string;
  amount: string;
  markPaid: string;
  selectOne: string;
  howPaid: string;
  cash: string;
  card: string;
  search: string;
  clear: string;
}

function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Close">
            ✕
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function PackageDialog({
  mode,
  item,
  clinics,
  doctors,
  currency,
  labels,
}: {
  mode: 'create' | 'edit';
  item?: PackageRow;
  clinics: { id: string; name: string }[];
  doctors: { id: string; name: string }[];
  currency: string;
  labels: PackageLabels;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(savePackageAction, null);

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
            : 'inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold transition hover:bg-subtle'
        }
      >
        <Icon name={mode === 'create' ? 'plus' : 'package'} className="h-3.5 w-3.5" />
        {mode === 'create' ? labels.addPackage : labels.editPackage}
      </button>

      {open && (
        <Dialog title={mode === 'create' ? labels.addPackage : labels.editPackage} onClose={() => setOpen(false)}>
          <form action={action} className="space-y-4">
            {item && <input type="hidden" name="id" value={item.id} />}

            <Field label={labels.name} name="name" defaultValue={item?.name} required />

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={labels.clinic}
                name="clinicId"
                defaultValue={item?.clinic?.id ?? ''}
                options={clinics}
                empty={labels.selectOne}
              />
              <Select
                label={labels.doctor}
                name="doctorId"
                defaultValue={item?.doctor?.id ?? ''}
                options={doctors}
                empty={labels.selectOne}
              />
              <Field
                label={labels.sessions}
                name="sessionCount"
                type="number"
                defaultValue={item ? String(item.sessionCount) : '1'}
                required
              />
              <Field
                label={`${labels.price} (${currency})`}
                name="price"
                type="number"
                defaultValue={item ? String(Number(item.price)) : ''}
                required
              />
              <Field
                label={`${labels.validity} (${labels.days})`}
                name="validityDays"
                type="number"
                defaultValue={item?.validityDays ? String(item.validityDays) : ''}
              />
            </div>

            <Footer pending={pending} error={state?.error} labels={labels} onClose={() => setOpen(false)} />
          </form>
        </Dialog>
      )}
    </>
  );
}

/** Selling a package: the same shape as booking a visit, ending in an invoice. */
export function AssignDialog({
  packages,
  currency,
  labels,
}: {
  packages: { id: string; name: string; price: number; sessions: number }[];
  currency: string;
  labels: PackageLabels;
}) {
  const [open, setOpen] = useState(false);
  const [packageId, setPackageId] = useState('');
  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [payNow, setPayNow] = useState(false);
  const [state, action, pending] = useActionState(assignPackageAction, null);

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  // A fresh sale starts from an empty search rather than whoever was chosen
  // last time.
  useEffect(() => {
    if (!open) {
      setPatient(null);
      setPackageId('');
      setPayNow(false);
    }
  }, [open]);

  const chosen = packages.find((p) => p.id === packageId);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2.5 text-sm font-semibold transition hover:bg-subtle"
      >
        <Icon name="wallet" className="h-3.5 w-3.5" />
        {labels.assign}
      </button>

      {open && (
        <Dialog title={labels.assign} onClose={() => setOpen(false)}>
          <form action={action} className="space-y-4">
            <div>
              <span className="mb-1.5 block text-sm font-semibold">{labels.patient}</span>
              <PatientPicker
                name="patientId"
                selected={patient}
                onSelect={setPatient}
                autoFocus
                labels={{ search: labels.search, clear: labels.cancel }}
              />
            </div>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">{labels.name}</span>
              <select
                name="packageId"
                value={packageId}
                onChange={(event) => setPackageId(event.target.value)}
                required
                className={field}
              >
                <option value="">{labels.selectOne}</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.sessions} {labels.sessions.toLowerCase()} · {p.price.toLocaleString()} {currency}
                  </option>
                ))}
              </select>
            </label>

            {chosen && (
              <div className="rounded-lg border border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{labels.amount}</span>
                  <span className="text-xl font-bold text-[color:var(--color-brand-dark)]">
                    {chosen.price.toLocaleString()} {currency}
                  </span>
                </div>
              </div>
            )}

            <Field label={`${labels.amount} (${currency})`} name="amount" type="number" />

            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                name="markPaid"
                checked={payNow}
                onChange={(event) => setPayNow(event.target.checked)}
                className="accent-[color:var(--color-brand)]"
              />
              {labels.markPaid}
            </label>

            {payNow && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.howPaid}</span>
                <select name="paymentMethod" defaultValue="CASH" className={field}>
                  <option value="CASH">{labels.cash}</option>
                  <option value="CARD">{labels.card}</option>
                </select>
              </label>
            )}

            <Footer pending={pending} error={state?.error} labels={labels} onClose={() => setOpen(false)} />
          </form>
        </Dialog>
      )}
    </>
  );
}

export function RemovePackageButton({ id, label }: { id: string; label: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="rounded-lg border border-red-200 bg-[color:var(--color-danger-soft)] px-3 py-1.5 text-xs font-bold text-[color:var(--color-danger)] transition hover:bg-red-100"
      >
        {label}
      </button>
    );
  }

  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => void removePackageAction(id))}
        className="rounded-lg bg-[color:var(--color-danger)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
      >
        {pending ? '…' : label}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="rounded-lg border border-line px-2 py-1.5 text-xs font-semibold"
      >
        ✕
      </button>
    </span>
  );
}

export function InvoicePaidButton({
  id,
  paid,
  method,
  labels,
  paymentLabels,
}: {
  id: string;
  paid: boolean;
  method?: 'CASH' | 'CARD' | null;
  labels: { markPaid: string; markUnpaid: string; cash: string; card: string };
  paymentLabels: PaymentLabels;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={pending}
        // Taking money asks how; reversing it needs no question.
        onClick={() => (paid ? start(() => void setInvoicePaidAction(id, false)) : setAsking(true))}
        className={`ms-auto rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
          paid
            ? 'border border-line text-muted hover:bg-subtle'
            : 'bg-[color:var(--color-brand)] text-white hover:bg-[color:var(--color-brand-dark)]'
        }`}
      >
        {pending
          ? '…'
          : paid
            ? `${labels.markUnpaid}${method === 'CARD' ? ` · ${labels.card}` : method === 'CASH' ? ` · ${labels.cash}` : ''}`
            : labels.markPaid}
      </button>

      {asking && (
        <PaymentDialog
          labels={paymentLabels}
          onClose={() => setAsking(false)}
          onChoose={(chosen) => setInvoicePaidAction(id, true, chosen)}
        />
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

function Select({
  label,
  name,
  defaultValue,
  options,
  empty,
  required,
}: {
  label: string;
  name: string;
  defaultValue: string;
  options: { id: string; name: string }[];
  empty: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <select name={name} defaultValue={defaultValue} required={required} className={field}>
        <option value="">{empty}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Footer({
  pending,
  error,
  labels,
  onClose,
}: {
  pending: boolean;
  error?: string;
  labels: PackageLabels;
  onClose: () => void;
}) {
  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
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
    </>
  );
}
