import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface StoredPublicMedia {
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  publicUrl: string;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

/**
 * Armazenamento de mídias públicas de lojas (logo e capa).
 * Valida a assinatura binária real (magic bytes) da imagem antes de gravar.
 */
@Injectable()
export class PublicMediaService {
  private readonly baseDir: string;

  constructor(configService: ConfigService) {
    const configured = configService.get<string>('PUBLIC_STORAGE_DIR');
    this.baseDir = path.resolve(configured || path.join(os.tmpdir(), 'novo-acai-ja-public'));
  }

  detectImageMime(buffer: Buffer): { mimeType: string; extension: string } | null {
    if (!buffer || buffer.length < 12) return null;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return { mimeType: 'image/jpeg', extension: '.jpg' };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return { mimeType: 'image/png', extension: '.png' };
    }

    // WEBP: RIFF....WEBP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { mimeType: 'image/webp', extension: '.webp' };
    }

    return null;
  }

  async saveStoreImage(
    category: 'store-logos' | 'store-covers',
    buffer: Buffer,
  ): Promise<StoredPublicMedia> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Arquivo de imagem vazio.');
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException('A imagem excede o limite máximo de 5 MB.');
    }
    const detected = this.detectImageMime(buffer);
    if (!detected) {
      throw new BadRequestException(
        'Formato de imagem inválido. Envie apenas JPEG, PNG ou WebP válidos.',
      );
    }

    const fileName = `${randomUUID()}${detected.extension}`;
    const fullPath = this.resolvePath(category, fileName);
    await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.promises.writeFile(fullPath, buffer, { flag: 'wx' });

    return {
      category,
      fileName,
      mimeType: detected.mimeType,
      sizeBytes: buffer.length,
      publicUrl: `/api/stores/media/${category}/${fileName}`,
    };
  }

  async getImageInfo(
    category: string,
    fileName: string,
  ): Promise<{ fullPath: string; sizeBytes: number; mimeType: string }> {
    if (category !== 'store-logos' && category !== 'store-covers') {
      throw new NotFoundException('Mídia não encontrada.');
    }
    const fullPath = this.resolvePath(category, fileName);
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch {
      throw new NotFoundException('Mídia não encontrada.');
    }
    if (!stat.isFile()) {
      throw new NotFoundException('Mídia não encontrada.');
    }

    const ext = path.extname(fileName).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    return { fullPath, sizeBytes: stat.size, mimeType };
  }

  private resolvePath(category: string, fileName: string): string {
    if (
      !SAFE_SEGMENT.test(category) ||
      !SAFE_SEGMENT.test(fileName) ||
      fileName === '.' ||
      fileName === '..'
    ) {
      throw new NotFoundException('Mídia não encontrada.');
    }
    const fullPath = path.resolve(this.baseDir, category, fileName);
    if (!fullPath.startsWith(this.baseDir + path.sep)) {
      throw new NotFoundException('Mídia não encontrada.');
    }
    return fullPath;
  }
}
