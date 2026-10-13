import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsBooleanString,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AppointmentStatus,
  DeliveryMode,
  PaymentMethod,
  TriagePriority,
} from '../../generated/prisma/enums';

/** The field set the source brief defines for New Appointment. */
export class CreateAppointmentDto {
  @IsUUID()
  patientId!: string;

  @IsDateString()
  scheduledAt!: string;

  @IsUUID()
  branchId!: string;

  @IsUUID()
  clinicId!: string;

  @IsUUID()
  doctorId!: string;

  @IsOptional() @IsUUID()
  visitTypeId?: string;

  /** Defaults to the visit type's fee when omitted. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  fee?: number;

  /** Defaults to the visit type's duration when omitted. */
  @IsOptional() @IsInt() @Min(5) @Max(480) @Type(() => Number)
  durationMin?: number;

  @IsOptional() @IsString() @MaxLength(500)
  medication?: string;

  @IsOptional() @IsString() @MaxLength(500)
  vaccination?: string;

  @IsOptional() @IsString() @MaxLength(120)
  insuranceProvider?: string;

  @IsOptional() @IsDateString()
  insuranceExpiry?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsEnum(TriagePriority)
  priority?: TriagePriority;

  @IsOptional() @IsEnum(DeliveryMode)
  deliveryMode?: DeliveryMode;

  /** The doctor who referred this visit, when it came through a referral. */
  @IsOptional() @IsUUID()
  referredByDoctorId?: string;

  /** Draw this visit from a package the patient already holds. */
  @IsOptional() @IsUUID()
  patientPackageId?: string;

  /**
   * Apply the patient's recorded insurance discount to the fee. Refused when
   * the cover has expired.
   */
  @IsOptional() @IsBoolean()
  useInsurance?: boolean;

  /**
   * Vaccines to administer at this visit, drawn from inventory. Each is
   * charged at its unit price and deducted from stock.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => VaccineLineDto)
  vaccines?: VaccineLineDto[];
}

export class VaccineLineDto {
  @IsUUID()
  itemId!: string;

  @IsOptional() @IsInt() @Min(1) @Max(10) @Type(() => Number)
  quantity?: number;
}

export class UpdateAppointmentDto {
  @IsOptional() @IsUUID()
  visitTypeId?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  fee?: number;

  @IsOptional() @IsString() @MaxLength(500)
  medication?: string;

  @IsOptional() @IsString() @MaxLength(500)
  vaccination?: string;

  @IsOptional() @IsString() @MaxLength(120)
  insuranceProvider?: string;

  @IsOptional() @IsDateString()
  insuranceExpiry?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsEnum(TriagePriority)
  priority?: TriagePriority;

  @IsOptional() @IsEnum(DeliveryMode)
  deliveryMode?: DeliveryMode;
}

/**
 * Moving an appointment goes through its own endpoint rather than a general
 * update, because it has to re-run the availability checks.
 */
export class RescheduleAppointmentDto {
  @IsDateString()
  scheduledAt!: string;

  @IsOptional() @IsUUID()
  doctorId?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsInt() @Min(5) @Max(480) @Type(() => Number)
  durationMin?: number;

  @IsOptional() @IsString() @MaxLength(300)
  reason?: string;
}

/**
 * Completing a visit: the clinical record and whatever came off the shelf,
 * captured together so neither is remembered separately.
 */
export class CompleteVisitDto {
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  medication?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  diagnosis?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ConsumableUsedDto)
  items?: ConsumableUsedDto[];
}

export class ConsumableUsedDto {
  @IsUUID()
  itemId!: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1000) @Type(() => Number)
  quantity!: number;
}

/** Clinical notes recorded against a visit, without completing it. */
export class ClinicalNoteDto {
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  medication?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  diagnosis?: string;

  // Vitals are optional. null clears a value entered by mistake; leaving a
  // field out leaves it as it was.
  @IsOptional() @IsNumber({ maxDecimalPlaces: 1 }) @Min(30) @Max(250)
  heightCm?: number | null;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 1 }) @Min(0.5) @Max(400)
  weightKg?: number | null;

  @IsOptional() @IsInt() @Min(50) @Max(300)
  bpSystolic?: number | null;

  @IsOptional() @IsInt() @Min(20) @Max(200)
  bpDiastolic?: number | null;
}

export class ChangeStatusDto {
  @IsEnum(AppointmentStatus)
  status!: AppointmentStatus;

  @IsOptional() @IsString() @MaxLength(300)
  reason?: string;
}

/** Taking payment: how it was taken decides whether it lands in the register. */
export class RecordPaymentDto {
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;
}

export class CancelAppointmentDto {
  @IsOptional() @IsString() @MaxLength(300)
  reason?: string;
}

/** Filters the reservations list, matching the source-defined filter set. */
export class ListAppointmentsDto {
  /** Provider-local calendar date. Takes precedence over from/to. */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @IsOptional() @IsDateString()
  from?: string;

  @IsOptional() @IsDateString()
  to?: string;

  @IsOptional() @IsUUID()
  branchId?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsUUID()
  doctorId?: string;

  @IsOptional() @IsUUID()
  visitTypeId?: string;

  @IsOptional() @IsUUID()
  patientId?: string;

  @IsOptional() @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @IsOptional() @IsEnum(TriagePriority)
  priority?: TriagePriority;

  @IsOptional() @IsEnum(DeliveryMode)
  deliveryMode?: DeliveryMode;

  /** Restricts the list to the signed-in user's own doctor record. */
  @IsOptional() @IsBooleanString()
  mine?: string;

  /** Patient name, mobile, or code. */
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsInt() @Min(1) @Type(() => Number)
  page?: number;

  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number)
  pageSize?: number;
}

export class AvailabilityQueryDto {
  @IsUUID()
  doctorId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsOptional() @IsInt() @Min(5) @Max(480) @Type(() => Number)
  durationMin?: number;
}

export class DaySummaryQueryDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @IsOptional() @IsUUID()
  branchId?: string;
}
