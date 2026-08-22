import Link from 'next/link';
import { api } from '@/lib/api';
import { getMe, getReference } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict, DOCTOR_STATUS_LABEL, type Locale } from '@/lib/i18n';
import type { DoctorRow, ScheduleWindow } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Avatar, Card, EmptyState, PageHeaderCard } from '@/components/ui';
import { DoctorDialog, type DoctorDialogLabels } from './doctor-dialog';
import { RemoveDoctorButton } from './remove-doctor';
import { DoctorFilters } from './filters';

export const dynamic = 'force-dynamic';

const STATUS_STYLE: Record<string, string> = {
  IN_SESSION: 'border-blue-200 bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]',
  AVAILABLE: 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]',
  ON_BREAK: 'border-amber-200 bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
  OFF_DUTY: 'border-line bg-slate-100 text-slate-500',
};

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Working hours read on a 12-hour clock, like every other time shown. */
const minutes = (value: number, locale: Locale) =>
  value >= 24 * 60
    ? '12:00 am'
    : new Date(Date.UTC(2000, 0, 1, Math.floor(value / 60), value % 60)).toLocaleTimeString(
        locale === 'ar' ? 'ar-EG' : 'en-GB',
        { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: true },
      );

/** Collapses a week of windows into one line when every working day matches. */
function hoursSummary(schedules: ScheduleWindow[], locale: Locale, allDay: string): string {
  if (schedules.length === 0) return '—';
  // Midnight to midnight is worth saying in words rather than as a span.
  if (schedules.every((s) => s.startMinute === 0 && s.endMinute >= 24 * 60)) return allDay;

  const spans = new Set(
    schedules.map((s) => `${minutes(s.startMinute, locale)} – ${minutes(s.endMinute, locale)}`),
  );
  return spans.size === 1 ? [...spans][0] : `${spans.size} patterns`;
}

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);

  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.clinicId) query.set('clinicId', params.clinicId);

  const [me, reference, doctors] = await Promise.all([
    getMe(),
    getReference(),
    api<DoctorRow[]>(`/doctors?${query}`),
  ]);

  const canManage = me.permissions.includes('doctor:manage');
  const canRemove = me.permissions.includes('doctor:delete');
  const dialogLabels: DoctorDialogLabels = {
    addDoctor: t.addDoctor,
    editDoctor: t.editDoctor,
    doctorName: t.doctorName,
    specialty: t.specialty,
    clinic: t.clinic,
    employment: t.employment,
    fullTime: t.fullTime,
    partTime: t.partTime,
    consultationFee: t.consultationFee,
    signIn: t.signIn2,
    tempPassword: t.tempPassword,
    loginHint: t.loginHint,
    openAllHours: t.openAllHours,
    save: t.save,
    cancel: t.cancel2,
  };
  const clinicOptions = reference.clinics.map((c) => ({ id: c.id, name: c.name }));

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.doctors}
        subtitle={`${doctors.length} · ${doctors.filter((d) => d.status !== 'OFF_DUTY').length} ${t.onDutyDoctors.toLowerCase()}`}
        action={
          canManage ? (
            <DoctorDialog
              mode="create"
              clinics={clinicOptions}
              currency={reference.provider.currency}
              labels={dialogLabels}
            />
          ) : undefined
        }
      />

      <Card className="p-3">
        <DoctorFilters
          q={params.q ?? ''}
          clinicId={params.clinicId ?? ''}
          clinics={reference.clinics.map((c) => ({ value: c.id, label: c.name }))}
          labels={{ search: t.search, allDepartments: t.allDepartments }}
        />
      </Card>

      {doctors.length === 0 ? (
        <Card>
          <EmptyState message={t.noResults} />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {doctors.map((doctor) => {
            const workDays = new Set(doctor.schedules.map((s) => s.dayOfWeek));
            const withBreak = doctor.schedules.find((s) => s.breakStartMin !== null);

            return (
              <Card key={doctor.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <Avatar name={doctor.fullName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{doctor.fullName}</p>
                    <p className="truncate text-sm text-[color:var(--color-brand)]">
                      {doctor.specialty ?? '—'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-bold ${STATUS_STYLE[doctor.status]}`}
                  >
                    {DOCTOR_STATUS_LABEL[doctor.status][locale]}
                  </span>
                </div>

                <dl className="mt-4 divide-y divide-line rounded-lg bg-subtle px-3">
                  <Row label={t.clinic} value={doctor.clinic?.name ?? '—'} />
                  <Row
                    label={t.employment}
                    value={doctor.employmentType === 'FULL_TIME' ? t.fullTime : t.partTime}
                  />
                  <Row label={t.workingHours} value={hoursSummary(doctor.schedules, locale, t.openAllHours)} />
                  {withBreak && (
                    <Row
                      label="Break"
                      value={`${minutes(withBreak.breakStartMin!, locale)} – ${minutes(withBreak.breakEndMin!, locale)}`}
                    />
                  )}
                </dl>

                {/* Which days of the week this doctor actually works. */}
                <div className="mt-3 flex items-center gap-1.5">
                  {DAY_LETTER.map((letter, index) => (
                    <span
                      key={index}
                      title={`Day ${index}`}
                      className={`grid h-6 w-6 place-items-center rounded text-[11px] font-bold ${
                        workDays.has(index)
                          ? 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]'
                          : 'bg-canvas text-faint'
                      }`}
                    >
                      {letter}
                    </span>
                  ))}
                  <span className="ms-auto text-xs font-semibold text-muted">
                    {doctor.todaysBookings} {t.bookings}
                  </span>
                </div>

                <div className="mt-4 grid gap-2">
                  <Link
                    prefetch={false}
                    href={`/reservations/new?doctorId=${doctor.id}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line py-2.5 text-sm font-semibold transition hover:bg-subtle"
                  >
                    <Icon name="plus" className="h-3.5 w-3.5" />
                    {t.bookWith}
                  </Link>

                  {canManage && (
                    <DoctorDialog
                      mode="edit"
                      doctor={doctor}
                      clinics={clinicOptions}
                      currency={reference.provider.currency}
                      labels={dialogLabels}
                    />
                  )}

                  {canRemove && (
                    <RemoveDoctorButton
                      id={doctor.id}
                      label={t.removeDoctor}
                      confirm={t.removeDoctorConfirm}
                    />
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="text-end text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
