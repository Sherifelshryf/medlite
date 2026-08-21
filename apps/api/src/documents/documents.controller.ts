import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { DocumentKind } from '../generated/prisma/enums';
import { DocumentsService } from './documents.service';
import { StorageService } from './storage.service';

@Controller('patients/:patientId/documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermissions('patient:view')
  list(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.documents.list(user, patientId);
  }

  @Post()
  @RequirePermissions('patient:update')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: StorageService.MAX_BYTES, files: 1 } }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('kind') kind?: string,
  ) {
    const parsed =
      kind && kind in DocumentKind ? (kind as DocumentKind) : DocumentKind.INSURANCE_CARD;
    return this.documents.upload(user, patientId, file, parsed);
  }

  /**
   * Streams the file itself. Marked no-store and non-inline-executable: these
   * are identity documents, not public assets.
   */
  @Get(':documentId/content')
  @RequirePermissions('patient:view')
  async content(
    @CurrentUser() user: AuthUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res() res: Response,
  ): Promise<void> {
    const { document, stream } = await this.documents.read(user, patientId, documentId);

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('Content-Length', document.sizeBytes);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${document.originalName.replace(/["\r\n]/g, '')}"`,
    );

    stream.pipe(res);
  }

  @Delete(':documentId')
  @RequirePermissions('patient:update')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<void> {
    await this.documents.remove(user, patientId, documentId);
  }
}
