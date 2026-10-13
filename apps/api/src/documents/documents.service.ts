import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/types/auth-user';
import { DocumentKind } from '../generated/prisma/enums';
import { StorageService } from './storage.service';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /** Every path here checks the patient belongs to the caller's provider first. */
  private async assertPatient(user: AuthUser, patientId: string): Promise<void> {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, providerId: user.providerId },
      select: { id: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');
  }

  async list(user: AuthUser, patientId: string) {
    await this.assertPatient(user, patientId);
    return this.prisma.patientDocument.findMany({
      where: { patientId, providerId: user.providerId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        kind: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });
  }

  async upload(
    user: AuthUser,
    patientId: string,
    file: { buffer: Buffer; mimetype: string; size: number; originalname: string },
    kind: DocumentKind,
  ) {
    await this.assertPatient(user, patientId);
    this.storage.assertAcceptable(file);

    const storageKey = await this.storage.put(user.providerId, file.buffer, file.mimetype);

    const document = await this.prisma.patientDocument.create({
      data: {
        providerId: user.providerId,
        patientId,
        kind,
        originalName: file.originalname.slice(0, 200),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storageKey,
        uploadedById: user.userId,
      },
      select: { id: true, kind: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
    });

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.document_uploaded',
      entityType: 'patient_document',
      entityId: document.id,
      metadata: { patientId, kind, mimeType: file.mimetype, sizeBytes: file.size },
    });

    return document;
  }

  /**
   * Returns the bytes plus their type. Reading a stored identity document is
   * itself auditable, so it is recorded.
   */
  async read(user: AuthUser, patientId: string, documentId: string) {
    await this.assertPatient(user, patientId);

    const document = await this.prisma.patientDocument.findFirst({
      where: { id: documentId, patientId, providerId: user.providerId },
    });
    if (!document) throw new NotFoundException('Document not found');

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.document_viewed',
      entityType: 'patient_document',
      entityId: document.id,
      metadata: { patientId },
    });

    return { document, stream: await this.storage.stream(document.storageKey) };
  }

  async remove(user: AuthUser, patientId: string, documentId: string): Promise<void> {
    await this.assertPatient(user, patientId);

    const document = await this.prisma.patientDocument.findFirst({
      where: { id: documentId, patientId, providerId: user.providerId },
    });
    if (!document) throw new NotFoundException('Document not found');

    await this.prisma.patientDocument.delete({ where: { id: document.id } });
    await this.storage.remove(document.storageKey);

    await this.audit.record({
      providerId: user.providerId,
      actorUserId: user.userId,
      action: 'patient.document_deleted',
      entityType: 'patient_document',
      entityId: document.id,
      metadata: { patientId, kind: document.kind },
    });
  }
}
