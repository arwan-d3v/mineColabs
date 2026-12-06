import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { EmploymentStatus, EmploymentType } from '@prisma/client';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatusDto,
} from './dto/employees.dto';
import { EmployeesService } from './employees.service';

@Controller('employees')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @Permissions(PERMISSIONS.EMPLOYEE_READ)
  findAll(
    @Query('search') search?: string,
    @Query('siteId') siteId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('sectionId') sectionId?: string,
    @Query('status') status?: EmploymentStatus,
    @Query('employmentType') employmentType?: EmploymentType,
  ) {
    return this.employeesService.findAll({
      search,
      siteId,
      departmentId,
      sectionId,
      status,
      employmentType,
    });
  }

  @Get(':id')
  @Permissions(PERMISSIONS.EMPLOYEE_READ)
  findOne(@Param('id') id: string) {
    return this.employeesService.findOne(id);
  }

  @Post()
  @Permissions(PERMISSIONS.EMPLOYEE_WRITE)
  create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.employeesService.create(dto, actor, ip);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.EMPLOYEE_WRITE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.employeesService.update(id, dto, actor, ip);
  }

  @Patch(':id/status')
  @Permissions(PERMISSIONS.EMPLOYEE_WRITE)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.employeesService.updateStatus(id, dto, actor, ip);
  }
}
