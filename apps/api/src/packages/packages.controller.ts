import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import {
  AssignPackageDto,
  CreatePackageDto,
  ListAssignmentsDto,
  ListPackagesDto,
  PackagePaymentDto,
  UpdatePackageDto,
} from './dto/package.dto';
import { PackagesService } from './packages.service';

@Controller('packages')
export class PackagesController {
  constructor(private readonly packages: PackagesService) {}

  @Get()
  @RequirePermissions('package:view')
  list(@CurrentUser() user: AuthUser, @Query() query: ListPackagesDto) {
    return this.packages.list(user, query);
  }

  /** Sold packages. Listed before :id so the path is not read as an id. */
  @Get('assignments')
  @RequirePermissions('package:view')
  assignments(@CurrentUser() user: AuthUser, @Query() query: ListAssignmentsDto) {
    return this.packages.assignments(user, query);
  }

  @Get('assignments/:id')
  @RequirePermissions('package:view')
  assignment(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.packages.assignment(user, id);
  }

  @Post('assignments')
  @RequirePermissions('package:assign')
  assign(@CurrentUser() user: AuthUser, @Body() dto: AssignPackageDto) {
    return this.packages.assign(user, dto);
  }

  @Post('assignments/:id/paid')
  @RequirePermissions('package:assign')
  markPaid(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PackagePaymentDto,
  ) {
    return this.packages.setPaid(user, id, true, dto.method);
  }

  @Post('assignments/:id/unpaid')
  @RequirePermissions('package:assign')
  markUnpaid(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.packages.setPaid(user, id, false);
  }

  @Get(':id')
  @RequirePermissions('package:view')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.packages.findOne(user, id);
  }

  @Post()
  @RequirePermissions('package:manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePackageDto) {
    return this.packages.create(user, dto);
  }

  @Patch(':id')
  @RequirePermissions('package:manage')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePackageDto,
  ) {
    return this.packages.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('package:manage')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.packages.remove(user, id);
  }

  @Post(':id/restore')
  @RequirePermissions('package:manage')
  restore(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.packages.restore(user, id);
  }
}
