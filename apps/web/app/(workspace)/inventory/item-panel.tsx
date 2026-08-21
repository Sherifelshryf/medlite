'use client';

import { useActionState, useEffect, useState } from 'react';
import type { InventoryItem } from '@/lib/types';
import { Icon } from '@/components/icons';
import { adjustAction, archiveAction, restockAction, saveItemAction } from './actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

interface Labels {
  addItem: string;
  editItem: string;
  restock: string;
  adjust: string;
  archive: string;
  restore: string;
  name: string;
  category: string;
  sku: string;
  unit: string;
  location: string;
  unitPrice: string;
  quantity: string;
  reorderAt: string;
  batch: string;
  expiry: string;
  reason: string;
  save: string;
  cancel: string;
}

type Dialog = 'edit' | 'restock' | 'adjust' | null;

/**
 * Stock changes are separate actions rather than an editable quantity field:
 * a restock, a consumption, and a recount mean different things, and the
 * ledger has to be able to say which happened.
 */
export function ItemPanel({
  mode,
  item,
  categories,
  branches,
  currency,
  labels,
}: {
  mode: 'create' | 'edit';
  item?: InventoryItem;
  categories: { id: string; name: string }[];
  branches: { id: string; name: string }[];
  currency: string;
  labels: Labels;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);

  if (mode === 'create') {
    return (
      <>
        <button
          type="button"
          onClick={() => setDialog('edit')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
        >
          <Icon name="plus" className="h-4 w-4" />
          {labels.addItem}
        </button>
        {dialog === 'edit' && (
          <ItemDialog
            title={labels.addItem}
            categories={categories}
            branches={branches}
            currency={currency}
            labels={labels}
            onClose={() => setDialog(null)}
          />
        )}
      </>
    );
  }

  if (!item) return null;

  return (
    <>
      <Action label={labels.editItem} icon="package" onClick={() => setDialog('edit')} />
      <Action label={labels.restock} icon="plus" onClick={() => setDialog('restock')} primary />
      <Action label={labels.adjust} icon="chart" onClick={() => setDialog('adjust')} />
      <ArchiveButton item={item} labels={labels} />

      {dialog === 'edit' && (
        <ItemDialog
          title={labels.editItem}
          item={item}
          categories={categories}
          branches={branches}
          currency={currency}
          labels={labels}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'restock' && (
        <RestockDialog item={item} labels={labels} onClose={() => setDialog(null)} />
      )}
      {dialog === 'adjust' && (
        <AdjustDialog item={item} labels={labels} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

function Action({
  label,
  icon,
  onClick,
  primary,
}: {
  label: string;
  icon: 'package' | 'plus' | 'chart';
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
        primary
          ? 'bg-[color:var(--color-brand)] text-white hover:bg-[color:var(--color-brand-dark)]'
          : 'border border-line hover:bg-subtle'
      }`}
    >
      <Icon name={icon} className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function ArchiveButton({ item, labels }: { item: InventoryItem; labels: Labels }) {
  const [busy, setBusy] = useState(false);
  const archived = item.archivedAt !== null;

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await archiveAction(item.id, !archived);
        setBusy(false);
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-muted transition hover:bg-subtle disabled:opacity-50"
    >
      {archived ? labels.restore : labels.archive}
    </button>
  );
}

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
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

function ItemDialog({
  title,
  item,
  categories,
  branches,
  currency,
  labels,
  onClose,
}: {
  title: string;
  item?: InventoryItem;
  categories: { id: string; name: string }[];
  branches: { id: string; name: string }[];
  currency: string;
  labels: Labels;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveItemAction, null);
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title={title} onClose={onClose}>
      <form action={action} className="space-y-4">
        {item && <input type="hidden" name="id" value={item.id} />}

        <Field label={labels.name} name="name" defaultValue={item?.name} required />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{labels.category}</span>
            <select name="categoryId" defaultValue={item?.category?.id ?? ''} className={field}>
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Branch</span>
            <select name="branchId" defaultValue={item?.branch?.id ?? ''} className={field}>
              <option value="">—</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <Field label={labels.sku} name="sku" defaultValue={item?.sku ?? ''} />
          <Field label="Unit" name="unit" defaultValue={item?.unit ?? 'unit'} />
          <Field label={labels.location} name="location" defaultValue={item?.location ?? ''} />
          <Field
            label={`${labels.unitPrice} (${currency})`}
            name="unitPrice"
            type="number"
            defaultValue={item?.unitPrice ? String(Number(item.unitPrice)) : ''}
          />
          {!item && <Field label={labels.quantity} name="quantity" type="number" defaultValue="0" />}
          <Field
            label={labels.reorderAt}
            name="reorderLevel"
            type="number"
            defaultValue={item?.reorderLevel ? String(Number(item.reorderLevel)) : ''}
          />
          <Field label={labels.batch} name="batchNumber" defaultValue={item?.batchNumber ?? ''} />
          <Field
            label={labels.expiry}
            name="expiresAt"
            type="date"
            defaultValue={item?.expiresAt ? item.expiresAt.slice(0, 10) : ''}
          />
        </div>

        <Footer pending={pending} error={state?.error} labels={labels} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function RestockDialog({ item, labels, onClose }: { item: InventoryItem; labels: Labels; onClose: () => void }) {
  const [state, action, pending] = useActionState(restockAction, null);
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title={`${labels.restock} · ${item.name}`} onClose={onClose}>
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={item.id} />
        <p className="text-sm text-muted">
          {labels.quantity}: {Number(item.quantity)} {item.unit}
        </p>
        <Field label={labels.quantity} name="quantity" type="number" required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={labels.batch} name="batchNumber" defaultValue={item.batchNumber ?? ''} />
          <Field label={labels.expiry} name="expiresAt" type="date" />
        </div>
        <Field label={labels.reason} name="reason" />
        <Footer pending={pending} error={state?.error} labels={labels} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function AdjustDialog({ item, labels, onClose }: { item: InventoryItem; labels: Labels; onClose: () => void }) {
  const [state, action, pending] = useActionState(adjustAction, null);
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title={`${labels.adjust} · ${item.name}`} onClose={onClose}>
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={item.id} />
        {/* A recount replaces the figure rather than nudging it: staff enter
            what they counted, and the ledger records the difference. */}
        <Field
          label={labels.quantity}
          name="quantity"
          type="number"
          defaultValue={String(Number(item.quantity))}
          required
        />
        <Field label={labels.reason} name="reason" required />
        <Footer pending={pending} error={state?.error} labels={labels} onClose={onClose} />
      </form>
    </Dialog>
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

function Footer({
  pending,
  error,
  labels,
  onClose,
}: {
  pending: boolean;
  error?: string;
  labels: Labels;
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
