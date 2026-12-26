import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  AssignRosterDto,
  BulkRosterOverrideDto,
  ClockActionDto,
  CreateLeaveRequestDto,
  CreateOnCallCalloutDto,
  CreateOnCallScheduleDto,
  CreateRosterPeriodDto,
  CreateShiftTemplateDto,
  CreateTrainingCatalogDto,
  CreateWorkCyclePatternDto,
  DecideLeaveRequestDto,
  ManualAttendanceDto,
  RecordTrainingDto,
  SetRosterPeriodClosedDto,
  ToggleKimperDto,
  UpdateShiftTemplateDto,
  VerifyAttendanceDto,
} from './dto/workforce.dto';
import { WorkforceService } from './workforce.service';

@Controller('workforce')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WorkforceController {
  constructor(private readonly workforceService: WorkforceService) {}

  // --- Shift Templates & Work/Leave Cycles ---
  @Get('shifts')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findShifts() {
    return this.workforceService.findShifts();
  }

  @Post('shifts')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createShift(
    @Body() dto: CreateShiftTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createShift(dto, actor.id, ip);
  }

  @Patch('shifts/:id')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  updateShift(
    @Param('id') id: string,
    @Body() dto: UpdateShiftTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.updateShift(id, dto, actor.id, ip);
  }

  @Delete('shifts/:id')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  deactivateShift(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.deactivateShift(id, actor.id, ip);
  }

  @Get('patterns')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findPatterns() {
    return this.workforceService.findPatterns();
  }

  @Post('patterns')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createPattern(
    @Body() dto: CreateWorkCyclePatternDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createPattern(dto, actor.id, ip);
  }

  // --- Custom Closing / Cutoff Periods (Periode Tutup Buku) ---
  @Get('periods')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findPeriods() {
    return this.workforceService.findPeriods();
  }

  @Post('periods')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createPeriod(
    @Body() dto: CreateRosterPeriodDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createPeriod(dto, actor.id, ip);
  }

  @Patch('periods/:id/close')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  setPeriodClosed(
    @Param('id') id: string,
    @Body() dto: SetRosterPeriodClosedDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.setPeriodClosed(id, dto, actor, ip);
  }

  // --- Roster Calendar, Assignments & Per-Day/Week Overrides ---
  @Get('roster')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  getRoster(
    @Query('periodId') periodId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('days') days?: string,
    @Query('departmentId') departmentId?: string,
    @Query('scheduleCategory') scheduleCategory?: string,
  ) {
    const parsedDays = days ? Number.parseInt(days, 10) : 14;
    return this.workforceService.getRosterCalendar({
      periodId,
      from,
      to,
      days: Number.isNaN(parsedDays) ? 14 : parsedDays,
      departmentId,
      scheduleCategory,
    });
  }

  @Post('roster/assign')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  assignRoster(
    @Body() dto: AssignRosterDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.assignRoster(dto, actor.id, ip);
  }

  @Post('roster/overrides/bulk')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  bulkUpsertOverrides(
    @Body() dto: BulkRosterOverrideDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.bulkUpsertOverrides(dto, actor.id, ip);
  }

  @Post('kimper/toggle')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  toggleKimper(
    @Body() dto: ToggleKimperDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.toggleKimper(dto, actor.id, ip);
  }

  // --- Leave Requests ---
  @Get('leaves')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findLeaves() {
    return this.workforceService.findLeaves();
  }

  @Post('leaves')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  createLeave(
    @Body() dto: CreateLeaveRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createLeave(dto, actor, ip);
  }

  @Post('leaves/:id/decide')
  @Permissions(PERMISSIONS.WORKFORCE_APPROVE)
  decideLeave(
    @Param('id') id: string,
    @Body() dto: DecideLeaveRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.decideLeave(id, dto, actor, ip);
  }

  // --- Attendance ---
  @Get('attendance')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findAttendance(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.workforceService.findAttendance({ from, to, employeeId });
  }

  @Post('attendance/clock-in')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  clockIn(
    @Body() dto: ClockActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.clockIn(dto, actor, ip);
  }

  @Post('attendance/clock-out')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  clockOut(
    @Body() dto: ClockActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.clockOut(dto, actor, ip);
  }

  @Post('attendance/manual')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  recordManualAttendance(
    @Body() dto: ManualAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.recordManualAttendance(dto, actor.id, ip);
  }

  @Post('attendance/:id/verify')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  verifyAttendance(
    @Param('id') id: string,
    @Body() dto: VerifyAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.verifyAttendance(id, dto, actor, ip);
  }

  // --- On-Call & Callouts ---
  @Get('on-call')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findOnCall() {
    return this.workforceService.findOnCallSchedules();
  }

  @Post('on-call')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createOnCall(
    @Body() dto: CreateOnCallScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createOnCallSchedule(dto, actor.id, ip);
  }

  @Delete('on-call/:id')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  deleteOnCall(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.deleteOnCallSchedule(id, actor.id, ip);
  }

  @Get('on-call/callouts')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  findCallouts() {
    return this.workforceService.findOnCallCallouts();
  }

  @Post('on-call/callouts')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createCallout(
    @Body() dto: CreateOnCallCalloutDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createOnCallCallout(dto, actor.id, ip);
  }

  // --- Training Catalog & Matrix ---
  @Get('training/matrix')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  getTrainingMatrix(@Query('departmentId') departmentId?: string) {
    return this.workforceService.getTrainingMatrix(departmentId);
  }

  @Post('training/catalog')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  createTrainingCatalog(
    @Body() dto: CreateTrainingCatalogDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.createTrainingCatalog(dto, actor.id, ip);
  }

  @Post('training/records')
  @Permissions(PERMISSIONS.WORKFORCE_WRITE)
  recordTraining(
    @Body() dto: RecordTrainingDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.workforceService.recordTraining(dto, actor.id, ip);
  }
}
