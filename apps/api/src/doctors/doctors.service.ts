import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentStatus } from '../generated/prisma/enums';
import { providerDayRange, toProviderDateKey } from '../appointments/provider-time';
import { IN_ROOM_STATUSES, deriveStatus } from './doctor-status';
import type { ListDoctorsDto } from './dto/doctor.dto';

@Injectable()
export class DoctorsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The directory the staff screen renders: who is here, what their hours are,
   * and how loaded they are today.
   */
  async list(user: AuthUser, query: ListDoctorsDto) {
    const provider = await this.prisma.provider.findUniqueOrThrow({
      where: { id: user.providerId },
      select: { timezone: true },
    });
    const now = new Date();
    const { start, end } = providerDayRange(toProviderDateKey(now, provider.timezone), provider.timezone);
    const q = query.q?.trim();

    const doctors = await this.prisma.doctor.findMany({
      where: {
        providerId: user.providerId,
        isActive: true,
        ...(query.clinicId && { clinicId: query.clinicId }),
        ...(q && {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' as const } },
            { specialty: { contains: q, mode: 'insensitive' as const } },
          ],
        }),
      },
      include: {
        clinic: { select: { id: true, name: true, branchId: true } },
        schedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
        appointments: {
          where: { scheduledAt: { gte: start, lt: end } },
          select: { id: true, status: true, scheduledAt: true },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    const filtered = query.branchId
      ? doctors.filter((doctor) => doctor.clinic?.branchId === query.branchId)
      : doctors;

    return filtered.map((doctor) => {
      const active = doctor.appointments.filter(
        (a) => a.status !== AppointmentStatus.CANCELLED && a.status !== AppointmentStatus.NO_SHOW,
      );
      const inRoom = doctor.appointments.some((a) => IN_ROOM_STATUSES.includes(a.status));

      return {
        id: doctor.id,
        fullName: doctor.fullName,
        fullNameAr: doctor.fullNameAr,
        specialty: doctor.specialty,
        phone: doctor.phone,
        email: doctor.email,
        employmentType: doctor.employmentType,
        medicationNotes: doctor.medicationNotes,
        consultationFee: doctor.consultationFee,
        licenceNumber: doctor.licenceNumber,
        room: doctor.room,
        clinic: doctor.clinic,
        status: deriveStatus(now, provider.timezone, doctor.schedules, inRoom),
        todaysBookings: active.length,
        completedToday: doctor.appointments.filter((a) => a.status === AppointmentStatus.DONE).length,
        schedules: doctor.schedules.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startMinute: s.startMinute,
          endMinute: s.endMinute,
          breakStartMin: s.breakStartMin,
          breakEndMin: s.breakEndMin,
        })),
      };
    });
  }

  async findOne(user: AuthUser, id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, providerId: user.providerId },
      include: {
        clinic: { select: { id: true, name: true, branchId: true } },
        schedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
      },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }
}
