import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AccessTokenPayload } from '../common/types/auth-user';

export interface RequestContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Opaque tokens are stored as SHA-256 digests; the plaintext only ever leaves in the response. */
const digest = (token: string): string => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, ctx: RequestContext): Promise<AuthTokens> {
    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, provider: { isActive: true } },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });

    // Hash even when the user is unknown, so response timing does not reveal
    // which addresses exist.
    const hash = user?.passwordHash ?? (await this.dummyHash());
    const valid = await argon2.verify(hash, password).catch(() => false);

    if (!user || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const permissions = this.collectPermissions(user);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return this.issueTokens(user.id, user.providerId, user.email, permissions, ctx);
  }

  /**
   * Rotates the refresh token: the presented token is revoked and a new one
   * issued, so a captured token is single-use.
   */
  async refresh(refreshToken: string, ctx: RequestContext): Promise<AuthTokens> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: digest(refreshToken) },
      include: {
        user: {
          include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
        },
      },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const permissions = this.collectPermissions(stored.user);
    return this.issueTokens(
      stored.user.id,
      stored.user.providerId,
      stored.user.email,
      permissions,
      ctx,
    );
  }

  /** The doctor record bound to this login, when there is one. */
  async doctorFor(user: { userId: string; providerId: string }) {
    return this.prisma.doctor.findFirst({
      where: { userId: user.userId, providerId: user.providerId },
      select: { id: true, fullName: true },
    });
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: digest(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Always resolves, whether or not the address is registered, so the endpoint
   * cannot be used to enumerate accounts. Returns the token for the caller to
   * deliver by email; nothing is logged in plaintext.
   */
  async requestPasswordReset(email: string, ctx: RequestContext): Promise<string | null> {
    const user = await this.prisma.user.findFirst({ where: { email, isActive: true } });
    if (!user) return null;

    const token = randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.id,
      action: 'auth.password_reset_requested',
      entityType: 'user',
      entityId: user.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return token;
  }

  async resetPassword(token: string, password: string, ctx: RequestContext): Promise<void> {
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: digest(token) },
      include: { user: true },
    });

    if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    // Resetting a password invalidates every existing session for that user.
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: stored.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({ where: { id: stored.id }, data: { usedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.record({
      providerId: stored.user.providerId,
      actorUserId: stored.userId,
      action: 'auth.password_reset_completed',
      entityType: 'user',
      entityId: stored.userId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }

  private async issueTokens(
    userId: string,
    providerId: string,
    email: string,
    permissions: string[],
    ctx: RequestContext,
  ): Promise<AuthTokens> {
    const expiresIn = Number(process.env.JWT_ACCESS_TTL ?? 900);
    const payload: AccessTokenPayload = { sub: userId, pid: providerId, email, perms: permissions };

    const accessToken = await this.jwt.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn,
    });

    const refreshToken = randomBytes(48).toString('hex');
    const refreshTtl = Number(process.env.JWT_REFRESH_TTL ?? 2592000);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: digest(refreshToken),
        expiresAt: new Date(Date.now() + refreshTtl * 1000),
        ipAddress: ctx.ipAddress ?? null,
        userAgent: ctx.userAgent ?? null,
      },
    });

    return { accessToken, refreshToken, expiresIn };
  }

  private collectPermissions(user: {
    roles: { role: { permissions: { permission: { key: string } }[] } }[];
  }): string[] {
    const keys = new Set<string>();
    for (const { role } of user.roles) {
      for (const { permission } of role.permissions) keys.add(permission.key);
    }
    return [...keys].sort();
  }

  private dummyHashCache?: string;

  private async dummyHash(): Promise<string> {
    this.dummyHashCache ??= await argon2.hash(randomBytes(32).toString('hex'), {
      type: argon2.argon2id,
    });
    return this.dummyHashCache;
  }
}

/** Exported for tests that need constant-time comparison of opaque values. */
export const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
