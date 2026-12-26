import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PayrollDataMode, PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  FreezePayrollRunDto,
  ReviewCompensationChangeRequestDto,
  UpsertCompensationProfileDto,
  VerifyCompensationDto,
} from './dto/payroll.dto';
import { PayrollService } from './payroll.service';

@Controller('payroll')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  // =========================================================================
  // STRICT PRIVATE SELF ROUTES (Every logged-in employee sees ONLY their own)
  // =========================================================================
  @Get('me/profile')
  @Permissions(PERMISSIONS.PAYROLL_SELF)
  getMyProfile(@CurrentUser() actor: AuthenticatedUser) {
    return this.payrollService.getMyProfile(actor);
  }

  @Put('me/profile')
  @Permissions(PERMISSIONS.PAYROLL_SELF)
  updateMyProfile(
    @Body() dto: UpsertCompensationProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.updateMyProfile(dto, actor, ip);
  }

  @Get('me/statement')
  @Permissions(PERMISSIONS.PAYROLL_SELF)
  getMyStatement(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('periodId') periodId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('includeThr') includeThr?: string,
    @Query('dataMode') dataMode?: PayrollDataMode,
  ) {
    return this.payrollService.getMyStatement(actor, {
      periodId,
      from,
      to,
      includeThr: includeThr === 'true',
      dataMode,
    });
  }

  @Delete('me/change-requests/:requestId')
  @Permissions(PERMISSIONS.PAYROLL_SELF)
  cancelMyChangeRequest(
    @Param('requestId') requestId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.payrollService.cancelMyChangeRequest(requestId, actor);
  }

  // =========================================================================
  // STRICT ADMIN HR & SUPER ADMIN ROUTES (Summary Report, Edit & Verify Lock)
  // =========================================================================
  @Get('hr/change-requests')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  listHrChangeRequests(@Query('status') status?: string) {
    return this.payrollService.listHrChangeRequests(status);
  }

  @Post('hr/change-requests/:requestId/review')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  reviewChangeRequest(
    @Param('requestId') requestId: string,
    @Body() dto: ReviewCompensationChangeRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.reviewChangeRequestByHr(
      requestId,
      dto.decision,
      dto.reviewNote,
      actor,
      ip,
    );
  }

  @Get('hr/summary')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  getHrSummary(
    @Query('periodId') periodId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('departmentId') departmentId?: string,
    @Query('includeThr') includeThr?: string,
    @Query('dataMode') dataMode?: PayrollDataMode,
  ) {
    return this.payrollService.getHrSummary({
      periodId,
      from,
      to,
      departmentId,
      includeThr: includeThr === 'true',
      dataMode,
    });
  }

  @Get('hr/employee/:employeeId/statement')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  getEmployeeStatementByHr(
    @Param('employeeId') employeeId: string,
    @Query('periodId') periodId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('includeThr') includeThr?: string,
    @Query('dataMode') dataMode?: PayrollDataMode,
  ) {
    return this.payrollService.buildStatementForEmployee(employeeId, {
      periodId,
      from,
      to,
      includeThr: includeThr === 'true',
      dataMode,
    });
  }

  @Put('hr/employee/:employeeId/profile')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  updateEmployeeProfileByHr(
    @Param('employeeId') employeeId: string,
    @Body() dto: UpsertCompensationProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.updateEmployeeProfileByHr(employeeId, dto, actor, ip);
  }

  @Post('hr/employee/:employeeId/verify')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  verifyEmployeeProfile(
    @Param('employeeId') employeeId: string,
    @Body() dto: VerifyCompensationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.setHrVerification(employeeId, dto.verified, actor, ip);
  }

  @Post('hr/runs/freeze')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  freezePayrollRun(
    @Body() dto: FreezePayrollRunDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.freezePayrollRun(dto, actor, ip);
  }

  @Delete('hr/runs/:periodId')
  @Permissions(PERMISSIONS.PAYROLL_ADMIN)
  unfreezePayrollRun(
    @Param('periodId') periodId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.payrollService.unfreezePayrollRun(periodId, actor, ip);
  }
}
