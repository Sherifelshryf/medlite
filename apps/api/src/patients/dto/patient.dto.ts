import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
  MinLength,
} from 'class-validator';

/** ABO and Rh, written the way staff write them. Anything else is a typo. */
export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export class CreatePatientDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  /** Arabic spelling, so staff can search in either script. */
  @IsOptional() @IsString() @MaxLength(150)
  fullNameAr?: string;

  @IsString()
  @MinLength(6)
  @MaxLength(20)
  mobile!: string;

  @IsOptional() @IsInt() @Min(0) @Max(130) @Type(() => Number)
  ageYears?: number;

  @IsOptional() @IsDateString()
  dateOfBirth?: string;

  @IsOptional() @IsString() @MaxLength(20)
  gender?: string;

  @IsOptional() @IsString() @MaxLength(254)
  email?: string;

  @IsOptional() @IsString() @MaxLength(120)
  referredByText?: string;

  @IsOptional() @IsString() @MaxLength(36)
  referredByDoctorId?: string;

  @IsOptional() @IsString() @MaxLength(120)
  insuranceProvider?: string;

  @IsOptional() @IsDateString()
  insuranceExpiry?: string;

  /** Percentage the policy takes off the bill. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) @Type(() => Number)
  insuranceDiscount?: number;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsString() @MaxLength(500)
  chronicConditions?: string;

  @IsOptional() @IsString() @MaxLength(500)
  allergies?: string;

  @IsOptional() @IsIn(BLOOD_TYPES)
  bloodType?: string;
}

export class UpdatePatientDto extends CreatePatientDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150)
  declare fullName: string;

  @IsOptional() @IsString() @MinLength(6) @MaxLength(20)
  declare mobile: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class SearchPatientsDto {
  /** Matches name or mobile; reception should never need to know an ID. */
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsInt() @Min(1) @Type(() => Number)
  page?: number;

  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number)
  pageSize?: number;
}
