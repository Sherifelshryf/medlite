import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService, sentFields } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import type {
  AssignPackageDto,
  CreatePackageDto,
  ListAssignmentsDto,
  ListPackagesDto,
  UpdatePackageDto,
} from './dto/package.dto';

const PACKAGE_INCLUDE = {
  clinic: { select: { id: true, name: true } },
  doctor: { select: { id: true, fullName: true, specialty: true } },
  _count: { select: { assigned: true } },
} as const;

@Injectable()
export class PackagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, query: ListPackagesDto) {
    const q = query.q?.trim();
    return this.prisma.package.findMany({
      where: {
        providerId: user.providerId,
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(query.clinicId && { clinicId: query.clinicId }),
        ...(q && {
          OR: [
            { name: { contains: q, mode: 'insensitive' as const } },
            { nameAr: { contains: q } },
          ],
        }),
      },
      include: PACKAGE_INCLUDE,
      orderBy: { name: 'asc' },
    });
  }

  async findOne(user: AuthUser, id: string) {
    const found = await this.prisma.package.findFirst({
      where: { id, providerId: user.providerId },
      include: PACKAGE_INCLUDE,
    });
    if (!found) throw new NotFoundException('Package not found');
    return found;
  }

  async create(user: AuthUser, dto: CreatePackageDto) {
    const clash = await this.prisma.package.findFirst({
      where: { providerId: user.providerId, name: dto.name },
      select: { id: true },
    });
    if (clash) throw new ConflictException('A package with this name already exists.');

    await this.assertReferences(user, dto.clinicId, dto.doctorId);

    const created = await this.prisma.package.create({
      data: {
        providerId: user.providerId,
        name: dto.name,
        nameAr: dto.nameAr ?? null,
        description: dto.description ?? null,
        clinicId: dto.clinicId ?? null,
        doctorId: dto.doctorId ?? null,
        sessionCount: dto.sessionCount,
        price: dto.price,
        validityDays: dto.validityDays ?? null,
      },
      select: { id: true },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'package.created',
      entityType: 'package',
      entityId: created.id,
      metadata: { name: dto.name, sessions: dto.sessionCount, price: dto.price },
    });

    return this.findOne(user, created.id);
  }

  async update(user: AuthUser, id: string, dto: UpdatePackageDto) {
    await this.findOne(user, id);
    await this.assertReferences(user, dto.clinicId, dto.doctorId);

    await this.prisma.package.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.clinicId !== undefined && { clinicId: dto.clinicId }),
        ...(dto.doctorId !== undefined && { doctorId: dto.doctorId }),
        ...(dto.sessionCount !== undefined && { sessionCount: dto.sessionCount }),
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.validityDays !== undefined && { validityDays: dto.validityDays }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'package.updated',
      entityType: 'package',
      entityId: id,
      metadata: { fields: sentFields(dto) },
    });

    return this.findOne(user, id);
  }

  /**
   * Removal deactivates. Patients hold assignments against the package and
   * their sessions still have to mean something; deleting the row would take
   * their entitlement with it.
   */
  async remove(user: AuthUser, id: string) {
    const found = await this.findOne(user, id);

    await this.prisma.package.updateMany({
      where: { id, providerId: user.providerId },
      data: { isActive: false },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'package.removed',
      entityType: 'package',
      entityId: id,
      metadata: { name: found.name, assigned: found._count.assigned },
    });
  }

  async restore(user: AuthUser, id: string) {
    await this.prisma.package.updateMany({
      where: { id, providerId: user.providerId },
      data: { isActive: true },
    });
    return this.findOne(user, id);
  }

  // ------------------------------------------------------------ assignments

  async assignments(user: AuthUser, query: ListAssignmentsDto) {
    const rows = await this.prisma.patientPackage.findMany({
      where: {
        providerId: user.providerId,
        ...(query.patientId && { patientId: query.patientId }),
        ...(query.activeOnly ? { isActive: true } : {}),
      },
      include: {
        patient: { select: { id: true, code: true, fullName: true, mobile: true } },
        package: {
          select: {
            id: true,
            name: true,
            sessionCount: true,
            clinic: { select: { id: true, name: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
        usages: {
          // Enough to show what each session was actually spent on, so a
          // patient asking where their sessions went can be answered.
          select: {
            id: true,
            quantity: true,
            usedAt: true,
            appointment: {
              select: {
                id: true,
                scheduledAt: true,
                doctor: { select: { fullName: true } },
                clinic: { select: { name: true } },
              },
            },
          },
          orderBy: { usedAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => this.withRemaining(row));
  }

  /**
   * Sells a package. The price and session count are copied onto the
   * assignment rather than read through the package, so changing what is on
   * offer later cannot rewrite what a patient already bought.
   */
  async assign(user: AuthUser, dto: AssignPackageDto) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, providerId: user.providerId, isActive: true },
      select: { id: true, fullName: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    const pkg = await this.findOne(user, dto.packageId);
    if (!pkg.isActive) throw new ConflictException('That package is no longer offered.');

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const expiresAt = pkg.validityDays
      ? new Date(startsAt.getTime() + pkg.validityDays * 86_400_000)
      : null;

    const amount = dto.amount ?? Number(pkg.price);

    const created = await this.prisma.patientPackage.create({
      data: {
        providerId: user.providerId,
        patientId: dto.patientId,
        packageId: dto.packageId,
        invoiceCode: await this.nextInvoiceCode(user.providerId),
        amount,
        sessionsTotal: pkg.sessionCount,
        isPaid: dto.markPaid ?? false,
        paymentMethod: dto.markPaid ? (dto.paymentMethod ?? 'CASH') : null,
        paidAt: dto.markPaid ? new Date() : null,
        startsAt,
        expiresAt,
      },
      select: { id: true },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'package.assigned',
      entityType: 'patient_package',
      entityId: created.id,
      metadata: { patientId: dto.patientId, packageId: dto.packageId, amount },
    });

    return this.assignment(user, created.id);
  }

  async assignment(user: AuthUser, id: string) {
    const row = await this.prisma.patientPackage.findFirst({
      where: { id, providerId: user.providerId },
      include: {
        patient: { select: { id: true, code: true, fullName: true, mobile: true } },
        package: {
          select: {
            id: true,
            name: true,
            sessionCount: true,
            clinic: { select: { id: true, name: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
        usages: {
          // Enough to show what each session was actually spent on, so a
          // patient asking where their sessions went can be answered.
          select: {
            id: true,
            quantity: true,
            usedAt: true,
            appointment: {
              select: {
                id: true,
                scheduledAt: true,
                doctor: { select: { fullName: true } },
                clinic: { select: { name: true } },
              },
            },
          },
          orderBy: { usedAt: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException('Package assignment not found');
    return this.withRemaining(row);
  }

  async setPaid(user: AuthUser, id: string, paid: boolean, method?: 'CASH' | 'CARD') {
    await this.assignment(user, id);

    await this.prisma.patientPackage.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        isPaid: paid,
        paymentMethod: paid ? (method ?? 'CASH') : null,
        paidAt: paid ? new Date() : null,
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: paid ? 'package.paid' : 'package.payment_reversed',
      entityType: 'patient_package',
      entityId: id,
    });

    return this.assignment(user, id);
  }

  /** Sessions used comes from the usage ledger, not a counter that can drift. */
  private withRemaining<
    T extends { sessionsTotal: number; usages: { quantity: number }[]; expiresAt: Date | null },
  >(row: T) {
    const used = row.usages.reduce((sum, usage) => sum + usage.quantity, 0);
    const expired = row.expiresAt !== null && row.expiresAt.getTime() < Date.now();
    return {
      ...row,
      sessionsUsed: used,
      sessionsRemaining: Math.max(row.sessionsTotal - used, 0),
      isExpired: expired,
    };
  }

  private async assertReferences(user: AuthUser, clinicId?: string, doctorId?: string) {
    if (clinicId) {
      const clinic = await this.prisma.clinic.findFirst({
        where: { id: clinicId, providerId: user.providerId },
        select: { id: true },
      });
      if (!clinic) throw new BadRequestException('Clinic not found');
    }
    if (doctorId) {
      const doctor = await this.prisma.doctor.findFirst({
        where: { id: doctorId, providerId: user.providerId },
        select: { id: true },
      });
      if (!doctor) throw new BadRequestException('Doctor not found');
    }
  }

  private async nextInvoiceCode(providerId: string): Promise<string> {
    const count = await this.prisma.patientPackage.count({ where: { providerId } });
    return `INV-${String(count + 1).padStart(6, '0')}`;
  }
}
