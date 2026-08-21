import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListAuditDto {
  /** e.g. "patient", "appointment", "user". */
  @IsOptional() @IsString() @MaxLength(40)
  entityType?: string;

  @IsOptional() @IsString() @MaxLength(60)
  action?: string;

  @IsOptional() @IsInt() @Min(1) @Type(() => Number)
  page?: number;

  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number)
  pageSize?: number;
}
