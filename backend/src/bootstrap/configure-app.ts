import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { AppConfig } from '../config/config.types';
import { enterRequestContext, resolveCorrelationId } from '../shared/kernel/correlation';
import { configureSecurity } from './configure-security';
import { configureValidation } from './configure-validation';

export async function configureApp(app: NestFastifyApplication, config: AppConfig): Promise<void> {
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 3 } });
  app.setGlobalPrefix(`${config.apiPrefix}/${config.apiVersion}`);
  app.enableShutdownHooks();
  configureValidation(app);
  await configureSecurity(app, config);

  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook('onRequest', (request, reply, done) => {
    const correlationId = resolveCorrelationId(request.id);
    enterRequestContext({ correlationId });
    void reply.header('x-request-id', correlationId);
    done();
  });

  if (config.nodeEnv === 'development') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('H-ISP API')
        .setDescription('Contrato HTTP de la plataforma H-ISP.')
        .setVersion(config.apiVersion)
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}
