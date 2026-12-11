# Backend H-ISP

API HTTP con NestJS y Fastify, y un proceso worker independiente. PostgreSQL es la fuente de verdad. Redis sirve a la caché y a BullMQ; no guarda estado financiero.

## Comandos

```bash
npm ci
npx prisma generate
npm run lint
npm run typecheck
npm test
npm run build
npm run start:dev
npm run start:worker:dev
npx prisma migrate deploy
```

Las variables están en `.env.example`. El proceso carga ese archivo al arrancar y no continúa si falta alguna o si Argon2id queda bajo el piso configurado (19 MiB, 2 iteraciones, paralelismo 1).

El backend usa TypeScript 5.9: Nest compila a CommonJS y TypeScript 6 retira la resolución de módulos que ese formato necesita. Prisma 7 lee la URL en `prisma.config.ts` y el cliente se conecta con el adaptador de PostgreSQL.

## Límites

- `src/platform` contiene capacidades técnicas. No contiene reglas de clientes, finanzas ni almacén.
- `src/modules` se creará cuando un contexto esté validado. No hay carpetas vacías.
- El dominio futuro no debe importar NestJS, Prisma, Redis ni BullMQ.
- `OUTBOX_PUBLISHER_ENABLED` permanece en `false` hasta que un consumidor procese `integration-events`. Marcar un evento como publicado sin consumidor lo dejaría solo en Redis.
- La migración inicial incluye un trigger que impide modificar o borrar `audit_logs`. No lo elimines al generar migraciones posteriores.
- El correo debe pasar por `normalizeEmail` antes de persistirse. La unicidad de la base distingue mayúsculas si se omite ese paso.
- Una membresía predeterminada por usuario se exigirá en el caso de uso de membresías. La tabla ya impide duplicar la pareja usuario-empresa.

## Sesión e invitación

El tiempo de inactividad se guarda en `platform_settings` con la clave `session.idle_timeout_ms`. El mínimo es 3 minutos y el máximo es 24 horas. Lo consulta y modifica `GET` y `PATCH /api/v1/settings/session`, con los permisos `settings.view` y `settings.manage`. La expiración absoluta sigue en `SESSION_ABSOLUTE_TIMEOUT_MINUTES` y no se alarga con la inactividad.

Una cuenta nueva queda en `PENDING_ACTIVATION`, sin contraseña. La invitación dura 48 horas, guarda solo el hash del token y se acepta en `POST /api/v1/auth/invitations/accept`. El correo usa el mismo transporte SMTP. Una cuenta pendiente o inactiva no inicia sesión. El acceso móvil usa el permiso `mobile.access`, que no se concede con los roles web.

## Rutas actuales

- `GET /api/v1/health/live`
- `GET /api/v1/health/ready`
