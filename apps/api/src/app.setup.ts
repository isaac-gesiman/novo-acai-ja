import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';

type HeaderResponse = {
  setHeader: (name: string, value: string) => void;
};

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const expressInstance = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
    disable?: (key: string) => void;
  };

  if (configService.get<boolean>('TRUST_PROXY')) {
    expressInstance.set?.('trust proxy', 1);
  }

  // Não expõe o framework no cabeçalho X-Powered-By.
  expressInstance.disable?.('x-powered-by');

  app.use(helmet());

  // Respostas da API não podem ser armazenadas em cache do navegador/proxy
  // (evita que credenciais, tokens ou dados pessoais fiquem visíveis no F12 após logout).
  // Endpoints de mídia pública sobrescrevem Cache-Control quando necessário.
  app.use(
    (_request: unknown, response: HeaderResponse, next: () => void) => {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Pragma', 'no-cache');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
  );

  app.setGlobalPrefix('api');

  const origins = (configService.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins.includes('*') ? true : origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  });
}
