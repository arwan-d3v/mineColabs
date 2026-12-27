import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AttendanceStatus,
  LeaveStatus,
  LeaveType,
  RosterPositionGroup,
  ScheduleCategory,
  TrainingCategory,
} from '@prisma/client';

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

export class UpdateShiftTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  breakMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isOvernight?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class WeeklyShiftSlotInputDto {
  @IsInt()
  @Min(1)
  @Max(52)
  weekIndex!: number;

  @IsIn(['WORK', 'OFF', 'ROSTER_LEAVE'])
  dayType!: 'WORK' | 'OFF' | 'ROSTER_LEAVE';

  @IsOptional()
  @IsString()
  @MaxLength(32)
  shiftCode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;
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

  @IsOptional()
  @IsEnum(ScheduleCategory)
  scheduleCategory?: ScheduleCategory;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  periodDays?: number;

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
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WeeklyShiftSlotInputDto)
  weeklyShiftPlan?: WeeklyShiftSlotInputDto[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  officeWorkWeekdays?: number[];

  @IsOptional()
  @IsBoolean()
  isCustom?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;
}

export class CreateRosterPeriodDto {
  @IsString()
  @MinLength(2)
  @MaxLength(36)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  cutoffDay?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class SetRosterPeriodClosedDto {
  @IsBoolean()
  isClosed!: boolean;
}

export class BulkRosterOverrideDto {
  @IsString()
  employeeId!: string;

  @IsArray()
  @IsDateString({}, { each: true })
  dates!: string[];

  @IsOptional()
  @IsIn(['WORK', 'NS', 'LS', 'OFF', 'OTW', 'ROSTER_LEAVE', 'OS'])
  dayType?: 'WORK' | 'NS' | 'LS' | 'OFF' | 'OTW' | 'ROSTER_LEAVE' | 'OS';

  @IsOptional()
  @IsString()
  shiftTemplateId?: string | null;

  @IsOptional()
  @IsBoolean()
  respectFixedOff?: boolean;

  @IsOptional()
  @IsBoolean()
  clear?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class ToggleKimperDto {
  @IsString()
  employeeId!: string;

  @IsBoolean()
  active!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  certificateNo?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  validityMonths?: number;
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

  @IsOptional()
  @IsEnum(RosterPositionGroup)
  rosterGroup?: RosterPositionGroup;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  fixedOffWeekdays?: number[];

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(180)
  maxOnSiteDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  rrDays?: number;

  @IsOptional()
  @IsBoolean()
  useOtwDay?: boolean;

  @IsOptional()
  @IsBoolean()
  useOsDay?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  initialDayCounter?: number;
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

  @IsOptional()
  @IsDateString()
  clientTimestamp?: string;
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

  @IsOptional()
  @IsBoolean()
  verifyBySpv?: boolean;
}

export class VerifyAttendanceDto {
  @IsBoolean()
  verified!: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24)
  verifiedWorkHours?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24)
  verifiedOvertimeHrs?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  verificationNote?: string | null;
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
