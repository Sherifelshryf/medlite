export interface AuthUser {
  userId: string;
  providerId: string;
  email: string;
  permissions: string[];
  /** Set when this login is bound to a doctor record. */
  doctorId?: string | null;
  doctorName?: string | null;
}

export interface Named {
  id: string;
  name: string;
}

export interface PatientSummary {
  id: string;
  code: string;
  fullName: string;
  fullNameAr: string | null;
  gender: string | null;
  chronicConditions: string | null;
  dateOfBirth: string | null;
  insuranceDiscount: string | null;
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

export type TriagePriority = 'ROUTINE' | 'URGENT' | 'EMERGENCY' | 'FOLLOW_UP';
export type DeliveryMode = 'IN_PERSON' | 'TELEHEALTH' | 'HOME_VISIT';

export interface PackageRow {
  id: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  price: string;
  sessionCount: number;
  validityDays: number | null;
  isActive: boolean;
  clinic: { id: string; name: string } | null;
  doctor: { id: string; fullName: string; specialty: string | null } | null;
  _count: { assigned: number };
}

export interface PackageAssignment {
  id: string;
  invoiceCode: string;
  amount: string;
  sessionsTotal: number;
  sessionsUsed: number;
  sessionsRemaining: number;
  usages: {
    id: string;
    quantity: number;
    usedAt: string;
    appointment: {
      id: string;
      scheduledAt: string;
      doctor: { fullName: string };
      clinic: { name: string };
    } | null;
  }[];
  isPaid: boolean;
  paymentMethod: 'CASH' | 'CARD' | null;
  paidAt: string | null;
  isActive: boolean;
  isExpired: boolean;
  startsAt: string;
  expiresAt: string | null;
  createdAt: string;
  patient: { id: string; code: string; fullName: string; mobile: string };
  package: {
    id: string;
    name: string;
    sessionCount: number;
    clinic: { id: string; name: string } | null;
    doctor: { id: string; fullName: string } | null;
  };
}

export interface Appointment {
  id: string;
  scheduledAt: string;
  durationMin: number;
  status: AppointmentStatus;
  priority: TriagePriority;
  deliveryMode: DeliveryMode;
  isPaid: boolean;
  paymentMethod: 'CASH' | 'CARD' | null;
  discountAmount: string | null;
  patientPackage: {
    id: string;
    invoiceCode: string;
    sessionsTotal: number;
    sessionsUsed: number;
    sessionsRemaining: number;
    package: { id: string; name: string };
  } | null;
  fee: string | null;
  medication: string | null;
  diagnosis: string | null;
  /** Decimals arrive as strings, like every other Prisma Decimal. */
  heightCm: string | null;
  weightKg: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  vaccination: string | null;
  insuranceProvider: string | null;
  patient: Pick<PatientSummary, 'id' | 'code' | 'fullName' | 'mobile' | 'insuranceProvider'>;
  doctor: { id: string; fullName: string; specialty: string | null };
  referredBy: { id: string; fullName: string; specialty: string | null } | null;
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
  remaining: number;
  revenue: number;
  patientsTotal: number;
  patientsThisMonth: number;
  peakHour: { from: string; to: string; count: number } | null;
  averageWaitMin: number | null;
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
    consultationFee: string | null;
  }[];
  visitTypes: {
    id: string;
    name: string;
    nameAr: string | null;
    defaultFee: string | null;
    durationMin: number;
    requiresVaccine: boolean;
  }[];
  vaccines: {
    id: string;
    name: string;
    nameAr: string | null;
    unit: string;
    quantity: string;
    unitPrice: string | null;
  }[];
  modules: { key: string; sortOrder: number; labelEn: string | null; labelAr: string | null }[];
}

export interface Slot {
  start: string;
  label: string;
}

export type DoctorStatus = 'IN_SESSION' | 'AVAILABLE' | 'ON_BREAK' | 'OFF_DUTY';

export interface ScheduleWindow {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  breakStartMin: number | null;
  breakEndMin: number | null;
}

export interface DoctorRow {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  specialty: string | null;
  phone: string | null;
  email: string | null;
  employmentType: 'FULL_TIME' | 'PART_TIME';
  medicationNotes: string | null;
  consultationFee: string | null;
  licenceNumber: string | null;
  clinic: { id: string; name: string; branchId: string } | null;
  status: DoctorStatus;
  todaysBookings: number;
  completedToday: number;
  schedules: ScheduleWindow[];
}

export interface AppointmentDetail extends Appointment {
  notes: string | null;
  insuranceExpiry: string | null;
  inventoryUsages?: AppointmentConsumable[];
  statusHistory: {
    id: string;
    fromStatus: AppointmentStatus | null;
    toStatus: AppointmentStatus;
    changedAt: string;
    reason: string | null;
  }[];
}

export type StockState = 'IN_STOCK' | 'LOW' | 'OUT';

export interface InventoryItem {
  id: string;
  name: string;
  nameAr: string | null;
  sku: string | null;
  unit: string;
  location: string | null;
  quantity: string;
  unitPrice: string | null;
  reorderLevel: string | null;
  batchNumber: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  stockState: StockState;
  category: { id: string; name: string; isVaccine: boolean } | null;
  branch: { id: string; name: string } | null;
}

export interface InventoryCategory {
  id: string;
  name: string;
  nameAr: string | null;
  isVaccine: boolean;
  _count: { items: number };
}

export interface InventoryUsageRow {
  id: string;
  movement: 'ADD' | 'CONSUME' | 'ADJUST' | 'ARCHIVE';
  quantity: string;
  balanceAfter: string;
  reason: string | null;
  recordedAt: string;
  appointment: {
    id: string;
    scheduledAt: string;
    patient: { id: string; fullName: string; code: string };
    doctor: { id: string; fullName: string };
  } | null;
}

export interface AppointmentConsumable {
  id: string;
  quantity: string;
  balanceAfter: string;
  recordedAt: string;
  item: { id: string; name: string; unit: string; unitPrice: string | null };
}

export interface Notice {
  id: string;
  kind: 'UPCOMING' | 'NEW_PATIENT' | 'INSURANCE' | 'STOCK' | 'PAYMENT_DUE';
  title: string;
  detail: string;
  href: string;
  severity: 'info' | 'warn' | 'danger';
  at: string | null;
  /** Worth interrupting for: shown as a dialog, not just a line in the bell. */
  urgent?: boolean;
  /** The record the notice is about, when it can be acted on in place. */
  actionId?: string;
}

export interface MonthRow {
  month: string;
  appointments: number;
  completed: number;
  cancelled: number;
  appointmentRevenue: number;
  packageRevenue: number;
  revenue: number;
  revenueChange: number | null;
  appointmentsChange: number | null;
}

export interface ReportsOverview {
  months: MonthRow[];
  current: MonthRow;
  previous: MonthRow | null;
  byBranch: {
    branch: { id: string; name: string };
    appointments: number;
    completed: number;
    revenue: number;
  }[];
  byDoctor: {
    doctor: { id: string; fullName: string; specialty: string | null };
    appointments: number;
    revenue: number;
  }[];
}

export interface DailyCash {
  date: string;
  appointments: { collected: number; count: number; vaccineComponent: number };
  packages: { collected: number; count: number };
  sessionsRedeemed: number;
  outstanding: { amount: number; count: number };
  discountsGiven: number;
  collectedTotal: number;
  byCash: number;
  byCard: number;
  expectedInRegister: number;
}

export interface YearRow {
  year: string;
  appointments: number;
  completed: number;
  revenue: number;
  revenueChange: number | null;
}
