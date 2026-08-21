import { Type } from 'class-transformer';
import {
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
} from 'class-validator';
import { AppointmentStatus, DeliveryMode, TriagePriority } from '../../generated/prisma/enums';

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

export class ChangeStatusDto {
  @IsEnum(AppointmentStatus)
  status!: AppointmentStatus;

  @IsOptional() @IsString() @MaxLength(300)
  reason?: string;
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
