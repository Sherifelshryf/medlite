import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentStatus } from '../generated/prisma/enums';
import { providerDayRange, toProviderDateKey } from '../appointments/provider-time';
import type { DailyQueryDto, OverviewQueryDto } from './dto/reports.dto';

/** Change from one period to the next, as a signed percentage. */
/**
 * Percentage change, or null where there is nothing to compare against. Two
 * months of nothing is not a flat month — reading "+0.0%" against a month the
 * clinic did not trade suggests a comparison that was never made.
 */
function delta(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private async timezoneOf(providerId: string): Promise<string> {
    const provider = await this.prisma.provider.findUniqueOrThrow({
      where: { id: providerId },
      select: { timezone: true },
    });
    return provider.timezone;
  }

  /**
   * Start and end of a provider-local month, offset back from the current one.
   */
  private monthRange(timeZone: string, monthsAgo: number): { start: Date; end: Date; label: string } {
    const today = toProviderDateKey(new Date(), timeZone);
    const [year, month] = today.split('-').map(Number);

    const startYear = month - monthsAgo <= 0 ? year - Math.ceil((monthsAgo - month + 1) / 12) : year;
    const startMonth = ((((month - 1 - monthsAgo) % 12) + 12) % 12) + 1;

    const first = `${startYear}-${String(startMonth).padStart(2, '0')}-01`;
    const { start } = providerDayRange(first, timeZone);

    const nextMonth = startMonth === 12 ? 1 : startMonth + 1;
    const nextYear = startMonth === 12 ? startYear + 1 : startYear;
    const { start: end } = providerDayRange(
      `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`,
      timeZone,
    );

    return { start, end, label: `${startYear}-${String(startMonth).padStart(2, '0')}` };
  }

  /**
   * Money and volume over recent months, by branch, with the change from the
   * month before so a provider can see whether they are doing better or worse.
   */
  async overview(user: AuthUser, query: OverviewQueryDto) {
    const timeZone = await this.timezoneOf(user.providerId);
    const months = query.months ?? 6;

    const scope = {
      providerId: user.providerId,
      ...(query.branchId && { branchId: query.branchId }),
    };

    const series: {
      month: string;
      appointments: number;
      completed: number;
      cancelled: number;
      appointmentRevenue: number;
      packageRevenue: number;
      revenue: number;
    }[] = [];
    for (let ago = months - 1; ago >= 0; ago -= 1) {
      const { start, end, label } = this.monthRange(timeZone, ago);
      const where = { ...scope, scheduledAt: { gte: start, lt: end } };

      const [completed, revenue, cancelled, total] = await Promise.all([
        this.prisma.appointment.count({ where: { ...where, status: AppointmentStatus.DONE } }),
        // Money actually taken, which is the same thing the day's cash sheet
        // counts. Billing for a completed visit nobody paid for would put a
        // figure in the monthly total that is not in the register.
        this.prisma.appointment.aggregate({
          where: { ...where, isPaid: true, status: { not: AppointmentStatus.CANCELLED } },
          _sum: { fee: true },
        }),
        this.prisma.appointment.count({ where: { ...where, status: AppointmentStatus.CANCELLED } }),
        this.prisma.appointment.count({ where }),
      ]);

      // Packages are money in on the day they are paid, not when redeemed.
      const packageRevenue = await this.prisma.patientPackage.aggregate({
        where: { providerId: user.providerId, isPaid: true, paidAt: { gte: start, lt: end } },
        _sum: { amount: true },
      });

      series.push({
        month: label,
        appointments: total,
        completed,
        cancelled,
        appointmentRevenue: Number(revenue._sum.fee ?? 0),
        packageRevenue: Number(packageRevenue._sum.amount ?? 0),
        revenue: Number(revenue._sum.fee ?? 0) + Number(packageRevenue._sum.amount ?? 0),
      });
    }

    const withDelta = series.map((row, index) => ({
      ...row,
      revenueChange: index === 0 ? null : delta(row.revenue, series[index - 1].revenue),
      appointmentsChange: index === 0 ? null : delta(row.appointments, series[index - 1].appointments),
    }));

    // Per branch, over the whole window.
    const { start: windowStart } = this.monthRange(timeZone, months - 1);
    const { end: windowEnd } = this.monthRange(timeZone, 0);

    const branches = await this.prisma.branch.findMany({
      where: { providerId: user.providerId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    const byBranch = await Promise.all(
      branches.map(async (branch) => {
        const where = {
          providerId: user.providerId,
          branchId: branch.id,
          scheduledAt: { gte: windowStart, lt: windowEnd },
        };
        const [total, done, revenue] = await Promise.all([
          this.prisma.appointment.count({ where }),
          this.prisma.appointment.count({ where: { ...where, status: AppointmentStatus.DONE } }),
          this.prisma.appointment.aggregate({
            where: { ...where, status: AppointmentStatus.DONE },
            _sum: { fee: true },
          }),
        ]);
        return {
          branch,
          appointments: total,
          completed: done,
          revenue: Number(revenue._sum.fee ?? 0),
        };
      }),
    );

    const byDoctor = await this.prisma.appointment.groupBy({
      by: ['doctorId'],
      where: {
        ...scope,
        status: AppointmentStatus.DONE,
        scheduledAt: { gte: windowStart, lt: windowEnd },
      },
      _count: { _all: true },
      _sum: { fee: true },
    });
    const doctors = await this.prisma.doctor.findMany({
      where: { id: { in: byDoctor.map((row) => row.doctorId) } },
      select: { id: true, fullName: true, specialty: true },
    });

    const current = withDelta[withDelta.length - 1];
    const previous = withDelta[withDelta.length - 2];

    return {
      months: withDelta,
      current,
      previous: previous ?? null,
      byBranch,
      byDoctor: byDoctor
        .map((row) => ({
          doctor: doctors.find((d) => d.id === row.doctorId) ?? null,
          appointments: row._count._all,
          revenue: Number(row._sum.fee ?? 0),
        }))
        .filter((row) => row.doctor !== null)
        .sort((a, b) => b.revenue - a.revenue),
    };
  }

  /** Revenue by calendar year, with the change from the year before. */
  async yearly(user: AuthUser, years = 3) {
    const timeZone = await this.timezoneOf(user.providerId);
    const thisYear = Number(toProviderDateKey(new Date(), timeZone).slice(0, 4));

    const rows: { year: string; appointments: number; completed: number; revenue: number }[] = [];
    for (let offset = years - 1; offset >= 0; offset -= 1) {
      const year = thisYear - offset;
      const { start } = providerDayRange(`${year}-01-01`, timeZone);
      const { start: end } = providerDayRange(`${year + 1}-01-01`, timeZone);

      const where = { providerId: user.providerId, scheduledAt: { gte: start, lt: end } };
      const [appointments, completed, revenue, packages] = await Promise.all([
        this.prisma.appointment.count({ where }),
        this.prisma.appointment.count({ where: { ...where, status: AppointmentStatus.DONE } }),
        // Same definition as the month and the day: money taken, not billed.
        this.prisma.appointment.aggregate({
          where: { ...where, isPaid: true, status: { not: AppointmentStatus.CANCELLED } },
          _sum: { fee: true },
        }),
        this.prisma.patientPackage.aggregate({
          where: { providerId: user.providerId, isPaid: true, paidAt: { gte: start, lt: end } },
          _sum: { amount: true },
        }),
      ]);

      rows.push({
        year: String(year),
        appointments,
        completed,
        revenue: Number(revenue._sum.fee ?? 0) + Number(packages._sum.amount ?? 0),
      });
    }

    return rows.map((row, index) => ({
      ...row,
      revenueChange: index === 0 ? null : delta(row.revenue, rows[index - 1].revenue),
    }));
  }

  /**
   * The day's cash sheet: what should be in the register, broken down by where
   * it came from, so the count at close can be checked against it.
   */
  async daily(user: AuthUser, query: DailyQueryDto) {
    const timeZone = await this.timezoneOf(user.providerId);
    const dateKey = query.date ?? toProviderDateKey(new Date(), timeZone);
    const { start, end } = providerDayRange(dateKey, timeZone);

    const scope = {
      providerId: user.providerId,
      ...(query.branchId && { branchId: query.branchId }),
    };

    const paidWhere = { ...scope, isPaid: true, paidAt: { gte: start, lt: end } };
    const cashWhere = { ...paidWhere, paymentMethod: 'CASH' as const };
    const cardWhere = { ...paidWhere, paymentMethod: 'CARD' as const };

    const [paidAgg, paidCount, unpaidAgg, unpaidCount, discountAgg] = await Promise.all([
      this.prisma.appointment.aggregate({ where: paidWhere, _sum: { fee: true } }),
      this.prisma.appointment.count({ where: paidWhere }),
      this.prisma.appointment.aggregate({
        where: {
          ...scope,
          isPaid: false,
          status: AppointmentStatus.DONE,
          scheduledAt: { gte: start, lt: end },
        },
        _sum: { fee: true },
      }),
      this.prisma.appointment.count({
        where: {
          ...scope,
          isPaid: false,
          status: AppointmentStatus.DONE,
          scheduledAt: { gte: start, lt: end },
        },
      }),
      this.prisma.appointment.aggregate({
        where: { ...scope, scheduledAt: { gte: start, lt: end } },
        _sum: { discountAmount: true },
      }),
    ]);

    // What the vaccines in today's paid visits were worth, as a component of
    // the appointment total rather than money on top of it.
    const paidToday = await this.prisma.appointment.findMany({
      where: paidWhere,
      select: { id: true },
    });
    const vaccineUsage = await this.prisma.inventoryUsage.findMany({
      where: {
        providerId: user.providerId,
        appointmentId: { in: paidToday.map((a) => a.id) },
        movement: 'CONSUME',
        item: { category: { isVaccine: true } },
      },
      select: { quantity: true, item: { select: { unitPrice: true, name: true } } },
    });
    const vaccineRevenue = vaccineUsage.reduce(
      (sum, row) => sum + Number(row.quantity) * Number(row.item.unitPrice ?? 0),
      0,
    );

    const [appointmentCash, appointmentCard] = await Promise.all([
      this.prisma.appointment.aggregate({ where: cashWhere, _sum: { fee: true } }),
      this.prisma.appointment.aggregate({ where: cardWhere, _sum: { fee: true } }),
    ]);

    const packageWhere = {
      providerId: user.providerId,
      isPaid: true,
      paidAt: { gte: start, lt: end },
    };
    const [packagesPaid, packagesCash, packagesCard] = await Promise.all([
      this.prisma.patientPackage.aggregate({
        where: packageWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.patientPackage.aggregate({
        where: { ...packageWhere, paymentMethod: 'CASH' as const },
        _sum: { amount: true },
      }),
      this.prisma.patientPackage.aggregate({
        where: { ...packageWhere, paymentMethod: 'CARD' as const },
        _sum: { amount: true },
      }),
    ]);

    // Sessions redeemed today: already paid for, so they bring in no cash and
    // are reported separately to explain visits with no fee.
    const sessionsRedeemed = await this.prisma.packageUsage.count({
      where: { providerId: user.providerId, usedAt: { gte: start, lt: end } },
    });

    const appointmentRevenue = Number(paidAgg._sum.fee ?? 0);
    const packageRevenue = Number(packagesPaid._sum.amount ?? 0);

    const cash =
      Number(appointmentCash._sum.fee ?? 0) + Number(packagesCash._sum.amount ?? 0);
    const card =
      Number(appointmentCard._sum.fee ?? 0) + Number(packagesCard._sum.amount ?? 0);

    const round = (value: number) => Math.round(value * 100) / 100;

    return {
      date: dateKey,
      appointments: {
        collected: appointmentRevenue,
        count: paidCount,
        vaccineComponent: round(vaccineRevenue),
      },
      packages: { collected: packageRevenue, count: packagesPaid._count._all },
      sessionsRedeemed,
      outstanding: { amount: Number(unpaidAgg._sum.fee ?? 0), count: unpaidCount },
      discountsGiven: Number(discountAgg._sum.discountAmount ?? 0),
      collectedTotal: round(appointmentRevenue + packageRevenue),
      byCash: round(cash),
      byCard: round(card),
      // Card takings settle to the bank, so only cash should be in the drawer.
      expectedInRegister: round(cash),
    };
  }
}
