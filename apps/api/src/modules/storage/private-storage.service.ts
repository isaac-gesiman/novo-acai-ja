import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const SAFE_KEY_PATTERN = /^[a-zA-Z0-9._/-]+$/;

export interface StoredPrivateFile {
  storageKey: string;
  sha256: string;
  sizeBytes: number;
}

/**
 * Armazenamento privado de arquivos sensíveis (documentos de entregadores).
 * Os arquivos nunca são servidos por diretório estático; o acesso ocorre
 * somente por endpoint autenticado e autorizado.
 */
@Injectable()
export class PrivateStorageService {
  private readonly baseDir: string;

  constructor(configService: ConfigService) {
    const configured = configService.get<string>('PRIVATE_STORAGE_DIR');
    this.baseDir = path.resolve(configured || path.join(os.tmpdir(), 'novo-acai-ja-private'));
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  async save(prefix: string, buffer: Buffer, extension: string): Promise<StoredPrivateFile> {
    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
    const safeExtension = extension.replace(/[^a-zA-Z0-9.]/g, '');
    const storageKey = `${safePrefix}/${randomUUID()}${safeExtension}`;
    const fullPath = this.resolveKey(storageKey);
    await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.promises.writeFile(fullPath, buffer, { flag: 'wx', mode: 0o600 });
    return {
      storageKey,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      sizeBytes: buffer.length,
    };
  }

  async getFileInfo(storageKey: string): Promise<{ fullPath: string; sizeBytes: number }> {
    const fullPath = this.resolveKey(storageKey);
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch {
      throw new NotFoundException('Arquivo não encontrado.');
    }
    if (!stat.isFile()) {
      throw new NotFoundException('Arquivo não encontrado.');
    }
    return { fullPath, sizeBytes: stat.size };
  }

  async remove(storageKey: string): Promise<void> {
    const fullPath = this.resolveKey(storageKey);
    try {
      await fs.promises.unlink(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  resolveKey(storageKey: string): string {
    if (
      !storageKey ||
      storageKey.includes('\0') ||
      path.isAbsolute(storageKey) ||
      !SAFE_KEY_PATTERN.test(storageKey)
    ) {
      throw new NotFoundException('Arquivo não encontrado.');
    }
    const segments = storageKey.split('/');
    if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
      throw new NotFoundException('Arquivo não encontrado.');
    }
    const fullPath = path.resolve(this.baseDir, ...segments);
    if (fullPath !== this.baseDir && !fullPath.startsWith(this.baseDir + path.sep)) {
      throw new NotFoundException('Arquivo não encontrado.');
    }
    return fullPath;
  }
}
