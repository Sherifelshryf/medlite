import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class OverviewQueryDto {
  /** How many months of history to compare, ending with the current one. */
  @IsOptional() @IsInt() @Min(2) @Max(24) @Type(() => Number)
  months?: number;

  @IsOptional() @IsUUID()
  branchId?: string;
}

export class DailyQueryDto {
  /** Provider-local calendar date. Defaults to today. */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @IsOptional() @IsUUID()
  branchId?: string;
}
