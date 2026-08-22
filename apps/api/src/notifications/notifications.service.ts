import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentStatus } from '../generated/prisma/enums';
import { providerDayRange, toProviderDateKey } from '../appointments/provider-time';
import { stockState } from '../inventory/inventory.service';

export type NoticeKind = 'UPCOMING' | 'NEW_PATIENT' | 'INSURANCE' | 'STOCK' | 'PAYMENT_DUE';

export interface Notice {
  id: string;
  kind: NoticeKind;
  title: string;
  detail: string;
  href: string;
  severity: 'info' | 'warn' | 'danger';
  at: string | null;
  /// Worth interrupting for: shown as a dialog, not just a line in the bell.
  urgent?: boolean;
  /// The record the notice is about, when it can be acted on in place.
  actionId?: string;
}

/** Insurance inside this window is close enough to act on. */
const EXPIRY_WINDOW_DAYS = 30;
/** A patient registered this recently is still "new" to a clinician. */
const NEW_PATIENT_DAYS = 7;

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * What this user should be told about, decided by what they can act on: a
   * clinician cares about their own day, an administrator about cover and
   * stock, the front desk about stock alone. Anything else is noise.
   */
  async forUser(user: AuthUser): Promise<{ items: Notice[]; count: number }> {
    const provider = await this.prisma.provider.findUniqueOrThrow({
      where: { id: user.providerId },
      select: { timezone: true, currency: true },
    });
    const timeZone = provider.timezone;

    const doctor = await this.prisma.doctor.findFirst({
      where: { providerId: user.providerId, userId: user.userId },
      select: { id: true },
    });

    const items: Notice[] = [];
    const isClinician = Boolean(doctor);
    const canSeeInsurance = user.permissions.includes('patient:update');
    const canSeeStock = user.permissions.includes('inventory:view');
    const managesStock = user.permissions.includes('inventory:manage');
    const takesPayment = user.permissions.includes('appointment:payment');

    // A doctor stopped at an unpaid visit needs whoever handles money to know
    // now, so this goes first and interrupts.
    if (takesPayment) {
      items.push(...(await this.paymentNotices(user, provider.currency)));
    }

    if (isClinician) {
      items.push(...(await this.clinicianNotices(user, doctor!.id, timeZone)));
    }

    // Insurance is an administrator's problem: they are the ones who chase it.
    if (canSeeInsurance && managesStock) {
      items.push(...(await this.insuranceNotices(user)));
    }

    if (canSeeStock && !isClinician) {
      items.push(...(await this.stockNotices(user)));
    }

    return { items, count: items.length };
  }

  /** Visits a clinician could not close because the money is still owed. */
  private async paymentNotices(user: AuthUser, currency: string): Promise<Notice[]> {
    const alerts = await this.prisma.paymentAlert.findMany({
      where: { providerId: user.providerId, clearedAt: null },
      orderBy: { raisedAt: 'desc' },
      take: 10,
      include: {
        appointment: {
          select: {
            id: true,
            isPaid: true,
            patient: { select: { fullName: true } },
            doctor: { select: { fullName: true } },
          },
        },
      },
    });

    return alerts
      .filter((alert) => !alert.appointment.isPaid)
      .map<Notice>((alert) => ({
        id: `payment-${alert.id}`,
        kind: 'PAYMENT_DUE',
        title: alert.appointment.patient.fullName,
        detail: `${Number(alert.amount).toLocaleString()} ${currency} · ${alert.appointment.doctor.fullName}`,
        href: `/reservations?q=${encodeURIComponent(alert.appointment.patient.fullName)}`,
        severity: 'danger',
        at: alert.raisedAt.toISOString(),
        urgent: true,
        actionId: alert.appointment.id,
      }));
  }

  private async clinicianNotices(user: AuthUser, doctorId: string, timeZone: string) {
    const now = new Date();
    const { end } = providerDayRange(toProviderDateKey(now, timeZone), timeZone);

    const upcoming = await this.prisma.appointment.findMany({
      where: {
        providerId: user.providerId,
        doctorId,
        scheduledAt: { gte: now, lt: end },
        status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.WAITING] },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 5,
      include: { patient: { select: { fullName: true } }, clinic: { select: { name: true } } },
    });

    const since = new Date(Date.now() - NEW_PATIENT_DAYS * 86_400_000);
    const newPatients = await this.prisma.patient.findMany({
      where: { providerId: user.providerId, isActive: true, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, fullName: true, code: true, createdAt: true },
    });

    return [
      ...upcoming.map<Notice>((appointment) => ({
        id: `upcoming-${appointment.id}`,
        kind: 'UPCOMING',
        title: appointment.patient.fullName,
        detail: appointment.clinic.name,
        href: '/my-clinic',
        severity: 'info',
        at: appointment.scheduledAt.toISOString(),
      })),
      ...newPatients.map<Notice>((patient) => ({
        id: `patient-${patient.id}`,
        kind: 'NEW_PATIENT',
        title: patient.fullName,
        detail: patient.code,
        href: `/patients?selected=${patient.id}`,
        severity: 'info',
        at: patient.createdAt.toISOString(),
      })),
    ];
  }

  private async insuranceNotices(user: AuthUser) {
    const horizon = new Date(Date.now() + EXPIRY_WINDOW_DAYS * 86_400_000);

    const patients = await this.prisma.patient.findMany({
      where: {
        providerId: user.providerId,
        isActive: true,
        insuranceProvider: { not: null },
        insuranceExpiry: { not: null, lt: horizon },
      },
      orderBy: { insuranceExpiry: 'asc' },
      take: 10,
      select: { id: true, fullName: true, insuranceProvider: true, insuranceExpiry: true },
    });

    return patients.map<Notice>((patient) => {
      const expired = patient.insuranceExpiry!.getTime() < Date.now();
      return {
        id: `insurance-${patient.id}`,
        kind: 'INSURANCE',
        title: patient.fullName,
        detail: `${patient.insuranceProvider} · ${patient.insuranceExpiry!.toISOString().slice(0, 10)}`,
        href: `/patients?selected=${patient.id}`,
        severity: expired ? 'danger' : 'warn',
        at: patient.insuranceExpiry!.toISOString(),
      };
    });
  }

  private async stockNotices(user: AuthUser) {
    const items = await this.prisma.inventoryItem.findMany({
      where: { providerId: user.providerId, archivedAt: null },
      select: { id: true, name: true, unit: true, quantity: true, reorderLevel: true },
    });

    return items
      .map((item) => ({
        item,
        state: stockState(
          Number(item.quantity),
          item.reorderLevel === null ? null : Number(item.reorderLevel),
        ),
      }))
      .filter((row) => row.state !== 'IN_STOCK')
      .sort((a, b) => Number(a.item.quantity) - Number(b.item.quantity))
      .slice(0, 10)
      .map<Notice>(({ item, state }) => ({
        id: `stock-${item.id}`,
        kind: 'STOCK',
        title: item.name,
        detail: `${Number(item.quantity)} ${item.unit}`,
        href: `/inventory?selected=${item.id}`,
        severity: state === 'OUT' ? 'danger' : 'warn',
        at: null,
      }));
  }
}
