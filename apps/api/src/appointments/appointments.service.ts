import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService, sentFields } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { AppointmentStatus, InventoryMovement, PaymentMethod } from '../generated/prisma/enums';
import { AvailabilityService, BLOCKING_STATUSES } from './availability.service';
import { REINSTATING_STATUSES, canTransition } from './appointment-status';
import { providerDayRange, toProviderDateKey, toProviderLocal } from './provider-time';
import { InventoryService } from '../inventory/inventory.service';
import type {
  CancelAppointmentDto,
  ClinicalNoteDto,
  CompleteVisitDto,
  VaccineLineDto,
  ChangeStatusDto,
  CreateAppointmentDto,
  ListAppointmentsDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';

const LIST_INCLUDE = {
  patientPackage: {
    select: {
      id: true,
      invoiceCode: true,
      sessionsTotal: true,
      // The ledger, so the row can show how many sessions are left without a
      // second request. A counter on the package itself would drift.
      usages: { select: { quantity: true } },
      package: { select: { id: true, name: true } },
    },
  },
  patient: { select: { id: true, code: true, fullName: true, mobile: true, insuranceProvider: true } },
  doctor: { select: { id: true, fullName: true, specialty: true } },
  referredBy: { select: { id: true, fullName: true, specialty: true } },
  clinic: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  visitType: { select: { id: true, name: true } },
} as const;

/**
 * Turns the package's usage ledger into the counts a queue row shows: a visit
 * on a package says which session of how many it is, not just that it is
 * covered.
 */
function withSessionCounts<
  T extends {
    patientPackage: { sessionsTotal: number; usages: { quantity: number }[] } | null;
  },
>(appointment: T) {
  const pkg = appointment.patientPackage;
  if (!pkg) return appointment;

  const used = pkg.usages.reduce((sum, usage) => sum + usage.quantity, 0);
  return {
    ...appointment,
    patientPackage: {
      ...pkg,
      sessionsUsed: used,
      sessionsRemaining: Math.max(pkg.sessionsTotal - used, 0),
    },
  };
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, query: ListAppointmentsDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const q = query.q?.trim();

    let scheduledAt: { gte?: Date; lt?: Date } | undefined;
    if (query.date) {
      const timeZone = await this.timezoneOf(user.providerId);
      const { start, end } = providerDayRange(query.date, timeZone);
      scheduledAt = { gte: start, lt: end };
    } else if (query.from || query.to) {
      scheduledAt = {
        ...(query.from && { gte: new Date(query.from) }),
        ...(query.to && { lt: new Date(query.to) }),
      };
    }

    let doctorFilter = query.doctorId;
    if (query.mine === 'true') {
      const own = await this.prisma.doctor.findFirst({
        where: { providerId: user.providerId, userId: user.userId },
        select: { id: true },
      });
      // A user with no doctor record has no own list; return nothing rather
      // than silently widening to everyone's.
      doctorFilter = own?.id ?? '00000000-0000-4000-8000-000000000000';
    }

    const where = {
      providerId: user.providerId,
      ...(scheduledAt && { scheduledAt }),
      ...(query.branchId && { branchId: query.branchId }),
      ...(query.clinicId && { clinicId: query.clinicId }),
      ...(doctorFilter && { doctorId: doctorFilter }),
      ...(query.visitTypeId && { visitTypeId: query.visitTypeId }),
      ...(query.patientId && { patientId: query.patientId }),
      ...(query.status && { status: query.status }),
      ...(query.priority && { priority: query.priority }),
      ...(query.deliveryMode && { deliveryMode: query.deliveryMode }),
      ...(q && {
        patient: {
          is: {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' as const } },
              { mobile: { contains: q } },
              { code: { contains: q, mode: 'insensitive' as const } },
            ],
          },
        },
      }),
    };

    // Deliberately not a $transaction: a paginated list does not need the list
    // and its count in one snapshot, and wrapping relation includes in a
    // transaction forces them onto a single connection (deprecated in pg 8,
    // removed in pg 9).
    const [items, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        orderBy: [{ scheduledAt: 'asc' }, { priority: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: LIST_INCLUDE,
      }),
      this.prisma.appointment.count({ where }),
    ]);

    return { items: items.map(withSessionCounts), total, page, pageSize };
  }

  async findOne(user: AuthUser, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, providerId: user.providerId },
      include: {
        ...LIST_INCLUDE,
        statusHistory: { orderBy: { changedAt: 'desc' } },
        inventoryUsages: {
          orderBy: { recordedAt: 'desc' },
          include: { item: { select: { id: true, name: true, unit: true, unitPrice: true } } },
        },
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return withSessionCounts(appointment);
  }

  async create(user: AuthUser, dto: CreateAppointmentDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('scheduledAt is not a valid date');
    }

    const { visitType, durationMin, fee, discountAmount, vaccineLines, patientPackageId } =
      await this.resolveBooking(user, dto);

    await this.availability.assertBookable({
      providerId: user.providerId,
      doctorId: dto.doctorId,
      scheduledAt,
      durationMin,
    });

    const appointmentId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          providerId: user.providerId,
          patientId: dto.patientId,
          branchId: dto.branchId,
          clinicId: dto.clinicId,
          doctorId: dto.doctorId,
          visitTypeId: visitType?.id ?? null,
          scheduledAt,
          durationMin,
          fee,
          discountAmount,
          patientPackageId,
          // A package session was paid for when the package was sold, so the
          // visit costs nothing and is settled the moment it is booked.
          isPaid: patientPackageId !== null,
          paidAt: patientPackageId !== null ? new Date() : null,
          status: AppointmentStatus.SCHEDULED,
          priority: dto.priority ?? undefined,
          deliveryMode: dto.deliveryMode ?? undefined,
          medication: dto.medication ?? null,
          vaccination:
            vaccineLines.length > 0
              ? vaccineLines.map((line) => `${line.item.name} x${line.quantity}`).join(', ')
              : (dto.vaccination ?? null),
          insuranceProvider: dto.insuranceProvider ?? null,
          insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null,
          notes: dto.notes ?? null,
          referredByDoctorId: dto.referredByDoctorId ?? null,
        },
        select: { id: true },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          providerId: user.providerId,
          appointmentId: created.id,
          fromStatus: null,
          toStatus: AppointmentStatus.SCHEDULED,
          changedById: user.userId,
        },
      });

      // Stock moves in the same transaction as the booking: a vaccine that is
      // charged for must also leave the shelf, or neither should happen.
      for (const line of vaccineLines) {
        const balanceAfter = Number(line.item.quantity) - line.quantity;
        await tx.inventoryItem.update({
          where: { id: line.item.id },
          data: { quantity: balanceAfter },
        });
        await tx.inventoryUsage.create({
          data: {
            providerId: user.providerId,
            itemId: line.item.id,
            appointmentId: created.id,
            movement: InventoryMovement.CONSUME,
            quantity: line.quantity,
            balanceAfter,
            reason: `Administered at appointment`,
            recordedById: user.userId,
          },
        });
      }

      return created.id;
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'appointment.created',
      entityType: 'appointment',
      entityId: appointmentId,
      metadata: {
        scheduledAt: scheduledAt.toISOString(),
        doctorId: dto.doctorId,
        fee,
        vaccines: vaccineLines.map((line) => ({
          itemId: line.item.id,
          name: line.item.name,
          quantity: line.quantity,
          unitPrice: Number(line.item.unitPrice ?? 0),
        })),
      },
    });

    return this.findOne(user, appointmentId);
  }

  async update(user: AuthUser, id: string, dto: UpdateAppointmentDto) {
    const existing = await this.findOne(user, id);
    if (existing.status === AppointmentStatus.CANCELLED) {
      throw new ConflictException('Reinstate the appointment before editing it');
    }

    if (dto.visitTypeId) await this.assertOwned(user, 'visitType', dto.visitTypeId, 'Visit type');

    await this.prisma.appointment.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        ...(dto.visitTypeId !== undefined && { visitTypeId: dto.visitTypeId }),
        ...(dto.fee !== undefined && { fee: dto.fee }),
        ...(dto.medication !== undefined && { medication: dto.medication }),
        ...(dto.vaccination !== undefined && { vaccination: dto.vaccination }),
        ...(dto.insuranceProvider !== undefined && { insuranceProvider: dto.insuranceProvider }),
        ...(dto.insuranceExpiry !== undefined && { insuranceExpiry: new Date(dto.insuranceExpiry) }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.priority !== undefined && { priority: dto.priority }),
        ...(dto.deliveryMode !== undefined && { deliveryMode: dto.deliveryMode }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'appointment.updated',
      entityType: 'appointment',
      entityId: id,
      metadata: { fields: sentFields(dto) },
    });

    return this.findOne(user, id);
  }

  async reschedule(user: AuthUser, id: string, dto: RescheduleAppointmentDto) {
    const existing = await this.findOne(user, id);
    if (existing.status === AppointmentStatus.DONE) {
      throw new ConflictException('A completed appointment cannot be rescheduled');
    }

    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('scheduledAt is not a valid date');
    }

    const doctorId = dto.doctorId ?? existing.doctorId;
    const durationMin = dto.durationMin ?? existing.durationMin;

    if (dto.doctorId) await this.assertOwned(user, 'doctor', dto.doctorId, 'Doctor');
    if (dto.clinicId) await this.assertClinicInBranch(user, dto.clinicId, existing.branchId);

    await this.availability.assertBookable({
      providerId: user.providerId,
      doctorId,
      scheduledAt,
      durationMin,
      ignoreAppointmentId: id,
    });

    await this.prisma.appointment.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        scheduledAt,
        doctorId,
        durationMin,
        ...(dto.clinicId && { clinicId: dto.clinicId }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'appointment.rescheduled',
      entityType: 'appointment',
      entityId: id,
      metadata: {
        from: existing.scheduledAt.toISOString(),
        to: scheduledAt.toISOString(),
        reason: dto.reason ?? null,
      },
    });

    return this.findOne(user, id);
  }

  async changeStatus(user: AuthUser, id: string, dto: ChangeStatusDto) {
    const existing = await this.findOne(user, id);

    // Only a clinician closes a visit. Reception moves patients through the
    // queue but cannot record that a consultation happened.
    if (dto.status === AppointmentStatus.DONE) {
      if (!user.permissions.includes('appointment:complete')) {
        throw new ForbiddenException('Only a doctor can complete a visit.');
      }
      // A visit that still owes money cannot be closed: once it is done it
      // leaves the queue, and an unpaid one would simply be lost.
      const owed = Number(existing.fee ?? 0);
      if (!existing.isPaid && owed > 0 && !existing.patientPackageId) {
        // The clinician cannot fix this themselves, so tell the front desk
        // rather than leaving the block on the doctor's screen alone.
        await this.raisePaymentAlert(user, id, owed);
        throw new ConflictException(
          'This visit has not been paid for. Take payment before completing it.',
        );
      }
    }

    if (existing.status === dto.status) return existing;

    if (!canTransition(existing.status, dto.status)) {
      throw new ConflictException(
        `Cannot move an appointment from ${existing.status} to ${dto.status}`,
      );
    }

    // Bringing an appointment back to life needs its slot to still be free.
    if (REINSTATING_STATUSES.includes(dto.status)) {
      await this.availability.assertBookable({
        providerId: user.providerId,
        doctorId: existing.doctorId,
        scheduledAt: existing.scheduledAt,
        durationMin: existing.durationMin,
        ignoreAppointmentId: id,
      });
    }

    await this.prisma.$transaction([
      this.prisma.appointment.updateMany({
        where: { id, providerId: user.providerId },
        data: { status: dto.status },
      }),
      this.prisma.appointmentStatusHistory.create({
        data: {
          providerId: user.providerId,
          appointmentId: id,
          fromStatus: existing.status,
          toStatus: dto.status,
          changedById: user.userId,
          reason: dto.reason ?? null,
        },
      }),
    ]);

    if (dto.status === AppointmentStatus.DONE && existing.patientPackageId) {
      await this.spendPackageSession(user, id, existing.patientPackageId);
    }

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'appointment.status_changed',
      entityType: 'appointment',
      entityId: id,
      metadata: { from: existing.status, to: dto.status, reason: dto.reason ?? null },
    });

    return this.findOne(user, id);
  }

  /**
   * Records findings against a visit without moving it along. Kept separate
   * from update() because a clinician may write notes at any point.
   */
  async recordClinical(user: AuthUser, id: string, dto: ClinicalNoteDto) {
    const existing = await this.findOne(user, id);
    if (existing.status === AppointmentStatus.CANCELLED) {
      throw new ConflictException('This appointment was cancelled.');
    }

    // A blood pressure is one reading: half of it is not worth keeping. Both
    // halves are sent together, as numbers or as null to clear it; otherwise a
    // lone null would wipe one number and leave the other behind.
    if (dto.bpSystolic !== undefined || dto.bpDiastolic !== undefined) {
      const bothSent = dto.bpSystolic !== undefined && dto.bpDiastolic !== undefined;
      if (!bothSent || (dto.bpSystolic === null) !== (dto.bpDiastolic === null)) {
        throw new BadRequestException('Blood pressure needs both numbers, for example 120/80.');
      }
      if (dto.bpSystolic != null && dto.bpDiastolic != null && dto.bpSystolic <= dto.bpDiastolic) {
        throw new BadRequestException('The first blood pressure number must be the higher one.');
      }
    }

    await this.prisma.appointment.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.medication !== undefined && { medication: dto.medication }),
        ...(dto.diagnosis !== undefined && { diagnosis: dto.diagnosis }),
        ...(dto.heightCm !== undefined && { heightCm: dto.heightCm }),
        ...(dto.weightKg !== undefined && { weightKg: dto.weightKg }),
        ...(dto.bpSystolic !== undefined && { bpSystolic: dto.bpSystolic }),
        ...(dto.bpDiastolic !== undefined && { bpDiastolic: dto.bpDiastolic }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'appointment.clinical_recorded',
      entityType: 'appointment',
      entityId: id,
      metadata: { fields: sentFields(dto) },
    });

    return this.findOne(user, id);
  }

  /**
   * Ends a visit. The notes, the prescription, and whatever was taken off the
   * shelf are saved before the status moves, so a stock failure cannot leave
   * an appointment marked done with nothing recorded against it.
   */
  async completeVisit(user: AuthUser, id: string, dto: CompleteVisitDto) {
    const existing = await this.findOne(user, id);
    if (existing.status === AppointmentStatus.DONE) {
      throw new ConflictException('This appointment is already complete.');
    }

    if (dto.notes !== undefined || dto.medication !== undefined || dto.diagnosis !== undefined) {
      await this.recordClinical(user, id, {
        notes: dto.notes,
        medication: dto.medication,
        diagnosis: dto.diagnosis,
      });
    }

    if (dto.items?.length) {
      await this.inventory.recordConsumables(user, id, dto.items);
    }

    return this.changeStatus(user, id, { status: AppointmentStatus.DONE });
  }

  cancel(user: AuthUser, id: string, dto: CancelAppointmentDto) {
    return this.changeStatus(user, id, {
      status: AppointmentStatus.CANCELLED,
      reason: dto.reason,
    });
  }

  /**
   * The dashboard's "today at a glance" figures, for one provider-local day.
   */
  async daySummary(user: AuthUser, date?: string, branchId?: string) {
    const timeZone = await this.timezoneOf(user.providerId);
    const dateKey = date ?? toProviderDateKey(new Date(), timeZone);
    const { start, end } = providerDayRange(dateKey, timeZone);

    const where = {
      providerId: user.providerId,
      scheduledAt: { gte: start, lt: end },
      ...(branchId && { branchId }),
    };

    const [grouped, byDoctor, revenue, dayAppointments] = await Promise.all([
        this.prisma.appointment.groupBy({ by: ['status'], where, _count: { _all: true } }),
        this.prisma.appointment.groupBy({ by: ['doctorId'], where, _count: { _all: true } }),
        // Money actually collected: only visits that happened.
        this.prisma.appointment.aggregate({
          where: { ...where, status: AppointmentStatus.DONE },
          _sum: { fee: true },
        }),
        this.prisma.appointment.findMany({
          where,
          select: { id: true, scheduledAt: true },
        }),
      ]);

    const countOf = (status: AppointmentStatus): number =>
      grouped.find((row) => row.status === status)?._count._all ?? 0;

    const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
    const done = countOf(AppointmentStatus.DONE);
    const cancelled = countOf(AppointmentStatus.CANCELLED);

    const doctorIds = byDoctor.map((row) => row.doctorId);
    const doctors = await this.prisma.doctor.findMany({
      where: { id: { in: doctorIds }, providerId: user.providerId },
      select: { id: true, fullName: true, specialty: true },
    });

    const [patientsTotal, patientsThisMonth, waitTimes] = await Promise.all([
      this.prisma.patient.count({ where: { providerId: user.providerId, isActive: true } }),
      this.prisma.patient.count({
        where: {
          providerId: user.providerId,
          isActive: true,
          createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
        },
      }),
      // Real waiting time, measured from the status history rather than
      // estimated: how long between checking in and being seen.
      this.prisma.appointmentStatusHistory.findMany({
        where: {
          providerId: user.providerId,
          appointmentId: { in: dayAppointments.map((a) => a.id) },
          toStatus: { in: [AppointmentStatus.WAITING, AppointmentStatus.IN_CLINIC] },
        },
        select: { appointmentId: true, toStatus: true, changedAt: true },
        orderBy: { changedAt: 'asc' },
      }),
    ]);

    return {
      date: dateKey,
      total,
      waiting: countOf(AppointmentStatus.WAITING),
      inClinic: countOf(AppointmentStatus.IN_CLINIC),
      done,
      cancelled,
      noShow: countOf(AppointmentStatus.NO_SHOW),
      scheduled: countOf(AppointmentStatus.SCHEDULED),
      remaining: total - done - cancelled - countOf(AppointmentStatus.NO_SHOW),
      revenue: Number(revenue._sum.fee ?? 0),
      patientsTotal,
      patientsThisMonth,
      peakHour: this.peakHour(dayAppointments, await this.timezoneOf(user.providerId)),
      averageWaitMin: this.averageWait(waitTimes),
      doctorActivity: byDoctor
        .map((row) => ({
          doctor: doctors.find((d) => d.id === row.doctorId) ?? null,
          appointments: row._count._all,
        }))
        .filter((row) => row.doctor !== null)
        .sort((a, b) => b.appointments - a.appointments),
    };
  }

  /** The busiest two-hour window of the day, or null when there is no data. */
  private peakHour(
    appointments: { scheduledAt: Date }[],
    timeZone: string,
  ): { from: string; to: string; count: number } | null {
    if (appointments.length === 0) return null;

    const perHour = new Map<number, number>();
    for (const appointment of appointments) {
      const hour = Math.floor(toProviderLocal(appointment.scheduledAt, timeZone).minutes / 60);
      perHour.set(hour, (perHour.get(hour) ?? 0) + 1);
    }

    let bestHour = 0;
    let bestCount = -1;
    for (const [hour, count] of perHour) {
      if (count > bestCount) {
        bestHour = hour;
        bestCount = count;
      }
    }

    const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
    return { from: pad(bestHour), to: pad((bestHour + 2) % 24), count: bestCount };
  }

  /**
   * Mean minutes between a patient being marked waiting and being taken in.
   * Returns null rather than zero when nothing has been through that pair
   * today, so the dashboard can say "no data" instead of claiming a 0-minute
   * wait.
   */
  private averageWait(
    history: { appointmentId: string; toStatus: AppointmentStatus; changedAt: Date }[],
  ): number | null {
    const waitingAt = new Map<string, Date>();
    const durations: number[] = [];

    for (const entry of history) {
      if (entry.toStatus === AppointmentStatus.WAITING) {
        waitingAt.set(entry.appointmentId, entry.changedAt);
      } else if (entry.toStatus === AppointmentStatus.IN_CLINIC) {
        const started = waitingAt.get(entry.appointmentId);
        if (started) {
          durations.push((entry.changedAt.getTime() - started.getTime()) / 60_000);
          waitingAt.delete(entry.appointmentId);
        }
      }
    }

    if (durations.length === 0) return null;
    return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
  }

  freeSlots(user: AuthUser, doctorId: string, date: string, durationMin: number) {
    return this.availability.freeSlots(user.providerId, doctorId, date, durationMin);
  }

  // ------------------------------------------------------------- internals

  /**
   * Validates that every referenced record belongs to the caller's provider.
   * Without this a valid-looking UUID from another tenant would be accepted by
   * the foreign key and quietly create a cross-tenant appointment.
   */
  private async resolveBooking(user: AuthUser, dto: CreateAppointmentDto) {
    await this.assertOwned(user, 'patient', dto.patientId, 'Patient');
    await this.assertOwned(user, 'branch', dto.branchId, 'Branch');
    await this.assertClinicInBranch(user, dto.clinicId, dto.branchId);

    // A referrer has to be one of this provider's own doctors.
    if (dto.referredByDoctorId) {
      await this.assertOwned(user, 'doctor', dto.referredByDoctorId, 'Referring doctor');
    }

    const doctor = await this.prisma.doctor.findFirst({
      where: { id: dto.doctorId, providerId: user.providerId },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    let visitType = null;
    if (dto.visitTypeId) {
      visitType = await this.prisma.visitType.findFirst({
        where: { id: dto.visitTypeId, providerId: user.providerId },
      });
      if (!visitType) throw new NotFoundException('Visit type not found');
    }

    const vaccineLines = await this.resolveVaccines(user, visitType?.requiresVaccine ?? false, dto.vaccines);

    const durationMin = dto.durationMin ?? visitType?.durationMin ?? 30;

    // The charge is itemised: what the clinic bills for the visit type, what
    // the doctor charges, and anything administered.
    const clinicFee = Number(visitType?.defaultFee ?? 0);
    const doctorFee = Number(doctor.consultationFee ?? 0);
    const vaccineFee = vaccineLines.reduce(
      (sum, line) => sum + Number(line.item.unitPrice ?? 0) * line.quantity,
      0,
    );

    const patient = await this.prisma.patient.findFirstOrThrow({
      where: { id: dto.patientId, providerId: user.providerId },
    });

    // A session already paid for is not billed again.
    const patientPackageId = await this.resolvePackage(user, dto, patient.id);
    const gross = patientPackageId ? 0 : clinicFee + doctorFee + vaccineFee;

    let discountAmount = 0;
    if (dto.useInsurance) {
      if (!patient.insuranceProvider) {
        throw new BadRequestException('This patient has no insurance on file.');
      }
      if (!patient.insuranceExpiry || patient.insuranceExpiry.getTime() < Date.now()) {
        throw new ConflictException(
          'Insurance expired, please update patient information.',
        );
      }
      const percent = Number(patient.insuranceDiscount ?? 0);
      discountAmount = Math.round(gross * (percent / 100) * 100) / 100;
    }

    const computed = Math.max(gross - discountAmount, 0);
    // A package visit is free whatever the caller says it costs: the session
    // was paid for when the package was sold.
    const fee = patientPackageId ? null : (dto.fee ?? (gross > 0 ? computed : null));

    return {
      visitType,
      durationMin,
      fee,
      discountAmount: discountAmount > 0 ? discountAmount : null,
      vaccineLines,
      patientPackageId,
    };
  }

  /**
   * Checks the package can actually cover this visit: it belongs to the
   * patient, is still active, has not expired, and has a session left. An
   * invoice that has not been settled yet still covers the visit — the money
   * is owed on the package, not on the appointment.
   */
  private async resolvePackage(
    user: AuthUser,
    dto: CreateAppointmentDto,
    patientId: string,
  ): Promise<string | null> {
    if (!dto.patientPackageId) return null;

    const assignment = await this.prisma.patientPackage.findFirst({
      where: { id: dto.patientPackageId, providerId: user.providerId, patientId },
      include: { usages: { select: { quantity: true } }, package: { select: { name: true } } },
    });
    if (!assignment) throw new NotFoundException('Package not found for this patient');
    if (!assignment.isActive) throw new ConflictException('That package is no longer active.');
    if (assignment.expiresAt && assignment.expiresAt.getTime() < Date.now()) {
      throw new ConflictException(`${assignment.package.name} has expired.`);
    }

    const used = assignment.usages.reduce((sum, usage) => sum + usage.quantity, 0);
    if (used >= assignment.sessionsTotal) {
      throw new ConflictException(`${assignment.package.name} has no sessions left.`);
    }

    return assignment.id;
  }


  /**
   * Validates the chosen vaccines belong to this provider, are actually
   * vaccine stock, and that enough is on the shelf. Refusing here keeps the
   * ledger honest: nothing is charged that cannot be given.
   */
  private async resolveVaccines(
    user: AuthUser,
    allowed: boolean,
    lines: VaccineLineDto[] | undefined,
  ) {
    if (!lines?.length) return [];

    if (!allowed) {
      throw new BadRequestException('This visit type does not administer vaccines.');
    }

    const resolved = [];
    for (const line of lines) {
      const item = await this.prisma.inventoryItem.findFirst({
        where: {
          id: line.itemId,
          providerId: user.providerId,
          archivedAt: null,
          category: { isVaccine: true },
        },
      });
      if (!item) throw new NotFoundException('Vaccine not found in inventory');

      const quantity = line.quantity ?? 1;
      if (Number(item.quantity) < quantity) {
        throw new ConflictException(
          `Not enough ${item.name} in stock: ${Number(item.quantity)} left.`,
        );
      }
      resolved.push({ item, quantity });
    }
    return resolved;
  }

  private async assertOwned(
    user: AuthUser,
    model: 'patient' | 'branch' | 'doctor' | 'visitType',
    id: string,
    label: string,
  ): Promise<void> {
    const delegate = this.prisma[model] as {
      findFirst(args: unknown): Promise<{ id: string } | null>;
    };
    const found = await delegate.findFirst({
      where: { id, providerId: user.providerId },
      select: { id: true },
    });
    if (!found) throw new NotFoundException(`${label} not found`);
  }

  private async assertClinicInBranch(
    user: AuthUser,
    clinicId: string,
    branchId: string,
  ): Promise<void> {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId, providerId: user.providerId, branchId },
      select: { id: true },
    });
    if (!clinic) throw new NotFoundException('Clinic not found in this branch');
  }

  /**
   * Spends one session against the patient's package, once and only once for
   * a given appointment however it was completed.
   */
  private async spendPackageSession(
    user: AuthUser,
    appointmentId: string,
    patientPackageId: string,
  ): Promise<void> {
    const already = await this.prisma.packageUsage.count({ where: { appointmentId } });
    if (already > 0) return;

    await this.prisma.packageUsage.create({
      data: {
        providerId: user.providerId,
        patientPackageId,
        serviceId: await this.anyServiceId(user.providerId),
        appointmentId,
        quantity: 1,
        recordedById: user.userId,
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'package.session_used',
      entityType: 'patient_package',
      entityId: patientPackageId,
      metadata: { appointmentId },
    });
  }

  /**
   * PackageUsage records which service was consumed. Sessions here are counted
   * rather than itemised, so any of the provider's services stands in.
   */
  private async anyServiceId(providerId: string): Promise<string> {
    const service = await this.prisma.service.findFirst({
      where: { providerId },
      select: { id: true },
    });
    if (!service) throw new BadRequestException('The provider has no services configured.');
    return service.id;
  }

  /**
   * Tells the front desk that a visit is finished but unpaid. One open alert
   * per appointment: a doctor retrying the button should not stack them up.
   */
  private async raisePaymentAlert(user: AuthUser, appointmentId: string, amount: number) {
    const open = await this.prisma.paymentAlert.count({
      where: { appointmentId, clearedAt: null },
    });
    if (open > 0) return;

    await this.prisma.paymentAlert.create({
      data: {
        providerId: user.providerId,
        appointmentId,
        raisedById: user.userId,
        amount,
      },
    });
  }

  /** Marks a visit paid, recording how, or reverses it. */
  async setPaid(user: AuthUser, id: string, paid: boolean, method?: PaymentMethod) {
    await this.findOne(user, id);

    await this.prisma.appointment.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        isPaid: paid,
        paymentMethod: paid ? (method ?? PaymentMethod.CASH) : null,
        paidAt: paid ? new Date() : null,
        paidById: paid ? user.userId : null,
      },
    });

    // Taking the money is what answers the alert.
    if (paid) {
      await this.prisma.paymentAlert.updateMany({
        where: { appointmentId: id, providerId: user.providerId, clearedAt: null },
        data: { clearedAt: new Date() },
      });
    }

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: paid ? 'appointment.paid' : 'appointment.payment_reversed',
      entityType: 'appointment',
      entityId: id,
      metadata: paid ? { method: method ?? PaymentMethod.CASH } : {},
    });

    return this.findOne(user, id);
  }

  private async timezoneOf(providerId: string): Promise<string> {
    const provider = await this.prisma.provider.findUniqueOrThrow({
      where: { id: providerId },
      select: { timezone: true },
    });
    return provider.timezone;
  }
}

export { BLOCKING_STATUSES };
