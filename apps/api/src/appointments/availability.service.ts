import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppointmentStatus } from '../generated/prisma/enums';
import { minutesToLabel, providerDayRange, toProviderDateKey, toProviderLocal } from './provider-time';

/** Statuses that still occupy the doctor's time. */
export const BLOCKING_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.WAITING,
  AppointmentStatus.IN_CLINIC,
  AppointmentStatus.DONE,
];

export interface SlotCheck {
  providerId: string;
  doctorId: string;
  scheduledAt: Date;
  durationMin: number;
  /** Set when rescheduling, so the appointment does not collide with itself. */
  ignoreAppointmentId?: string;
}

export interface FreeSlot {
  start: string;
  label: string;
}

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  private async timezoneOf(providerId: string): Promise<string> {
    const provider = await this.prisma.provider.findUniqueOrThrow({
      where: { id: providerId },
      select: { timezone: true },
    });
    return provider.timezone;
  }

  /**
   * Rejects an appointment that falls outside the doctor's working hours or
   * that overlaps one of their existing appointments. Both checks are needed:
   * the schedule stops bookings nobody will staff, the overlap check stops
   * double-booking within hours that are staffed.
   */
  async assertBookable(check: SlotCheck): Promise<void> {
    const timeZone = await this.timezoneOf(check.providerId);
    const local = toProviderLocal(check.scheduledAt, timeZone);
    const endMinutes = local.minutes + check.durationMin;

    const schedules = await this.prisma.doctorSchedule.findMany({
      where: {
        providerId: check.providerId,
        doctorId: check.doctorId,
        dayOfWeek: local.dayOfWeek,
        isActive: true,
      },
    });

    if (schedules.length === 0) {
      throw new ConflictException('The doctor does not work on this day');
    }

    const withinHours = schedules.some(
      (schedule) => local.minutes >= schedule.startMinute && endMinutes <= schedule.endMinute,
    );
    if (!withinHours) {
      const hours = schedules
        .map((s) => `${minutesToLabel(s.startMinute)}–${minutesToLabel(s.endMinute)}`)
        .join(', ');
      throw new ConflictException(`Outside the doctor's working hours (${hours})`);
    }

    const inBreak = schedules.some(
      (schedule) =>
        schedule.breakStartMin !== null &&
        schedule.breakEndMin !== null &&
        local.minutes < schedule.breakEndMin &&
        endMinutes > schedule.breakStartMin,
    );
    if (inBreak) {
      throw new ConflictException("The appointment falls during the doctor's break");
    }

    const clash = await this.findClash(check, timeZone);
    if (clash) {
      const at = toProviderLocal(clash.scheduledAt, timeZone);
      throw new ConflictException(
        `The doctor already has an appointment at ${minutesToLabel(at.minutes)}`,
      );
    }
  }

  /**
   * Overlap is checked in memory over the doctor's day rather than in SQL,
   * because the end of an appointment is start + duration and Prisma cannot
   * express that in a filter. A single doctor-day is a handful of rows.
   */
  private async findClash(check: SlotCheck, timeZone: string) {
    const dateKey = toProviderDateKey(check.scheduledAt, timeZone);
    const { start, end } = providerDayRange(dateKey, timeZone);

    const sameDay = await this.prisma.appointment.findMany({
      where: {
        providerId: check.providerId,
        doctorId: check.doctorId,
        scheduledAt: { gte: start, lt: end },
        status: { in: BLOCKING_STATUSES },
        ...(check.ignoreAppointmentId ? { id: { not: check.ignoreAppointmentId } } : {}),
      },
      select: { id: true, scheduledAt: true, durationMin: true },
    });

    const newStart = check.scheduledAt.getTime();
    const newEnd = newStart + check.durationMin * 60_000;

    return sameDay.find((existing) => {
      const existingStart = existing.scheduledAt.getTime();
      const existingEnd = existingStart + existing.durationMin * 60_000;
      return existingStart < newEnd && existingEnd > newStart;
    });
  }

  /**
   * Bookable start times for a doctor on a given provider-local date. Powers
   * the appointment form, so staff pick from what is actually free instead of
   * typing a time and being told no.
   */
  async freeSlots(
    providerId: string,
    doctorId: string,
    dateKey: string,
    durationMin: number,
  ): Promise<FreeSlot[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      throw new BadRequestException('date must be in YYYY-MM-DD format');
    }

    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, providerId },
      select: { id: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const timeZone = await this.timezoneOf(providerId);
    const { start: dayStart, end: dayEnd } = providerDayRange(dateKey, timeZone);
    const dayOfWeek = toProviderLocal(dayStart, timeZone).dayOfWeek;

    const schedules = await this.prisma.doctorSchedule.findMany({
      where: { providerId, doctorId, dayOfWeek, isActive: true },
    });
    if (schedules.length === 0) return [];

    const booked = await this.prisma.appointment.findMany({
      where: {
        providerId,
        doctorId,
        scheduledAt: { gte: dayStart, lt: dayEnd },
        status: { in: BLOCKING_STATUSES },
      },
      select: { scheduledAt: true, durationMin: true },
    });

    const taken = booked.map((b) => ({
      start: b.scheduledAt.getTime(),
      end: b.scheduledAt.getTime() + b.durationMin * 60_000,
    }));

    const step = 15;
    const slots: FreeSlot[] = [];

    for (const schedule of schedules) {
      for (let m = schedule.startMinute; m + durationMin <= schedule.endMinute; m += step) {
        const overlapsBreak =
          schedule.breakStartMin !== null &&
          schedule.breakEndMin !== null &&
          m < schedule.breakEndMin &&
          m + durationMin > schedule.breakStartMin;
        if (overlapsBreak) continue;

        const slotStart = dayStart.getTime() + m * 60_000;
        const slotEnd = slotStart + durationMin * 60_000;
        if (taken.some((t) => t.start < slotEnd && t.end > slotStart)) continue;

        slots.push({ start: new Date(slotStart).toISOString(), label: minutesToLabel(m) });
      }
    }

    return slots.sort((a, b) => a.start.localeCompare(b.start));
  }
}
