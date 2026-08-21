import Link from 'next/link';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { formatTime, getMe, getReference, getTimezone, providerToday } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict, DOCTOR_STATUS_LABEL } from '@/lib/i18n';
import type { Appointment, AuthUser, DaySummary, DoctorRow, Paged, PatientSummary } from '@/lib/types';
import { Icon } from '@/components/icons';
import {
  Avatar,
  Card,
  CardHeader,
  Code,
  DeliveryTag,
  EmptyState,
  PageHeaderCard,
  PriorityBadge,
  StatCard,
  StatusPill,
} from '@/components/ui';
import { QueueAction } from './queue-actions';

export const dynamic = 'force-dynamic';

const DOCTOR_STATUS_STYLE: Record<string, string> = {
  IN_SESSION: 'bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]',
  AVAILABLE: 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]',
  ON_BREAK: 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  OFF_DUTY: 'bg-slate-100 text-slate-500',
};

export default async function DashboardPage() {
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();
  const today = providerToday(timeZone);

  // A doctor's day is their own list, not the whole clinic's.
  const me = await getMe();
  if (me.doctorId && !me.permissions.includes('user:manage')) {
    redirect('/my-clinic');
  }

  const [reference, summary, day, patients, doctors] = await Promise.all([
    getReference(),
    api<DaySummary>('/appointments/summary'),
    api<Paged<Appointment>>(`/appointments?date=${today}&pageSize=50`),
    api<Paged<PatientSummary>>('/patients?pageSize=100'),
    api<DoctorRow[]>('/doctors').catch(() => [] as DoctorRow[]),
  ]);

  // The queue is the day's live work: everyone not yet finished or cancelled.
  const RANK: Record<string, number> = { EMERGENCY: 0, URGENT: 1, FOLLOW_UP: 2, ROUTINE: 3 };
  const queue = day.items
    .filter((a) => ['WAITING', 'IN_CLINIC', 'SCHEDULED'].includes(a.status))
    .sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.scheduledAt.localeCompare(b.scheduledAt));
  const onDuty = doctors.filter((d) => d.status !== 'OFF_DUTY');
  const availableNow = doctors.filter((d) => d.status === 'AVAILABLE');

  const soon = Date.now() + 30 * 86_400_000;
  const expiring = patients.items.filter(
    (p) => p.insuranceExpiry && new Date(p.insuranceExpiry).getTime() < soon,
  );

  const progress = summary.total ? Math.round((summary.done / summary.total) * 100) : 0;
  const currency = reference.provider.currency;
  const labels = { checkIn: t.checkIn, startVisit: t.startVisit, complete: t.complete };

  const dateLabel = new Date(`${today}T12:00:00Z`).toLocaleDateString(
    locale === 'ar' ? 'ar-EG' : 'en-GB',
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  );

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={reference.provider.name}
        subtitle={t.todayAtAGlance}
        chip={
          <span className="flex flex-wrap items-center gap-2">
            <Code>{reference.provider.timezone}</Code>
            <span className="text-xs font-medium text-muted">{dateLabel}</span>
          </span>
        }
        action={
          <Link prefetch={false}
            href="/reservations/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
          >
            <Icon name="plus" className="h-4 w-4" />
            {t.newAppointment}
          </Link>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon="calendar"
          label={t.todaysAppointments2}
          value={summary.total}
          note={`${summary.done} ${t.completedToday}`}
          noteTone="brand"
          progress={progress}
        />
        <StatCard
          icon="users"
          iconTone="info"
          label={t.registeredPatients}
          value={summary.patientsTotal}
          note={`+${summary.patientsThisMonth} ${t.thisMonth}`}
          noteTone="info"
        />
        <StatCard
          icon="stethoscope"
          iconTone="violet"
          label={t.onDutyDoctors}
          value={`${onDuty.length}/${doctors.length}`}
          note={`${availableNow.length} ${t.available}`}
          noteTone="muted"
        />
        <StatCard
          icon="wallet"
          label={t.todaysRevenue}
          value={summary.revenue.toLocaleString()}
          unit={currency}
          note={t.collected}
          noteTone="brand"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              icon="clock"
              title={t.liveQueue}
              subtitle={`${summary.waiting} ${t.waitingForConsultation} · ${summary.inClinic} ${t.currentlyInConsultation}`}
              action={
                <Link prefetch={false}
                  href="/reservations"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[color:var(--color-brand)] hover:underline"
                >
                  {t.viewAll}
                  <Icon name="arrow" className="h-3 w-3" />
                </Link>
              }
            />

            {queue.length === 0 ? (
              <EmptyState
                message={summary.total === 0 ? t.clinicClosed : t.noQueue}
                hint={summary.total === 0 ? t.nextWorkingDay : undefined}
              />
            ) : (
              <ul className="divide-y divide-line">
                {queue.map((appointment) => (
                  <li key={appointment.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <span className="w-14 shrink-0 text-sm font-bold tabular-nums">
                      {formatTime(appointment.scheduledAt, timeZone, locale)}
                    </span>
                    <Avatar name={appointment.patient.fullName} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link prefetch={false}
                          href={`/patients?selected=${appointment.patient.id}`}
                          className="truncate text-sm font-semibold hover:underline"
                        >
                          {appointment.patient.fullName}
                        </Link>
                        <Code>{appointment.patient.code}</Code>
                        <PriorityBadge priority={appointment.priority} locale={locale} />
                        <DeliveryTag mode={appointment.deliveryMode} locale={locale} />
                      </div>
                      <p className="truncate text-xs text-muted">
                        {appointment.doctor.fullName} · {appointment.clinic.name}
                        {appointment.visitType ? ` · ${appointment.visitType.name}` : ''}
                      </p>
                    </div>

                    <StatusPill status={appointment.status} locale={locale} />
                    <QueueAction id={appointment.id} status={appointment.status} labels={labels} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat
              label={t.peakClinicHour}
              value={summary.peakHour ? `${summary.peakHour.from}–${summary.peakHour.to}` : t.noData}
              note={summary.peakHour ? `${summary.peakHour.count} ${t.appointments}` : undefined}
            />
            <MiniStat
              label={t.avgWaitTime}
              value={summary.averageWaitMin === null ? t.noData : `${summary.averageWaitMin} ${t.minutes}`}
            />
            <MiniStat
              label={t.roomsInUse}
              value={`${summary.totalRooms - summary.freeRooms}/${summary.totalRooms}`}
              note={`${summary.freeRooms} ${t.freeRooms.toLowerCase()}`}
            />
            <MiniStat label={t.completionRate} value={`${progress}%`} note={`${summary.remaining} ${t.remaining.toLowerCase()}`} />
          </section>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader icon="stethoscope" title={t.doctorRoster} subtitle={`${onDuty.length}/${doctors.length}`} />
            {doctors.length === 0 ? (
              <EmptyState message={t.noResults} />
            ) : (
              <ul className="divide-y divide-line">
                {doctors.map((doctor) => (
                  <li key={doctor.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={doctor.fullName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{doctor.fullName}</p>
                      <p className="truncate text-xs text-muted">{doctor.specialty ?? '—'}</p>
                    </div>
                    <span
                      className={`rounded-md px-2 py-1 text-[11px] font-bold whitespace-nowrap ${DOCTOR_STATUS_STYLE[doctor.status]}`}
                    >
                      {DOCTOR_STATUS_LABEL[doctor.status][locale]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader icon="warning" title={t.priorityAlerts} />
            <div className="space-y-3 p-4">
              {summary.waiting > 0 && (
                <Alert
                  tone="warn"
                  title={`${summary.waiting} ${t.waitingForConsultation}`}
                  body={queue
                    .filter((a) => a.status === 'WAITING')
                    .slice(0, 2)
                    .map((a) => a.patient.fullName)
                    .join(', ')}
                  href="/reservations?status=WAITING"
                  cta={t.viewAll}
                />
              )}

              {expiring.length > 0 && (
                <Alert
                  tone="danger"
                  title={`${expiring.length} ${expiring.length === 1 ? t.insuranceExpiringOne : t.insuranceExpiring}`}
                  body={expiring.slice(0, 2).map((p) => p.fullName).join(', ')}
                  href="/patients"
                  cta={t.reviewPatients}
                />
              )}

              {summary.waiting === 0 && expiring.length === 0 && (
                <p className="py-6 text-center text-sm text-muted">{t.noResults}</p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}

function MiniStat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <article className="card px-4 py-3">
      <p className="text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
      <p className="mt-1 text-lg font-bold tracking-tight">{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </article>
  );
}

function Alert({
  tone,
  title,
  body,
  href,
  cta,
}: {
  tone: 'warn' | 'danger';
  title: string;
  body: string;
  href: string;
  cta: string;
}) {
  const styles =
    tone === 'warn'
      ? 'border-amber-200 bg-[color:var(--color-warn-soft)]'
      : 'border-red-200 bg-[color:var(--color-danger-soft)]';
  const text = tone === 'warn' ? 'text-[color:var(--color-warn)]' : 'text-[color:var(--color-danger)]';

  return (
    <div className={`rounded-lg border p-3 ${styles}`}>
      <div className="flex items-start gap-2">
        <span className={text}>
          <Icon name="warning" className="mt-0.5 h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold ${text}`}>{title}</p>
          {body && <p className="mt-0.5 truncate text-xs text-body">{body}</p>}
          <Link prefetch={false} href={href} className={`mt-1.5 inline-block text-xs font-bold hover:underline ${text}`}>
            {cta} →
          </Link>
        </div>
      </div>
    </div>
  );
}
