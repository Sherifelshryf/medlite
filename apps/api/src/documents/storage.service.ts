import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { extname, join, resolve } from 'node:path';

/**
 * Local private file storage.
 *
 * Files are written outside the web root and are never addressable by URL. The
 * key is generated, so nothing about the caller's filename reaches the
 * filesystem — that closes both path traversal and the "predictable URL" leak
 * that makes scanned identity documents dangerous to store.
 *
 * The layout is deliberately S3-shaped (provider prefix + opaque key) so this
 * can be swapped for object storage without touching callers.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly root = resolve(process.env.STORAGE_ROOT ?? '/root/nabta-provider/storage');

  static readonly MAX_BYTES = 8 * 1024 * 1024;
  static readonly ALLOWED = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'application/pdf',
  ]);

  /** Extensions are taken from the accepted type, never from the upload. */
  private static readonly EXTENSION: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'application/pdf': '.pdf',
  };

  assertAcceptable(file: { mimetype: string; size: number; originalname: string }): void {
    if (!StorageService.ALLOWED.has(file.mimetype)) {
      throw new BadRequestException(
        'Upload a JPEG, PNG, WebP, HEIC image or a PDF of the insurance card.',
      );
    }
    if (file.size > StorageService.MAX_BYTES) {
      throw new BadRequestException('The file must be 8 MB or smaller.');
    }
    if (file.size === 0) {
      throw new BadRequestException('The file is empty.');
    }
    // Belt and braces: reject anything that smuggles a path separator.
    if (/[\\/\0]/.test(file.originalname)) {
      throw new BadRequestException('Invalid file name.');
    }
  }

  async put(providerId: string, buffer: Buffer, mimeType: string): Promise<string> {
    const key = `${providerId}/${randomBytes(24).toString('hex')}${StorageService.EXTENSION[mimeType] ?? ''}`;
    const target = join(this.root, key);
    await mkdir(join(this.root, providerId), { recursive: true, mode: 0o700 });
    await writeFile(target, buffer, { mode: 0o600 });
    return key;
  }

  /**
   * Resolves a key back to a path, refusing anything that escapes the root
   * even if a malformed key ever reached the database.
   */
  private pathFor(key: string): string {
    const target = resolve(this.root, key);
    if (!target.startsWith(this.root + '/')) {
      throw new BadRequestException('Invalid storage key.');
    }
    return target;
  }

  stream(key: string): NodeJS.ReadableStream {
    return createReadStream(this.pathFor(key));
  }

  async remove(key: string): Promise<void> {
    await unlink(this.pathFor(key)).catch((error) =>
      this.logger.warn(`Could not delete ${key}: ${(error as Error).message}`),
    );
  }

  /** Exposed so the extension map stays the single source of truth. */
  static extensionFor(mimeType: string): string {
    return StorageService.EXTENSION[mimeType] ?? '';
  }
}
