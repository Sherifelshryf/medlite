import Link from 'next/link';
import { api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { Paged, PatientSummary } from '@/lib/types';
import { Avatar, EmptyState, Panel } from '@/components/ui';
import { PageHeader } from '../page-header';
import { PatientSearch } from './patient-search';

export const dynamic = 'force-dynamic';

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);

  const query = new URLSearchParams({ pageSize: '50' });
  if (params.q) query.set('q', params.q);

  const patients = await api<Paged<PatientSummary>>(`/patients?${query}`);

  return (
    <>
      <PageHeader title={t.patients} context={t.patients} />

      <main className="space-y-4 p-6">
        <PatientSearch initial={params.q ?? ''} placeholder={t.searchPatients} />

        <Panel title={t.patients} subtitle={`${patients.total} ${t.patients.toLowerCase()}`}>
          {patients.items.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-xs tracking-wide text-muted uppercase">
                    <th className="px-5 py-2.5 text-start font-medium">{t.patient}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.age}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.mobile}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.insurance}</th>
                    <th className="px-5 py-2.5 text-start font-medium">{t.referredBy}</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.items.map((patient) => (
                    <tr key={patient.id} className="border-b border-line last:border-0 hover:bg-canvas">
                      <td className="px-5 py-3">
                        <Link
                          href={`/patients/${patient.id}`}
                          className="flex items-center gap-2.5 hover:underline"
                        >
                          <Avatar name={patient.fullName} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{patient.fullName}</p>
                            <p className="truncate text-xs text-muted">{patient.code}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-muted tabular-nums">{patient.ageYears ?? '—'}</td>
                      <td className="px-5 py-3 tabular-nums">{patient.mobile}</td>
                      <td className="px-5 py-3 text-muted">{patient.insuranceProvider ?? '—'}</td>
                      <td className="px-5 py-3 text-muted">
                        {patient.referredByDoctor?.fullName ?? patient.referredByText ?? '—'}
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
