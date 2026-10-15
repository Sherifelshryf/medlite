import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { del, get, put } from '@vercel/blob';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

/**
 * Private file storage: a private Vercel Blob store when deployed, the local
 * disk otherwise.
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
  /**
   * Serverless functions have no lasting disk, so a deployment that has a
   * Blob store keeps files there. The store is private: nothing in it has a
   * public URL, and every read still comes through the permission-checked
   * route below.
   */
  private readonly blob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  /** Vercel refuses request bodies over 4.5 MB, multipart overhead included. */
  static readonly MAX_BYTES = 4 * 1024 * 1024;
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
      throw new BadRequestException('The file must be 4 MB or smaller.');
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
    if (this.blob) {
      await put(key, buffer, { access: 'private', contentType: mimeType, addRandomSuffix: false });
      return key;
    }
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
    const target = resolve(this.root, this.assertKey(key));
    if (!target.startsWith(this.root + '/')) {
      throw new BadRequestException('Invalid storage key.');
    }
    return target;
  }

  async stream(key: string): Promise<NodeJS.ReadableStream> {
    if (this.blob) {
      const result = await get(this.assertKey(key), { access: 'private' });
      if (!result?.stream) throw new NotFoundException('Document not found');
      return Readable.fromWeb(result.stream as WebReadableStream);
    }
    return createReadStream(this.pathFor(key));
  }

  async remove(key: string): Promise<void> {
    const removal = this.blob ? del(this.assertKey(key)) : unlink(this.pathFor(key));
    await removal.catch((error: unknown) =>
      this.logger.warn(`Could not delete ${key}: ${(error as Error).message}`),
    );
  }

  /** Keys are always "<provider uuid>/<48 hex chars><extension>". */
  private assertKey(key: string): string {
    if (!/^[0-9a-f-]{36}\/[0-9a-f]{48}(\.[a-z]+)?$/.test(key)) {
      throw new BadRequestException('Invalid storage key.');
    }
    return key;
  }

  /** Exposed so the extension map stays the single source of truth. */
  static extensionFor(mimeType: string): string {
    return StorageService.EXTENSION[mimeType] ?? '';
  }
}
