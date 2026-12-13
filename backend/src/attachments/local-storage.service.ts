import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {} from 'multer';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

@Injectable()
export class LocalStorageService {
  private readonly baseDir: string;

  constructor(config: ConfigService) {
    this.baseDir = path.resolve(
      config.get<string>('UPLOAD_DIR') || './private_uploads',
    );

    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  validateFiles(files: Express.Multer.File[] = []): void {
    if (files.length > 3) {
      throw new BadRequestException(
        'A maximum of 3 files is allowed per submission',
      );
    }

    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        throw new BadRequestException(
          `Unsupported file type: ${file.originalname} (JPEG, PNG, PDF only)`,
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        throw new BadRequestException(
          `File exceeds 5 MB limit: ${file.originalname}`,
        );
      }

      if (!this.hasValidMagicBytes(file.buffer, file.mimetype)) {
        throw new BadRequestException(
          `File content does not match declared type: ${file.originalname}`,
        );
      }
    }
  }

  private hasValidMagicBytes(buf: Buffer, mime: string): boolean {
    if (!buf || buf.length < 5) {
      return false;
    }

    if (mime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }

    if (mime === 'image/png') {
      return (
        buf.length >= 8 &&
        buf
          .subarray(0, 8)
          .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      );
    }

    if (mime === 'application/pdf') {
      return buf.subarray(0, 5).toString('ascii') === '%PDF-';
    }

    return false;
  }

  async saveFile(
    complaintId: string,
    file: Express.Multer.File,
  ): Promise<string> {
    this.validateFiles([file]);

    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');

    const relativeKey = path.join(
      'complaints',
      complaintId,
      `${crypto.randomUUID()}-${safeName}`,
    );

    const fullPath = this.resolveSafePath(relativeKey);

    await fs.promises.mkdir(path.dirname(fullPath), {
      recursive: true,
    });

    await fs.promises.writeFile(fullPath, file.buffer);

    return relativeKey.replace(/\\/g, '/');
  }

  createReadStream(storageKey: string): fs.ReadStream {
    const fullPath = this.resolveSafePath(storageKey);

    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Stored file not found');
    }

    return fs.createReadStream(fullPath);
  }

  private resolveSafePath(storageKey: string): string {
    const resolved = path.resolve(this.baseDir, storageKey);

    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new BadRequestException('Invalid storage path');
    }

    return resolved;
  }
}
