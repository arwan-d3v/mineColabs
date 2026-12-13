import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AttendanceStatus, LeaveStatus, LeaveType, TrainingCategory } from '@prisma/client';

export class CreateShiftTemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  breakMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isOvernight?: boolean;
}

export class CreateWorkCyclePatternDto {
  @IsString()
  @MinLength(2)
  @MaxLength(36)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(90)
  workDays!: number;

  @IsInt()
  @Min(0)
  @Max(60)
  offDays!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  leaveCycleWorkDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  leaveCycleOffDays?: number;

  @IsOptional()
  @IsBoolean()
  isCustom?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;
}

export class AssignRosterDto {
  @IsString()
  employeeId!: string;

  @IsString()
  patternId!: string;

  @IsString()
  shiftTemplateId!: string;

  @IsOptional()
  @IsDateString()
  effectiveStartDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  cycleOffsetDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  annualLeaveQuota?: number;
}

export class CreateLeaveRequestDto {
  @IsOptional()
  @IsString()
  employeeId?: string;

  @IsEnum(LeaveType)
  leaveType!: LeaveType;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class DecideLeaveRequestDto {
  @IsEnum(LeaveStatus)
  status!: LeaveStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  decisionNote?: string;
}

export class ClockActionDto {
  @IsOptional()
  @IsString()
  employeeId?: string;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class ManualAttendanceDto {
  @IsString()
  employeeId!: string;

  @IsDateString()
  workDate!: string;

  @IsOptional()
  @IsString()
  shiftCode?: string;

  @IsOptional()
  @IsDateString()
  clockInAt?: string;

  @IsOptional()
  @IsDateString()
  clockOutAt?: string;

  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;

  @IsOptional()
  @IsInt()
  @Min(0)
  lateMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  workedMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  overtimeMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateOnCallScheduleDto {
  @IsString()
  employeeId!: string;

  @IsDateString()
  startAt!: string;

  @IsDateString()
  endAt!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  scopeArea!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  priorityLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateOnCallCalloutDto {
  @IsString()
  employeeId!: string;

  @IsOptional()
  @IsString()
  ticketId?: string;

  @IsOptional()
  @IsDateString()
  calledAt?: string;

  @IsOptional()
  @IsDateString()
  arrivedAt?: string;

  @IsOptional()
  @IsDateString()
  resolvedAt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  responseMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMinutes?: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  summary!: string;
}

export class CreateTrainingCatalogDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name!: string;

  @IsEnum(TrainingCategory)
  category!: TrainingCategory;

  @IsInt()
  @Min(0)
  @Max(120)
  validityMonths!: number;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;
}

export class RecordTrainingDto {
  @IsString()
  employeeId!: string;

  @IsString()
  trainingId!: string;

  @IsDateString()
  completedAt!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  certificateNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  provider?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
