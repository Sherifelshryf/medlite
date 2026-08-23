import Link from 'next/link';
import { api } from '@/lib/api';
import { formatTime, getMe, getReference, getTimezone, providerToday } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict, STATUS_LABEL } from '@/lib/i18n';
import type {
  Appointment,
  AppointmentDetail,
  DoctorRow,
  InventoryItem,
  Paged,
} from '@/lib/types';
import { Icon } from '@/components/icons';
import {
  Avatar,
  Card,
  Code,
  DeliveryTag,
  EmptyState,
  PageHeaderCard,
  PriorityBadge,
  StatusPill,
} from '@/components/ui';
import { LiveRefresh } from '../live-refresh';
import { PaidToggle, QueueAction } from '../queue-actions';
import { Filters } from './filters';
import { DetailPanel } from './detail-panel';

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
  if (params.doctorId) query.set('doctorId', params.doctorId);
  if (params.q) query.set('q', params.q);

  const [reference, list, doctors] = await Promise.all([
    getReference(),
    api<Paged<Appointment>>(`/appointments?${query}`),
    api<DoctorRow[]>('/doctors').catch(() => [] as DoctorRow[]),
  ]);

  // The detail panel shows the selected row, defaulting to the first.
  const selectedId = params.selected ?? list.items[0]?.id;
  const selected = selectedId
    ? await api<AppointmentDetail>(`/appointments/${selectedId}`).catch(() => null)
    : null;

  const labels = { checkIn: t.checkIn, startVisit: t.startVisit, complete: t.complete };
  const me = await getMe();
  const canComplete = me.permissions.includes('appointment:complete');
  const canTakePayment = me.permissions.includes('appointment:payment');
  // Findings and prescriptions belong to whoever saw the patient. An
  // administrator may still close a visit, but is only asked to confirm it.
  const canRecordClinical = me.permissions.includes('appointment:clinical');

  // The same actions as the dashboard queue: a row should not offer different
  // options depending on which screen it is being read from.
  const stock = me.permissions.includes('inventory:record')
    ? await api<{ items: InventoryItem[] }>('/inventory?stock=in_stock')
        .then((r) =>
          r.items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, quantity: Number(i.quantity) })),
        )
        .catch(() => [])
    : [];

  const paymentLabels = {
    howWasItPaid: t.howWasItPaid,
    cash: t.payInCash,
    card: t.payByCard,
    cardGoesToBank: t.cardGoesToBank,
    cancel: t.cancel2,
  };

  const completeLabels = {
    completeVisit: t.completeVisit,
    clinicalNotes: t.clinicalNotes,
    medications: t.medications,
    whatWasUsed: t.whatWasUsed,
    addUsedItem: t.addUsedItem,
    reviewBeforeClosing: t.reviewBeforeClosing,
    nothingUsed: t.nothingUsed,
    inStock: t.inStockLabel,
    cancel: t.cancel2,
  };

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.reservations}
        subtitle={`${list.total} ${t.appointments} · ${date}`}
        action={
          <>
            <LiveRefresh
              labels={{
                live: t.liveUpdating,
                paused: t.livePaused,
                justNow: t.liveJustNow,
                secondsAgo: t.liveSecondsAgo,
              }}
            />
            <Link prefetch={false}
              href="/reservations/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
            >
              <Icon name="plus" className="h-4 w-4" />
              {t.newAppointment}
            </Link>
          </>
        }
      />

      <Card className="p-3">
        <Filters
          date={date}
          status={params.status ?? ''}
          doctorId={params.doctorId ?? ''}
          q={params.q ?? ''}
          statuses={STATUSES.map((value) => ({ value, label: STATUS_LABEL[value][locale] }))}
          doctors={doctors.map((d) => ({ value: d.id, label: d.fullName }))}
          labels={{
            date: t.date,
            allStatuses: t.allStatuses,
            allDoctors: t.allDoctors,
            search: t.searchPatients,
          }}
        />
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          {list.items.length === 0 ? (
            <EmptyState message={t.noResults} hint={t.nextWorkingDay} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                    <th className="px-4 py-2.5 text-start">{t.time}</th>
                    <th className="px-4 py-2.5 text-start">{t.patient}</th>
                    <th className="px-4 py-2.5 text-start">{t.doctor}</th>
                    <th className="px-4 py-2.5 text-start">{t.status}</th>
                    <th className="px-4 py-2.5 text-end" />
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((appointment) => {
                    const active = appointment.id === selectedId;
                    return (
                      <tr
                        key={appointment.id}
                        className={
                          active
                            ? 'border-b border-line bg-[color:var(--color-brand-soft)]'
                            : 'border-b border-line last:border-0 hover:bg-subtle'
                        }
                      >
                        <td className="px-4 py-3 align-top">
                          <Link prefetch={false}
                            href={`/reservations?date=${date}&selected=${appointment.id}`}
                            scroll={false}
                            className="block font-bold whitespace-nowrap tabular-nums"
                          >
                            {formatTime(appointment.scheduledAt, timeZone, locale)}
                            <span className="mono block font-normal whitespace-nowrap text-faint">
                              {date}
                            </span>
                          </Link>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <Link prefetch={false}
                            href={`/reservations?date=${date}&selected=${appointment.id}`}
                            scroll={false}
                            className="flex items-start gap-2.5"
                          >
                            <Avatar name={appointment.patient.fullName} size="sm" />
                            <span className="min-w-0">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate font-semibold">
                                  {appointment.patient.fullName}
                                </span>
                                <PriorityBadge priority={appointment.priority} locale={locale} />
                              </span>
                              <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                                <Code>{appointment.patient.code}</Code>
                                <span className="text-xs text-muted">{appointment.patient.mobile}</span>
                              </span>
                            </span>
                          </Link>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <p className="font-medium whitespace-nowrap">{appointment.doctor.fullName}</p>
                          <p className="text-xs whitespace-nowrap text-muted">{appointment.clinic.name}</p>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <StatusPill status={appointment.status} locale={locale} />
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                            {appointment.visitType?.name}
                            <DeliveryTag mode={appointment.deliveryMode} locale={locale} />
                          </p>
                        </td>

                        <td className="px-4 py-3 text-end align-top">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {canTakePayment && (
                              <PaidToggle
                                id={appointment.id}
                                paid={appointment.isPaid}
                                method={appointment.paymentMethod}
                                coveredByPackage={appointment.patientPackage !== null}
                                sessions={
                                  appointment.patientPackage
                                    ? {
                                        remaining: appointment.patientPackage.sessionsRemaining,
                                        total: appointment.patientPackage.sessionsTotal,
                                      }
                                    : undefined
                                }
                                labels={{
                                  paid: t.paid,
                                  unpaid: t.unpaid,
                                  cash: t.byCash,
                                  card: t.byCard,
                                  paidByPackage: t.paidByPackage,
                                  sessions: t.sessionsShort,
                                }}
                                paymentLabels={paymentLabels}
                              />
                            )}
                            <QueueAction
                              id={appointment.id}
                              status={appointment.status}
                              patientName={appointment.patient.fullName}
                              labels={labels}
                              canComplete={canComplete}
                              stock={stock}
                              canRecordStock={canRecordClinical && me.permissions.includes('inventory:record')}
                              completeLabels={canRecordClinical ? completeLabels : undefined}
                              confirmLabels={{
                                title: t.confirmComplete,
                                hint: t.confirmCompleteHint,
                                confirm: t.yesComplete,
                                cancel: t.cancel2,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <DetailPanel
          appointment={selected}
          locale={locale}
          timeZone={timeZone}
          currency={reference.provider.currency}
          labels={{
            details: t.details,
            selectRow: t.selectRow,
            doctor: t.doctor,
            clinic: t.clinic,
            branch: t.branch,
            visitType: t.visitType,
            date: t.date,
            chiefComplaint: t.chiefComplaint,
            payment: t.payment,
            insurance: t.insurance,
            cancelAppointment: t.cancelAppointment,
            markNoShow: t.markNoShow,
            markNoShowConfirm: t.markNoShowConfirm,
            patient: t.patient,
            referredBy: t.referredBy,
          }}
        />
      </div>
    </main>
  );
}
