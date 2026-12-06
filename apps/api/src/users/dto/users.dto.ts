import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { RoleCode } from '@prisma/client';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsEnum(RoleCode)
  role?: RoleCode;
}

export class UpdateUserRoleDto {
  @IsEnum(RoleCode)
  role!: RoleCode;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
