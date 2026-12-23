import * as os from 'os';
import * as path from 'path';

const PLACEHOLDER_SECRET = /troque|altere|exemplo|changeme|sua-chave/i;

function parseIntEnv(
  config: Record<string, unknown>,
  key: string,
  fallback: number,
  min: number,
  max: number,
  errors: string[],
): number {
  const raw = config[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const value = Number(String(raw).trim());
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${key} deve ser um inteiro entre ${min} e ${max}.`);
    return fallback;
  }
  return value;
}

function parseBooleanEnv(
  config: Record<string, unknown>,
  key: string,
  fallback: boolean,
  errors: string[],
): boolean {
  const raw = config[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const normalized = String(raw).trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  errors.push(`${key} deve ser true ou false.`);
  return fallback;
}

export function validateEnvironment(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const nodeEnv = String(config.NODE_ENV ?? 'development').trim();

  if (!String(config.DATABASE_URL ?? '').trim()) {
    errors.push('DATABASE_URL é obrigatória.');
  }

  const jwtSecret = String(config.JWT_ACCESS_SECRET ?? '').trim();
  if (!jwtSecret) {
    errors.push('JWT_ACCESS_SECRET é obrigatória.');
  } else if (jwtSecret.length < 32) {
    errors.push('JWT_ACCESS_SECRET deve ter pelo menos 32 caracteres.');
  } else if (PLACEHOLDER_SECRET.test(jwtSecret)) {
    errors.push('JWT_ACCESS_SECRET não pode usar valor de exemplo. Gere um segredo aleatório.');
  }

  const port = parseIntEnv(config, 'PORT', 3000, 1, 65535, errors);
  const accessTtl = parseIntEnv(config, 'JWT_ACCESS_TTL_SECONDS', 900, 30, 86400, errors);
  const refreshDays = parseIntEnv(config, 'REFRESH_TOKEN_TTL_DAYS', 30, 1, 365, errors);
  const resetTtl = parseIntEnv(config, 'PASSWORD_RESET_TTL_MINUTES', 30, 1, 1440, errors);
  const emailChangeTtl = parseIntEnv(config, 'EMAIL_CHANGE_TTL_MINUTES', 30, 1, 1440, errors);
  const maxFailed = parseIntEnv(config, 'LOGIN_MAX_FAILED_ATTEMPTS', 5, 1, 100, errors);
  const maxFailedIp = parseIntEnv(config, 'LOGIN_MAX_FAILED_ATTEMPTS_PER_IP', 20, 1, 10000, errors);
  const windowMinutes = parseIntEnv(config, 'LOGIN_ATTEMPT_WINDOW_MINUTES', 15, 1, 1440, errors);
  const throttleLimit = parseIntEnv(config, 'THROTTLE_LIMIT', 120, 1, 100000, errors);
  const throttleTtl = parseIntEnv(config, 'THROTTLE_TTL_MS', 60000, 1000, 3600000, errors);
  const smtpPort = parseIntEnv(config, 'SMTP_PORT', 587, 1, 65535, errors);
  const smtpSecure = parseBooleanEnv(config, 'SMTP_SECURE', false, errors);
  const trustProxy = parseBooleanEnv(config, 'TRUST_PROXY', false, errors);
  const configuredPrivateStorageDir = String(config.PRIVATE_STORAGE_DIR ?? '').trim();
  if (nodeEnv === 'production' && !configuredPrivateStorageDir) {
    errors.push('PRIVATE_STORAGE_DIR é obrigatória em produção.');
  }
  const privateStorageDir =
    configuredPrivateStorageDir || path.join(os.tmpdir(), 'novo-acai-ja-private');

  if (errors.length > 0) {
    throw new Error(`Configuração de ambiente inválida:\n- ${errors.join('\n- ')}`);
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    PORT: port,
    JWT_ACCESS_TTL_SECONDS: accessTtl,
    REFRESH_TOKEN_TTL_DAYS: refreshDays,
    PASSWORD_RESET_TTL_MINUTES: resetTtl,
    EMAIL_CHANGE_TTL_MINUTES: emailChangeTtl,
    LOGIN_MAX_FAILED_ATTEMPTS: maxFailed,
    LOGIN_MAX_FAILED_ATTEMPTS_PER_IP: maxFailedIp,
    LOGIN_ATTEMPT_WINDOW_MINUTES: windowMinutes,
    THROTTLE_LIMIT: throttleLimit,
    THROTTLE_TTL_MS: throttleTtl,
    SMTP_PORT: smtpPort,
    SMTP_SECURE: smtpSecure,
    TRUST_PROXY: trustProxy,
    PRIVATE_STORAGE_DIR: privateStorageDir,
    CORS_ORIGINS: String(config.CORS_ORIGINS ?? 'http://localhost:5173'),
    APP_WEB_URL: String(config.APP_WEB_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
    MAIL_FROM: String(config.MAIL_FROM ?? 'Novo Açaí Já <nao-responda@localhost>'),
    TERMS_VERSION: String(config.TERMS_VERSION ?? '2026-12-22'),
    PRIVACY_POLICY_VERSION: String(config.PRIVACY_POLICY_VERSION ?? '2026-12-22'),
  };
}
