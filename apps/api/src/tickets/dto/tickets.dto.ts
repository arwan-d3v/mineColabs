import {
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
} from 'class-validator';
import {
  MaterialRequestStatus,
  TicketPriority,
  TicketStatus,
  WorkType,
} from '@prisma/client';

export class CreateTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  description!: string;

  @IsOptional()
  @IsEnum(WorkType)
  workType?: WorkType;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  siteArea?: string;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsString()
  siteId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  equipmentId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  networkAssetId?: string;

  @IsOptional()
  @IsString()
  assigneeId?: string;

  @IsOptional()
  @IsDateString()
  breakdownStartedAt?: string;

  @IsOptional()
  @IsDateString()
  slaDueAt?: string;
}

export class UpdateTicketDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsEnum(WorkType)
  workType?: WorkType;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  siteArea?: string | null;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsString()
  siteId?: string | null;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  equipmentId?: string | null;

  @IsOptional()
  @IsString()
  categoryId?: string | null;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsDateString()
  expectedUpdatedAt?: string;
}

export class TransitionTicketDto {
  @IsEnum(TicketStatus)
  status!: TicketStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  permitReference?: string;

  @IsOptional()
  @IsDateString()
  expectedResumeAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsDateString()
  expectedUpdatedAt?: string;
}

export class RejectTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class AssignTicketDto {
  @IsOptional()
  @IsString()
  assigneeId?: string | null;
}

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class AddTicketMaterialDto {
  @IsOptional()
  @IsString()
  materialId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  partNumber!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  unit?: string;

  @IsNumber()
  @Min(0.01)
  qtyRequested!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  qtyUsed?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  mrNumber?: string;

  @IsOptional()
  @IsEnum(MaterialRequestStatus)
  status?: MaterialRequestStatus;

  @IsOptional()
  @IsDateString()
  etaDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class UpdateTicketMaterialDto {
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  qtyRequested?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  qtyUsed?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  mrNumber?: string | null;

  @IsOptional()
  @IsEnum(MaterialRequestStatus)
  status?: MaterialRequestStatus;

  @IsOptional()
  @IsDateString()
  etaDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string | null;
}

export class AddTicketManpowerDto {
  @IsString()
  employeeId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  roleInJob?: string;

  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsDateString()
  endedAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(48)
  manHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class AddTicketWorkDoneDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  stepNumber?: number;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rootCause?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  actionTaken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  testResult?: string;
}
