# H-ISP Enterprise

Plataforma empresarial de COTAS PERÚ S.A.C. / Corporación ISONET. El repositorio contiene la base técnica del monolito modular. `Documentación` permanece en su lugar y no forma parte del código ejecutable.

```text
H-ISP Enterprise/
├── backend/          API NestJS + Fastify, workers, Prisma
├── frontend/         React + TypeScript + Vite + Tailwind
├── infrastructure/   Nginx
├── docker-compose.yml
└── Documentación/
```

## Qué está listo

- API y worker separados, con configuración validada al arrancar.
- Identidad multiempresa: empresas, usuarios, roles, permisos, sesión opaca y auditoría de solo inserción.
- Login en dos pasos. La contraseña no abre sesión. El código de verificación se envía por correo SMTP y se guarda como HMAC ligado al desafío.
- Cierre por inactividad de tres minutos en el servidor y un tope absoluto configurable que no puede ser menor.
- Autorización en cada endpoint, cookie HttpOnly, token anti-CSRF y aislamiento por empresa.
- Interfaz de acceso, inicio, dashboard, menú autorizado y administración de empresas, usuarios y auditoría.
- Health checks, límites de petición, CORS explícito, registros JSON y correlación.
- Publicador de outbox probado e instalado, apagado hasta que exista un consumidor.
- Docker Compose para el despliegue inicial y CI para lint, tipos, pruebas y build.

## Qué queda fuera del Sprint 1

- El registro comercial de clientes, servicios, contratos, proveedores, facturación, cobranza, personal, órdenes, almacén y notificaciones. El menú ya los muestra cuando el permiso existe, sin datos simulados.
- Recuperación de contraseña. El canal y el flujo todavía no están aprobados.
- Las empresas del grupo distintas de COTAS PERÚ S.A.C. no se inventaron. Se registran desde Empresas.
- El modelo de almacén sigue pendiente de aislamiento por empresa.

## Arranque local

Requisitos: Node.js 24, npm y Docker.

1. Copiar `.env.example` a `.env` y `backend/.env.example` a `backend/.env`.
2. Elegir usuario y contraseñas locales. No los subas al repositorio. Si contienen caracteres reservados de URL, codifícalos en `DATABASE_URL` y `REDIS_URL`.
3. Levantar solo la infraestructura:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
```

4. En `backend/.env`, apuntar a `127.0.0.1`. PostgreSQL queda en el puerto 5432 y Redis en el 6380, para no ocupar un Redis que ya escuche en 6379.
5. Preparar la API y la interfaz:

```bash
cd backend
npm ci
npx prisma migrate deploy
npm run start:dev
```

```bash
cd frontend
npm ci
npm run dev
```

La interfaz queda en `http://127.0.0.1:5173` y consulta la API por el proxy de Vite. En desarrollo, OpenAPI se publica en `http://127.0.0.1:3000/api/docs`.

## Despliegue con Compose

Con el `.env` de la raíz completo:

```bash
docker compose up --build
```

Nginx escucha en `HTTP_PORT` (8080 por defecto) dentro de la red privada. PostgreSQL y Redis no se publican. Las migraciones corren una vez, en el servicio `migrate`, no al arrancar cada instancia de la API.

Antes de exponer el servicio a una red no confiable hace falta terminación TLS. Este Compose no incluye certificados ni los inventa.

El despliegue automático al VPS está en `.github/workflows/deploy.yml`. Se activa solo después de un CI exitoso en `main` y corre en el runner `crm-isn-deploy`. La instalación del runner, los requisitos y las comprobaciones están en `infrastructure/deploy/README.md`.

## Verificación

El servicio interno de WhatsApp se documenta en `whatsapp-service/README.md`. En desarrollo local debe escucharse en `127.0.0.1:3010` y NestJS lo consume con `WHATSAPP_SERVICE_URL` y `WHATSAPP_SERVICE_TOKEN`. El Compose de producción no incluye este servicio hasta aprobar las pruebas locales.

```bash
cd backend && npm run lint && npm run typecheck && npm test && npm run build
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
cd whatsapp-service && npm run check
```
