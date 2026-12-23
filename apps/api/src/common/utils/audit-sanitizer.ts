const SENSITIVE_KEY_PATTERN =
  /(password|senha|token|secret|segredo|authorization|cookie|card|cartao|cartão|cvv|cvc|storage_?key|refresh|access_?token|api[_-]?key|credential|credencial)/i;

const MAX_STRING_LENGTH = 2000;
const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 100;

/**
 * Remove dados sensíveis de payloads de auditoria antes de persistir.
 * Nunca devem ir para audit_logs: senhas, tokens, segredos, dados completos
 * de cartão, chaves de armazenamento privado e credenciais.
 */
export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > MAX_DEPTH) return '[TRUNCATED]';
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}...[TRUNCATED]` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = sanitizeAuditValue(entry, depth + 1);
      }
    }
    return result;
  }
  return String(value);
}
