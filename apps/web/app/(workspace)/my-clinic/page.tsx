import Link from 'next/link';
import { api } from '@/lib/api';
import { formatTime, getMe, getReference, getTimezone, providerToday } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type {
  Appointment,
  AppointmentDetail,
  AuthUser,
  InventoryItem,
  Paged,
} from '@/lib/types';
import { Avatar, Card, CardHeader, Code, EmptyState, PageHeaderCard, StatCard, StatusPill } from '@/components/ui';
import { NoAccess } from '@/components/no-access';
import { LiveRefresh } from '../live-refresh';
import { VisitPanel } from './visit-panel';
import { PatientRecord, type PastVisit } from './patient-record';

interface PatientHistory {
  allergies: string | null;
  chronicConditions: string | null;
  bloodType: string | null;
  appointments: PastVisit[];
}

export const dynamic = 'force-dynamic';

/**
 * The doctor's own list. Which appointments belong to them is resolved from
 * the session on the server, not chosen here.
 */
export default async function MyClinicPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();
  const date = params.date ?? providerToday(timeZone);

  // This page is one clinician's own list. Someone who is not a doctor has no
  // such list, and an empty one under their own email reads like a fault.
  const me = await getMe();
  if (!me.doctorId) {
    return <NoAccess title={t.myAppointments} message={t.notPermitted} />;
  }

  const [reference, mine, stock] = await Promise.all([
    getReference(),
    api<Paged<Appointment>>(`/appointments?mine=true&date=${date}&pageSize=50`),
    api<{ items: InventoryItem[] }>('/inventory?stock=in_stock').catch(() => ({ items: [] })),
  ]);

  const selectedId = params.selected ?? mine.items.find((a) => a.status !== 'DONE')?.id ?? mine.items[0]?.id;
  const selected = selectedId
    ? await api<AppointmentDetail>(`/appointments/${selectedId}`).catch(() => null)
    : null;
  const history = selected
    ? await api<PatientHistory>(`/patients/${selected.patient.id}`).catch(() => null)
    : null;
  // Earlier visits only: today's is the one being written, and a visit that
  // never happened has nothing to say.
  const pastVisits = history
    ? history.appointments.filter(
        (visit) =>
          visit.id !== selected?.id &&
          visit.scheduledAt < (selected?.scheduledAt ?? '') &&
          visit.status !== 'CANCELLED' &&
          visit.status !== 'NO_SHOW',
      )
    : [];

  const counts = {
    total: mine.items.length,
    waiting: mine.items.filter((a) => a.status === 'WAITING').length,
    inClinic: mine.items.filter((a) => a.status === 'IN_CLINIC').length,
    done: mine.items.filter((a) => a.status === 'DONE').length,
  };

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.myAppointments}
        subtitle={`${me.email} · ${date}`}
        chip={<Code>{reference.provider.timezone}</Code>}
        action={
          <LiveRefresh
            labels={{
              live: t.liveUpdating,
              paused: t.livePaused,
              justNow: t.liveJustNow,
              secondsAgo: t.liveSecondsAgo,
            }}
          />
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon="calendar" label={t.total} value={counts.total} />
        <StatCard icon="clock" iconTone="warn" label={t.waiting} value={counts.waiting} />
        <StatCard icon="stethoscope" iconTone="info" label={t.inClinic} value={counts.inClinic} />
        <StatCard icon="check" label={t.done} value={counts.done} />
      </section>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4 self-start">
          <Card>
            <CardHeader icon="calendar" title={t.myAppointments} subtitle={`${counts.total}`} />
            {mine.items.length === 0 ? (
              <EmptyState message={t.clinicClosed} hint={t.nextWorkingDay} />
            ) : (
              <ul className="divide-y divide-line">
                {mine.items.map((appointment) => {
                  const active = appointment.id === selectedId;
                  return (
                    <li key={appointment.id}>
                      <Link
                        prefetch={false}
                        href={`/my-clinic?date=${date}&selected=${appointment.id}`}
                        className={`flex items-center gap-3 px-5 py-3 transition ${
                          active ? 'bg-[color:var(--color-brand-soft)]' : 'hover:bg-subtle'
                        }`}
                      >
                        <span className="w-12 shrink-0 text-sm font-bold tabular-nums">
                          {formatTime(appointment.scheduledAt, timeZone, locale)}
                        </span>
                        <Avatar name={appointment.patient.fullName} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {appointment.patient.fullName}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {appointment.visitType?.name ?? ''} · {appointment.clinic.name}
                          </span>
                        </span>
                        <StatusPill status={appointment.status} locale={locale} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {selected && history && (
            <PatientRecord
              appointment={selected}
              patient={history}
              visits={pastVisits}
              locale={locale}
              timeZone={timeZone}
              labels={{
                medicalHistory: t.medicalHistory,
                allergies: t.allergies,
                chronicConditions: t.chronicConditions,
                bloodType: t.bloodType,
                noneRecorded: t.noneRecorded,
                vitals: t.vitals,
                optional: t.optional,
                heightCm: t.heightCm,
                weightKg: t.weightKg,
                bloodPressure: t.bloodPressure,
                bmi: t.bmi,
                saveVitals: t.saveVitals,
                vitalsSaved: t.vitalsSaved,
                lastRecorded: t.lastRecorded,
                previousVisits: t.previousVisits,
                noPreviousVisits: t.noPreviousVisits,
              showAllVisits: t.showAllVisits,
              showFewerVisits: t.showFewerVisits,
                diagnosis: t.diagnosis,
                medications: t.medications,
              }}
            />
          )}
        </div>

        {selected ? (
          <VisitPanel
            appointment={selected}
            stock={stock.items.map((item) => ({
              id: item.id,
              name: item.name,
              unit: item.unit,
              quantity: Number(item.quantity),
            }))}
            locale={locale}
            timeZone={timeZone}
            canRecord={me.permissions.includes('inventory:record')}
            labels={{
              startVisit: t.startVisit2,
              completeVisit: t.completeVisit,
              clinicalNotes: t.clinicalNotes,
              diagnosis: t.diagnosis,
              medications: t.medications,
              itemsUsed: t.itemsUsed,
              addUsedItem: t.addUsedItem,
              saveNotes: t.saveNotes,
              patient: t.patient,
              details: t.details,
              quantity: t.quantity,
              inStock: t.inStockLabel,
              confirmCompletion: t.confirmCompletion,
              whatWasUsed: t.whatWasUsed,
              nothingUsed: t.nothingUsed,
              reviewBeforeClosing: t.reviewBeforeClosing,
              notesSaved: t.notesSaved,
              cancel: t.cancel2,
            }}
          />
        ) : (
          <Card>
            <CardHeader icon="stethoscope" title={t.details} />
            <EmptyState message={t.noAppointmentSelected} />
          </Card>
        )}
      </div>
    </main>
  );
}
