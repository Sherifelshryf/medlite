import { Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestContext } from '../auth/auth.service';

/**
 * The provider's own accounts, as an administrator sees them.
 *
 * Passwords are set here and nowhere else: staff cannot change their own, so
 * a clinic always knows who holds which sign-in, and a forgotten password is
 * a word with the administrator rather than an email nobody sends.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { providerId: user.providerId },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        lastLoginAt: true,
        roles: { select: { role: { select: { key: true, name: true, nameAr: true } } } },
      },
      orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
    });
    return users.map(({ roles, ...rest }) => ({ ...rest, roles: roles.map((r) => r.role) }));
  }

  async setPassword(user: AuthUser, id: string, password: string, ctx: RequestContext): Promise<void> {
    const target = await this.prisma.user.findFirst({
      where: { id, providerId: user.providerId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('User not found');

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    // A new password ends every session the old one opened, including the
    // administrator's own when they change theirs; the web app signs them
    // straight back in with the new one.
    await this.prisma.$transaction([
      this.prisma.user.updateMany({ where: { id, providerId: user.providerId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'user.password_set',
      entityType: 'user',
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { own: id === user.userId },
    });
  }
}
