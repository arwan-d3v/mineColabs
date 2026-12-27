import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';

function parseCorsOrigins(): string[] | false {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CORS_ORIGIN must be explicitly configured in production');
    }
    return false;
  }
  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (origins.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CORS_ORIGIN must contain at least one valid origin in production');
    }
    return false;
  }
  return origins;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Bootstrap');

  const trustProxyRaw = process.env.TRUST_PROXY?.trim();
  if (trustProxyRaw) {
    const parsedHops = Number.parseInt(trustProxyRaw, 10);
    if (!Number.isNaN(parsedHops) && String(parsedHops) === trustProxyRaw) {
      app.set('trust proxy', parsedHops);
    } else if (trustProxyRaw === 'true') {
      app.set('trust proxy', true);
    } else if (trustProxyRaw === 'false') {
      app.set('trust proxy', false);
    } else {
      app.set('trust proxy', trustProxyRaw);
    }
  } else if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.setGlobalPrefix('api');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.useBodyParser('json', { limit: '512kb' });

  const corsOrigins = parseCorsOrigins();
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    exposedHeaders: ['X-Idempotency-Replayed'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number.parseInt(process.env.API_PORT ?? '4000', 10);
  await app.listen(port, '0.0.0.0');
  logger.log(`MineColabs API listening on internal port ${port}`);
}

bootstrap();
