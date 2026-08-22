import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentStatus } from '../generated/prisma/enums';
import { providerDayRange, toProviderDateKey } from '../appointments/provider-time';
import { IN_ROOM_STATUSES, deriveStatus } from './doctor-status';
import type { CreateDoctorDto, UpdateDoctorDto, UpdateScheduleDayDto } from './dto/doctor.dto';
import type { ListDoctorsDto } from './dto/doctor.dto';

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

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

  async create(user: AuthUser, dto: CreateDoctorDto) {
    const clash = await this.prisma.doctor.findFirst({
      where: { providerId: user.providerId, fullName: dto.fullName },
      select: { id: true },
    });
    if (clash) throw new ConflictException('A doctor with this name already exists.');

    if (dto.clinicId) await this.assertClinic(user, dto.clinicId);
    if (dto.loginEmail && !dto.loginPassword) {
      throw new BadRequestException('Set a password for the doctor’s sign-in.');
    }

    const doctor = await this.prisma.$transaction(async (tx) => {
      let userId: string | null = null;

      if (dto.loginEmail && dto.loginPassword) {
        const taken = await tx.user.findFirst({
          where: { providerId: user.providerId, email: dto.loginEmail },
          select: { id: true },
        });
        if (taken) throw new ConflictException('That sign-in address is already in use.');

        const role = await tx.role.findFirst({
          where: { providerId: user.providerId, key: 'doctor' },
          select: { id: true },
        });
        if (!role) throw new BadRequestException('The doctor role is missing for this provider.');

        const created = await tx.user.create({
          data: {
            providerId: user.providerId,
            email: dto.loginEmail,
            fullName: dto.fullName,
            passwordHash: await argon2.hash(dto.loginPassword, { type: argon2.argon2id }),
          },
          select: { id: true },
        });
        await tx.userRole.create({ data: { userId: created.id, roleId: role.id } });
        userId = created.id;
      }

      const record = await tx.doctor.create({
        data: {
          providerId: user.providerId,
          userId,
          clinicId: dto.clinicId ?? null,
          fullName: dto.fullName,
          fullNameAr: dto.fullNameAr ?? null,
          specialty: dto.specialty ?? null,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          employmentType: dto.employmentType ?? 'FULL_TIME',
          consultationFee: dto.consultationFee ?? null,
          licenceNumber: dto.licenceNumber ?? null,
          room: dto.room ?? null,
          medicationNotes: dto.medicationNotes ?? null,
        },
        select: { id: true },
      });

      await this.writeSchedule(tx, user, record.id, dto.clinicId ?? null, dto.schedule);
      return record;
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'doctor.created',
      entityType: 'doctor',
      entityId: doctor.id,
      metadata: { fullName: dto.fullName, hasLogin: Boolean(dto.loginEmail) },
    });

    return this.findOne(user, doctor.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateDoctorDto) {
    await this.findOne(user, id);
    if (dto.clinicId) await this.assertClinic(user, dto.clinicId);

    await this.prisma.$transaction(async (tx) => {
      await tx.doctor.updateMany({
        where: { id, providerId: user.providerId },
        data: {
          ...(dto.fullName !== undefined && { fullName: dto.fullName }),
          ...(dto.fullNameAr !== undefined && { fullNameAr: dto.fullNameAr }),
          ...(dto.specialty !== undefined && { specialty: dto.specialty }),
          ...(dto.clinicId !== undefined && { clinicId: dto.clinicId }),
          ...(dto.phone !== undefined && { phone: dto.phone }),
          ...(dto.email !== undefined && { email: dto.email }),
          ...(dto.employmentType !== undefined && { employmentType: dto.employmentType }),
          ...(dto.consultationFee !== undefined && { consultationFee: dto.consultationFee }),
          ...(dto.licenceNumber !== undefined && { licenceNumber: dto.licenceNumber }),
          ...(dto.room !== undefined && { room: dto.room }),
          ...(dto.medicationNotes !== undefined && { medicationNotes: dto.medicationNotes }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });

      if (dto.schedule) {
        await this.writeSchedule(tx, user, id, dto.clinicId ?? null, dto.schedule);
      }
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'doctor.updated',
      entityType: 'doctor',
      entityId: id,
      metadata: { fields: Object.keys(dto) },
    });

    return this.findOne(user, id);
  }

  /**
   * Removal deactivates. Appointments reference the doctor and the clinic's
   * history has to survive them leaving; the record stops appearing in
   * booking, rosters, and referral lists.
   */
  async remove(user: AuthUser, id: string) {
    const doctor = await this.findOne(user, id);

    const upcoming = await this.prisma.appointment.count({
      where: {
        doctorId: id,
        providerId: user.providerId,
        scheduledAt: { gte: new Date() },
        status: { in: ['SCHEDULED', 'WAITING', 'IN_CLINIC'] },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `${doctor.fullName} still has ${upcoming} upcoming appointment(s). Reassign or cancel them first.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.doctor.updateMany({
        where: { id, providerId: user.providerId },
        data: { isActive: false },
      });
      // Their sign-in goes too, so a removed doctor cannot still log in.
      if (doctor.userId) {
        await tx.user.updateMany({
          where: { id: doctor.userId, providerId: user.providerId },
          data: { isActive: false },
        });
      }
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'doctor.removed',
      entityType: 'doctor',
      entityId: id,
      metadata: { fullName: doctor.fullName },
    });
  }

  async restore(user: AuthUser, id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, providerId: user.providerId },
      select: { id: true, userId: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.doctor.updateMany({ where: { id }, data: { isActive: true } });
      if (doctor.userId) {
        await tx.user.updateMany({ where: { id: doctor.userId }, data: { isActive: true } });
      }
    });

    return this.findOne(user, id);
  }

  /**
   * Replaces the week wholesale rather than patching days: a schedule is read
   * as a whole, and a partial update leaves stale days behind.
   */
  private async writeSchedule(
    tx: {
      doctorSchedule: {
        deleteMany(args: unknown): Promise<unknown>;
        create(args: unknown): Promise<unknown>;
      };
    },
    user: AuthUser,
    doctorId: string,
    clinicId: string | null,
    schedule: UpdateScheduleDayDto[] | undefined,
  ): Promise<void> {
    // No schedule supplied on creation means the clinic's default: open every
    // day, all day.
    const days =
      schedule ??
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        startMinute: 0,
        endMinute: 24 * 60,
        breakStartMin: null,
        breakEndMin: null,
      }));

    await tx.doctorSchedule.deleteMany({ where: { doctorId } });
    for (const day of days) {
      if (day.endMinute <= day.startMinute) {
        throw new BadRequestException('A working day must end after it starts.');
      }
      await tx.doctorSchedule.create({
        data: {
          providerId: user.providerId,
          doctorId,
          clinicId,
          dayOfWeek: day.dayOfWeek,
          startMinute: day.startMinute,
          endMinute: day.endMinute,
          breakStartMin: day.breakStartMin ?? null,
          breakEndMin: day.breakEndMin ?? null,
        },
      });
    }
  }

  private async assertClinic(user: AuthUser, clinicId: string): Promise<void> {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId, providerId: user.providerId },
      select: { id: true },
    });
    if (!clinic) throw new BadRequestException('Clinic not found');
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
