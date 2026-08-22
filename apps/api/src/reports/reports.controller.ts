import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { DailyQueryDto, OverviewQueryDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @RequirePermissions('report:view')
  overview(@CurrentUser() user: AuthUser, @Query() query: OverviewQueryDto) {
    return this.reports.overview(user, query);
  }

  @Get('yearly')
  @RequirePermissions('report:view')
  yearly(@CurrentUser() user: AuthUser) {
    return this.reports.yearly(user);
  }

  /** The day's cash sheet, also shown on the dashboard. */
  @Get('daily')
  @RequirePermissions('report:view')
  daily(@CurrentUser() user: AuthUser, @Query() query: DailyQueryDto) {
    return this.reports.daily(user, query);
  }
}
