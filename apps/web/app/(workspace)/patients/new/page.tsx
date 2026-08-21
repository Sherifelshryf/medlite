import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { PageHeaderCard } from '@/components/ui';
import { RegisterPatientForm } from './register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPatientPage() {
  const t = dict(await readLocale());
  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard title={t.registerPatient} subtitle={t.patients} />
      <RegisterPatientForm
        labels={{
          fullName: t.patient,
          mobile: t.mobile,
          age: t.age,
          insurance: t.insurance,
          referredBy: t.referredBy,
          submit: t.registerPatient,
        }}
      />
    </main>
  );
}
