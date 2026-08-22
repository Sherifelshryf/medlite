import { api } from '@/lib/api';
import { getMe, getReference } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { DailyCash, ReportsOverview, YearRow } from '@/lib/types';
import { NoAccess } from '@/components/no-access';
import { Card, CardHeader, EmptyState, PageHeaderCard, StatCard } from '@/components/ui';
import { DailyCashCard } from '../daily-cash';

export const dynamic = 'force-dynamic';

/** Signed percentage, coloured by direction. */
function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-faint">—</span>;
  const up = value >= 0;
  return (
    <span
      className={`text-xs font-bold ${
        up ? 'text-[color:var(--color-brand)]' : 'text-[color:var(--color-danger)]'
      }`}
    >
      {up ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);

  const me = await getMe();
  if (!me.permissions.includes('report:view')) {
    return <NoAccess title={t.reports} message={t.notPermitted} />;
  }

  const [reference, overview, cash, yearly] = await Promise.all([
    getReference(),
    api<ReportsOverview>('/reports/overview?months=6'),
    api<DailyCash>(`/reports/daily${params.date ? `?date=${params.date}` : ''}`),
    api<YearRow[]>('/reports/yearly').catch(() => [] as YearRow[]),
  ]);

  const currency = reference.provider.currency;
  const money = (value: number) => `${value.toLocaleString()} ${currency}`;
  const peak = Math.max(...overview.months.map((m) => m.revenue), 1);

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.reports}
        subtitle={`${overview.months.length} ${t.month.toLowerCase()}s · ${reference.provider.name}`}
      />

      {/* The day's sheet first: it is the one a person acts on before close.
          Monthly and yearly are for looking back. */}
      <DailyCashCard
        cash={cash}
        currency={currency}
        labels={{
          dailyCash: t.dailyReport,
          fromAppointments: t.fromAppointments,
          ofWhichVaccines: t.ofWhichVaccines,
          fromPackages: t.fromPackages,
          sessionsRedeemed: t.sessionsRedeemed,
          outstanding: t.outstanding,
          discountsGiven: t.discountsGiven,
          expectedInRegister: t.expectedInRegister,
          reconcileHint: t.reconcileHint,
          noRevenue: t.noRevenue,
          collectedTotal: t.collectedTotal,
          byCash: t.byCash,
          byCard: t.byCard,
        }}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon="wallet"
          label={t.monthlyRevenue}
          value={overview.current.revenue.toLocaleString()}
          unit={currency}
          note={
            overview.current.revenueChange === null
              ? undefined
              : `${overview.current.revenueChange >= 0 ? '+' : ''}${overview.current.revenueChange.toFixed(1)}% ${t.vsLastMonth}`
          }
          noteTone={
            overview.current.revenueChange !== null && overview.current.revenueChange < 0
              ? 'warn'
              : 'brand'
          }
        />
        <StatCard icon="calendar" iconTone="info" label={t.appointments} value={overview.current.appointments} />
        <StatCard icon="check" label={t.completedVisits} value={overview.current.completed} />
        <StatCard
          icon="warning"
          iconTone="warn"
          label={t.cancelledVisits}
          value={overview.current.cancelled}
        />
      </section>



      <Card className="overflow-hidden">
        <CardHeader icon="chart" title={t.monthlyReport} subtitle={t.vsLastMonth} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                <th className="px-4 py-2.5 text-start">{t.month}</th>
                <th className="px-4 py-2.5 text-end">{t.appointments}</th>
                <th className="px-4 py-2.5 text-end">{t.completedVisits}</th>
                <th className="px-4 py-2.5 text-end">{t.revenue}</th>
                <th className="px-4 py-2.5 text-end">{t.vsLastMonth}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {overview.months.map((row) => (
                <tr key={row.month} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">{row.month}</td>
                  <td className="px-4 py-3 text-end tabular-nums">{row.appointments}</td>
                  <td className="px-4 py-3 text-end tabular-nums">{row.completed}</td>
                  <td className="px-4 py-3 text-end font-semibold tabular-nums">{money(row.revenue)}</td>
                  <td className="px-4 py-3 text-end">
                    <Change value={row.revenueChange} />
                  </td>
                  <td className="w-32 px-4 py-3">
                    {/* A bar rather than a chart library: one comparison, read
                        left to right, and it works in both directions. */}
                    <span className="block h-1.5 overflow-hidden rounded-full bg-canvas">
                      <span
                        className="block h-full rounded-full bg-[color:var(--color-brand)]"
                        style={{ width: `${Math.round((row.revenue / peak) * 100)}%` }}
                      />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {yearly.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader icon="trend" title={t.yearlyReport} subtitle={t.vsLastYear} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                  <th className="px-4 py-2.5 text-start">{t.year}</th>
                  <th className="px-4 py-2.5 text-end">{t.appointments}</th>
                  <th className="px-4 py-2.5 text-end">{t.completedVisits}</th>
                  <th className="px-4 py-2.5 text-end">{t.revenue}</th>
                  <th className="px-4 py-2.5 text-end">{t.vsLastYear}</th>
                </tr>
              </thead>
              <tbody>
                {yearly.map((row) => (
                  <tr key={row.year} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-semibold">{row.year}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{row.appointments}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{row.completed}</td>
                    <td className="px-4 py-3 text-end font-semibold tabular-nums">{money(row.revenue)}</td>
                    <td className="px-4 py-3 text-end">
                      <Change value={row.revenueChange} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader icon="building" title={t.byBranch} />
          {overview.byBranch.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <ul className="divide-y divide-line">
              {overview.byBranch.map((row) => (
                <li key={row.branch.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{row.branch.name}</p>
                    <p className="text-xs text-muted">
                      {row.appointments} {t.appointments.toLowerCase()} · {row.completed}{' '}
                      {t.completedVisits.toLowerCase()}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold tabular-nums">{money(row.revenue)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon="stethoscope" title={t.byDoctor} />
          {overview.byDoctor.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <ul className="divide-y divide-line">
              {overview.byDoctor.map((row) => (
                <li key={row.doctor.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{row.doctor.fullName}</p>
                    <p className="truncate text-xs text-muted">
                      {row.doctor.specialty ?? '—'} · {row.appointments} {t.completedVisits.toLowerCase()}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold tabular-nums">{money(row.revenue)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
