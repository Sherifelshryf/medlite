import Link from 'next/link';
import { api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict, STATUS_LABEL } from '@/lib/i18n';
import { formatTime, getTimezone, providerToday } from '@/lib/format';
import type { Appointment, Paged } from '@/lib/types';
import { Avatar, EmptyState, Panel, StatusBadge } from '@/components/ui';
import { PageHeader } from '../page-header';
import { Filters } from './filters';

export const dynamic = 'force-dynamic';

const STATUSES = ['SCHEDULED', 'WAITING', 'IN_CLINIC', 'DONE', 'CANCELLED', 'NO_SHOW'];

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);

  const timeZone = await getTimezone();
  const date = params.date ?? providerToday(timeZone);
  const query = new URLSearchParams({ date, pageSize: '50' });
  if (params.status) query.set('status', params.status);
  if (params.q) query.set('q', params.q);

  const appointments = await api<Paged<Appointment>>(`/appointments?${query}`);

  return (
    <>
      <PageHeader
        title={t.reservations}
        context={t.reservations}
        action={
          <Link
            href="/reservations/new"
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
          >
            + {t.newAppointment}
          </Link>
        }
      />

      <main className="space-y-4 p-6">
        <Filters
          date={date}
          status={params.status ?? ''}
          q={params.q ?? ''}
          statuses={STATUSES.map((value) => ({ value, label: STATUS_LABEL[value][locale] }))}
          labels={{ date: t.date, allStatuses: t.allStatuses, search: t.searchPatients }}
        />

        <Panel title={t.reservations} subtitle={`${appointments.total} ${t.appointments} · ${date}`}>
          {appointments.items.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-xs tracking-wide text-muted uppercase">
                    <th className="px-5 py-2.5 text-start font-medium">{t.time}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.patient}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.doctor}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.clinic}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.visitType}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.fee}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.items.map((appointment) => (
                    <tr key={appointment.id} className="border-b border-line last:border-0 hover:bg-canvas">
                      <td className="px-5 py-3 font-medium tabular-nums">
                        {formatTime(appointment.scheduledAt, timeZone, locale)}
                      </td>
                      <td className="px-5 py-3">
                        <Link
                          href={`/patients/${appointment.patient.id}`}
                          className="flex items-center gap-2.5 hover:underline"
                        >
                          <Avatar name={appointment.patient.fullName} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{appointment.patient.fullName}</p>
                            <p className="truncate text-xs text-muted">{appointment.patient.mobile}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-5 py-3">{appointment.doctor.fullName}</td>
                      <td className="px-5 py-3 text-muted">{appointment.clinic.name}</td>
                      <td className="px-5 py-3 text-muted">{appointment.visitType?.name ?? '—'}</td>
                      <td className="px-5 py-3 tabular-nums">
                        {appointment.fee ? Number(appointment.fee).toLocaleString() : '—'}
                      </td>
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
      </main>
    </>
  );
}
