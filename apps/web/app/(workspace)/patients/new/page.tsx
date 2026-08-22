import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { PageHeaderCard } from '@/components/ui';
import { RegisterPatientForm } from './register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPatientPage() {
  const t = dict(await readLocale());

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard title={t.registerPatient} subtitle={t.intakeSubtitle} />
      <RegisterPatientForm
        submitLabel={t.completeIntake}
        cancelHref="/patients"
        labels={{
          fullName: t.fullNameEn,
          fullNameAr: t.fullNameAr,
          gender: t.gender,
          dateOfBirth: t.dateOfBirth,
          mobile: t.mobile,
          chronicConditions: t.chronicConditions,
          insurance: t.insurance,
          insuranceExpiry: t.insuranceExpiry,
          insuranceCard: t.insuranceCard,
          insuranceHint: t.insuranceHint,
          noInsurance: t.noInsurance,
          female: t.female,
          male: t.male,
          other: t.other,
          selectOne: t.selectOne,
          insuranceDiscount: t.insuranceDiscount,
          submit: t.completeIntake,
        }}
      />
    </main>
  );
}
