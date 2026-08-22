import { api } from '@/lib/api';
import { formatDateTime, getMe, getReference, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { PackageAssignment, PackageRow, Paged, PatientSummary } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Card, CardHeader, Code, EmptyState, PageHeaderCard, StatCard } from '@/components/ui';
import { AssignDialog, InvoicePaidButton, PackageDialog, RemovePackageButton } from './controls';

export const dynamic = 'force-dynamic';

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  const [me, reference, list, invoices, patients] = await Promise.all([
    getMe(),
    getReference(),
    api<PackageRow[]>(`/packages${params.archived === 'true' ? '?includeInactive=true' : ''}`),
    api<PackageAssignment[]>('/packages/assignments'),
    api<Paged<PatientSummary>>('/patients?pageSize=100'),
  ]);

  const canManage = me.permissions.includes('package:manage');
  const canAssign = me.permissions.includes('package:assign');
  const currency = reference.provider.currency;

  const outstanding = invoices.filter((invoice) => !invoice.isPaid);
  const revenue = invoices
    .filter((invoice) => invoice.isPaid)
    .reduce((sum, invoice) => sum + Number(invoice.amount), 0);

  const dialogLabels = {
    addPackage: t.addPackage,
    editPackage: t.editPackage,
    name: t.packagesTitle,
    clinic: t.clinic,
    doctor: t.doctor,
    sessions: t.sessions,
    price: t.fee,
    validity: t.validity,
    days: t.days,
    save: t.save,
    cancel: t.cancel2,
    assign: t.assignPackage,
    patient: t.patient,
    amount: t.amount,
    markPaid: t.markPaid,
    selectOne: t.selectOne,
    howPaid: t.howWasItPaid,
    cash: t.payInCash,
    card: t.payByCard,
  };

  const paymentLabels = {
    howWasItPaid: t.howWasItPaid,
    cash: t.payInCash,
    card: t.payByCard,
    cardGoesToBank: t.cardGoesToBank,
    cancel: t.cancel2,
  };

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.packagesTitle}
        subtitle={`${list.length} · ${invoices.length} ${t.invoices.toLowerCase()}`}
        action={
          <div className="flex flex-wrap gap-2">
            {canAssign && (
              <AssignDialog
                packages={list.filter((p) => p.isActive).map((p) => ({
                  id: p.id,
                  name: p.name,
                  price: Number(p.price),
                  sessions: p.sessionCount,
                }))}
                patients={patients.items.map((p) => ({ id: p.id, label: `${p.fullName} · ${p.code}` }))}
                currency={currency}
                labels={dialogLabels}
              />
            )}
            {canManage && (
              <PackageDialog
                mode="create"
                clinics={reference.clinics.map((c) => ({ id: c.id, name: c.name }))}
                doctors={reference.doctors.map((d) => ({ id: d.id, name: d.fullName }))}
                currency={currency}
                labels={dialogLabels}
              />
            )}
          </div>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon="package" label={t.packagesTitle} value={list.filter((p) => p.isActive).length} />
        <StatCard icon="wallet" label={t.paid} value={revenue.toLocaleString()} unit={currency} />
        <StatCard
          icon="warning"
          iconTone="warn"
          label={t.unpaid}
          value={outstanding.length}
          note={outstanding.length ? `${outstanding.reduce((s, i) => s + Number(i.amount), 0).toLocaleString()} ${currency}` : undefined}
          noteTone="warn"
        />
        <StatCard icon="users" iconTone="info" label={t.invoices} value={invoices.length} />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader icon="package" title={t.packagesTitle} subtitle={`${list.length}`} />
          {list.length === 0 ? (
            <EmptyState message={t.noPackages2} />
          ) : (
            <ul className="divide-y divide-line">
              {list.map((row) => (
                <li key={row.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold">
                        {row.name}
                        {!row.isActive && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                            {t.packageInactive}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {row.clinic?.name ?? t.allClinics}
                        {row.doctor ? ` · ${row.doctor.fullName}` : ''}
                        {row.validityDays ? ` · ${row.validityDays} ${t.days}` : ''}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-bold tabular-nums">
                        {Number(row.price).toLocaleString()} {currency}
                      </p>
                      <p className="text-xs text-muted">
                        {row.sessionCount} {t.sessions.toLowerCase()}
                      </p>
                    </div>
                  </div>

                  {canManage && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <PackageDialog
                        mode="edit"
                        item={row}
                        clinics={reference.clinics.map((c) => ({ id: c.id, name: c.name }))}
                        doctors={reference.doctors.map((d) => ({ id: d.id, name: d.fullName }))}
                        currency={currency}
                        labels={dialogLabels}
                      />
                      {row.isActive && (
                        <RemovePackageButton id={row.id} label={t.removePackage} />
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon="wallet" title={t.invoices} subtitle={`${invoices.length}`} />
          {invoices.length === 0 ? (
            <EmptyState message={t.noInvoices} />
          ) : (
            <ul className="divide-y divide-line">
              {invoices.map((invoice) => (
                <li key={invoice.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2">
                        <Code>{invoice.invoiceCode}</Code>
                        <span className="truncate font-semibold">{invoice.patient.fullName}</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {invoice.package.name} · {formatDateTime(invoice.createdAt, timeZone, locale)}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-bold tabular-nums">
                        {Number(invoice.amount).toLocaleString()} {currency}
                      </p>
                      <span
                        className={`text-[11px] font-bold ${
                          invoice.isPaid
                            ? 'text-[color:var(--color-brand)]'
                            : 'text-[color:var(--color-warn)]'
                        }`}
                      >
                        {invoice.isPaid ? t.paid : t.unpaid}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {/* Sessions come from the usage ledger, so this cannot drift
                        from the appointments that actually consumed them. */}
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                      <Icon name="clock" className="h-3.5 w-3.5" />
                      {invoice.sessionsRemaining} {t.sessionsLeftOf} {invoice.sessionsTotal}
                    </span>
                    {invoice.sessionsUsed > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[color:var(--color-violet-soft)] px-2 py-0.5 text-[11px] font-bold text-[color:var(--color-violet)]">
                        <Icon name="check" className="h-3 w-3" />
                        {invoice.sessionsUsed} {t.sessionsUsedLabel}
                      </span>
                    )}
                    {invoice.isExpired && (
                      <span className="rounded bg-[color:var(--color-danger-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[color:var(--color-danger)]">
                        {t.expired}
                      </span>
                    )}
                    {canAssign && (
                      <InvoicePaidButton
                        id={invoice.id}
                        paid={invoice.isPaid}
                        method={invoice.paymentMethod}
                        labels={{
                          markPaid: t.markPaid,
                          markUnpaid: t.markUnpaid,
                          cash: t.byCash,
                          card: t.byCard,
                        }}
                        paymentLabels={paymentLabels}
                      />
                    )}
                  </div>

                  {/* Every session that has been spent, and on what. Without
                      this a patient asking where their sessions went could
                      only be answered from the appointment list. */}
                  {invoice.sessionsUsed > 0 && (
                    <details className="mt-2 rounded-lg border border-line bg-subtle px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-muted">
                        {t.sessionsUsedTitle} · {invoice.sessionsUsed}
                      </summary>
                      <ul className="mt-2 space-y-1.5">
                        {invoice.usages.map((usage) => (
                          <li key={usage.id} className="flex flex-wrap justify-between gap-2 text-xs">
                            <span className="font-medium">
                              {usage.appointment
                                ? `${usage.appointment.doctor.fullName} · ${usage.appointment.clinic.name}`
                                : t.sessionsUsedTitle}
                            </span>
                            <span className="text-muted tabular-nums">
                              {formatDateTime(usage.usedAt, timeZone, locale)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
