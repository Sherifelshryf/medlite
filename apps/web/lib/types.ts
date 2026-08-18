export interface AuthUser {
  userId: string;
  providerId: string;
  email: string;
  permissions: string[];
}

export interface Named {
  id: string;
  name: string;
}

export interface PatientSummary {
  id: string;
  code: string;
  fullName: string;
  mobile: string;
  ageYears: number | null;
  insuranceProvider: string | null;
  insuranceExpiry: string | null;
  referredByDoctor: { id: string; fullName: string } | null;
  referredByText: string | null;
}

export type AppointmentStatus =
  | 'SCHEDULED'
  | 'WAITING'
  | 'IN_CLINIC'
  | 'DONE'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface Appointment {
  id: string;
  scheduledAt: string;
  durationMin: number;
  status: AppointmentStatus;
  fee: string | null;
  medication: string | null;
  vaccination: string | null;
  insuranceProvider: string | null;
  patient: Pick<PatientSummary, 'id' | 'code' | 'fullName' | 'mobile' | 'insuranceProvider'>;
  doctor: { id: string; fullName: string; specialty: string | null };
  clinic: Named;
  branch: Named;
  visitType: Named | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DaySummary {
  date: string;
  total: number;
  waiting: number;
  inClinic: number;
  done: number;
  cancelled: number;
  noShow: number;
  scheduled: number;
  freeRooms: number;
  totalRooms: number;
  remaining: number;
  doctorActivity: {
    doctor: { id: string; fullName: string; specialty: string | null };
    appointments: number;
  }[];
}

export interface Reference {
  provider: { id: string; name: string; nameAr: string | null; currency: string; timezone: string };
  branches: { id: string; name: string; nameAr: string | null }[];
  clinics: { id: string; name: string; nameAr: string | null; branchId: string }[];
  doctors: {
    id: string;
    fullName: string;
    specialty: string | null;
    clinicId: string | null;
    employmentType: 'FULL_TIME' | 'PART_TIME';
  }[];
  visitTypes: {
    id: string;
    name: string;
    nameAr: string | null;
    defaultFee: string | null;
    durationMin: number;
  }[];
  modules: { key: string; sortOrder: number; labelEn: string | null; labelAr: string | null }[];
}

export interface Slot {
  start: string;
  label: string;
}
