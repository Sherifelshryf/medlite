import { api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { Reference } from '@/lib/types';
import { PageHeader } from '../../page-header';
import { AppointmentForm } from './appointment-form';

export const dynamic = 'force-dynamic';

export default async function NewAppointmentPage() {
  const locale = await readLocale();
  const t = dict(locale);
  const reference = await api<Reference>('/reference');

  return (
    <>
      <PageHeader title={t.newAppointment} context={t.reservations} />
      <main className="p-6">
        <AppointmentForm
          reference={reference}
          locale={locale}
          labels={{
            patient: t.patient,
            date: t.date,
            branch: t.branch,
            clinic: t.clinic,
            doctor: t.doctor,
            visitType: t.visitType,
            fee: t.fee,
            addPatient: t.addPatient,
            search: t.searchPatients,
            create: t.newAppointment,
          }}
        />
      </main>
    </>
  );
}
