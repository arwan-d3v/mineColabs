import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PrestartCheckResult,
  PrestartItemSeverity,
  VehicleStatus,
} from '@prisma/client';

export class CreateVehicleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  hullNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  plateNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsInt()
  @Min(1980)
  @Max(2100)
  year?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourMeter?: number;

  @IsOptional()
  @IsDateString()
  stnkExpiresAt?: string;

  @IsOptional()
  @IsDateString()
  kirExpiresAt?: string;

  @IsOptional()
  @IsDateString()
  insuranceExpiresAt?: string;

  @IsOptional()
  @IsDateString()
  commissioningExpiresAt?: string;

  @IsOptional()
  @IsString()
  siteId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  plateNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1980)
  @Max(2100)
  year?: number | null;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourMeter?: number;

  @IsOptional()
  @IsDateString()
  stnkExpiresAt?: string | null;

  @IsOptional()
  @IsDateString()
  kirExpiresAt?: string | null;

  @IsOptional()
  @IsDateString()
  insuranceExpiresAt?: string | null;

  @IsOptional()
  @IsDateString()
  commissioningExpiresAt?: string | null;

  @IsOptional()
  @IsString()
  siteId?: string | null;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePrestartItemInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(48)
  section?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  orderIndex?: number;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  label!: string;

  @IsEnum(PrestartItemSeverity)
  severity!: PrestartItemSeverity;

  @IsOptional()
  @IsBoolean()
  requiresPhotoOnFail?: boolean;
}

export class CreatePrestartTemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePrestartItemInputDto)
  items!: CreatePrestartItemInputDto[];
}

export class PrestartAnswerInputDto {
  @IsOptional()
  @IsString()
  itemId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  itemLabel!: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  section?: string;

  @IsEnum(PrestartItemSeverity)
  severity!: PrestartItemSeverity;

  @IsEnum(PrestartCheckResult)
  result!: PrestartCheckResult;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class SubmitPrestartDto {
  @IsString()
  vehicleId!: string;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsString()
  driverEmployeeId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourMeter?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  shiftLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  gpsLat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  gpsLng?: number;

  @IsOptional()
  @IsDateString()
  inspectedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientMutationId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PrestartAnswerInputDto)
  answers!: PrestartAnswerInputDto[];
}

export class CreateManualDefectDto {
  @IsString()
  vehicleId!: string;

  @IsEnum(PrestartItemSeverity)
  severity!: PrestartItemSeverity;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  description!: string;

  @IsOptional()
  @IsBoolean()
  autoCreateWorkOrder?: boolean;
}

export class RestoreVehicleDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
