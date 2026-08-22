import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { CreatePatientDto, SearchPatientsDto, UpdatePatientDto } from './dto/patient.dto';
import { PatientsService } from './patients.service';

@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @RequirePermissions('patient:view')
  search(@CurrentUser() user: AuthUser, @Query() query: SearchPatientsDto) {
    return this.patients.search(user, query);
  }

  @Get('duplicates')
  @RequirePermissions('patient:view')
  duplicates(
    @CurrentUser() user: AuthUser,
    @Query('mobile') mobile = '',
    @Query('fullName') fullName = '',
  ) {
    return this.patients.findDuplicates(user, mobile, fullName);
  }

  @Get(':id')
  @RequirePermissions('patient:view')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.findOne(user, id);
  }

  @Post()
  @RequirePermissions('patient:create')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePatientDto) {
    return this.patients.create(user, dto);
  }

  @Delete(':id')
  @RequirePermissions('patient:delete')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.patients.remove(user, id);
  }

  @Post(':id/restore')
  @RequirePermissions('patient:delete')
  restore(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.restore(user, id);
  }

  /** Clears the insurer, its expiry, and its discount in one step. */
  @Post(':id/insurance/clear')
  @RequirePermissions('patient:update')
  clearInsurance(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.clearInsurance(user, id);
  }

  @Patch(':id')
  @RequirePermissions('patient:update')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.patients.update(user, id, dto);
  }
}
