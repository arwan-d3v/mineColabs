import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CompensationLineItemInputDto {
  @IsString()
  @MaxLength(80)
  label!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  amount!: number;
}

export class UpsertCompensationProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  gradeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  contractType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  pohLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  workLocation?: string;

  @IsOptional()
  @IsIn(['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'])
  ptkpStatus?: string;

  @IsOptional()
  @IsBoolean()
  isCampProvided?: boolean;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  basicSalary?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  accomFixedRate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(31)
  accomFixedDays?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  accomDailyRate?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  accomZeroAlpaRate?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  fieldDailyRate?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  fieldNoAbsenceRate?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000_000)
  nightShiftRate?: number;

  @IsOptional()
  @IsBoolean()
  includeFixedInOtBase?: boolean;

  @IsOptional()
  @IsBoolean()
  includeFixedInBpjsBase?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(6)
  workPatternDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(4)
  @Max(16)
  defaultShiftHours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  jkkRatePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  jkmRatePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  bpjsKesEmpPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  bpjsKesCompPct?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  bpjsKesCap?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(10)
  jhtEmpPct?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(10)
  jpEmpPct?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  jpCap?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(500_000_000)
  naturaTaxEstimate?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  bankName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  bankAccountNo?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompensationLineItemInputDto)
  customAllowances?: CompensationLineItemInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompensationLineItemInputDto)
  customDeductions?: CompensationLineItemInputDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string | null;

  @IsOptional()
  @IsBoolean()
  verify?: boolean;
}

export class VerifyCompensationDto {
  @IsBoolean()
  verified!: boolean;
}

export class ReviewCompensationChangeRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reviewNote?: string | null;
}

export class FreezePayrollRunDto {
  @IsString()
  periodId!: string;

  @IsOptional()
  @IsIn(['hybrid', 'forecast', 'actual_verified'])
  dataMode?: 'hybrid' | 'forecast' | 'actual_verified';

  @IsOptional()
  @IsBoolean()
  includeThr?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string | null;
}
