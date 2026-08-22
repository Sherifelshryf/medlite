import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { ListAuditDto } from './dto/audit.dto';

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The provider's own activity log. Scoped by providerId like everything
   * else, so one tenant's log can never surface another's actions.
   */
  @Get()
  @RequirePermissions('audit:view')
  async list(@CurrentUser() user: AuthUser, @Query() query: ListAuditDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const q = query.q?.trim();

    const where = {
      providerId: user.providerId,
      ...(query.entityType && { entityType: query.entityType }),
      ...(query.action && { action: { contains: query.action, mode: 'insensitive' as const } }),
      ...(q && {
        OR: [
          { action: { contains: q, mode: 'insensitive' as const } },
          { entityType: { contains: q, mode: 'insensitive' as const } },
          { entityId: { contains: q, mode: 'insensitive' as const } },
          { ipAddress: { contains: q } },
          { actor: { is: { email: { contains: q, mode: 'insensitive' as const } } } },
          { actor: { is: { fullName: { contains: q, mode: 'insensitive' as const } } } },
        ],
      }),
    };

    const [items, total, entityTypes] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { actor: { select: { id: true, email: true, fullName: true } } },
      }),
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.groupBy({
        by: ['entityType'],
        where: { providerId: user.providerId },
        _count: { _all: true },
      }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      entityTypes: entityTypes
        .map((row) => ({ entityType: row.entityType, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
    };
  }
}
