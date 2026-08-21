import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { throttleLimits } from '../common/throttle.config';
import { AuthService, type RequestContext } from './auth.service';
import {
  LoginDto,
  RefreshDto,
  RequestPasswordResetDto,
  ResetPasswordDto,
} from './dto/auth.dto';

const contextOf = (req: Request): RequestContext => ({
  ipAddress: req.ip ?? null,
  userAgent: req.headers['user-agent'] ?? null,
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: throttleLimits.login(), ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto.email, dto.password, contextOf(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: throttleLimits.refresh(), ttl: 60_000 } })
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, contextOf(req));
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Body() dto: RefreshDto): Promise<void> {
    await this.auth.logout(dto.refreshToken);
  }

  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logoutAll(user.userId);
  }

  /**
   * Responds identically whether or not the address exists. In development the
   * token is returned directly; in production it is only ever emailed.
   */
  @Public()
  @Post('password-reset/request')
  @HttpCode(202)
  @Throttle({ default: { limit: throttleLimits.passwordReset(), ttl: 300_000 } })
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto, @Req() req: Request) {
    const token = await this.auth.requestPasswordReset(dto.email, contextOf(req));
    const body: { message: string; resetToken?: string } = {
      message: 'If that address is registered, a reset link has been sent.',
    };
    if (process.env.NODE_ENV !== 'production' && token) body.resetToken = token;
    return body;
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(204)
  @Throttle({ default: { limit: throttleLimits.passwordReset(), ttl: 300_000 } })
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request): Promise<void> {
    await this.auth.resetPassword(dto.token, dto.password, contextOf(req));
  }

  /**
   * The session, plus the caller's own doctor record if they have one. The UI
   * needs that to know whether a personal clinic list exists at all — a
   * permission says what someone may do, not who they are.
   */
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const doctor = await this.auth.doctorFor(user);
    return { ...user, doctorId: doctor?.id ?? null, doctorName: doctor?.fullName ?? null };
  }
}
