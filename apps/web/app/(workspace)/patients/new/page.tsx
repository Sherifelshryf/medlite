import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { getMe } from '@/lib/format';
import { NoAccess } from '@/components/no-access';
import { PageHeaderCard } from '@/components/ui';
import { RegisterPatientForm } from './register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPatientPage() {
  const t = dict(await readLocale());

  // A clinician can read a patient record but not open one. Offering the form
  // and refusing the submit would waste their time filling it in.
  const me = await getMe();
  if (!me.permissions.includes('patient:create')) {
    return <NoAccess title={t.registerPatient} message={t.notPermitted} />;
  }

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
          allergies: t.allergies,
          bloodType: t.bloodType,
          bloodTypeUnknown: t.bloodTypeUnknown,
          insurance: t.insurance,
          insuranceExpiry: t.insuranceExpiry,
          insuranceCard: t.insuranceCard,
          insuranceHint: t.insuranceHint,
          noInsurance: t.noInsurance,
          female: t.female,
          male: t.male,
          selectOne: t.selectOne,
          insuranceDiscount: t.insuranceDiscount,
          submit: t.completeIntake,
        }}
      />
    </main>
  );
}
