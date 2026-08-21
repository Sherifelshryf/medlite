import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { EmploymentType } from '../../generated/prisma/enums';

export class ListDoctorsDto {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsUUID()
  branchId?: string;
}

export class CreateDoctorDto {
  @IsString() @MinLength(2) @MaxLength(150)
  fullName!: string;

  @IsOptional() @IsString() @MaxLength(150)
  fullNameAr?: string;

  @IsOptional() @IsString() @MaxLength(120)
  specialty?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsString() @MaxLength(30)
  phone?: string;

  @IsOptional() @IsEmail() @MaxLength(254)
  email?: string;

  @IsOptional() @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  consultationFee?: number;

  @IsOptional() @IsString() @MaxLength(60)
  licenceNumber?: string;

  @IsOptional() @IsString() @MaxLength(60)
  room?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  medicationNotes?: string;

  /**
   * Creates a sign-in for the doctor and binds it to this record, so their own
   * clinic list resolves from their session.
   */
  @IsOptional() @IsEmail() @MaxLength(254)
  loginEmail?: string;

  @IsOptional() @IsString() @MinLength(12) @MaxLength(128)
  loginPassword?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => UpdateScheduleDayDto)
  schedule?: UpdateScheduleDayDto[];
}

export class UpdateDoctorDto extends CreateDoctorDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150)
  declare fullName: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateScheduleDayDto {
  @IsInt() @Min(0) @Max(6) @Type(() => Number)
  dayOfWeek!: number;

  @IsInt() @Min(0) @Max(1440) @Type(() => Number)
  startMinute!: number;

  @IsInt() @Min(0) @Max(1440) @Type(() => Number)
  endMinute!: number;

  @IsOptional() @IsInt() @Min(0) @Max(1440) @Type(() => Number)
  breakStartMin?: number | null;

  @IsOptional() @IsInt() @Min(0) @Max(1440) @Type(() => Number)
  breakEndMin?: number | null;
}
