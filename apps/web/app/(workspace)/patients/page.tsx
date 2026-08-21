import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime, getReference, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { Paged, PatientSummary } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Avatar, Card, CardHeader, Code, EmptyState, PageHeaderCard, StatusPill } from '@/components/ui';
import { PatientSearch } from './patient-search';

export const dynamic = 'force-dynamic';

interface PatientDetail extends PatientSummary {
  notes: string | null;
  appointments: {
    id: string;
    scheduledAt: string;
    status: string;
    doctor: { id: string; fullName: string; specialty: string | null };
    clinic: { id: string; name: string };
    visitType: { id: string; name: string } | null;
  }[];
  packages: {
    id: string;
    startsAt: string;
    expiresAt: string | null;
    isActive: boolean;
    package: { id: string; name: string; price: string };
    usages: { id: string; quantity: number }[];
  }[];
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  const query = new URLSearchParams({ pageSize: '50' });
  if (params.q) query.set('q', params.q);

  const [reference, list] = await Promise.all([
    getReference(),
    api<Paged<PatientSummary>>(`/patients?${query}`),
  ]);

  const selectedId = params.selected ?? list.items[0]?.id;
  const selected = selectedId
    ? await api<PatientDetail>(`/patients/${selectedId}`).catch(() => null)
    : null;

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.patients}
        subtitle={`${list.total} ${t.patients.toLowerCase()}`}
        action={
          <Link
            href="/reservations/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
          >
            <Icon name="plus" className="h-4 w-4" />
            {t.registerPatient}
          </Link>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.35fr]">
        <Card className="self-start p-3">
          <PatientSearch initial={params.q ?? ''} placeholder={t.searchPatients} />

          {list.items.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <ul className="mt-3 space-y-1.5">
              {list.items.map((patient) => {
                const active = patient.id === selectedId;
                return (
                  <li key={patient.id}>
                    <Link
                      href={`/patients?${params.q ? `q=${encodeURIComponent(params.q)}&` : ''}selected=${patient.id}`}
                      scroll={false}
                      className={`flex items-center gap-3 rounded-lg border p-3 transition ${
                        active
                          ? 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)]'
                          : 'border-line hover:bg-subtle'
                      }`}
                    >
                      <Avatar name={patient.fullName} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold">{patient.fullName}</p>
                          <Code>{patient.code}</Code>
                        </div>
                        <p className="truncate text-xs text-muted">
                          {patient.ageYears ? `${patient.ageYears} ${t.age.toLowerCase()}` : '—'} ·{' '}
                          {patient.mobile}
                        </p>
                      </div>
                      {patient.insuranceProvider && (
                        <span className="hidden shrink-0 rounded-md bg-[color:var(--color-info-soft)] px-2 py-1 text-[11px] font-bold text-[color:var(--color-info)] sm:block">
                          {patient.insuranceProvider}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {selected ? (
          <div className="space-y-4">
            <Card>
              <CardHeader
                icon="users"
                title={selected.fullName}
                subtitle={`${selected.mobile}${selected.ageYears ? ` · ${selected.ageYears}` : ''}`}
                action={<Code>{selected.code}</Code>}
              />
              <div className="grid gap-3 p-5 sm:grid-cols-3">
                <Fact label={t.insurance} value={selected.insuranceProvider ?? '—'} tone="info" />
                <Fact
                  label={t.referredBy}
                  value={selected.referredByDoctor?.fullName ?? selected.referredByText ?? '—'}
                />
                <Fact
                  label={t.appointments}
                  value={String(selected.appointments.length)}
                  tone="brand"
                />
              </div>
            </Card>

            <Card>
              <CardHeader icon="package" title={t.activePackages} />
              {selected.packages.filter((p) => p.isActive).length === 0 ? (
                <EmptyState message={t.noPackages} />
              ) : (
                <ul className="divide-y divide-line">
                  {selected.packages
                    .filter((p) => p.isActive)
                    .map((assigned) => (
                      <li key={assigned.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{assigned.package.name}</p>
                          {assigned.expiresAt && (
                            <p className="text-xs text-muted">
                              {t.validUntil} {assigned.expiresAt.slice(0, 10)}
                            </p>
                          )}
                        </div>
                        <span className="mono shrink-0 rounded bg-[color:var(--color-violet-soft)] px-2 py-1 font-bold text-[color:var(--color-violet)]">
                          {assigned.usages.length} used
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader icon="clock" title={t.pastConsultations} />
              {selected.appointments.length === 0 ? (
                <EmptyState message={t.noResults} />
              ) : (
                <ul className="divide-y divide-line">
                  {selected.appointments.slice(0, 8).map((appointment) => (
                    <li key={appointment.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <span className="w-36 shrink-0 text-xs font-semibold tabular-nums text-body">
                        {formatDateTime(appointment.scheduledAt, timeZone, locale)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {appointment.visitType?.name ?? t.appointments}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {appointment.doctor.fullName} · {appointment.clinic.name}
                        </p>
                      </div>
                      <StatusPill status={appointment.status} locale={locale} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader icon="users" title={t.details} />
            <EmptyState message={t.selectPatient} />
          </Card>
        )}
      </div>
      <p className="sr-only">{reference.provider.name}</p>
    </main>
  );
}

function Fact({
  label,
  value,
  tone = 'plain',
}: {
  label: string;
  value: string;
  tone?: 'plain' | 'info' | 'brand';
}) {
  const styles = {
    plain: 'border-line bg-subtle',
    info: 'border-blue-100 bg-[color:var(--color-info-soft)]',
    brand: 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)]',
  }[tone];

  return (
    <div className={`rounded-lg border p-3 ${styles}`}>
      <p className="text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
      <p className="mt-1 truncate text-sm font-bold">{value}</p>
    </div>
  );
}
