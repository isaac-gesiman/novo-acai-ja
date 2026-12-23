import { Request } from 'express';
import { isIP } from 'net';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (phone === null || phone === undefined) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, '');
  let normalized: string;
  if (digits.length === 10 || digits.length === 11) {
    normalized = `+55${digits}`;
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    normalized = `+${digits}`;
  } else if (trimmed.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    normalized = `+${digits}`;
  } else {
    return null;
  }

  return /^\+\d{10,15}$/.test(normalized) ? normalized : null;
}

export function sanitizeIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const trimmed = ip.trim();
  const withoutMappedPrefix = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  return isIP(withoutMappedPrefix) ? withoutMappedPrefix : null;
}

export function getClientIp(request: Request): string | null {
  return sanitizeIp(request.ip || request.socket?.remoteAddress || null);
}

export function getUserAgent(request: Request): string | null {
  const header = request.headers['user-agent'];
  if (!header) return null;
  const value = Array.isArray(header) ? header[0] : header;
  return value.trim().slice(0, 500) || null;
}

export function getAuditContext(request: Request): {
  ip: string | null;
  userAgent: string | null;
  method: string;
  path: string;
} {
  return {
    ip: getClientIp(request),
    userAgent: getUserAgent(request),
    method: request.method,
    path: request.originalUrl ?? request.url,
  };
}
