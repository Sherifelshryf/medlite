import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime, getMe, getReference, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { AuthUser, InventoryCategory, InventoryItem, InventoryUsageRow } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Card, CardHeader, Code, EmptyState, PageHeaderCard, StatCard } from '@/components/ui';
import { InventoryFilters } from './filters';
import { ItemPanel } from './item-panel';

export const dynamic = 'force-dynamic';

const STOCK_STYLE: Record<string, string> = {
  IN_STOCK: 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]',
  LOW: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  OUT: 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]',
};

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.categoryId) query.set('categoryId', params.categoryId);
  if (params.stock) query.set('stock', params.stock);
  if (params.archived === 'true') query.set('includeArchived', 'true');

  const [me, reference, list, categories] = await Promise.all([
    getMe(),
    getReference(),
    api<{ items: InventoryItem[]; total: number; alerts: number }>(`/inventory?${query}`),
    api<InventoryCategory[]>('/inventory/categories'),
  ]);

  const canManage = me.permissions.includes('inventory:manage');
  const selectedId = params.selected ?? list.items[0]?.id;
  const selected = selectedId ? list.items.find((item) => item.id === selectedId) : undefined;

  const usage = selected
    ? await api<{ items: InventoryUsageRow[]; total: number }>(
        `/inventory/${selected.id}/usage?pageSize=25`,
      ).catch(() => ({ items: [], total: 0 }))
    : { items: [], total: 0 };

  const currency = reference.provider.currency;
  const stockValue = list.items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unitPrice ?? 0),
    0,
  );

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.inventory}
        subtitle={`${list.total} ${t.inventoryItems.toLowerCase()}`}
        action={
          canManage ? (
            <ItemPanel
              mode="create"
              categories={categories.map((c) => ({ id: c.id, name: c.name }))}
              branches={reference.branches.map((b) => ({ id: b.id, name: b.name }))}
              currency={currency}
              labels={panelLabels(t)}
            />
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-bold text-muted">
              <Icon name="shield" className="h-3.5 w-3.5" />
              {t.readOnly}
            </span>
          )
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon="box" label={t.inventoryItems} value={list.total} />
        <StatCard
          icon="warning"
          iconTone="warn"
          label={t.needsAttention}
          value={list.alerts}
          note={list.alerts > 0 ? t.lowStock : undefined}
          noteTone="warn"
        />
        <StatCard
          icon="wallet"
          label={t.stockLevel}
          value={stockValue.toLocaleString()}
          unit={currency}
        />
        <StatCard icon="package" iconTone="violet" label={t.allCategories} value={categories.length} />
      </section>

      <Card className="p-3">
        <InventoryFilters
          q={params.q ?? ''}
          categoryId={params.categoryId ?? ''}
          stock={params.stock ?? ''}
          archived={params.archived === 'true'}
          categories={categories.map((c) => ({ value: c.id, label: `${c.name} (${c._count.items})` }))}
          labels={{
            search: t.search,
            allCategories: t.allCategories,
            allStock: t.allStock,
            inStock: t.inStockLabel,
            low: t.lowStock,
            out: t.outOfStock2,
            archived: t.archived,
          }}
        />
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          {list.items.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                    <th className="px-4 py-2.5 text-start">{t.inventoryItems}</th>
                    <th className="px-4 py-2.5 text-start">{t.category}</th>
                    <th className="px-4 py-2.5 text-end">{t.stockLevel}</th>
                    <th className="px-4 py-2.5 text-end">{t.unitPrice}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((item) => {
                    const active = item.id === selectedId;
                    const href = `/inventory?${new URLSearchParams({
                      ...(params.q ? { q: params.q } : {}),
                      ...(params.categoryId ? { categoryId: params.categoryId } : {}),
                      ...(params.stock ? { stock: params.stock } : {}),
                      ...(params.archived === 'true' ? { archived: 'true' } : {}),
                      selected: item.id,
                    })}`;

                    return (
                      <tr
                        key={item.id}
                        className={
                          active
                            ? 'border-b border-line bg-[color:var(--color-brand-soft)]'
                            : 'border-b border-line last:border-0 hover:bg-subtle'
                        }
                      >
                        <td className="px-4 py-3">
                          <Link prefetch={false} href={href} className="block">
                            <span className="flex items-center gap-2">
                              <span className="font-semibold">{item.name}</span>
                              {item.archivedAt && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                                  {t.archived}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                              {item.sku && <Code>{item.sku}</Code>}
                              {item.location}
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-muted">{item.category?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-end">
                          <span
                            className={`inline-block rounded-md px-2 py-1 text-xs font-bold whitespace-nowrap ${STOCK_STYLE[item.stockState]}`}
                          >
                            {Number(item.quantity)} {item.unit}
                          </span>
                          {item.reorderLevel && (
                            <p className="mt-0.5 text-[11px] text-faint">
                              {t.reorderAt} {Number(item.reorderLevel)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-end tabular-nums">
                          {item.unitPrice ? `${Number(item.unitPrice).toLocaleString()} ${currency}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {selected ? (
          <div className="space-y-4">
            <Card>
              <CardHeader
                icon="box"
                title={selected.name}
                subtitle={selected.category?.name ?? undefined}
                action={
                  <span
                    className={`rounded-md px-2 py-1 text-xs font-bold ${STOCK_STYLE[selected.stockState]}`}
                  >
                    {Number(selected.quantity)} {selected.unit}
                  </span>
                }
              />
              <dl className="divide-y divide-line px-5">
                <Row label={t.sku} value={selected.sku ?? '—'} />
                <Row label={t.location} value={selected.location ?? '—'} />
                <Row
                  label={t.unitPrice}
                  value={selected.unitPrice ? `${Number(selected.unitPrice).toLocaleString()} ${currency}` : '—'}
                />
                <Row label={t.reorderAt} value={selected.reorderLevel ? String(Number(selected.reorderLevel)) : '—'} />
                <Row label={t.batch} value={selected.batchNumber ?? '—'} />
                <Row label={t.expiry} value={selected.expiresAt ? selected.expiresAt.slice(0, 10) : '—'} />
              </dl>

              {canManage && (
                <div className="flex flex-wrap gap-2 border-t border-line p-4">
                  <ItemPanel
                    mode="edit"
                    item={selected}
                    categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                    branches={reference.branches.map((b) => ({ id: b.id, name: b.name }))}
                    currency={currency}
                    labels={panelLabels(t)}
                  />
                </div>
              )}
            </Card>

            <Card>
              <CardHeader icon="clock" title={t.usageHistory} subtitle={`${usage.total}`} />
              {usage.items.length === 0 ? (
                <EmptyState message={t.noResults} />
              ) : (
                <ul className="divide-y divide-line">
                  {usage.items.map((row) => (
                    <li key={row.id} className="px-5 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`mono rounded px-1.5 py-0.5 font-bold ${
                            row.movement === 'CONSUME'
                              ? 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]'
                              : row.movement === 'ADD'
                                ? 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]'
                                : 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]'
                          }`}
                        >
                          {row.movement === 'CONSUME' ? '−' : row.movement === 'ADD' ? '+' : '='}
                          {Number(row.quantity)}
                        </span>
                        <span className="flex-1 truncate text-xs text-muted">
                          {row.appointment
                            ? `${row.appointment.patient.fullName} · ${row.appointment.doctor.fullName}`
                            : (row.reason ?? '—')}
                        </span>
                        <span className="mono shrink-0 text-faint">
                          {t.balanceAfter} {Number(row.balanceAfter)}
                        </span>
                      </div>
                      {/* Formatted, not sliced: a raw ISO string is UTC and
                          24-hour, neither of which is what staff read. */}
                      <p className="mono mt-0.5 text-faint">
                        {formatDateTime(row.recordedAt, timeZone, locale)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader icon="box" title={t.details} />
            <EmptyState message={t.noResults} />
          </Card>
        )}
      </div>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="text-end text-sm font-semibold">{value}</dd>
    </div>
  );
}

function panelLabels(t: ReturnType<typeof dict>) {
  return {
    addItem: t.addItem,
    editItem: t.editItem,
    restock: t.restock,
    adjust: t.adjust,
    archive: t.archive,
    restore: t.restore,
    name: t.inventoryItems,
    category: t.category,
    sku: t.sku,
    unit: t.stockLevel,
    location: t.location,
    unitPrice: t.unitPrice,
    quantity: t.quantity,
    reorderAt: t.reorderAt,
    batch: t.batch,
    expiry: t.expiry,
    reason: t.reason,
    save: t.save,
    cancel: t.cancel2,
  };
}
