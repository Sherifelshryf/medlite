import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { SetPasswordDto } from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('user:manage')
  list(@CurrentUser() user: AuthUser) {
    return this.users.list(user);
  }

  /** Administrators only: nobody else can set a password, their own included. */
  @Post(':id/password')
  @RequirePermissions('user:manage')
  @HttpCode(204)
  async setPassword(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPasswordDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.users.setPassword(user, id, dto.password, {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }
}
