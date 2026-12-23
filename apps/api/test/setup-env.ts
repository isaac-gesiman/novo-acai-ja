import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Ambiente de teste definido antes do carregamento dos módulos da aplicação,
// pois a validação de configuração ocorre na importação do AppModule.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ??
  'test-only-jwt-signing-key-0123456789abcdef0123456789abcdef';
process.env.JWT_ACCESS_TTL_SECONDS = '900';
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.PASSWORD_RESET_TTL_MINUTES = '30';
process.env.EMAIL_CHANGE_TTL_MINUTES = '30';
process.env.LOGIN_MAX_FAILED_ATTEMPTS = '5';
process.env.LOGIN_MAX_FAILED_ATTEMPTS_PER_IP = '100';
process.env.LOGIN_ATTEMPT_WINDOW_MINUTES = '15';
process.env.THROTTLE_LIMIT = '10000';
process.env.THROTTLE_TTL_MS = '60000';
process.env.APP_WEB_URL = 'http://localhost:5173';
process.env.TERMS_VERSION = '2026-12-22';
process.env.PRIVACY_POLICY_VERSION = '2026-12-22';
process.env.CORS_ORIGINS = 'http://localhost:5173';

if (!process.env.PRIVATE_STORAGE_DIR) {
  process.env.PRIVATE_STORAGE_DIR = path.join(
    os.tmpdir(),
    'novo-acai-ja-test-private-storage',
  );
}

if (!process.env.MAIL_OUTBOX_DIR) {
  process.env.MAIL_OUTBOX_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'novo-acai-ja-auth-mail-'));
}
