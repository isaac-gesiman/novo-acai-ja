import { createHash, randomBytes, timingSafeEqual } from 'crypto';

export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRefreshToken(token: string): { sessionId: string; secret: string } | null {
  const firstDot = token.indexOf('.');
  if (firstDot <= 0 || firstDot === token.length - 1) return null;
  if (token.indexOf('.', firstDot + 1) !== -1) return null;
  const sessionId = token.slice(0, firstDot);
  const secret = token.slice(firstDot + 1);
  if (!UUID_PATTERN.test(sessionId) || secret.length < 20) return null;
  return { sessionId, secret };
}
