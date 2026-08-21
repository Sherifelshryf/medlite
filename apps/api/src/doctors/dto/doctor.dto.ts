import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class ListDoctorsDto {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsUUID()
  clinicId?: string;

  @IsOptional() @IsUUID()
  branchId?: string;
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
