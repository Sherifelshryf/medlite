import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';

/**
 * The provider's own configuration, in one call. The appointment form needs
 * branches, clinics, doctors, and visit types together, and fetching them
 * separately would make the form flash in four stages.
 */
@Injectable()
export class ReferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async forProvider(user: AuthUser) {
    const [provider, branches, clinics, doctors, visitTypes, vaccines, modules] =
      await Promise.all([
      this.prisma.provider.findUniqueOrThrow({
        where: { id: user.providerId },
        select: { id: true, name: true, nameAr: true, currency: true, locale: true, timezone: true },
      }),
      this.prisma.branch.findMany({
        where: { providerId: user.providerId, isActive: true },
        select: { id: true, name: true, nameAr: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.clinic.findMany({
        where: { providerId: user.providerId, isActive: true },
        select: { id: true, name: true, nameAr: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.doctor.findMany({
        where: { providerId: user.providerId, isActive: true },
        select: {
          id: true,
          fullName: true,
          specialty: true,
          clinicId: true,
          employmentType: true,
          consultationFee: true,
          room: true,
        },
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.visitType.findMany({
        where: { providerId: user.providerId, isActive: true },
        select: {
          id: true,
          name: true,
          nameAr: true,
          defaultFee: true,
          durationMin: true,
          requiresVaccine: true,
        },
        orderBy: { name: 'asc' },
      }),
      // Vaccine stock, so the booking form can price and offer what is
      // actually on the shelf rather than a static list.
      this.prisma.inventoryItem.findMany({
        where: {
          providerId: user.providerId,
          archivedAt: null,
          category: { isVaccine: true, isActive: true },
        },
        select: {
          id: true,
          name: true,
          nameAr: true,
          unit: true,
          quantity: true,
          unitPrice: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.providerModule.findMany({
        where: { providerId: user.providerId, isEnabled: true },
        select: { key: true, sortOrder: true, labelEn: true, labelAr: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    return { provider, branches, clinics, doctors, visitTypes, vaccines, modules };
  }
}
