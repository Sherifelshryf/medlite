import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService, sentFields } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { InventoryMovement } from '../generated/prisma/enums';
import type {
  AdjustDto,
  ConsumableLineDto,
  CreateCategoryDto,
  CreateInventoryItemDto,
  ListInventoryDto,
  RestockDto,
  UpdateInventoryItemDto,
  UsageQueryDto,
} from './dto/inventory.dto';

export type StockState = 'IN_STOCK' | 'LOW' | 'OUT';

/** One rule for what "low" means, used by the list, the alerts, and the UI. */
export function stockState(quantity: number, reorderLevel: number | null): StockState {
  if (quantity <= 0) return 'OUT';
  if (reorderLevel !== null && quantity <= reorderLevel) return 'LOW';
  return 'IN_STOCK';
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, query: ListInventoryDto) {
    const q = query.q?.trim();

    const items = await this.prisma.inventoryItem.findMany({
      where: {
        providerId: user.providerId,
        ...(query.includeArchived ? {} : { archivedAt: null }),
        ...(query.categoryId && { categoryId: query.categoryId }),
        ...(query.branchId && { branchId: query.branchId }),
        ...(q && {
          OR: [
            { name: { contains: q, mode: 'insensitive' as const } },
            { nameAr: { contains: q } },
            { sku: { contains: q, mode: 'insensitive' as const } },
            { location: { contains: q, mode: 'insensitive' as const } },
          ],
        }),
      },
      include: {
        category: { select: { id: true, name: true, isVaccine: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: [{ name: 'asc' }],
    });

    const decorated = items.map((item) => ({
      ...item,
      stockState: stockState(Number(item.quantity), item.reorderLevel === null ? null : Number(item.reorderLevel)),
    }));

    const filtered = query.stock
      ? decorated.filter((item) => item.stockState === query.stock!.toUpperCase())
      : decorated;

    return {
      items: filtered,
      total: filtered.length,
      alerts: decorated.filter((item) => item.stockState !== 'IN_STOCK').length,
    };
  }

  async categories(user: AuthUser) {
    return this.prisma.inventoryCategory.findMany({
      where: { providerId: user.providerId, isActive: true },
      orderBy: { name: 'asc' },
      include: { _count: { select: { items: true } } },
    });
  }

  async createCategory(user: AuthUser, dto: CreateCategoryDto) {
    const existing = await this.prisma.inventoryCategory.findFirst({
      where: { providerId: user.providerId, name: dto.name },
    });
    if (existing) throw new ConflictException('A category with this name already exists.');

    return this.prisma.inventoryCategory.create({
      data: {
        providerId: user.providerId,
        name: dto.name,
        nameAr: dto.nameAr ?? null,
        isVaccine: dto.isVaccine ?? false,
      },
    });
  }

  async findOne(user: AuthUser, id: string) {
    const item = await this.prisma.inventoryItem.findFirst({
      where: { id, providerId: user.providerId },
      include: {
        category: { select: { id: true, name: true, isVaccine: true } },
        branch: { select: { id: true, name: true } },
      },
    });
    if (!item) throw new NotFoundException('Item not found');

    return {
      ...item,
      stockState: stockState(
        Number(item.quantity),
        item.reorderLevel === null ? null : Number(item.reorderLevel),
      ),
    };
  }

  async create(user: AuthUser, dto: CreateInventoryItemDto) {
    const clash = await this.prisma.inventoryItem.findFirst({
      where: { providerId: user.providerId, name: dto.name },
    });
    if (clash) throw new ConflictException('An item with this name already exists.');

    if (dto.categoryId) await this.assertCategory(user, dto.categoryId);

    const quantity = dto.quantity ?? 0;
    const item = await this.prisma.$transaction(async (tx) => {
      const created = await tx.inventoryItem.create({
        data: {
          providerId: user.providerId,
          categoryId: dto.categoryId ?? null,
          branchId: dto.branchId ?? null,
          name: dto.name,
          nameAr: dto.nameAr ?? null,
          sku: dto.sku ?? null,
          unit: dto.unit ?? 'unit',
          location: dto.location ?? null,
          unitPrice: dto.unitPrice ?? null,
          quantity,
          reorderLevel: dto.reorderLevel ?? null,
          batchNumber: dto.batchNumber ?? null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        },
        select: { id: true },
      });

      // Opening stock is a ledger entry like any other, so the running total
      // is always explained by the history.
      if (quantity > 0) {
        await tx.inventoryUsage.create({
          data: {
            providerId: user.providerId,
            itemId: created.id,
            movement: InventoryMovement.ADD,
            quantity,
            balanceAfter: quantity,
            reason: 'Opening stock',
            recordedById: user.userId,
          },
        });
      }
      return created;
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'inventory.item_created',
      entityType: 'inventory_item',
      entityId: item.id,
      metadata: { name: dto.name, quantity },
    });

    return this.findOne(user, item.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateInventoryItemDto) {
    await this.findOne(user, id);
    if (dto.categoryId) await this.assertCategory(user, dto.categoryId);

    // Quantity is deliberately not editable here: it moves only through
    // restock, consumption, or an explicit counted adjustment, so the ledger
    // never disagrees with the total.
    await this.prisma.inventoryItem.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.branchId !== undefined && { branchId: dto.branchId }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.unit !== undefined && { unit: dto.unit }),
        ...(dto.location !== undefined && { location: dto.location }),
        ...(dto.unitPrice !== undefined && { unitPrice: dto.unitPrice }),
        ...(dto.reorderLevel !== undefined && { reorderLevel: dto.reorderLevel }),
        ...(dto.batchNumber !== undefined && { batchNumber: dto.batchNumber }),
        ...(dto.expiresAt !== undefined && { expiresAt: new Date(dto.expiresAt) }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'inventory.item_updated',
      entityType: 'inventory_item',
      entityId: id,
      metadata: { fields: sentFields(dto) },
    });

    return this.findOne(user, id);
  }

  /** Archived, never deleted: usage history has to keep pointing at a real row. */
  async setArchived(user: AuthUser, id: string, archived: boolean) {
    await this.findOne(user, id);

    await this.prisma.inventoryItem.updateMany({
      where: { id, providerId: user.providerId },
      data: { archivedAt: archived ? new Date() : null },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: archived ? 'inventory.item_archived' : 'inventory.item_restored',
      entityType: 'inventory_item',
      entityId: id,
    });

    return this.findOne(user, id);
  }

  async restock(user: AuthUser, id: string, dto: RestockDto) {
    const item = await this.findOne(user, id);
    if (item.archivedAt) throw new ConflictException('Restore the item before restocking it.');

    const balanceAfter = Number(item.quantity) + dto.quantity;

    await this.prisma.$transaction([
      this.prisma.inventoryItem.update({
        where: { id },
        data: {
          quantity: balanceAfter,
          ...(dto.batchNumber && { batchNumber: dto.batchNumber }),
          ...(dto.expiresAt && { expiresAt: new Date(dto.expiresAt) }),
        },
      }),
      this.prisma.inventoryUsage.create({
        data: {
          providerId: user.providerId,
          itemId: id,
          movement: InventoryMovement.ADD,
          quantity: dto.quantity,
          balanceAfter,
          reason: dto.reason ?? 'Restock',
          recordedById: user.userId,
        },
      }),
    ]);

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'inventory.restocked',
      entityType: 'inventory_item',
      entityId: id,
      metadata: { quantity: dto.quantity, balanceAfter },
    });

    return this.findOne(user, id);
  }

  /** A counted correction. The reason is mandatory: stock does not move by itself. */
  async adjust(user: AuthUser, id: string, dto: AdjustDto) {
    const item = await this.findOne(user, id);
    const delta = dto.quantity - Number(item.quantity);
    if (delta === 0) return item;

    await this.prisma.$transaction([
      this.prisma.inventoryItem.update({ where: { id }, data: { quantity: dto.quantity } }),
      this.prisma.inventoryUsage.create({
        data: {
          providerId: user.providerId,
          itemId: id,
          movement: InventoryMovement.ADJUST,
          quantity: Math.abs(delta),
          balanceAfter: dto.quantity,
          reason: dto.reason,
          recordedById: user.userId,
        },
      }),
    ]);

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'inventory.adjusted',
      entityType: 'inventory_item',
      entityId: id,
      metadata: { from: Number(item.quantity), to: dto.quantity, reason: dto.reason },
    });

    return this.findOne(user, id);
  }

  async usage(user: AuthUser, id: string, query: UsageQueryDto) {
    await this.findOne(user, id);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const where = { itemId: id, providerId: user.providerId };
    const [items, total] = await Promise.all([
      this.prisma.inventoryUsage.findMany({
        where,
        orderBy: { recordedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          appointment: {
            select: {
              id: true,
              scheduledAt: true,
              patient: { select: { id: true, fullName: true, code: true } },
              doctor: { select: { id: true, fullName: true } },
            },
          },
        },
      }),
      this.prisma.inventoryUsage.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  /**
   * Deducts what a clinician used during a visit. Everything moves in one
   * transaction: a partial record would leave the shelf disagreeing with the
   * ledger, which is worse than refusing outright.
   */
  async recordConsumables(user: AuthUser, appointmentId: string, lines: ConsumableLineDto[]) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, providerId: user.providerId },
      select: { id: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    if (lines.length === 0) return { recorded: 0 };

    const resolved: { item: { id: string; name: string; quantity: unknown; unit: string }; quantity: number }[] = [];
    for (const line of lines) {
      const item = await this.prisma.inventoryItem.findFirst({
        where: { id: line.itemId, providerId: user.providerId, archivedAt: null },
      });
      if (!item) throw new NotFoundException('Inventory item not found');
      if (Number(item.quantity) < line.quantity) {
        throw new ConflictException(
          `Not enough ${item.name} in stock: ${Number(item.quantity)} ${item.unit} left.`,
        );
      }
      resolved.push({ item, quantity: line.quantity });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const { item, quantity } of resolved) {
        const balanceAfter = Number(item.quantity) - quantity;
        await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: balanceAfter } });
        await tx.inventoryUsage.create({
          data: {
            providerId: user.providerId,
            itemId: item.id,
            appointmentId,
            movement: InventoryMovement.CONSUME,
            quantity,
            balanceAfter,
            reason: 'Used during appointment',
            recordedById: user.userId,
          },
        });
      }
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'inventory.consumed',
      entityType: 'appointment',
      entityId: appointmentId,
      metadata: {
        items: resolved.map((r) => ({ id: r.item.id, name: r.item.name, quantity: r.quantity })),
      },
    });

    return { recorded: resolved.length };
  }

  private async assertCategory(user: AuthUser, categoryId: string): Promise<void> {
    const category = await this.prisma.inventoryCategory.findFirst({
      where: { id: categoryId, providerId: user.providerId },
      select: { id: true },
    });
    if (!category) throw new BadRequestException('Category not found');
  }
}
