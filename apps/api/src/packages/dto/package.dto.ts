import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListPackagesDto {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsBoolean() @Type(() => Boolean)
  includeInactive?: boolean;
}

export class CreatePackageDto {
  @IsString() @MinLength(2) @MaxLength(150)
  name!: string;

  @IsOptional() @IsString() @MaxLength(150)
  nameAr?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;

  /** Which clinic the package is redeemed at. */
  @IsOptional() @IsUUID()
  clinicId?: string;

  /** Optional: a package may be with a named doctor rather than the clinic. */
  @IsOptional() @IsUUID()
  doctorId?: string;

  @IsInt() @Min(1) @Max(200) @Type(() => Number)
  sessionCount!: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  price!: number;

  /** Days the package stays valid once sold; null means no expiry. */
  @IsOptional() @IsInt() @Min(1) @Max(3650) @Type(() => Number)
  validityDays?: number;
}

export class UpdatePackageDto extends CreatePackageDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150)
  declare name: string;

  @IsOptional() @IsInt() @Min(1) @Max(200) @Type(() => Number)
  declare sessionCount: number;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Type(() => Number)
  declare price: number;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

/** Selling a package to a patient. Produces the invoice. */
export class AssignPackageDto {
  @IsUUID()
  patientId!: string;

  @IsUUID()
  packageId!: string;

  @IsOptional() @IsDateString()
  startsAt?: string;

  /** Overrides the list price for this sale only. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  amount?: number;

  @IsOptional() @IsBoolean()
  markPaid?: boolean;

  @IsOptional() @IsIn(['CASH', 'CARD'])
  paymentMethod?: 'CASH' | 'CARD';
}

export class PackagePaymentDto {
  @IsIn(['CASH', 'CARD'])
  method!: 'CASH' | 'CARD';
}

export class ListAssignmentsDto {
  @IsOptional() @IsUUID()
  patientId?: string;

  @IsOptional() @IsBoolean() @Type(() => Boolean)
  activeOnly?: boolean;
}
