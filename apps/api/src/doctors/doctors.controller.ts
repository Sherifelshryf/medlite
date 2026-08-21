import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { DoctorsService } from './doctors.service';
import { ListDoctorsDto } from './dto/doctor.dto';

@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Get()
  @RequirePermissions('doctor:view')
  list(@CurrentUser() user: AuthUser, @Query() query: ListDoctorsDto) {
    return this.doctors.list(user, query);
  }

  @Get(':id')
  @RequirePermissions('doctor:view')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.doctors.findOne(user, id);
  }
}
