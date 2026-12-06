import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EmploymentStatus, EmploymentType, RoleCode } from '@prisma/client';

export class CreateEmployeeDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  employeeCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nickname?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  emergencyContactPhone?: string;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsEnum(EmploymentStatus)
  employmentStatus?: EmploymentStatus;

  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  workPatternLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  defaultShiftLabel?: string;

  @IsOptional()
  @IsBoolean()
  isOnCallEligible?: boolean;

  @IsOptional()
  @IsString()
  siteId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  sectionId?: string;

  @IsOptional()
  @IsString()
  positionId?: string;

  @IsOptional()
  @IsString()
  supervisorId?: string;

  // Optional immediate provisioning of linked User login account
  @IsOptional()
  @IsBoolean()
  createLoginAccount?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  loginPassword?: string;

  @IsOptional()
  @IsEnum(RoleCode)
  roleCode?: RoleCode;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nickname?: string | null;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  emergencyContactPhone?: string | null;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsEnum(EmploymentStatus)
  employmentStatus?: EmploymentStatus;

  @IsOptional()
  @IsDateString()
  hireDate?: string | null;

  @IsOptional()
  @IsDateString()
  terminationDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  workPatternLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  defaultShiftLabel?: string | null;

  @IsOptional()
  @IsBoolean()
  isOnCallEligible?: boolean;

  @IsOptional()
  @IsString()
  siteId?: string | null;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  sectionId?: string | null;

  @IsOptional()
  @IsString()
  positionId?: string | null;

  @IsOptional()
  @IsString()
  supervisorId?: string | null;

  @IsOptional()
  @IsString()
  userId?: string | null;
}

export class UpdateEmployeeStatusDto {
  @IsEnum(EmploymentStatus)
  employmentStatus!: EmploymentStatus;

  @IsOptional()
  @IsBoolean()
  deactivateLinkedUser?: boolean;
}
