import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService, sentFields } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import type { CreatePatientDto, SearchPatientsDto, UpdatePatientDto } from './dto/patient.dto';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async search(user: AuthUser, query: SearchPatientsDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const q = query.q?.trim();

    // providerId is always the first filter; a search term can only ever
    // narrow within the caller's own tenant.
    const where = {
      providerId: user.providerId,
      isActive: true,
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' as const } },
              { fullNameAr: { contains: q } },
              { mobile: { contains: q } },
              { code: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    // See AppointmentsService.list: relation includes inside a transaction
    // serialise onto one connection, and a paginated count does not need it.
    const [items, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { referredByDoctor: { select: { id: true, fullName: true } } },
      }),
      this.prisma.patient.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  /**
   * Every read is scoped by providerId, so a valid ID belonging to another
   * tenant is indistinguishable from one that does not exist.
   */
  async findOne(user: AuthUser, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, providerId: user.providerId },
      include: {
        referredByDoctor: { select: { id: true, fullName: true } },
        packages: { include: { package: true, usages: true } },
        documents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            kind: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        },
        appointments: {
          orderBy: { scheduledAt: 'desc' },
          take: 20,
          include: {
            doctor: { select: { id: true, fullName: true } },
            clinic: { select: { id: true, name: true } },
            visitType: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }

  /** Surfaces likely duplicates before staff create a second record. */
  async findDuplicates(user: AuthUser, mobile: string, fullName: string) {
    return this.prisma.patient.findMany({
      where: {
        providerId: user.providerId,
        OR: [{ mobile }, { fullName: { equals: fullName, mode: 'insensitive' } }],
      },
      select: { id: true, code: true, fullName: true, mobile: true },
      take: 5,
    });
  }

  /**
   * An insurer is only meaningful alongside a date the cover runs out, so the
   * two travel together. Enforced here rather than only in the form, because
   * the form is not the only way in.
   */
  private assertInsuranceComplete(insurer?: string | null, expiry?: string | null): void {
    if (!insurer) return;
    if (!expiry) {
      throw new BadRequestException(
        'An insurance expiry date is required when an insurer is recorded.',
      );
    }
    // Cover that has already lapsed cannot be recorded as current: it would
    // read as valid at the desk and quietly fail at billing.
    if (new Date(expiry).getTime() < Date.now()) {
      throw new BadRequestException('That insurance has already expired. Enter current cover.');
    }
  }

  async create(user: AuthUser, dto: CreatePatientDto) {
    this.assertInsuranceComplete(dto.insuranceProvider, dto.insuranceExpiry);

    const existing = await this.prisma.patient.findFirst({
      where: { providerId: user.providerId, mobile: dto.mobile },
      select: { id: true, fullName: true },
    });
    if (existing) {
      throw new ConflictException(
        `A patient with this mobile number already exists: ${existing.fullName}`,
      );
    }

    if (dto.referredByDoctorId) await this.assertDoctorInTenant(user, dto.referredByDoctorId);

    const patient = await this.prisma.patient.create({
      data: {
        providerId: user.providerId,
        code: await this.nextCode(user.providerId),
        fullName: dto.fullName,
        fullNameAr: dto.fullNameAr ?? null,
        mobile: dto.mobile,
        ageYears: dto.ageYears ?? null,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        gender: dto.gender ?? null,
        email: dto.email ?? null,
        referredByText: dto.referredByText ?? null,
        referredByDoctorId: dto.referredByDoctorId ?? null,
        insuranceProvider: dto.insuranceProvider ?? null,
        insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null,
        insuranceDiscount: dto.insuranceDiscount ?? null,
        notes: dto.notes ?? null,
        chronicConditions: dto.chronicConditions ?? null,
        allergies: dto.allergies ?? null,
        bloodType: dto.bloodType ?? null,
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.created',
      entityType: 'patient',
      entityId: patient.id,
      metadata: { code: patient.code },
    });

    return patient;
  }

  async update(user: AuthUser, id: string, dto: UpdatePatientDto) {
    const current = await this.findOne(user, id);
    this.assertInsuranceComplete(
      dto.insuranceProvider ?? current.insuranceProvider,
      dto.insuranceExpiry ?? current.insuranceExpiry?.toISOString(),
    );
    if (dto.referredByDoctorId) await this.assertDoctorInTenant(user, dto.referredByDoctorId);

    // updateMany with the tenant filter guarantees the write cannot escape the
    // tenant even if the id check above were ever bypassed.
    await this.prisma.patient.updateMany({
      where: { id, providerId: user.providerId },
      data: {
        ...(dto.fullName !== undefined && { fullName: dto.fullName }),
        ...(dto.fullNameAr !== undefined && { fullNameAr: dto.fullNameAr }),
        ...(dto.chronicConditions !== undefined && { chronicConditions: dto.chronicConditions }),
        ...(dto.allergies !== undefined && { allergies: dto.allergies }),
        ...(dto.bloodType !== undefined && { bloodType: dto.bloodType }),
        ...(dto.mobile !== undefined && { mobile: dto.mobile }),
        ...(dto.ageYears !== undefined && { ageYears: dto.ageYears }),
        ...(dto.dateOfBirth !== undefined && { dateOfBirth: new Date(dto.dateOfBirth) }),
        ...(dto.gender !== undefined && { gender: dto.gender }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.referredByText !== undefined && { referredByText: dto.referredByText }),
        ...(dto.referredByDoctorId !== undefined && { referredByDoctorId: dto.referredByDoctorId }),
        ...(dto.insuranceProvider !== undefined && { insuranceProvider: dto.insuranceProvider }),
        ...(dto.insuranceExpiry !== undefined && { insuranceExpiry: new Date(dto.insuranceExpiry) }),
        ...(dto.insuranceDiscount !== undefined && { insuranceDiscount: dto.insuranceDiscount }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.updated',
      entityType: 'patient',
      entityId: id,
      metadata: { fields: sentFields(dto) },
    });

    return this.findOne(user, id);
  }

  /**
   * Removal is a deactivation, not a delete. Appointments, documents, and the
   * ledger all reference the patient; erasing the row would take the clinic's
   * history with it. The record stops appearing in search and booking.
   */
  async clearInsurance(user: AuthUser, id: string) {
    await this.findOne(user, id);

    await this.prisma.patient.updateMany({
      where: { id, providerId: user.providerId },
      data: { insuranceProvider: null, insuranceExpiry: null, insuranceDiscount: null },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.insurance_cleared',
      entityType: 'patient',
      entityId: id,
    });

    return this.findOne(user, id);
  }

  async remove(user: AuthUser, id: string) {
    const patient = await this.findOne(user, id);

    await this.prisma.patient.updateMany({
      where: { id, providerId: user.providerId },
      data: { isActive: false },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.removed',
      entityType: 'patient',
      entityId: id,
      metadata: { code: patient.code, fullName: patient.fullName },
    });
  }

  async restore(user: AuthUser, id: string) {
    await this.prisma.patient.updateMany({
      where: { id, providerId: user.providerId },
      data: { isActive: true },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.restored',
      entityType: 'patient',
      entityId: id,
    });

    return this.findOne(user, id);
  }

  private async assertDoctorInTenant(user: AuthUser, doctorId: string): Promise<void> {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, providerId: user.providerId },
      select: { id: true },
    });
    if (!doctor) throw new NotFoundException('Referring doctor not found');
  }

  private async nextCode(providerId: string): Promise<string> {
    const count = await this.prisma.patient.count({ where: { providerId } });
    return `P-${String(count + 1).padStart(6, '0')}`;
  }
}
