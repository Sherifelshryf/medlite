import { api } from '@/lib/api';
import { readLocale } from '@/lib/locale';
import { dict, DELIVERY_LABEL, PRIORITY_LABEL } from '@/lib/i18n';
import type { PackageAssignment, Reference } from '@/lib/types';
import { getMe } from '@/lib/format';
import { NoAccess } from '@/components/no-access';
import { PageHeader } from '../../page-header';
import { AppointmentForm } from './appointment-form';

export const dynamic = 'force-dynamic';

export default async function NewAppointmentPage() {
  const locale = await readLocale();
  const t = dict(locale);

  // Booking belongs to reception. A clinician works the list they are given.
  const me = await getMe();
  if (!me.permissions.includes('appointment:create')) {
    return <NoAccess title={t.newAppointment} message={t.notPermitted} />;
  }

  const [reference, packages] = await Promise.all([
    api<Reference>('/reference'),
    api<PackageAssignment[]>('/packages/assignments?activeOnly=true').catch(
      () => [] as PackageAssignment[],
    ),
  ]);

  return (
    <>
      <PageHeader title={t.newAppointment} context={t.reservations} />
      <main className="p-6">
        <AppointmentForm
          reference={reference}
          packages={packages}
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
            priority: t.priority,
            deliveryMode: t.deliveryMode,
            chiefComplaint: t.chiefComplaint,
            priorities: Object.entries(PRIORITY_LABEL).map(([value, label]) => ({
              value,
              label: label[locale],
            })),
            deliveryModes: Object.entries(DELIVERY_LABEL).map(([value, label]) => ({
              value,
              label: label[locale],
            })),
            vaccines: t.vaccines,
            vaccinesHint: t.vaccinesHint,
            inStock: t.inStock,
            outOfStock: t.outOfStock,
            noVaccines: t.noVaccines,
            feeSummary: t.feeSummary,
            clinicCharge: t.clinicCharge,
            doctorCharge: t.doctorCharge,
            vaccineCharge: t.vaccineCharge,
            totalDue: t.totalDue,
            overrideFee: t.overrideFee,
            autoCalculated: t.autoCalculated,
            insurance: t.insurance,
            notes: t.chiefComplaint,
            useInsurance: t.useInsurance,
            insuranceDiscount: t.insuranceDiscount,
            insuranceExpiredMsg: t.insuranceExpiredMsg,
            noInsuranceOnFile: t.noInsuranceOnFile,
            usePackage: t.usePackage,
            packageCovers: t.packageCovers,
            sessions: t.sessions,
            selectPatientFirst: t.selectPatient,
            clear: t.cancel2,
            discount: t.discount,
            referred: t.referred,
            referredHint: t.referredHint,
            referringDoctor: t.referringDoctor,
            selectDoctor: t.selectDoctor,
            intake: {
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
              female: t.female,
              male: t.male,
                  selectOne: t.selectOne,
              noInsurance: t.noInsurance,
              insuranceDiscount: t.insuranceDiscount,
              submit: t.addPatient,
            },
          }}
        />
      </main>
    </>
  );
}
