import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApiError, api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { formatDateTime, getTimezone } from '@/lib/format';
import type { Appointment, PatientSummary } from '@/lib/types';
import { EmptyState, Panel, StatusBadge } from '@/components/ui';
import { PageHeader } from '../../page-header';

export const dynamic = 'force-dynamic';

interface PatientDetail extends PatientSummary {
  notes: string | null;
  appointments: Appointment[];
}

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  let patient: PatientDetail;
  try {
    patient = await api<PatientDetail>(`/patients/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const facts = [
    { label: t.age, value: patient.ageYears ?? '—' },
    { label: t.mobile, value: patient.mobile },
    { label: t.insurance, value: patient.insuranceProvider ?? '—' },
    {
      label: t.referredBy,
      value: patient.referredByDoctor?.fullName ?? patient.referredByText ?? '—',
    },
  ];

  return (
    <>
      <PageHeader title={patient.fullName} context={`${t.patients} · ${patient.code}`} />

      <main className="space-y-5 p-6">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {facts.map((fact) => (
            <article key={fact.label} className="rounded-xl border border-line bg-surface p-4">
              <p className="text-xs tracking-wide text-muted uppercase">{fact.label}</p>
              <p className="mt-1 font-medium">{fact.value}</p>
            </article>
          ))}
        </section>

        <Panel title={t.appointments} subtitle={`${patient.appointments.length}`}>
          {patient.appointments.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <ul className="divide-y divide-line">
              {patient.appointments.map((appointment) => (
                <li key={appointment.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                  <span className="w-32 text-sm font-medium tabular-nums">
                    {formatDateTime(appointment.scheduledAt, timeZone, locale)}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-medium">{appointment.doctor.fullName}</span>
                    <span className="text-muted"> · {appointment.clinic.name}</span>
                  </span>
                  <StatusBadge status={appointment.status} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Link href="/patients" className="inline-block text-sm font-medium text-brand hover:underline">
          ← {t.patients}
        </Link>
      </main>
    </>
  );
}
