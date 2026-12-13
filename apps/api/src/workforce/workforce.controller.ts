import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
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
  ClockActionDto,
  CreateLeaveRequestDto,
  CreateOnCallCalloutDto,
  CreateOnCallScheduleDto,
  CreateShiftTemplateDto,
  CreateTrainingCatalogDto,
  CreateWorkCyclePatternDto,
  DecideLeaveRequestDto,
  ManualAttendanceDto,
  RecordTrainingDto,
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

  // --- Roster Calendar & Assignments ---
  @Get('roster')
  @Permissions(PERMISSIONS.WORKFORCE_READ)
  getRoster(
    @Query('from') from?: string,
    @Query('days') days?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    const parsedDays = days ? Number.parseInt(days, 10) : 14;
    return this.workforceService.getRosterCalendar({
      from,
      days: Number.isNaN(parsedDays) ? 14 : parsedDays,
      departmentId,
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
