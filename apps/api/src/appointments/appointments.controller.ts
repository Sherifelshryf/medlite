import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentsService } from './appointments.service';
import {
  AvailabilityQueryDto,
  CancelAppointmentDto,
  ClinicalNoteDto,
  RecordPaymentDto,
  CompleteVisitDto,
  ChangeStatusDto,
  CreateAppointmentDto,
  DaySummaryQueryDto,
  ListAppointmentsDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @RequirePermissions('appointment:view')
  list(@CurrentUser() user: AuthUser, @Query() query: ListAppointmentsDto) {
    return this.appointments.list(user, query);
  }

  /** Dashboard "today at a glance". */
  @Get('summary')
  @RequirePermissions('dashboard:view')
  summary(@CurrentUser() user: AuthUser, @Query() query: DaySummaryQueryDto) {
    return this.appointments.daySummary(user, query.date, query.branchId);
  }

  /** Bookable start times, so staff pick from what is actually free. */
  @Get('availability')
  @RequirePermissions('appointment:view')
  availability(@CurrentUser() user: AuthUser, @Query() query: AvailabilityQueryDto) {
    return this.appointments.freeSlots(user, query.doctorId, query.date, query.durationMin ?? 30);
  }

  @Get(':id')
  @RequirePermissions('appointment:view')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointments.findOne(user, id);
  }

  @Post()
  @RequirePermissions('appointment:create')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAppointmentDto) {
    return this.appointments.create(user, dto);
  }

  @Patch(':id')
  @RequirePermissions('appointment:update')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentDto,
  ) {
    return this.appointments.update(user, id, dto);
  }

  @Post(':id/reschedule')
  @RequirePermissions('appointment:update')
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointments.reschedule(user, id, dto);
  }

  @Post(':id/status')
  @RequirePermissions('appointment:checkin')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ) {
    return this.appointments.changeStatus(user, id, dto);
  }

  /** Clinical notes and prescriptions, for whoever is treating the patient. */
  @Post(':id/clinical')
  @RequirePermissions('appointment:clinical')
  recordClinical(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClinicalNoteDto,
  ) {
    return this.appointments.recordClinical(user, id, dto);
  }

  @Post(':id/complete')
  @RequirePermissions('appointment:complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteVisitDto,
  ) {
    return this.appointments.completeVisit(user, id, dto);
  }

  @Post(':id/paid')
  @RequirePermissions('appointment:payment')
  markPaid(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.appointments.setPaid(user, id, true, dto.method);
  }

  @Post(':id/unpaid')
  @RequirePermissions('appointment:payment')
  markUnpaid(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointments.setPaid(user, id, false);
  }

  @Post(':id/cancel')
  @RequirePermissions('appointment:cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAppointmentDto,
  ) {
    return this.appointments.cancel(user, id, dto);
  }
}
