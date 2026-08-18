import Link from 'next/link';
import { api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { formatTime, getTimezone, providerToday } from '@/lib/format';
import type { Appointment, DaySummary, Paged, PatientSummary } from '@/lib/types';
import { Avatar, EmptyState, Panel, StatusBadge } from '@/components/ui';
import { PageHeader } from './page-header';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const locale = await readLocale();
  const t = dict(locale);

  const timeZone = await getTimezone();
  const [summary, today, patients] = await Promise.all([
    api<DaySummary>('/appointments/summary'),
    api<Paged<Appointment>>(`/appointments?date=${providerToday(timeZone)}&pageSize=8`),
    api<Paged<PatientSummary>>('/patients?pageSize=100'),
  ]);

  // Insurance expiry is one of the alerts the brief calls for on the dashboard.
  const soon = Date.now() + 30 * 86_400_000;
  const expiring = patients.items.filter(
    (p) => p.insuranceExpiry && new Date(p.insuranceExpiry).getTime() < soon,
  );

  const stats = [
    { label: t.total, value: summary.total, tone: 'text-ink' },
    { label: t.waiting, value: summary.waiting, tone: 'text-[color:var(--color-status-waiting)]' },
    { label: t.inClinic, value: summary.inClinic, tone: 'text-[color:var(--color-status-clinic)]' },
    { label: t.done, value: summary.done, tone: 'text-[color:var(--color-status-done)]' },
    { label: t.cancelled, value: summary.cancelled, tone: 'text-[color:var(--color-status-cancelled)]' },
    { label: t.freeRooms, value: `${summary.freeRooms}/${summary.totalRooms}`, tone: 'text-ink' },
  ];

  const progress = summary.total ? Math.round((summary.done / summary.total) * 100) : 0;

  return (
    <>
      <PageHeader
        title={t.dashboard}
        context={summary.date}
        action={
          <Link
            href="/reservations/new"
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
          >
            + {t.newAppointment}
          </Link>
        }
      />

      <main className="space-y-5 p-6">
        <section>
          <p className="mb-3 text-xs font-medium tracking-wide text-muted uppercase">
            {t.todayAtAGlance}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {stats.map((stat) => (
              <article key={stat.label} className="rounded-xl border border-line bg-surface p-4">
                <p className={`text-2xl font-semibold tracking-tight ${stat.tone}`}>{stat.value}</p>
                <p className="mt-1 text-sm text-muted">{stat.label}</p>
              </article>
            ))}
          </div>
        </section>

        <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
          <Panel
            title={t.todaysAppointments}
            subtitle={`${summary.total} ${t.appointments}`}
            action={
              <Link href="/reservations" className="text-sm font-medium text-brand hover:underline">
                {t.reservations} →
              </Link>
            }
          >
            {today.items.length === 0 ? (
              <EmptyState message={t.noResults} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-start text-xs tracking-wide text-muted uppercase">
                      <th className="px-5 py-2.5 text-start font-medium">{t.time}</th>
                      <th className="px-5 py-2.5 text-start font-medium">{t.patient}</th>
                      <th className="px-5 py-2.5 text-start font-medium">{t.doctor}</th>
                      <th className="px-5 py-2.5 text-start font-medium">{t.visitType}</th>
                      <th className="px-5 py-2.5 text-start font-medium">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {today.items.map((appointment) => (
                      <tr key={appointment.id} className="border-b border-line last:border-0">
                        <td className="px-5 py-3 font-medium tabular-nums">
                          {formatTime(appointment.scheduledAt, timeZone, locale)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={appointment.patient.fullName} />
                            <div className="min-w-0">
                              <p className="truncate font-medium">{appointment.patient.fullName}</p>
                              <p className="truncate text-xs text-muted">{appointment.patient.mobile}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium">{appointment.doctor.fullName}</p>
                          <p className="text-xs text-muted">{appointment.clinic.name}</p>
                        </td>
                        <td className="px-5 py-3 text-muted">{appointment.visitType?.name ?? '—'}</td>
                        <td className="px-5 py-3">
                          <StatusBadge status={appointment.status} locale={locale} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className="space-y-5">
            <Panel title={t.dailyInsights}>
              <div className="p-5">
                <div className="flex items-end justify-between">
                  <p className="text-3xl font-semibold tracking-tight">
                    {summary.done}
                    <span className="text-base font-normal text-muted">
                      {' '}
                      {t.of} {summary.total}
                    </span>
                  </p>
                  <p className="text-sm text-muted">{progress}%</p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${progress}%` }} />
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted">{t.completed}</dt>
                    <dd className="font-medium">{summary.done}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">{t.remaining}</dt>
                    <dd className="font-medium">{summary.remaining}</dd>
                  </div>
                </dl>
              </div>
            </Panel>

            <Panel title={t.doctorActivity}>
              {summary.doctorActivity.length === 0 ? (
                <EmptyState message={t.noResults} />
              ) : (
                <ul className="divide-y divide-line">
                  {summary.doctorActivity.map((row) => (
                    <li key={row.doctor.id} className="flex items-center gap-3 px-5 py-3">
                      <Avatar name={row.doctor.fullName} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{row.doctor.fullName}</p>
                        <p className="truncate text-xs text-muted">{row.doctor.specialty ?? '—'}</p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">{row.appointments}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        {expiring.length > 0 && (
          <section className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-200 font-bold text-amber-900">
              !
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-amber-900">
                {expiring.length} {t.insuranceExpiring}
              </p>
            </div>
            <Link
              href="/patients"
              className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-amber-900 ring-1 ring-amber-300"
            >
              {t.reviewPatients} →
            </Link>
          </section>
        )}
      </main>
    </>
  );
}
