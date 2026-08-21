import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMaxSize,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';

export class ListInventoryDto {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @IsUUID()
  categoryId?: string;

  @IsOptional() @IsUUID()
  branchId?: string;

  /** in_stock | low | out */
  @IsOptional() @IsString() @MaxLength(20)
  stock?: string;

  @IsOptional() @IsBoolean() @Type(() => Boolean)
  includeArchived?: boolean;
}

export class CreateInventoryItemDto {
  @IsString() @MinLength(2) @MaxLength(150)
  name!: string;

  @IsOptional() @IsString() @MaxLength(150)
  nameAr?: string;

  @IsOptional() @IsUUID()
  categoryId?: string;

  @IsOptional() @IsUUID()
  branchId?: string;

  @IsOptional() @IsString() @MaxLength(40)
  sku?: string;

  @IsOptional() @IsString() @MaxLength(30)
  unit?: string;

  @IsOptional() @IsString() @MaxLength(120)
  location?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  unitPrice?: number;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Type(() => Number)
  quantity?: number;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Type(() => Number)
  reorderLevel?: number;

  @IsOptional() @IsString() @MaxLength(60)
  batchNumber?: string;

  @IsOptional() @IsDateString()
  expiresAt?: string;
}

export class UpdateInventoryItemDto extends CreateInventoryItemDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150)
  declare name: string;
}

export class RestockDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100_000) @Type(() => Number)
  quantity!: number;

  @IsOptional() @IsString() @MaxLength(200)
  reason?: string;

  @IsOptional() @IsString() @MaxLength(60)
  batchNumber?: string;

  @IsOptional() @IsDateString()
  expiresAt?: string;
}

export class AdjustDto {
  /** The corrected on-hand figure, not a delta: staff count what is there. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) @Type(() => Number)
  quantity!: number;

  @IsString() @MinLength(3) @MaxLength(200)
  reason!: string;
}

export class ConsumableLineDto {
  @IsUUID()
  itemId!: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1000) @Type(() => Number)
  quantity!: number;
}

/** What a clinician used during a visit. */
export class RecordConsumablesDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ConsumableLineDto)
  items!: ConsumableLineDto[];
}

export class CreateCategoryDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsOptional() @IsString() @MaxLength(120)
  nameAr?: string;

  @IsOptional() @IsBoolean()
  isVaccine?: boolean;
}

export class UsageQueryDto {
  @IsOptional() @IsInt() @Min(1) @Type(() => Number)
  page?: number;

  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number)
  pageSize?: number;
}
