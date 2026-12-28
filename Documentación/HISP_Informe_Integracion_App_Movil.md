# H-ISP Enterprise — Informe técnico de integración para la aplicación móvil Flutter

Fecha de verificación: 26 de diciembre de 2026.  
Destinatario: desarrollador de la aplicación móvil H-ISP App (Flutter).  
Fuente: código actual del repositorio H-ISP Enterprise, incluidos los cambios locales aún no confirmados en Git, configuración de Docker y consulta de solo lectura a PostgreSQL.

Este informe contiene únicamente nombres de variables y valores de configuración no sensibles. Los textos entre `< >` son marcadores que deben sustituirse. Las secciones identificadas como **recomendación** o **pendiente** describen trabajo que todavía no existe en el backend.

## Contenido

1. [Arquitectura actual](#1-arquitectura-actual)
2. [Tecnologías y versiones](#2-tecnologías-y-versiones)
3. [Docker, Docker Compose y variables de entorno](#3-docker-docker-compose-y-variables-de-entorno)
4. [PostgreSQL y esquema de datos](#4-postgresql-y-esquema-de-datos)
5. [Convenciones HTTP, autenticación y errores](#5-convenciones-http-y-errores)
6. [Identidad, roles, permisos y acceso móvil](#6-identidad-roles-permisos-y-acceso-móvil)
7. [Módulos funcionales y detalle de endpoints](#7-módulos-funcionales-y-detalle-de-endpoints)
8. [Índice completo de endpoints](#8-índice-completo-de-endpoints)
9. [Puesta en marcha local y conexión desde la red local](#9-puesta-en-marcha-local-y-conexión-desde-la-red-local)
10. [Ejemplos de peticiones](#10-ejemplos-de-peticiones)
11. [Configuración recomendada para Flutter](#11-configuración-recomendada-para-flutter)
12. [Matriz de integración](#12-matriz-de-integración-móvil)
13. [Anexo: catálogo de errores del backend](#13-anexo-catálogo-de-errores-del-backend)

## 1. Arquitectura actual

H-ISP Enterprise es un monolito modular. La aplicación web y la aplicación móvil deben consumir la misma API NestJS. Solo el backend se conecta a PostgreSQL mediante Prisma. Flutter no debe incluir credenciales de PostgreSQL ni conectarse a los puertos 5432 o 6380.

```mermaid
flowchart LR
  Web[Frontend React + Vite<br/>puerto 5173] -->|proxy /api| API[API NestJS + Fastify<br/>0.0.0.0:3000 /api/v1]
  Mobile[Flutter H-ISP App] -->|HTTPS o HTTP solo en desarrollo| API
  API --> PG[(PostgreSQL 17<br/>base hisp)]
  API --> Redis[(Redis 7.4)]
  API --> Files[Archivos locales<br/>backend/var]
  Worker[Worker NestJS] --> PG
  Worker --> Redis
  API --> SMTP[SMTP: códigos de verificación]
  API --> Ext[Factiliza y Google Maps]
```

En el entorno local observado, la API se ejecuta directamente con Node.js en Windows (`node --env-file=.env --enable-source-maps dist/main`) y Docker Desktop aloja PostgreSQL y Redis.

### 1.1. Estructura del repositorio

```text
H-ISP Enterprise/
├── docker-compose.yml              Despliegue completo
├── docker-compose.dev.yml          Publica PostgreSQL y Redis solo en 127.0.0.1
├── .env.example                    Variables del despliegue Compose
├── infrastructure/nginx/           Nginx para servir web y API en despliegue
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── prisma.config.ts
│   ├── prisma/
│   │   ├── schema.prisma           Modelos y relaciones
│   │   ├── migrations/             Migraciones SQL
│   │   └── seed/seed.js
│   ├── scripts/                    Utilidades de migración y catálogo de acceso
│   ├── docs/                       Registro y edición de usuarios
│   ├── test/
│   ├── var/                        Almacenamiento local de archivos
│   └── src/
│       ├── main.ts                 Arranque de la API
│       ├── app.module.ts           Módulos de la API
│       ├── worker.ts               Arranque del worker
│       ├── worker-app.module.ts
│       ├── bootstrap/              Prefijo, cookies, multipart, CORS, seguridad, validación
│       ├── config/                 Validación de variables de entorno
│       ├── platform/               PostgreSQL, Redis, salud, logs, colas, seguridad
│       ├── shared/                 Errores, correlación, utilidades, Google Maps
│       ├── workers/
│       └── modules/
├── frontend/                       React + TypeScript + Vite
└── Documentación/
```

### 1.2. Módulos del backend

| Módulo | Responsabilidad | Organización |
|---|---|---|
| `identity` | Autenticación, sesiones, empresas, usuarios, roles, permisos, auditoría, dashboard, borradores y acceso móvil | Capas `application`, `domain`, `infrastructure`, `presentation` |
| `personnel` | Empleados, áreas, horarios, archivos de personal y pagos de personal | Controladores, DTO y servicios |
| `commercial` | Clientes, servicios, proveedores y registros de servicios | Controlador, DTO y servicios |
| `contractual` | Contratos, plantillas de flujo y procesos contractuales | Controlador, DTO y servicios |
| `operations` | Tareas, órdenes de trabajo, evidencias y seguimiento técnico | Controlador, DTO y servicios |
| `warehouse` | Productos, almacenes, inventario y movimientos | Controlador, DTO y servicios |
| `infrastructure` | Nodos de red y sus archivos multimedia | Controlador, DTO y servicios |
| `finance` | Facturación y cobranza | Controlador, DTO y servicios |
| `activities` | Centro de actividad | Controlador, DTO, servicio y despachador |
| `notifications` | Notificaciones internas | Controlador y servicio |
| `reminders` | Recordatorios de clientes | Controlador, DTO, servicio y despachador |
| `reports` | Módulo retirado; la carpeta está vacía y no se importa en `AppModule` | — |

El flujo habitual es: controlador → validación del DTO → servicio → Prisma → PostgreSQL. `SessionGuard` se registra como guard global en `backend/src/modules/identity/identity.module.ts`. `AllExceptionsFilter` se registra como filtro global.

## 2. Tecnologías y versiones

Versiones instaladas en el entorno local:

| Tecnología | Versión | Uso |
|---|---|---|
| Node.js | 24.13.0; el proyecto exige `>=24` | Ejecución del backend |
| npm | 11.19.1 | Dependencias |
| NestJS (`common`, `core`, `platform-fastify`) | 12.6.3 | API |
| Fastify | 5.12.8 | Servidor HTTP |
| TypeScript del backend | 5.9.3 | Compilación |
| Prisma, `@prisma/client`, `@prisma/adapter-pg` | 7.10.1 | ORM y migraciones |
| `pg` | 8.23.1 | Controlador PostgreSQL |
| PostgreSQL | 17.12, imagen `postgres:17-alpine` | Base de datos compartida |
| Redis | 7.4.12, imagen `redis:7.4-alpine` | Contadores, salud y mensajería |
| ioredis | 6.1.1 | Cliente Redis |
| BullMQ | 6.7.13 | Colas |
| class-validator / class-transformer | 0.15.1 / 0.15.1 | Validación y transformación de DTO |
| Argon2 | 0.45.2 | Hash de contraseñas |
| `@fastify/cookie` | 11.0.2 | Cookies |
| `@fastify/multipart` | 10.1.9 | Carga de archivos |
| `@fastify/rate-limit` | 11.3.0 | Límite de solicitudes |
| `@fastify/helmet` | 13.2.1 | Encabezados de seguridad |
| `@nestjs/swagger` | 12.1.3 | OpenAPI en desarrollo |
| Nodemailer | 7.0.12 | Correo SMTP |
| ExcelJS / PDFKit / docx | 4.4.0 / 0.21.0 / 9.17.0 | Exportaciones y documentos |
| Jest | 30.5.2 | Pruebas del backend |
| React / react-router | 19.3.1 / 8.5.4 | Frontend web |
| Vite / Tailwind CSS | 8.4.2 / 4.3.5 | Construcción y estilos web |
| Docker Desktop / Docker Compose | 29.2.1 / 5.0.2 | Infraestructura local |

Redis se utiliza para comprobar disponibilidad y para contadores de intentos de inicio de sesión; también forma parte de la infraestructura de mensajería. Las sesiones autenticadas se almacenan en PostgreSQL, en `user_sessions`.

## 3. Docker, Docker Compose y variables de entorno

### 3.1. Estado actual de Docker Desktop

| Servicio Compose | Contenedor | Imagen | Puerto publicado | Estado observado |
|---|---|---|---|---|
| `postgres` | `h-ispenterprise-postgres-1` | `postgres:17-alpine` | `127.0.0.1:5432 → 5432` | Activo y saludable |
| `redis` | `h-ispenterprise-redis-1` | `redis:7.4-alpine` | `127.0.0.1:6380 → 6379` | Activo y saludable |
| API ejecutada en Windows | — | — | `0.0.0.0:3000` | Activa |
| Frontend Vite ejecutado en Windows | — | — | `[::1]:5173` | Activo |

El proyecto Compose se llama `h-ispenterprise`. Utiliza la red bridge `h-ispenterprise_internal` y los volúmenes persistentes `h-ispenterprise_postgres-data` (`/var/lib/postgresql/data`) y `h-ispenterprise_redis-data` (`/data`). Ambos contenedores tienen política de reinicio `unless-stopped`.

En el mismo Docker Desktop existen contenedores `backend-postgres-1`, `backend-redis-1`, `backend-backend-1`, `backend-backend-b-1` y `backend-worker-1`. Pertenecen a otro proyecto (`D:\COTAS PERU S.A.C\Software\Multiplataforma\Backend Cotas\backend`). Su PostgreSQL 16 publica `127.0.0.1:5436`. **La integración de H-ISP Enterprise debe usar `h-ispenterprise-postgres-1` a través de la API del puerto 3000.**

### 3.2. Servicios definidos en Compose

| Servicio | Función | Dependencias y red |
|---|---|---|
| `postgres` | Base `POSTGRES_DB`, por defecto `hisp` | Comprobación `pg_isready` cada 10 s |
| `redis` | Redis con contraseña y persistencia AOF | Comprobación `redis-cli ping` cada 10 s |
| `migrate` | Ejecuta `prisma migrate deploy` una vez | Espera a que PostgreSQL esté saludable |
| `api` | API en producción, puerto interno 3000 | Espera a `migrate` y a Redis |
| `worker` | Ejecuta `node dist/worker.js` | Misma configuración que `api` |
| `web` | Nginx con el frontend | Publica `${HTTP_PORT:-8080}:8080`; reenvía `/api/` a `api:3000` |

En `docker-compose.yml`, PostgreSQL, Redis y la API no publican puertos. `docker-compose.dev.yml` agrega la publicación local de PostgreSQL y Redis. Dentro de la red Docker, el backend usa los nombres `postgres:5432` y `redis:6379`; ejecutado en Windows usa `127.0.0.1:5432` y `127.0.0.1:6380`.

Nginx limita las solicitudes a 20 por segundo con ráfaga de 40, acepta cuerpos de hasta 10 MB y usa un tiempo de lectura de 30 segundos. Su encabezado `Permissions-Policy` desactiva cámara, micrófono y geolocalización para el contenido web que sirve; esto afecta a páginas web, no a los permisos nativos de Flutter.

Consideraciones para desplegar todo con Compose:

- `backend/Dockerfile` construye la imagen con Node 24 y ejecuta el proceso como usuario sin privilegios.
- La imagen final no copia `prisma.config.ts`, aunque `prisma.config.ts` es donde se define la URL de Prisma 7. Conviene verificar el servicio `migrate` antes de usar el despliegue completo.
- Compose no define volúmenes para los archivos subidos por usuarios, empresas, empleados y demás módulos. Se recomienda agregar almacenamiento persistente.
- Compose no pasa `TAX_CREDENTIALS_KEY`, `FACTILIZA_*`, `GOOGLE_MAPS_*` ni las rutas de archivos; esas integraciones requieren agregar dichas variables.
- En producción las cookies son `Secure`, por lo que el despliegue necesita HTTPS.

### 3.3. Variables de entorno del backend

Archivo: `backend/.env`, basado en `backend/.env.example`. La validación está en `backend/src/config/env.validation.ts`. Las variables obligatorias no tienen valor predeterminado en el validador: si faltan, la API no arranca.

| Variable | Obligatoria | Regla o propósito | Configuración local no sensible |
|---|---|---|---|
| `NODE_ENV` | Sí | `development`, `test` o `production` | `development` |
| `PORT` | Sí | 1–65535 | `3000` |
| `API_PREFIX` | Sí | Letras minúsculas y números | `api` |
| `API_VERSION` | Sí | `v` seguido de números | `v1` |
| `DATABASE_URL` | Sí | `postgresql://<usuario>:<contraseña>@127.0.0.1:5432/hisp` | `127.0.0.1:5432/hisp` |
| `REDIS_URL` | Sí | `redis://:<contraseña>@127.0.0.1:6380`; contraseña obligatoria | `127.0.0.1:6380` |
| `CORS_ORIGINS` | Sí | Orígenes separados por comas, sin ruta; no admite `*` | `http://localhost:5173,http://127.0.0.1:5173` |
| `LOG_LEVEL` | Sí | `fatal`, `error`, `warn`, `info`, `debug`, `trace` | `info` |
| `TRUST_PROXY` | Sí | `true` o `false` | `false` |
| `RATE_LIMIT_MAX` | Sí | 1–10000 solicitudes por ventana | `100` |
| `RATE_LIMIT_WINDOW_SECONDS` | Sí | 1–3600 | `60` |
| `ARGON2_MEMORY_COST` | Sí | Mínimo 19456 | `19456` |
| `ARGON2_TIME_COST` | Sí | Mínimo 2 | `2` |
| `ARGON2_PARALLELISM` | Sí | Mínimo 1 | `1` |
| `OUTBOX_PUBLISHER_ENABLED` | Sí | Publicador de eventos outbox | `false` |
| `OUTBOX_POLL_INTERVAL_MS` | Sí | 1000–60000 | `5000` |
| `OUTBOX_BATCH_SIZE` | Sí | 1–100 | `20` |
| `OUTBOX_MAX_ATTEMPTS` | Sí | 1–50 | `10` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Sí | Servidor de correo | Puerto `587`, `SMTP_SECURE=false` |
| `SMTP_USER`, `SMTP_PASS` | Sí | Credenciales SMTP | Configuradas; ocultas |
| `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` | Sí | Remitente | Configuradas |
| `VERIFICATION_CODE_TTL_SECONDS` | Sí | 60–600 | `300` |
| `VERIFICATION_MAX_ATTEMPTS` | Sí | 1–10 | `5` |
| `VERIFICATION_MAX_RESENDS` | Sí | 0–5 | `3` |
| `VERIFICATION_CODE_PEPPER` | Sí | Secreto HMAC de al menos 32 caracteres | Configurada; oculta |
| `SESSION_ABSOLUTE_TIMEOUT_MINUTES` | Sí | 3–720; la política efectiva de sesión se guarda además en `platform_settings` | `480` |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `INITIAL_ADMIN_FIRST_NAME`, `INITIAL_ADMIN_LAST_NAME` | Solo para la semilla inicial | Creación del administrador inicial | Ocultas |
| `FACTILIZA_API_BASE_URL` | No | Consulta de DNI y RUC; predeterminado `https://api.factiliza.com` | Configurada |
| `FACTILIZA_API_TOKEN` | No | Token de Factiliza | Configurada; oculta |
| `FACTILIZA_TIMEOUT_MS` | No | 1000–30000; predeterminado 10000 | `10000` |
| `GOOGLE_MAPS_BACKEND_API_KEY` | No | Geocodificación desde el backend | Configurada; oculta |
| `GOOGLE_MAPS_TIMEOUT_MS` | No | 1000–30000; predeterminado 10000 | `10000` |
| `EMPLOYEE_FILES_DIR` | No | Predeterminado `var/employee-files` | `var/employee-files` |
| `COMPANY_FILES_DIR` | No | Predeterminado `var/company-files` | `var/company-files` |
| `USER_FILES_DIR` | No | Predeterminado `var/user-files` | No definida; usa el predeterminado |
| `TAX_CREDENTIALS_KEY` | No para arrancar | 64 caracteres hexadecimales para cifrar credenciales tributarias | Configurada; oculta |

Variables del `.env` de la raíz, usadas por Docker Compose: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `REDIS_PASSWORD`, `CORS_ORIGINS`, `HTTP_PORT` y las variables SMTP, de verificación y de sesión indicadas en `docker-compose.yml`.

Variables del frontend web: `VITE_API_BASE_URL` (vacía actualmente, por lo que usa el proxy de Vite) y `VITE_GOOGLE_MAPS_API_KEY`. Flutter solo necesita la URL base de la API y el origen permitido para las solicitudes de escritura.

Si un usuario o contraseña contiene caracteres reservados de URL, debe codificarse dentro de `DATABASE_URL` o `REDIS_URL`. Después de modificar `backend/.env` hay que reiniciar la API.

## 4. PostgreSQL y esquema de datos

Estado consultado en modo de solo lectura el 26/12/2026 sobre la base configurada en `backend/.env`.

| Propiedad | Valor |
|---|---|
| Motor | PostgreSQL 17.12 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit |
| Base de datos | `hisp` |
| Codificación | UTF8 |
| Zona horaria del servidor | UTC |
| Tamaño | 15 MB |
| Conexiones máximas | 100 |
| Extensiones | `plpgsql 1.0` |
| Modelos Prisma | 111 |
| Tablas y vistas en PostgreSQL | 112 |
| Claves foráneas en PostgreSQL | 229 |
| Tablas con seguridad por fila (RLS) | Ninguna; el aislamiento multiempresa lo aplica el backend |

El esquema está en `backend/prisma/schema.prisma`. Prisma 7 usa `@prisma/adapter-pg`; la URL se configura en `backend/prisma.config.ts` y en `backend/src/platform/database/prisma.service.ts`. Los estados se almacenan principalmente como cadenas y se restringen mediante restricciones SQL `CHECK` y validaciones del servicio; el esquema Prisma actual no declara enumeraciones.

Convenciones para Dart: los UUID se transmiten como cadenas; `DateTime` se serializa normalmente como fecha ISO 8601; los valores `Decimal` de Prisma se serializan como cadenas; `BigInt` requiere conversión explícita antes de enviarse como JSON. Los campos de base de datos usan generalmente `snake_case`, mientras que Prisma y la API usan `camelCase`. La presencia de una columna en esta sección no implica que la API la exponga.

### 4.1. Migraciones Prisma

Hay **43 migraciones** en `backend/prisma/migrations`.

| N.º | Migración | Estado en PostgreSQL | Finalizada (UTC) | Cambios principales |
|---:|---|---|---|---|
| 1 | `20261210120000_init_identity` | Aplicada | 2026-12-10T17:46:55.540Z | Crea: `companies`, `company_settings`, `users`, `user_company_memberships`, `roles`, `user_role_assignments`, `modules`, `permissions`, `role_permissions`, `user_data_scopes`, `user_sessions`, `user_verification_codes`, `audit_logs`, `outbox_events` |
| 2 | `20261210210000_session_context_and_challenge` | Aplicada | 2026-12-10T20:54:02.915Z | Modifica: `user_sessions`, `user_verification_codes` |
| 3 | `20261211140000_account_activation_and_session_policy` | Aplicada | 2026-12-11T15:03:39.637Z | Crea: `user_invitations`, `platform_settings`. Modifica: `users` |
| 4 | `20261211180000_employees` | Aplicada | 2026-12-11T20:05:04.783Z | Crea: `employees` |
| 5 | `20261211210000_company_profile_and_employee_pay` | Aplicada | 2026-12-11T20:31:06.021Z | Crea: `company_tax_credentials`. Modifica: `companies`, `employees` |
| 6 | `20261211220000_company_taxpayer_profile` | Aplicada | 2026-12-11T20:58:01.655Z | Modifica: `companies` |
| 7 | `20261211230000_sprint2_customers_suppliers_warehouse` | Aplicada | 2026-12-11T21:47:52.964Z | Crea: `customers`, `customer_contacts`, `customer_services`, `service_changes`, `suppliers`, `supplier_services`, `supplier_service_changes`, `node_rentals`, `product_categories`, `brands`, `units_of_measure`, `warehouses`, `products`, `inventory_movements` |
| 8 | `20261212170000_company_areas_and_work_schedules` | Aplicada | 2026-12-12T21:45:21.724Z | Crea: `company_areas`, `employee_work_schedules`, `employee_work_schedule_days`, `employee_work_schedule_shifts`. Modifica: `employees` |
| 9 | `20261212190000_suppliers_devices_and_grants` | Aplicada | 2026-12-12T22:03:24.574Z | Crea: `supplier_contacts`, `supplier_bank_accounts`, `user_permission_grants`, `enrolled_devices`. Modifica: `customers`, `suppliers`, `supplier_services` |
| 10 | `20261213023000_customer_registration_profile` | Aplicada | 2026-12-13T03:29:21.167Z | Modifica: `customers` |
| 11 | `20261213220000_user_profile_photo` | Aplicada | 2026-12-13T21:23:16.219Z | Modifica: `users` |
| 12 | `20261214120000_sprint2_close_and_ops_modules` | Aplicada; checksum diferente | 2026-12-14T16:55:42.073Z | Crea: `service_types`, `service_plans`, `commercial_agreements`, `service_contracts`, `contract_stage_entries`, `contract_modifications`, `contract_service_links`, `work_orders`, `work_tasks`, `task_assignments`, `task_status_history`, `task_evidences`, `conformity_acts`, `act_signatures`, `report_exports`. Modifica: `customers`, `customer_services` |
| 13 | `20261214150000_sprint3_billing_collections` | Aplicada; checksum diferente | 2026-12-14T19:42:07.537Z | Crea: `document_series`, `billing_concepts`, `billing_concept_prices`, `billing_documents`, `billing_document_lines`, `collection_obligations`, `collection_payments`, `cash_handovers` |
| 14 | `20261214180000_customer_service_ops_fields` | Aplicada | 2026-12-16T22:45:38.821Z | Modifica: `customer_services` |
| 15 | `20261214210000_company_service_records` | Aplicada | 2026-12-16T22:45:38.829Z | Crea: `company_service_records` |
| 16 | `20261215180000_commercial_contracts_flow_templates` | Aplicada | 2026-12-16T22:45:38.836Z | Crea: `flow_templates`, `flow_template_versions`, `flow_stages`, `flow_stage_blocks`, `commercial_contracts` |
| 17 | `20261215200000_contract_flow_instances` | Aplicada | 2026-12-16T22:45:38.841Z | Crea: `contract_flow_instances`, `contract_flow_stages`, `contract_flow_events` |
| 18 | `20261216120000_work_tasks_summary_and_registration` | Aplicada | 2026-12-16T22:45:38.849Z | Crea: `task_checklist_items`, `task_evidence_requirements`. Modifica: `work_tasks` |
| 19 | `20261216180000_technical_follow_up` | Aplicada | 2026-12-16T22:45:38.855Z | Crea: `task_comments`, `technician_location_reports`. Modifica: `work_tasks` |
| 20 | `20261216220000_suppliers_module_fields` | Aplicada | 2026-12-16T22:45:38.862Z | Modifica: `suppliers`, `supplier_services`, `supplier_contacts`, `supplier_bank_accounts` |
| 21 | `20261217120000_network_nodes` | Aplicada | 2026-12-17T14:13:49.994Z | Crea: `network_nodes` |
| 22 | `20261217180000_network_nodes_directory` | Aplicada | 2026-12-17T15:06:37.926Z | Crea: `network_node_media`, `network_node_status_history`. Modifica: `network_nodes` |
| 23 | `20261217190000_activity_center` | Aplicada | 2026-12-17T15:48:49.657Z | Crea: `activities`, `activity_recipients`, `activity_segments`, `activity_channels`, `activity_reminders`, `activity_notification_deliveries` |
| 24 | `20261217193000_reports_module` | Aplicada | 2026-12-17T16:17:33.384Z | Crea: `report_templates`, `report_executions`, `report_files` |
| 25 | `20261217200000_notifications_manage_permission` | Aplicada | 2026-12-17T16:03:23.383Z | Actualización de datos o restricciones |
| 26 | `20261217213000_user_notifications` | Aplicada | 2026-12-17T16:36:20.245Z | Crea: `user_notifications` |
| 27 | `20261218150000_mobile_app_access` | Aplicada | 2026-12-18T16:18:58.233Z | Crea: `mobile_app_accesses` |
| 28 | `20261218160000_billing_boletas` | Aplicada | 2026-12-18T16:18:58.378Z | Crea: `received_billing_documents`, `received_billing_document_lines`. Modifica: `billing_documents`, `billing_document_lines` |
| 29 | `20261219170000_customer_ops_and_form_drafts` | Aplicada | 2026-12-19T21:34:41.256Z | Crea: `user_form_drafts`. Modifica: `customer_services` |
| 30 | `20261219180000_company_service_record_provider_modes` | Aplicada | 2026-12-19T22:16:11.230Z | Modifica: `company_service_records` |
| 31 | `20261222110000_customer_service_equipment` | Aplicada | 2026-12-22T16:04:02.566Z | Crea: `customer_service_equipment`. Modifica: `customer_services` |
| 32 | `20261222150000_customer_reminders` | Aplicada | 2026-12-22T19:30:53.502Z | Crea: `whatsapp_sessions`, `customer_reminder_rules`, `customer_reminder_moments`, `customer_reminder_recipients`, `customer_reminder_dispatches` |
| 33 | `20261222153000_reminder_moment_history` | Aplicada | 2026-12-22T19:34:41.769Z | Modifica: `customer_reminder_dispatches` |
| 34 | `20261222160000_catalog_services` | Aplicada | 2026-12-22T20:32:15.320Z | Modifica: `service_types`, `service_plans` |
| 35 | `20261222170000_contract_files_and_processes` | Aplicada | 2026-12-22T21:10:50.649Z | Crea: `commercial_contract_files`, `contractual_processes`, `contractual_process_owners`. Modifica: `commercial_contracts`, `contract_flow_instances` |
| 36 | `20261222180000_personnel_payroll` | Aplicada | 2026-12-22T22:39:08.513Z | Crea: `employee_files`, `payroll_settlements`, `payroll_concepts`, `cash_box_requests`, `cash_box_request_items`. Modifica: `employees` |
| 37 | `20261222190000_employee_marker_color` | Aplicada | 2026-12-22T22:49:30.025Z | Modifica: `employees` |
| 38 | `20261223120000_warehouse_movements` | Aplicada | 2026-12-23T17:26:44.087Z | Crea: `warehouse_movements`, `warehouse_movement_items`, `warehouse_movement_responsibles`. Modifica: `inventory_movements` |
| 39 | `20261224100000_billing_internal_vouchers` | Aplicada | 2026-12-24T14:57:10.953Z | Crea: `billing_document_attachments`. Modifica: `billing_documents`, `billing_document_lines`, `received_billing_document_lines` |
| 40 | `20261224130000_collection_payment_registration` | Aplicada | 2026-12-24T17:12:44.145Z | Crea: `collection_receiving_accounts`, `collection_charge_types`, `collection_payment_charges`. Modifica: `collection_payments` |
| 41 | `20261225173000_remove_reports_module` | Aplicada | 2026-12-25T22:23:44.693Z | Elimina: `report_files`, `report_executions`, `report_templates`, `report_exports` |
| 42 | `20261226150000_personnel_area_catalog` | Aplicada | 2026-12-26T15:13:23.861Z | Actualización de datos o restricciones |
| 43 | `20261226151000_user_registration_permissions` | Aplicada | 2026-12-26T15:11:33.816Z | Crea: `user_permission_overrides`. Modifica: `users` |

Para aplicar migraciones pendientes, desde `backend`, ejecutar `node --env-file=.env node_modules/prisma/build/index.js migrate deploy`. Para consultar el estado, usar `node --env-file=.env node_modules/prisma/build/index.js migrate status`. La aplicación móvil no ejecuta migraciones.

### 4.2. Índice de tablas

| Modelo Prisma | Tabla PostgreSQL | Descripción |
|---|---|---|
| `Company` | `companies` | Empresa del grupo que opera en la plataforma. |
| `CompanySetting` | `company_settings` | Configuración operativa de una empresa. No almacena secretos. |
| `User` | `users` | Identidad de una persona. El correo se guarda normalizado en minúsculas. |
| `UserFormDraft` | `user_form_drafts` | Borrador de formulario asociado al usuario autenticado. |
| `UserCompanyMembership` | `user_company_memberships` | — |
| `Role` | `roles` | — |
| `UserRoleAssignment` | `user_role_assignments` | — |
| `Module` | `modules` | — |
| `Permission` | `permissions` | — |
| `RolePermission` | `role_permissions` | — |
| `UserDataScope` | `user_data_scopes` | — |
| `UserSession` | `user_sessions` | — |
| `UserVerificationCode` | `user_verification_codes` | — |
| `UserInvitation` | `user_invitations` | Invitación de un solo uso. Se guarda solo el hash del token. |
| `PlatformSetting` | `platform_settings` | Parámetro de plataforma. El tiempo de inactividad no es un secreto. |
| `AuditLog` | `audit_logs` | Registro de solo inserción. El trigger de la migración impide UPDATE y DELETE. |
| `OutboxEvent` | `outbox_events` | — |
| `Employee` | `employees` | Trabajador de una empresa. Puede existir sin cuenta de acceso. |
| `CompanyArea` | `company_areas` | Área de trabajo propia de una empresa. El nombre se normaliza para evitar duplicados. |
| `EmployeeWorkSchedule` | `employee_work_schedules` | Horario vigente de un trabajador. work_schedule de employees queda como texto legado. |
| `EmployeeWorkScheduleDay` | `employee_work_schedule_days` | — |
| `EmployeeWorkScheduleShift` | `employee_work_schedule_shifts` | — |
| `CompanyTaxCredential` | `company_tax_credentials` | Credenciales tributarias de una empresa. Los secretos se guardan cifrados. |
| `Customer` | `customers` | Cliente doméstico o corporativo de una empresa. |
| `CustomerContact` | `customer_contacts` | — |
| `CustomerService` | `customer_services` | Servicio asociado a un cliente. Los datos comerciales son registrales, no un flujo de contratación. |
| `CustomerServiceEquipment` | `customer_service_equipment` | Asignación de un equipo de inventario a un servicio contratado. |
| `ServiceChange` | `service_changes` | — |
| `Supplier` | `suppliers` | — |
| `CompanyServiceRecord` | `company_service_records` | Registro administrativo de servicios contratados (BD-SERVICIOS). Distinto del catálogo comercial y de SupplierService. |
| `SupplierService` | `supplier_services` | — |
| `SupplierServiceChange` | `supplier_service_changes` | — |
| `NodeRental` | `node_rentals` | — |
| `NetworkNode` | `network_nodes` | Nodo de infraestructura de red (directorio, monitoreo y ficha de predio). |
| `NetworkNodeMedia` | `network_node_media` | — |
| `NetworkNodeStatusHistory` | `network_node_status_history` | — |
| `SupplierContact` | `supplier_contacts` | — |
| `SupplierBankAccount` | `supplier_bank_accounts` | Cuenta bancaria cifrada. Las vistas ordinarias solo reciben los últimos dígitos. |
| `UserPermissionGrant` | `user_permission_grants` | — |
| `UserPermissionOverride` | `user_permission_overrides` | Excepciones sobre el rol base de una cuenta registrada con alcance por empresas. |
| `EnrolledDevice` | `enrolled_devices` | Dispositivo enrolado por la app. La MAC no se usa como identidad. |
| `MobileAppAccess` | `mobile_app_accesses` | Autorización administrativa para H-ISP App. Distinta del enrolamiento del dispositivo. |
| `ProductCategory` | `product_categories` | — |
| `Brand` | `brands` | — |
| `UnitOfMeasure` | `units_of_measure` | Catálogo global de unidades. No pertenece a una empresa. |
| `Warehouse` | `warehouses` | — |
| `Product` | `products` | — |
| `InventoryMovement` | `inventory_movements` | — |
| `WarehouseMovement` | `warehouse_movements` | Documento de movimiento de almacén: cabecera de entradas y salidas. |
| `WarehouseMovementItem` | `warehouse_movement_items` | — |
| `WarehouseMovementResponsible` | `warehouse_movement_responsibles` | — |
| `ServiceType` | `service_types` | Tipo de servicio administrable. Sin catálogo inventado; se carga por negocio. |
| `ServicePlan` | `service_plans` | Plan comercial reutilizable. No es el servicio contratado del cliente. |
| `CommercialAgreement` | `commercial_agreements` | Convenio/acuerdo comercial o de infraestructura. Vinculado a cliente sin duplicar ficha. |
| `ServiceContract` | `service_contracts` | Contrato estructurado. Fase 1 no almacena archivos adjuntos. |
| `ContractStageEntry` | `contract_stage_entries` | — |
| `ContractModification` | `contract_modifications` | — |
| `ContractServiceLink` | `contract_service_links` | — |
| `WorkOrder` | `work_orders` | — |
| `WorkTask` | `work_tasks` | — |
| `TaskComment` | `task_comments` | — |
| `TechnicianLocationReport` | `technician_location_reports` | — |
| `TaskChecklistItem` | `task_checklist_items` | — |
| `TaskEvidenceRequirement` | `task_evidence_requirements` | — |
| `TaskAssignment` | `task_assignments` | — |
| `TaskStatusHistory` | `task_status_history` | — |
| `TaskEvidence` | `task_evidences` | — |
| `ConformityAct` | `conformity_acts` | — |
| `ActSignature` | `act_signatures` | — |
| `DocumentSeries` | `document_series` | Serie y correlativo por empresa y tipo documental. Reserva en transacciónn. |
| `BillingConcept` | `billing_concepts` | Concepto facturable. Los precios históricos no alteran documentos emitidos. |
| `BillingConceptPrice` | `billing_concept_prices` | — |
| `BillingDocument` | `billing_documents` | Documento emitido o en borrador. Emisión electrónica productiva deshabilitada hasta validación. |
| `BillingDocumentLine` | `billing_document_lines` | — |
| `BillingDocumentAttachment` | `billing_document_attachments` | — |
| `ReceivedBillingDocument` | `received_billing_documents` | Comprobante recibido de proveedor. Independiente de la emisión de COTAS. |
| `ReceivedBillingDocumentLine` | `received_billing_document_lines` | — |
| `CollectionObligation` | `collection_obligations` | Obligaciónn de cobranza. No se marca pagada al emitir el documento. |
| `CollectionPayment` | `collection_payments` | — |
| `CollectionPaymentCharge` | `collection_payment_charges` | — |
| `CollectionReceivingAccount` | `collection_receiving_accounts` | — |
| `CollectionChargeType` | `collection_charge_types` | — |
| `CashHandover` | `cash_handovers` | Rendiciónn de efectivo / visto bueno operativo. |
| `FlowTemplate` | `flow_templates` | Plantilla reutilizable de flujo contractual (sin empresa obligatoria). |
| `FlowTemplateVersion` | `flow_template_versions` | — |
| `FlowStage` | `flow_stages` | — |
| `FlowStageBlock` | `flow_stage_blocks` | — |
| `CommercialContract` | `commercial_contracts` | Registro comercial de contratos, adendas y órdenes de servicio. |
| `CommercialContractFile` | `commercial_contract_files` | — |
| `ContractualProcess` | `contractual_processes` | Proceso precontractual. No es un contrato formal. |
| `ContractualProcessOwner` | `contractual_process_owners` | — |
| `ContractFlowInstance` | `contract_flow_instances` | Instancia operativa del flujo vinculada a un contrato o a un proceso precontractual. |
| `ContractFlowStage` | `contract_flow_stages` | — |
| `ContractFlowEvent` | `contract_flow_events` | — |
| `Activity` | `activities` | Programación del Centro de actividad (recordatorios y avisos). |
| `ActivityRecipient` | `activity_recipients` | — |
| `ActivitySegment` | `activity_segments` | — |
| `ActivityChannel` | `activity_channels` | — |
| `ActivityReminder` | `activity_reminders` | — |
| `UserNotification` | `user_notifications` | — |
| `ActivityNotificationDelivery` | `activity_notification_deliveries` | — |
| `WhatsAppSession` | `whatsapp_sessions` | Sesión de WhatsApp vinculada mediante Baileys. El frontend solo consulta estado e identificador. |
| `CustomerReminderRule` | `customer_reminder_rules` | Regla de recordatorio automático de clientes por WhatsApp. |
| `CustomerReminderMoment` | `customer_reminder_moments` | — |
| `CustomerReminderRecipient` | `customer_reminder_recipients` | — |
| `CustomerReminderDispatch` | `customer_reminder_dispatches` | — |
| `EmployeeFile` | `employee_files` | Archivo adjunto de la ficha de personal. Máximo cinco archivos vigentes por registro. |
| `PayrollSettlement` | `payroll_settlements` | Liquidación de pago de un trabajador en un periodo. |
| `PayrollConcept` | `payroll_concepts` | — |
| `CashBoxRequest` | `cash_box_requests` | — |
| `CashBoxRequestItem` | `cash_box_request_items` | — |

Tablas presentes en PostgreSQL sin modelo Prisma: `public._prisma_migrations`.

Modelos Prisma sin tabla en PostgreSQL: ninguno.

### 4.3. Relaciones principales

```mermaid
erDiagram
  companies ||--o{ user_company_memberships : asigna
  users ||--o{ user_company_memberships : pertenece
  users ||--o{ user_role_assignments : recibe
  roles ||--o{ user_role_assignments : define
  roles ||--o{ role_permissions : contiene
  permissions ||--o{ role_permissions : integra
  users ||--o{ user_sessions : inicia
  users ||--o| employees : vincula
```

### 4.4. Diccionario de tablas, columnas y restricciones

#### Company — `companies`

Empresa del grupo que opera en la plataforma.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `code` | `code: String` | `character varying(30)` | No | — |
| `legal_name` | `legalName: String` | `character varying(200)` | No | — |
| `trade_name` | `tradeName: String?` | `character varying(200)` | Sí | — |
| `tax_id` | `taxId: String?` | `character varying(20)` | Sí | — |
| `email` | `email: String?` | `character varying(254)` | Sí | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `address` | `address: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `ubigeo` | `ubigeo: String?` | `character varying(6)` | Sí | — |
| `location_department` | `locationDepartment: String?` | `character varying(80)` | Sí | — |
| `location_province` | `locationProvince: String?` | `character varying(80)` | Sí | — |
| `location_district` | `locationDistrict: String?` | `character varying(80)` | Sí | — |
| `taxpayer_status` | `taxpayerStatus: String?` | `character varying(80)` | Sí | — |
| `taxpayer_condition` | `taxpayerCondition: String?` | `character varying(80)` | Sí | — |
| `billing_environment` | `billingEnvironment: String` | `character varying(20)` | No | `'SANDBOX'::character varying` |
| `logo_path` | `logoPath: String?` | `text` | Sí | — |
| `logo_file_name` | `logoFileName: String?` | `character varying(255)` | Sí | — |
| `logo_mime_type` | `logoMimeType: String?` | `character varying(100)` | Sí | — |
| `logo_size_bytes` | `logoSizeBytes: BigInt?` | `bigint` | Sí | — |
| `logo_updated_at` | `logoUpdatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `taxpayer_type` | `taxpayerType: String?` | `character varying(120)` | Sí | — |
| `retention_agent` | `retentionAgent: String?` | `character varying(20)` | Sí | — |
| `perception_agent` | `perceptionAgent: String?` | `character varying(20)` | Sí | — |
| `fuel_perception_agent` | `fuelPerceptionAgent: String?` | `character varying(40)` | Sí | — |
| `good_taxpayer` | `goodTaxpayer: String?` | `character varying(20)` | Sí | — |

Restricciones:

- CHECK `companies_billing_environment_check`: `CHECK (((billing_environment)::text = ANY ((ARRAY['SANDBOX'::character varying, 'PRODUCTION'::character varying])::text[])))`
- CHECK `companies_logo_size_check`: `CHECK (((logo_size_bytes IS NULL) OR (logo_size_bytes > 0)))`
- Clave primaria `companies_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX companies_code_key ON public.companies USING btree (code)`
- `CREATE UNIQUE INDEX companies_tax_id_key ON public.companies USING btree (tax_id)`

Relaciones Prisma: `settings: CompanySetting[]`; `memberships: UserCompanyMembership[]`; `roleAssignments: UserRoleAssignment[]`; `dataScopes: UserDataScope[]`; `auditLogs: AuditLog[]`; `sessions: UserSession[]` `@relation("SessionCompany")`; `employees: Employee[]`; `taxCredential: CompanyTaxCredential?`; `customers: Customer[]`; `customerServices: CustomerService[]`; `suppliers: Supplier[]`; `supplierServices: SupplierService[]`; `nodeRentals: NodeRental[]`; `productCategories: ProductCategory[]`; `brands: Brand[]`; `warehouses: Warehouse[]`; `products: Product[]`; `inventoryMovements: InventoryMovement[]`; `warehouseMovements: WarehouseMovement[]`; `customerServiceEquipment: CustomerServiceEquipment[]`; `companyAreas: CompanyArea[]`; `serviceTypes: ServiceType[]`; `servicePlans: ServicePlan[]`; `commercialAgreements: CommercialAgreement[]`; `contracts: ServiceContract[]`; `workOrders: WorkOrder[]`; `workTasks: WorkTask[]`; `documentSeries: DocumentSeries[]`; `billingConcepts: BillingConcept[]`; `billingDocuments: BillingDocument[]`; `billingDocumentAttachments: BillingDocumentAttachment[]`; `receivedBillingDocuments: ReceivedBillingDocument[]`; `collectionObligations: CollectionObligation[]`; `collectionPayments: CollectionPayment[]`; `collectionReceivingAccounts: CollectionReceivingAccount[]`; `collectionChargeTypes: CollectionChargeType[]`; `collectionPaymentCharges: CollectionPaymentCharge[]`; `cashHandovers: CashHandover[]`; `companyServiceRecords: CompanyServiceRecord[]`; `commercialContracts: CommercialContract[]`; `contractualProcesses: ContractualProcess[]`; `networkNodes: NetworkNode[]`; `activities: Activity[]`; `userNotifications: UserNotification[]`; `mobileAppAccesses: MobileAppAccess[]`; `whatsappSessions: WhatsAppSession[]`; `customerReminderRules: CustomerReminderRule[]`; `customerReminderDispatches: CustomerReminderDispatch[]`; `payrollSettlements: PayrollSettlement[]`; `cashBoxRequests: CashBoxRequest[]`.

#### CompanySetting — `company_settings`

Configuración operativa de una empresa. No almacena secretos.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `setting_key` | `settingKey: String` | `character varying(100)` | No | — |
| `setting_value` | `settingValue: Json` | `jsonb` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |

Restricciones:

- Clave foránea `company_settings_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `company_settings_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `company_settings_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX company_settings_company_id_setting_key_key ON public.company_settings USING btree (company_id, setting_key)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation(fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### User — `users`

Identidad de una persona. El correo se guarda normalizado en minúsculas.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `first_name` | `firstName: String` | `character varying(100)` | No | — |
| `last_name` | `lastName: String` | `character varying(150)` | No | — |
| `email` | `email: String` | `character varying(254)` | No | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `password_hash` | `passwordHash: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |
| `last_login_at` | `lastLoginAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `account_status` | `accountStatus: String` | `character varying(32)` | No | `'ACTIVE'::character varying` |
| `activated_at` | `activatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `photo_path` | `photoPath: String?` | `text` | Sí | — |
| `photo_file_name` | `photoFileName: String?` | `character varying(255)` | Sí | — |
| `photo_mime_type` | `photoMimeType: String?` | `character varying(100)` | Sí | — |
| `photo_size_bytes` | `photoSizeBytes: BigInt?` | `bigint` | Sí | — |
| `photo_updated_at` | `photoUpdatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `scoped_access` | `scopedAccess: Boolean` | `boolean` | No | `false` |
| `credential_mode` | `credentialMode: String?` | `character varying(20)` | Sí | — |

Restricciones:

- CHECK `users_account_status_check`: `CHECK (((account_status)::text = ANY ((ARRAY['PENDING_ACTIVATION'::character varying, 'ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- CHECK `users_credential_mode_check`: `CHECK (((credential_mode IS NULL) OR ((credential_mode)::text = ANY ((ARRAY['invitation'::character varying, 'admin_password'::character varying])::text[]))))`
- Clave primaria `users_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)`

Relaciones Prisma: `memberships: UserCompanyMembership[]`; `roleAssignments: UserRoleAssignment[]`; `assignedRoleChanges: UserRoleAssignment[]` `@relation("RoleAssignedBy")`; `sessions: UserSession[]`; `verificationCodes: UserVerificationCode[]`; `invitations: UserInvitation[]`; `dataScopes: UserDataScope[]`; `updatedCompanySettings: CompanySetting[]`; `auditLogs: AuditLog[]`; `linkedEmployee: Employee?` `@relation("EmployeeAccount")`; `employeesCreated: Employee[]` `@relation("EmployeeCreatedBy")`; `employeesUpdated: Employee[]` `@relation("EmployeeUpdatedBy")`; `taxCredentialsUpdated: CompanyTaxCredential[]` `@relation("TaxCredentialUpdatedBy")`; `movementsRegistered: InventoryMovement[]` `@relation("MovementRegisteredBy")`; `warehouseMovementsRegistered: WarehouseMovement[]` `@relation("WarehouseMovementRegisteredBy")`; `warehouseMovementsConfirmed: WarehouseMovement[]` `@relation("WarehouseMovementConfirmedBy")`; `warehouseMovementsVoided: WarehouseMovement[]` `@relation("WarehouseMovementVoidedBy")`; `permissionGrants: UserPermissionGrant[]`; `permissionOverrides: UserPermissionOverride[]`; `enrolledDevices: EnrolledDevice[]` `@relation("DeviceOwner")`; `devicesRevoked: EnrolledDevice[]` `@relation("DeviceRevokedBy")`; `mobileAppAccess: MobileAppAccess?` `@relation("MobileAppAccessUser")`; `mobileAppAccessCreated: MobileAppAccess[]` `@relation("MobileAppAccessCreatedBy")`; `mobileAppAccessUpdated: MobileAppAccess[]` `@relation("MobileAppAccessUpdatedBy")`; `companyServiceRecordsCreated: CompanyServiceRecord[]` `@relation("CompanyServiceRecordCreatedBy")`; `companyServiceRecordsUpdated: CompanyServiceRecord[]` `@relation("CompanyServiceRecordUpdatedBy")`; `commercialContractsCreated: CommercialContract[]` `@relation("CommercialContractCreatedBy")`; `commercialContractsUpdated: CommercialContract[]` `@relation("CommercialContractUpdatedBy")`; `commercialContractsFlowLinked: CommercialContract[]` `@relation("CommercialContractFlowLinkedBy")`; `commercialContractFilesUploaded: CommercialContractFile[]` `@relation("CommercialContractFileUploadedBy")`; `contractualProcessesCreated: ContractualProcess[]` `@relation("ContractualProcessCreatedBy")`; `contractualProcessesUpdated: ContractualProcess[]` `@relation("ContractualProcessUpdatedBy")`; `flowTemplatesCreated: FlowTemplate[]` `@relation("FlowTemplateCreatedBy")`; `flowTemplateVersionsPublished: FlowTemplateVersion[]` `@relation("FlowTemplateVersionPublishedBy")`; `contractFlowInstancesCreated: ContractFlowInstance[]` `@relation("ContractFlowInstanceCreatedBy")`; `contractFlowStagesCompleted: ContractFlowStage[]` `@relation("ContractFlowStageCompletedBy")`; `contractFlowEventsActed: ContractFlowEvent[]` `@relation("ContractFlowEventActor")`; `networkNodesCreated: NetworkNode[]` `@relation("NetworkNodeCreatedBy")`; `networkNodesUpdated: NetworkNode[]` `@relation("NetworkNodeUpdatedBy")`; `networkNodeMediaUploaded: NetworkNodeMedia[]` `@relation("NetworkNodeMediaUploadedBy")`; `networkNodeStatusChanges: NetworkNodeStatusHistory[]` `@relation("NetworkNodeStatusChangedBy")`; `activitiesCreated: Activity[]` `@relation("ActivityCreatedBy")`; `activitiesUpdated: Activity[]` `@relation("ActivityUpdatedBy")`; `notifications: UserNotification[]`; `formDrafts: UserFormDraft[]`; `reminderRulesCreated: CustomerReminderRule[]` `@relation("ReminderRuleCreatedBy")`; `reminderRulesUpdated: CustomerReminderRule[]` `@relation("ReminderRuleUpdatedBy")`; `employeeFilesUploaded: EmployeeFile[]` `@relation("EmployeeFileUploadedBy")`; `payrollSettlementsCreated: PayrollSettlement[]` `@relation("PayrollSettlementCreatedBy")`; `payrollSettlementsUpdated: PayrollSettlement[]` `@relation("PayrollSettlementUpdatedBy")`; `payrollSettlementsPaid: PayrollSettlement[]` `@relation("PayrollSettlementPaidBy")`; `cashBoxRequestsCreated: CashBoxRequest[]` `@relation("CashBoxRequestCreatedBy")`; `billingAttachmentsUploaded: BillingDocumentAttachment[]` `@relation("BillingAttachmentUploadedBy")`; `billingStatusChanges: BillingDocument[]` `@relation("BillingDocumentStatusChangedBy")`; `collectionPaymentsRegistered: CollectionPayment[]` `@relation("CollectionPaymentRegisteredBy")`.

#### UserFormDraft — `user_form_drafts`

Borrador de formulario asociado al usuario autenticado.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `form_key` | `formKey: String` | `character varying(40)` | No | — |
| `step` | `step: Int` | `integer` | No | `0` |
| `payload` | `payload: Json` | `jsonb` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'OPEN'::character varying` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_form_drafts_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `user_form_drafts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX user_form_drafts_user_id_form_key_key ON public.user_form_drafts USING btree (user_id, form_key)`
- `CREATE INDEX user_form_drafts_user_id_status_idx ON public.user_form_drafts USING btree (user_id, status)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### UserCompanyMembership — `user_company_memberships`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `is_default` | `isDefault: Boolean` | `boolean` | No | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_company_memberships_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_company_memberships_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_company_memberships_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX user_company_memberships_company_id_idx ON public.user_company_memberships USING btree (company_id)`
- `CREATE UNIQUE INDEX user_company_memberships_user_id_company_id_key ON public.user_company_memberships USING btree (user_id, company_id)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### Role — `roles`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `code` | `code: String` | `character varying(50)` | No | — |
| `name` | `name: String` | `character varying(100)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_system_role` | `isSystemRole: Boolean` | `boolean` | No | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |

Restricciones:

- Clave primaria `roles_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX roles_code_key ON public.roles USING btree (code)`

Relaciones Prisma: `assignments: UserRoleAssignment[]`; `permissions: RolePermission[]`.

#### UserRoleAssignment — `user_role_assignments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `role_id` | `roleId: String` | `uuid` | No | — |
| `company_id` | `companyId: String?` | `uuid` | Sí | — |
| `assigned_by_user_id` | `assignedByUserId: String?` | `uuid` | Sí | — |
| `assigned_at` | `assignedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |

Restricciones:

- Clave foránea `user_role_assignments_assigned_by_user_id_fkey`: `FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_role_assignments_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_role_assignments_role_id_fkey`: `FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_role_assignments_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_role_assignments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX user_role_assignments_user_id_company_id_idx ON public.user_role_assignments USING btree (user_id, company_id)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `role: Role` `@relation(fields: [roleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `company: Company?` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `assignedBy: User?` `@relation("RoleAssignedBy", fields: [assignedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### Module — `modules`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `parent_module_id` | `parentModuleId: String?` | `uuid` | Sí | — |
| `code` | `code: String` | `character varying(80)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | — |

Restricciones:

- Clave foránea `modules_parent_module_id_fkey`: `FOREIGN KEY (parent_module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `modules_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX modules_code_key ON public.modules USING btree (code)`

Relaciones Prisma: `parent: Module?` `@relation("ModuleHierarchy", fields: [parentModuleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `children: Module[]` `@relation("ModuleHierarchy")`; `permissions: Permission[]`; `dataScopes: UserDataScope[]`.

#### Permission — `permissions`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `module_id` | `moduleId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(120)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `action` | `action: String` | `character varying(40)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |

Restricciones:

- Clave foránea `permissions_module_id_fkey`: `FOREIGN KEY (module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `permissions_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX permissions_code_key ON public.permissions USING btree (code)`
- `CREATE INDEX permissions_module_id_idx ON public.permissions USING btree (module_id)`

Relaciones Prisma: `module: Module` `@relation(fields: [moduleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `roles: RolePermission[]`; `userOverrides: UserPermissionOverride[]`.

#### RolePermission — `role_permissions`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `role_id` | `roleId: String` | `uuid` | No | — |
| `permission_id` | `permissionId: String` | `uuid` | No | — |
| `is_granted` | `isGranted: Boolean` | `boolean` | No | — |

Restricciones:

- Clave foránea `role_permissions_permission_id_fkey`: `FOREIGN KEY (permission_id) REFERENCES permissions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `role_permissions_role_id_fkey`: `FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `role_permissions_pkey`: `PRIMARY KEY (role_id, permission_id)`

Relaciones Prisma: `role: Role` `@relation(fields: [roleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `permission: Permission` `@relation(fields: [permissionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### UserDataScope — `user_data_scopes`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `company_id` | `companyId: String?` | `uuid` | Sí | — |
| `module_id` | `moduleId: String` | `uuid` | No | — |
| `scope_type` | `scopeType: String` | `character varying(40)` | No | — |
| `scope_config` | `scopeConfig: Json?` | `jsonb` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_data_scopes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_data_scopes_module_id_fkey`: `FOREIGN KEY (module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_data_scopes_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_data_scopes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX user_data_scopes_user_id_company_id_idx ON public.user_data_scopes USING btree (user_id, company_id)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `company: Company?` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `module: Module` `@relation(fields: [moduleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### UserSession — `user_sessions`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `session_token_hash` | `sessionTokenHash: String` | `text` | No | — |
| `ip_address` | `ipAddress: String?` | `inet` | Sí | — |
| `user_agent` | `userAgent: String?` | `text` | Sí | — |
| `last_activity_at` | `lastActivityAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `expires_at` | `expiresAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `revoked_at` | `revokedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `active_company_id` | `activeCompanyId: String?` | `uuid` | Sí | — |
| `csrf_token_hash` | `csrfTokenHash: String` | `text` | No | — |

Restricciones:

- Clave foránea `user_sessions_active_company_id_fkey`: `FOREIGN KEY (active_company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_sessions_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_sessions_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX user_sessions_session_token_hash_key ON public.user_sessions USING btree (session_token_hash)`
- `CREATE INDEX user_sessions_user_id_expires_at_idx ON public.user_sessions USING btree (user_id, expires_at)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `activeCompany: Company?` `@relation("SessionCompany", fields: [activeCompanyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### UserVerificationCode — `user_verification_codes`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `code_hash` | `codeHash: String` | `text` | No | — |
| `purpose` | `purpose: String` | `character varying(40)` | No | — |
| `expires_at` | `expiresAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `used_at` | `usedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `attempt_count` | `attemptCount: Int` | `integer` | No | `0` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `challenge_id` | `challengeId: String` | `uuid` | No | — |
| `invalidated_at` | `invalidatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `user_verification_codes_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_verification_codes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX user_verification_codes_challenge_id_idx ON public.user_verification_codes USING btree (challenge_id)`
- `CREATE INDEX user_verification_codes_user_id_purpose_idx ON public.user_verification_codes USING btree (user_id, purpose)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### UserInvitation — `user_invitations`

Invitación de un solo uso. Se guarda solo el hash del token.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `token_hash` | `tokenHash: String` | `text` | No | — |
| `expires_at` | `expiresAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `used_at` | `usedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `invalidated_at` | `invalidatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_invitations_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_invitations_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX user_invitations_token_hash_key ON public.user_invitations USING btree (token_hash)`
- `CREATE INDEX user_invitations_user_id_created_at_idx ON public.user_invitations USING btree (user_id, created_at)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### PlatformSetting — `platform_settings`

Parámetro de plataforma. El tiempo de inactividad no es un secreto.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `setting_key` | `settingKey: String` | `character varying(100)` | No | — |
| `setting_value` | `settingValue: Json` | `jsonb` | No | — |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |

Restricciones:

- Clave primaria `platform_settings_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX platform_settings_setting_key_key ON public.platform_settings USING btree (setting_key)`

#### AuditLog — `audit_logs`

Registro de solo inserción. El trigger de la migración impide UPDATE y DELETE.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String?` | `uuid` | Sí | — |
| `user_id` | `userId: String?` | `uuid` | Sí | — |
| `action` | `action: String` | `character varying(60)` | No | — |
| `entity_type` | `entityType: String` | `character varying(100)` | No | — |
| `entity_id` | `entityId: String?` | `uuid` | Sí | — |
| `old_values` | `oldValues: Json?` | `jsonb` | Sí | — |
| `new_values` | `newValues: Json?` | `jsonb` | Sí | — |
| `ip_address` | `ipAddress: String?` | `inet` | Sí | — |
| `user_agent` | `userAgent: String?` | `text` | Sí | — |
| `correlation_id` | `correlationId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `audit_logs_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `audit_logs_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `audit_logs_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX audit_logs_company_id_created_at_idx ON public.audit_logs USING btree (company_id, created_at)`
- `CREATE INDEX audit_logs_created_at_idx ON public.audit_logs USING btree (created_at)`
- `CREATE INDEX audit_logs_user_id_created_at_idx ON public.audit_logs USING btree (user_id, created_at)`

Relaciones Prisma: `company: Company?` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `user: User?` `@relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### OutboxEvent — `outbox_events`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `aggregate_type` | `aggregateType: String` | `character varying(100)` | No | — |
| `aggregate_id` | `aggregateId: String` | `uuid` | No | — |
| `event_type` | `eventType: String` | `character varying(120)` | No | — |
| `event_version` | `eventVersion: Int` | `integer` | No | — |
| `payload` | `payload: Json` | `jsonb` | No | — |
| `occurred_at` | `occurredAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `published_at` | `publishedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `attempt_count` | `attemptCount: Int` | `integer` | No | `0` |
| `last_error` | `lastError: String?` | `text` | Sí | — |

Restricciones:

- Clave primaria `outbox_events_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX outbox_events_published_at_occurred_at_idx ON public.outbox_events USING btree (published_at, occurred_at)`

#### Employee — `employees`

Trabajador de una empresa. Puede existir sin cuenta de acceso.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `user_id` | `userId: String?` | `uuid` | Sí | — |
| `document_type` | `documentType: String` | `character varying(20)` | No | — |
| `document_number` | `documentNumber: String` | `character varying(30)` | No | — |
| `first_name` | `firstName: String` | `character varying(100)` | No | — |
| `paternal_surname` | `paternalSurname: String` | `character varying(80)` | No | `''::character varying` |
| `maternal_surname` | `maternalSurname: String` | `character varying(80)` | No | `''::character varying` |
| `last_name` | `lastName: String` | `character varying(150)` | No | — |
| `birth_date` | `birthDate: DateTime?` | `date` | Sí | — |
| `sex` | `sex: String?` | `character varying(20)` | Sí | — |
| `personal_email` | `personalEmail: String?` | `character varying(254)` | Sí | — |
| `corporate_email` | `corporateEmail: String?` | `character varying(254)` | Sí | — |
| `personal_phone` | `personalPhone: String?` | `character varying(30)` | Sí | — |
| `corporate_phone` | `corporatePhone: String?` | `character varying(30)` | Sí | — |
| `address` | `address: String?` | `text` | Sí | — |
| `location_department` | `locationDepartment: String?` | `character varying(80)` | Sí | — |
| `location_province` | `locationProvince: String?` | `character varying(80)` | Sí | — |
| `location_district` | `locationDistrict: String?` | `character varying(80)` | Sí | — |
| `tax_id` | `taxId: String?` | `character varying(11)` | Sí | — |
| `job_title` | `jobTitle: String` | `character varying(120)` | No | — |
| `department` | `department: String?` | `character varying(120)` | Sí | — |
| `employment_start_date` | `employmentStartDate: DateTime?` | `date` | Sí | — |
| `employment_type` | `employmentType: String?` | `character varying(40)` | Sí | — |
| `work_modality` | `workModality: String?` | `character varying(40)` | Sí | — |
| `work_schedule` | `workSchedule: String?` | `text` | Sí | — |
| `employment_status` | `employmentStatus: String` | `character varying(30)` | No | `'ACTIVE'::character varying` |
| `photo_path` | `photoPath: String?` | `text` | Sí | — |
| `photo_file_name` | `photoFileName: String?` | `character varying(255)` | Sí | — |
| `photo_mime_type` | `photoMimeType: String?` | `character varying(100)` | Sí | — |
| `photo_size_bytes` | `photoSizeBytes: BigInt?` | `bigint` | Sí | — |
| `photo_updated_at` | `photoUpdatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `work_start_time` | `workStartTime: DateTime?` | `time(0) without time zone` | Sí | — |
| `work_end_time` | `workEndTime: DateTime?` | `time(0) without time zone` | Sí | — |
| `night_shift` | `nightShift: Boolean` | `boolean` | No | `false` |
| `salary_amount` | `salaryAmount: Decimal?` | `numeric(12,2)` | Sí | — |
| `salary_currency` | `salaryCurrency: String?` | `character varying(3)` | Sí | — |
| `area_id` | `areaId: String?` | `uuid` | Sí | — |
| `address_secondary` | `addressSecondary: String?` | `text` | Sí | — |
| `marker_color` | `markerColor: String` | `character varying(7)` | No | `'#2877c7'::character varying` |

Restricciones:

- CHECK `employees_document_type_check`: `CHECK (((document_type)::text = ANY ((ARRAY['DNI'::character varying, 'CE'::character varying])::text[])))`
- CHECK `employees_photo_size_check`: `CHECK (((photo_size_bytes IS NULL) OR (photo_size_bytes > 0)))`
- CHECK `employees_salary_currency_check`: `CHECK (((salary_currency IS NULL) OR ((salary_currency)::text = ANY ((ARRAY['PEN'::character varying, 'USD'::character varying])::text[]))))`
- CHECK `employees_salary_pair_check`: `CHECK ((((salary_amount IS NULL) AND (salary_currency IS NULL)) OR ((salary_amount IS NOT NULL) AND (salary_currency IS NOT NULL) AND (salary_amount > (0)::numeric))))`
- CHECK `employees_schedule_pair_check`: `CHECK ((((work_start_time IS NULL) AND (work_end_time IS NULL)) OR ((work_start_time IS NOT NULL) AND (work_end_time IS NOT NULL))))`
- CHECK `employees_status_check`: `CHECK (((employment_status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'TERMINATED'::character varying])::text[])))`
- Clave foránea `employees_area_fkey`: `FOREIGN KEY (area_id) REFERENCES company_areas(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `employees_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `employees_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `employees_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `employees_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `employees_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX employees_company_id_document_type_document_number_key ON public.employees USING btree (company_id, document_type, document_number)`
- `CREATE INDEX employees_company_id_employment_status_idx ON public.employees USING btree (company_id, employment_status)`
- `CREATE INDEX employees_company_id_last_name_first_name_idx ON public.employees USING btree (company_id, last_name, first_name)`
- `CREATE UNIQUE INDEX employees_user_id_key ON public.employees USING btree (user_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `area: CompanyArea?` `@relation(fields: [areaId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `user: User?` `@relation("EmployeeAccount", fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User?` `@relation("EmployeeCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("EmployeeUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `inventoryMovements: InventoryMovement[]` `@relation("MovementTechnician")`; `warehouseMovementResponsibles: WarehouseMovementResponsible[]`; `workSchedules: EmployeeWorkSchedule[]`; `supervisedOrders: WorkOrder[]` `@relation("WorkOrderSupervisor")`; `taskAssignments: TaskAssignment[]` `@relation("TaskAssignee")`; `locationReports: TechnicianLocationReport[]`; `mobileAppAccess: MobileAppAccess?`; `installedServices: CustomerService[]` `@relation("ServiceTechnician")`; `contractualProcessOwners: ContractualProcessOwner[]`; `files: EmployeeFile[]`; `payrollSettlements: PayrollSettlement[]`.

#### CompanyArea — `company_areas`

Área de trabajo propia de una empresa. El nombre se normaliza para evitar duplicados.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `name_key` | `nameKey: String` | `character varying(120)` | No | — |
| `code` | `code: String?` | `character varying(40)` | Sí | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `company_areas_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `company_areas_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX company_areas_company_name_key ON public.company_areas USING btree (company_id, name_key)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `employees: Employee[]`; `activities: Activity[]`.

#### EmployeeWorkSchedule — `employee_work_schedules`

Horario vigente de un trabajador. work_schedule de employees queda como texto legado.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'ACTIVE'::character varying` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `employee_work_schedules_employee_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `employee_work_schedules_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX employee_work_schedules_employee_idx ON public.employee_work_schedules USING btree (employee_id, status)`

Relaciones Prisma: `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `days: EmployeeWorkScheduleDay[]`.

#### EmployeeWorkScheduleDay — `employee_work_schedule_days`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `schedule_id` | `scheduleId: String` | `uuid` | No | — |
| `weekday` | `weekday: Int` | `integer` | No | — |
| `is_working_day` | `isWorkingDay: Boolean` | `boolean` | No | — |
| `lunch_start` | `lunchStart: String?` | `character varying(5)` | Sí | — |
| `lunch_end` | `lunchEnd: String?` | `character varying(5)` | Sí | — |

Restricciones:

- CHECK `employee_work_schedule_days_weekday_check`: `CHECK (((weekday >= 1) AND (weekday <= 7)))`
- Clave foránea `employee_work_schedule_days_schedule_fkey`: `FOREIGN KEY (schedule_id) REFERENCES employee_work_schedules(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `employee_work_schedule_days_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX employee_work_schedule_days_key ON public.employee_work_schedule_days USING btree (schedule_id, weekday)`

Relaciones Prisma: `schedule: EmployeeWorkSchedule` `@relation(fields: [scheduleId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `shifts: EmployeeWorkScheduleShift[]`.

#### EmployeeWorkScheduleShift — `employee_work_schedule_shifts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `day_id` | `dayId: String` | `uuid` | No | — |
| `shift_number` | `shiftNumber: Int` | `integer` | No | — |
| `start_time` | `startTime: String` | `character varying(5)` | No | — |
| `end_time` | `endTime: String` | `character varying(5)` | No | — |

Restricciones:

- CHECK `employee_work_schedule_shifts_number_check`: `CHECK ((shift_number = ANY (ARRAY[1, 2])))`
- Clave foránea `employee_work_schedule_shifts_day_fkey`: `FOREIGN KEY (day_id) REFERENCES employee_work_schedule_days(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `employee_work_schedule_shifts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX employee_work_schedule_shifts_key ON public.employee_work_schedule_shifts USING btree (day_id, shift_number)`

Relaciones Prisma: `day: EmployeeWorkScheduleDay` `@relation(fields: [dayId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### CompanyTaxCredential — `company_tax_credentials`

Credenciales tributarias de una empresa. Los secretos se guardan cifrados.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `company_id` | `companyId: String` | `uuid` | No | — |
| `sol_user_cipher` | `solUserCipher: String?` | `text` | Sí | — |
| `sol_secret_cipher` | `solSecretCipher: String?` | `text` | Sí | — |
| `sol_user_hint` | `solUserHint: String?` | `character varying(8)` | Sí | — |
| `certificate_path` | `certificatePath: String?` | `text` | Sí | — |
| `certificate_file_name` | `certificateFileName: String?` | `character varying(255)` | Sí | — |
| `certificate_password_cipher` | `certificatePasswordCipher: String?` | `text` | Sí | — |
| `certificate_status` | `certificateStatus: String` | `character varying(20)` | No | `'NONE'::character varying` |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- CHECK `company_tax_credentials_status_check`: `CHECK (((certificate_status)::text = ANY ((ARRAY['NONE'::character varying, 'CONFIGURED'::character varying, 'ERROR'::character varying])::text[])))`
- Clave foránea `company_tax_credentials_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `company_tax_credentials_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `company_tax_credentials_pkey`: `PRIMARY KEY (company_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `updatedBy: User?` `@relation("TaxCredentialUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### Customer — `customers`

Cliente doméstico o corporativo de una empresa.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_type` | `customerType: String` | `character varying(20)` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `display_name` | `displayName: String` | `character varying(200)` | No | — |
| `document_type` | `documentType: String` | `character varying(10)` | No | — |
| `document_number` | `documentNumber: String` | `character varying(20)` | No | — |
| `email` | `email: String` | `character varying(254)` | No | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `billing_address` | `billingAddress: String?` | `text` | Sí | — |
| `installation_address` | `installationAddress: String?` | `text` | Sí | — |
| `zone` | `zone: String?` | `character varying(80)` | Sí | — |
| `district` | `district: String?` | `character varying(80)` | Sí | — |
| `province` | `province: String?` | `character varying(80)` | Sí | — |
| `department` | `department: String?` | `character varying(80)` | Sí | — |
| `latitude` | `latitude: Decimal?` | `numeric(9,6)` | Sí | — |
| `longitude` | `longitude: Decimal?` | `numeric(9,6)` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `housing_image_path` | `housingImagePath: String?` | `text` | Sí | — |
| `housing_image_file_name` | `housingImageFileName: String?` | `character varying(255)` | Sí | — |
| `housing_image_mime_type` | `housingImageMimeType: String?` | `character varying(100)` | Sí | — |
| `housing_image_size_bytes` | `housingImageSizeBytes: BigInt?` | `bigint` | Sí | — |
| `housing_image_updated_at` | `housingImageUpdatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `given_names` | `givenNames: String?` | `character varying(120)` | Sí | — |
| `paternal_surname` | `paternalSurname: String?` | `character varying(80)` | Sí | — |
| `maternal_surname` | `maternalSurname: String?` | `character varying(80)` | Sí | — |
| `birth_date` | `birthDate: DateTime?` | `date` | Sí | — |
| `sex` | `sex: String?` | `character varying(20)` | Sí | — |
| `trade_name` | `tradeName: String?` | `character varying(200)` | Sí | — |
| `sunat_condition` | `sunatCondition: String?` | `character varying(80)` | Sí | — |
| `sunat_status` | `sunatStatus: String?` | `character varying(80)` | Sí | — |
| `legal_representative_name` | `legalRepresentativeName: String?` | `character varying(200)` | Sí | — |
| `legal_representative_document` | `legalRepresentativeDocument: String?` | `character varying(20)` | Sí | — |
| `alternate_phone` | `alternatePhone: String?` | `character varying(30)` | Sí | — |
| `billing_reference` | `billingReference: String?` | `text` | Sí | — |
| `installation_reference` | `installationReference: String?` | `text` | Sí | — |
| `customer_kind` | `customerKind: String` | `character varying(20)` | No | `'STANDARD'::character varying` |

Restricciones:

- CHECK `customers_document_check`: `CHECK (((document_type)::text = ANY ((ARRAY['DNI'::character varying, 'RUC'::character varying, 'CE'::character varying])::text[])))`
- CHECK `customers_type_check`: `CHECK (((customer_type)::text = ANY ((ARRAY['DOMESTIC'::character varying, 'CORPORATE'::character varying])::text[])))`
- Clave foránea `customers_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `customers_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX customers_company_code_key ON public.customers USING btree (company_id, code)`
- `CREATE UNIQUE INDEX customers_company_document_key ON public.customers USING btree (company_id, document_type, document_number)`
- `CREATE INDEX customers_company_id_customer_kind_idx ON public.customers USING btree (company_id, customer_kind)`
- `CREATE INDEX customers_company_type_idx ON public.customers USING btree (company_id, customer_type, is_active)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `contacts: CustomerContact[]`; `services: CustomerService[]`; `commercialAgreements: CommercialAgreement[]`; `contracts: ServiceContract[]`; `workOrders: WorkOrder[]`; `workTasks: WorkTask[]`; `billingDocuments: BillingDocument[]`; `collectionObligations: CollectionObligation[]`; `collectionPayments: CollectionPayment[]`; `networkNodes: NetworkNode[]`; `reminderRecipients: CustomerReminderRecipient[]`; `reminderDispatches: CustomerReminderDispatch[]`.

#### CustomerContact — `customer_contacts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(150)` | No | — |
| `role` | `role: String?` | `character varying(80)` | Sí | — |
| `email` | `email: String?` | `character varying(254)` | Sí | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `is_primary` | `isPrimary: Boolean` | `boolean` | No | `false` |

Restricciones:

- Clave foránea `customer_contacts_customer_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `customer_contacts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX customer_contacts_customer_idx ON public.customer_contacts USING btree (customer_id)`

Relaciones Prisma: `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### CustomerService — `customer_services`

Servicio asociado a un cliente. Los datos comerciales son registrales, no un flujo de contratación.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `service_type` | `serviceType: String?` | `character varying(80)` | Sí | — |
| `technology` | `technology: String?` | `character varying(80)` | Sí | — |
| `capacity` | `capacity: String?` | `character varying(40)` | Sí | — |
| `capacity_unit` | `capacityUnit: String?` | `character varying(20)` | Sí | — |
| `plan_name` | `planName: String?` | `character varying(80)` | Sí | — |
| `node_name` | `nodeName: String?` | `character varying(120)` | Sí | — |
| `distribution_box` | `distributionBox: String?` | `character varying(80)` | Sí | — |
| `agreement` | `agreement: String?` | `character varying(120)` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `installation_price` | `installationPrice: Decimal?` | `numeric(12,2)` | Sí | — |
| `rent_price` | `rentPrice: Decimal?` | `numeric(12,2)` | Sí | — |
| `contract_document_type` | `contractDocumentType: String?` | `character varying(40)` | Sí | — |
| `contract_number` | `contractNumber: String?` | `character varying(60)` | Sí | — |
| `contract_date` | `contractDate: DateTime?` | `date` | Sí | — |
| `service_order_reference` | `serviceOrderReference: String?` | `character varying(60)` | Sí | — |
| `service_order_date` | `serviceOrderDate: DateTime?` | `date` | Sí | — |
| `valid_from` | `validFrom: DateTime?` | `date` | Sí | — |
| `valid_until` | `validUntil: DateTime?` | `date` | Sí | — |
| `activated_on` | `activatedOn: DateTime?` | `date` | Sí | — |
| `deactivated_on` | `deactivatedOn: DateTime?` | `date` | Sí | — |
| `recorded_status` | `recordedStatus: String?` | `character varying(40)` | Sí | — |
| `installation_business_days` | `installationBusinessDays: Int?` | `integer` | Sí | — |
| `equipment_delivery_mode` | `equipmentDeliveryMode: String?` | `character varying(40)` | Sí | — |
| `equipment_description` | `equipmentDescription: String?` | `text` | Sí | — |
| `equipment_ip` | `equipmentIp: String?` | `character varying(45)` | Sí | — |
| `equipment_secret_cipher` | `equipmentSecretCipher: String?` | `text` | Sí | — |
| `remittance_reference` | `remittanceReference: String?` | `character varying(60)` | Sí | — |
| `record_reference` | `recordReference: String?` | `character varying(60)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `plan_id` | `planId: String?` | `uuid` | Sí | — |
| `technician_name` | `technicianName: String?` | `character varying(150)` | Sí | — |
| `iptv_note` | `iptvNote: String?` | `character varying(500)` | Sí | — |
| `equipment_pickup_status` | `equipmentPickupStatus: String?` | `character varying(40)` | Sí | — |
| `validity_amount` | `validityAmount: Int?` | `integer` | Sí | — |
| `validity_unit` | `validityUnit: String?` | `character varying(10)` | Sí | — |
| `technician_employee_id` | `technicianEmployeeId: String?` | `uuid` | Sí | — |
| `node_id` | `nodeId: String?` | `uuid` | Sí | — |
| `iptv_enabled` | `iptvEnabled: Boolean` | `boolean` | No | `false` |
| `valid_until_manual` | `validUntilManual: Boolean` | `boolean` | No | `false` |
| `open_ended_validity` | `openEndedValidity: Boolean` | `boolean` | No | `false` |
| `requires_equipment` | `requiresEquipment: Boolean` | `boolean` | No | `true` |

Restricciones:

- CHECK `customer_services_currency_check`: `CHECK (((currency IS NULL) OR ((currency)::text = ANY ((ARRAY['PEN'::character varying, 'USD'::character varying])::text[]))))`
- CHECK `customer_services_prices_check`: `CHECK ((((installation_price IS NULL) OR (installation_price >= (0)::numeric)) AND ((rent_price IS NULL) OR (rent_price >= (0)::numeric)) AND ((installation_business_days IS NULL) OR (installation_business_days >= 0))))`
- Clave foránea `customer_services_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_services_customer_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_services_node_id_fkey`: `FOREIGN KEY (node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_services_plan_id_fkey`: `FOREIGN KEY (plan_id) REFERENCES service_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_services_technician_employee_id_fkey`: `FOREIGN KEY (technician_employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `customer_services_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX customer_services_company_customer_idx ON public.customer_services USING btree (company_id, customer_id)`
- `CREATE INDEX customer_services_node_id_idx ON public.customer_services USING btree (node_id)`
- `CREATE INDEX customer_services_plan_id_idx ON public.customer_services USING btree (plan_id)`
- `CREATE INDEX customer_services_technician_employee_id_idx ON public.customer_services USING btree (technician_employee_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `plan: ServicePlan?` `@relation(fields: [planId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `technician: Employee?` `@relation("ServiceTechnician", fields: [technicianEmployeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `networkNode: NetworkNode?` `@relation(fields: [nodeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `changes: ServiceChange[]`; `contractLinks: ContractServiceLink[]`; `workOrders: WorkOrder[]`; `billingDocuments: BillingDocument[]`; `collectionObligations: CollectionObligation[]`; `equipmentAssignments: CustomerServiceEquipment[]`.

#### CustomerServiceEquipment — `customer_service_equipment`

Asignación de un equipo de inventario a un servicio contratado.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `service_id` | `serviceId: String` | `uuid` | No | — |
| `product_id` | `productId: String` | `uuid` | No | — |
| `warehouse_id` | `warehouseId: String?` | `uuid` | Sí | — |
| `serial_number` | `serialNumber: String?` | `character varying(80)` | Sí | — |
| `assigned_at` | `assignedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `status` | `status: String` | `character varying(20)` | No | `'ASSIGNED'::character varying` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `customer_service_equipment_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_service_equipment_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_service_equipment_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `customer_service_equipment_warehouse_id_fkey`: `FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `customer_service_equipment_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX customer_service_equipment_company_id_idx ON public.customer_service_equipment USING btree (company_id)`
- `CREATE INDEX customer_service_equipment_product_id_status_idx ON public.customer_service_equipment USING btree (product_id, status)`
- `CREATE INDEX customer_service_equipment_service_id_status_idx ON public.customer_service_equipment USING btree (service_id, status)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `service: CustomerService` `@relation(fields: [serviceId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `product: Product` `@relation(fields: [productId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `warehouse: Warehouse?` `@relation(fields: [warehouseId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ServiceChange — `service_changes`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `service_id` | `serviceId: String` | `uuid` | No | — |
| `field` | `field: String` | `character varying(60)` | No | — |
| `previous_value` | `previousValue: String?` | `text` | Sí | — |
| `next_value` | `nextValue: String?` | `text` | Sí | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `service_changes_service_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `service_changes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX service_changes_service_idx ON public.service_changes USING btree (service_id, created_at)`

Relaciones Prisma: `service: CustomerService` `@relation(fields: [serviceId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### Supplier — `suppliers`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `legal_name` | `legalName: String` | `character varying(200)` | No | — |
| `tax_id` | `taxId: String?` | `character varying(11)` | Sí | — |
| `email` | `email: String?` | `character varying(254)` | Sí | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `address` | `address: String?` | `text` | Sí | — |
| `contact_name` | `contactName: String?` | `character varying(150)` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `trade_name` | `tradeName: String?` | `character varying(200)` | Sí | — |
| `person_type` | `personType: String?` | `character varying(40)` | Sí | — |
| `country_code` | `countryCode: String?` | `character varying(2)` | Sí | `'PE'::character varying` |
| `status` | `status: String` | `character varying(40)` | No | `'ACTIVE'::character varying` |
| `billing_frequency` | `billingFrequency: String?` | `character varying(40)` | Sí | — |
| `due_day` | `dueDay: Int?` | `integer` | Sí | — |
| `invoice_email` | `invoiceEmail: String?` | `character varying(254)` | Sí | — |
| `payment_reference` | `paymentReference: String?` | `character varying(120)` | Sí | — |
| `support_hours` | `supportHours: String?` | `text` | Sí | — |
| `support_procedure` | `supportProcedure: String?` | `text` | Sí | — |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |

Restricciones:

- Clave foránea `suppliers_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `suppliers_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX suppliers_company_code_key ON public.suppliers USING btree (company_id, code)`
- `CREATE INDEX suppliers_company_id_status_idx ON public.suppliers USING btree (company_id, status)`
- `CREATE INDEX suppliers_company_id_tax_id_idx ON public.suppliers USING btree (company_id, tax_id)`
- `CREATE INDEX suppliers_company_name_idx ON public.suppliers USING btree (company_id, legal_name)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `services: SupplierService[]`; `nodeRentals: NodeRental[]`; `contacts: SupplierContact[]`; `bankAccounts: SupplierBankAccount[]`; `companyServiceRecords: CompanyServiceRecord[]`; `receivedBillingDocuments: ReceivedBillingDocument[]`.

#### CompanyServiceRecord — `company_service_records`

Registro administrativo de servicios contratados (BD-SERVICIOS). Distinto del catálogo comercial y de SupplierService.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `supplier_id` | `supplierId: String?` | `uuid` | Sí | — |
| `document_type` | `documentType: String` | `character varying(60)` | No | — |
| `document_number` | `documentNumber: String?` | `character varying(80)` | Sí | — |
| `model_reference` | `modelReference: String?` | `character varying(200)` | Sí | — |
| `service_description` | `serviceDescription: String` | `text` | No | — |
| `issue_date` | `issueDate: DateTime?` | `date` | Sí | — |
| `due_date` | `dueDate: DateTime?` | `date` | Sí | — |
| `period` | `period: String?` | `character varying(80)` | Sí | — |
| `amount` | `amount: Decimal` | `numeric(12,2)` | No | — |
| `payment_date` | `paymentDate: DateTime?` | `date` | Sí | — |
| `payment_method` | `paymentMethod: String?` | `character varying(60)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `historical_id` | `historicalId: String?` | `character varying(40)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `provider_type` | `providerType: String` | `character varying(20)` | No | `'REGISTERED'::character varying` |
| `external_document_type` | `externalDocumentType: String?` | `character varying(8)` | Sí | — |
| `external_document_number` | `externalDocumentNumber: String?` | `character varying(11)` | Sí | — |
| `external_provider_name` | `externalProviderName: String?` | `character varying(200)` | Sí | — |
| `external_provider_status` | `externalProviderStatus: String?` | `character varying(120)` | Sí | — |
| `external_lookup_source` | `externalLookupSource: String?` | `character varying(40)` | Sí | — |
| `external_lookup_at` | `externalLookupAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- CHECK `company_service_records_provider_integrity`: `CHECK (((((provider_type)::text = 'REGISTERED'::text) AND (supplier_id IS NOT NULL) AND (external_document_type IS NULL) AND (external_document_number IS NULL) AND (external_provider_name IS NULL)) OR (((provider_type)::text = 'EXTERNAL'::text) AND (supplier_id IS NULL) AND ((external_document_type)::text = ANY ((ARRAY['RUC'::character varying, 'DNI'::character varying])::text[])) AND (external_document_number IS NOT NULL) AND (external_provider_name IS NOT NULL))))`
- Clave foránea `company_service_records_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `company_service_records_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `company_service_records_supplier_id_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `company_service_records_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `company_service_records_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX company_service_records_company_id_deleted_at_created_at_idx ON public.company_service_records USING btree (company_id, deleted_at, created_at)`
- `CREATE INDEX company_service_records_company_id_provider_type_idx ON public.company_service_records USING btree (company_id, provider_type)`
- `CREATE INDEX company_service_records_payment_date_idx ON public.company_service_records USING btree (payment_date)`
- `CREATE INDEX company_service_records_supplier_id_idx ON public.company_service_records USING btree (supplier_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `supplier: Supplier?` `@relation(fields: [supplierId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("CompanyServiceRecordCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("CompanyServiceRecordUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### SupplierService — `supplier_services`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `supplier_id` | `supplierId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `amount` | `amount: Decimal?` | `numeric(12,2)` | Sí | — |
| `started_on` | `startedOn: DateTime?` | `date` | Sí | — |
| `ended_on` | `endedOn: DateTime?` | `date` | Sí | — |
| `status` | `status: String?` | `character varying(40)` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `service_type` | `serviceType: String?` | `character varying(80)` | Sí | — |
| `capacity` | `capacity: String?` | `character varying(80)` | Sí | — |
| `contract_number` | `contractNumber: String?` | `character varying(60)` | Sí | — |
| `contract_date` | `contractDate: DateTime?` | `date` | Sí | — |
| `installation_amount` | `installationAmount: Decimal?` | `numeric(12,2)` | Sí | — |
| `installation_currency` | `installationCurrency: String?` | `character varying(3)` | Sí | — |
| `client_label` | `clientLabel: String?` | `character varying(200)` | Sí | — |
| `service_address` | `serviceAddress: String?` | `text` | Sí | — |
| `assigned_cidr` | `assignedCidr: String?` | `character varying(80)` | Sí | — |
| `lan_address` | `lanAddress: String?` | `character varying(80)` | Sí | — |
| `gateway` | `gateway: String?` | `character varying(80)` | Sí | — |
| `dns_primary` | `dnsPrimary: String?` | `character varying(80)` | Sí | — |
| `dns_secondary` | `dnsSecondary: String?` | `character varying(80)` | Sí | — |
| `address_pool` | `addressPool: String?` | `character varying(120)` | Sí | — |
| `vlan` | `vlan: String?` | `character varying(20)` | Sí | — |
| `service_identifier` | `serviceIdentifier: String?` | `character varying(80)` | Sí | — |
| `technical_notes` | `technicalNotes: String?` | `text` | Sí | — |
| `subnet_mask` | `subnetMask: String?` | `character varying(80)` | Sí | — |
| `circuit_id` | `circuitId: String?` | `character varying(80)` | Sí | — |
| `additional_identifier` | `additionalIdentifier: String?` | `character varying(80)` | Sí | — |
| `billing_frequency` | `billingFrequency: String?` | `character varying(40)` | Sí | — |

Restricciones:

- CHECK `supplier_services_amount_check`: `CHECK (((amount IS NULL) OR (amount >= (0)::numeric)))`
- Clave foránea `supplier_services_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `supplier_services_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `supplier_services_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX supplier_services_company_id_status_idx ON public.supplier_services USING btree (company_id, status)`
- `CREATE INDEX supplier_services_company_idx ON public.supplier_services USING btree (company_id, supplier_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `supplier: Supplier` `@relation(fields: [supplierId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `changes: SupplierServiceChange[]`.

#### SupplierServiceChange — `supplier_service_changes`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `supplier_service_id` | `supplierServiceId: String` | `uuid` | No | — |
| `field` | `field: String` | `character varying(60)` | No | — |
| `previous_value` | `previousValue: String?` | `text` | Sí | — |
| `next_value` | `nextValue: String?` | `text` | Sí | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `supplier_service_changes_fkey`: `FOREIGN KEY (supplier_service_id) REFERENCES supplier_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `supplier_service_changes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX supplier_service_changes_idx ON public.supplier_service_changes USING btree (supplier_service_id, created_at)`

Relaciones Prisma: `supplierService: SupplierService` `@relation(fields: [supplierServiceId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### NodeRental — `node_rentals`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `supplier_id` | `supplierId: String` | `uuid` | No | — |
| `node_name` | `nodeName: String` | `character varying(160)` | No | — |
| `address` | `address: String?` | `text` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `amount` | `amount: Decimal?` | `numeric(12,2)` | Sí | — |
| `started_on` | `startedOn: DateTime?` | `date` | Sí | — |
| `ended_on` | `endedOn: DateTime?` | `date` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- CHECK `node_rentals_amount_check`: `CHECK (((amount IS NULL) OR (amount >= (0)::numeric)))`
- Clave foránea `node_rentals_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `node_rentals_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `node_rentals_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX node_rentals_company_idx ON public.node_rentals USING btree (company_id, supplier_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `supplier: Supplier` `@relation(fields: [supplierId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### NetworkNode — `network_nodes`

Nodo de infraestructura de red (directorio, monitoreo y ficha de predio).

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `zone_label` | `zoneLabel: String?` | `character varying(160)` | Sí | — |
| `latitude` | `latitude: Decimal?` | `numeric(10,7)` | Sí | — |
| `longitude` | `longitude: Decimal?` | `numeric(10,7)` | Sí | — |
| `marker_color` | `markerColor: String` | `character varying(7)` | No | — |
| `operational_status` | `operationalStatus: String` | `character varying(40)` | No | `'ACTIVE'::character varying` |
| `landlord_name` | `landlordName: String?` | `character varying(200)` | Sí | — |
| `agreement_condition` | `agreementCondition: String?` | `text` | Sí | — |
| `covered_service` | `coveredService: String?` | `text` | Sí | — |
| `economic_condition` | `economicCondition: String?` | `text` | Sí | — |
| `payment_summary` | `paymentSummary: String?` | `character varying(200)` | Sí | — |
| `address` | `address: String?` | `text` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `node_type` | `nodeType: String` | `character varying(40)` | No | `'DISTRIBUTION'::character varying` |
| `description` | `description: String?` | `text` | Sí | — |
| `department` | `department: String?` | `character varying(80)` | Sí | — |
| `province` | `province: String?` | `character varying(80)` | Sí | — |
| `district` | `district: String?` | `character varying(80)` | Sí | — |
| `location_reference` | `locationReference: String?` | `character varying(160)` | Sí | — |
| `location_updated_at` | `locationUpdatedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `landlord_kind` | `landlordKind: String?` | `character varying(20)` | Sí | — |
| `customer_id` | `customerId: String?` | `uuid` | Sí | — |
| `landlord_document_type` | `landlordDocumentType: String?` | `character varying(10)` | Sí | — |
| `landlord_document_number` | `landlordDocumentNumber: String?` | `character varying(20)` | Sí | — |
| `landlord_phone` | `landlordPhone: String?` | `character varying(30)` | Sí | — |
| `landlord_email` | `landlordEmail: String?` | `character varying(254)` | Sí | — |
| `property_condition` | `propertyCondition: String?` | `character varying(40)` | Sí | — |
| `payment_modality` | `paymentModality: String?` | `character varying(40)` | Sí | — |
| `amount` | `amount: Decimal?` | `numeric(12,2)` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `periodicity` | `periodicity: String?` | `character varying(40)` | Sí | — |
| `covered_concepts` | `coveredConcepts: Json` | `jsonb` | No | `'[]'::jsonb` |
| `agreement_started_on` | `agreementStartedOn: DateTime?` | `date` | Sí | — |
| `agreement_ended_on` | `agreementEndedOn: DateTime?` | `date` | Sí | — |
| `agreement_notes` | `agreementNotes: String?` | `text` | Sí | — |
| `primary_photo_path` | `primaryPhotoPath: String?` | `text` | Sí | — |
| `primary_photo_file_name` | `primaryPhotoFileName: String?` | `character varying(255)` | Sí | — |
| `primary_photo_mime_type` | `primaryPhotoMimeType: String?` | `character varying(100)` | Sí | — |
| `primary_photo_size_bytes` | `primaryPhotoSizeBytes: BigInt?` | `bigint` | Sí | — |

Restricciones:

- CHECK `network_nodes_coords_pair_chk`: `CHECK ((((latitude IS NULL) AND (longitude IS NULL)) OR ((latitude IS NOT NULL) AND (longitude IS NOT NULL))))`
- CHECK `network_nodes_latitude_range_chk`: `CHECK (((latitude IS NULL) OR ((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))))`
- CHECK `network_nodes_longitude_range_chk`: `CHECK (((longitude IS NULL) OR ((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))))`
- CHECK `network_nodes_marker_color_chk`: `CHECK (((marker_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text))`
- Clave foránea `network_nodes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `network_nodes_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `network_nodes_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `network_nodes_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `network_nodes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX network_nodes_company_id_code_key ON public.network_nodes USING btree (company_id, code)`
- `CREATE INDEX network_nodes_company_id_deleted_at_name_idx ON public.network_nodes USING btree (company_id, deleted_at, name)`
- `CREATE INDEX network_nodes_company_id_node_type_idx ON public.network_nodes USING btree (company_id, node_type)`
- `CREATE INDEX network_nodes_company_id_operational_status_idx ON public.network_nodes USING btree (company_id, operational_status)`
- `CREATE INDEX network_nodes_customer_id_idx ON public.network_nodes USING btree (customer_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer?` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customerServices: CustomerService[]`; `createdBy: User` `@relation("NetworkNodeCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("NetworkNodeUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `media: NetworkNodeMedia[]`; `statusHistory: NetworkNodeStatusHistory[]`.

#### NetworkNodeMedia — `network_node_media`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `network_node_id` | `networkNodeId: String` | `uuid` | No | — |
| `kind` | `kind: String` | `character varying(20)` | No | — |
| `file_path` | `filePath: String` | `text` | No | — |
| `file_name` | `fileName: String` | `character varying(255)` | No | — |
| `mime_type` | `mimeType: String` | `character varying(100)` | No | — |
| `size_bytes` | `sizeBytes: BigInt` | `bigint` | No | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | `0` |
| `uploaded_by_user_id` | `uploadedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `network_node_media_network_node_id_fkey`: `FOREIGN KEY (network_node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `network_node_media_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `network_node_media_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX network_node_media_network_node_id_kind_sort_order_idx ON public.network_node_media USING btree (network_node_id, kind, sort_order)`

Relaciones Prisma: `networkNode: NetworkNode` `@relation(fields: [networkNodeId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `uploadedBy: User` `@relation("NetworkNodeMediaUploadedBy", fields: [uploadedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### NetworkNodeStatusHistory — `network_node_status_history`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `network_node_id` | `networkNodeId: String` | `uuid` | No | — |
| `previous_status` | `previousStatus: String?` | `character varying(40)` | Sí | — |
| `next_status` | `nextStatus: String` | `character varying(40)` | No | — |
| `reason` | `reason: String?` | `text` | Sí | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `network_node_status_history_changed_by_user_id_fkey`: `FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `network_node_status_history_network_node_id_fkey`: `FOREIGN KEY (network_node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `network_node_status_history_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX network_node_status_history_network_node_id_created_at_idx ON public.network_node_status_history USING btree (network_node_id, created_at)`

Relaciones Prisma: `networkNode: NetworkNode` `@relation(fields: [networkNodeId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `changedBy: User` `@relation("NetworkNodeStatusChangedBy", fields: [changedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### SupplierContact — `supplier_contacts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `supplier_id` | `supplierId: String` | `uuid` | No | — |
| `level` | `level: Int` | `integer` | No | `1` |
| `name` | `name: String` | `character varying(150)` | No | — |
| `phone` | `phone: String?` | `character varying(30)` | Sí | — |
| `email` | `email: String?` | `character varying(254)` | Sí | — |
| `channel` | `channel: String?` | `character varying(40)` | Sí | — |
| `schedule` | `schedule: String?` | `character varying(120)` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `role` | `role: String?` | `character varying(80)` | Sí | — |
| `is_primary` | `isPrimary: Boolean` | `boolean` | No | `false` |

Restricciones:

- Clave foránea `supplier_contacts_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `supplier_contacts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX supplier_contacts_supplier_idx ON public.supplier_contacts USING btree (supplier_id, level)`

Relaciones Prisma: `supplier: Supplier` `@relation(fields: [supplierId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### SupplierBankAccount — `supplier_bank_accounts`

Cuenta bancaria cifrada. Las vistas ordinarias solo reciben los últimos dígitos.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `supplier_id` | `supplierId: String` | `uuid` | No | — |
| `bank_name` | `bankName: String` | `character varying(120)` | No | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `account_type` | `accountType: String` | `character varying(40)` | No | — |
| `account_cipher` | `accountCipher: String` | `text` | No | — |
| `account_last4` | `accountLast4: String` | `character varying(4)` | No | — |
| `cci_cipher` | `cciCipher: String?` | `text` | Sí | — |
| `cci_last4` | `cciLast4: String?` | `character varying(4)` | Sí | — |
| `holder_name` | `holderName: String` | `character varying(200)` | No | — |
| `payment_reference` | `paymentReference: String?` | `character varying(120)` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `swift` | `swift: String?` | `character varying(40)` | Sí | — |
| `payment_instructions` | `paymentInstructions: String?` | `text` | Sí | — |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `supplier_bank_accounts_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `supplier_bank_accounts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX supplier_bank_accounts_supplier_idx ON public.supplier_bank_accounts USING btree (supplier_id)`

Relaciones Prisma: `supplier: Supplier` `@relation(fields: [supplierId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### UserPermissionGrant — `user_permission_grants`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `company_id` | `companyId: String?` | `uuid` | Sí | — |
| `permission_code` | `permissionCode: String` | `character varying(80)` | No | — |
| `granted_by_user_id` | `grantedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_permission_grants_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `user_permission_grants_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX user_permission_grants_user_idx ON public.user_permission_grants USING btree (user_id)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### UserPermissionOverride — `user_permission_overrides`

Excepciones sobre el rol base de una cuenta registrada con alcance por empresas.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `user_id` | `userId: String` | `uuid` | No | — |
| `permission_id` | `permissionId: String` | `uuid` | No | — |
| `is_granted` | `isGranted: Boolean` | `boolean` | No | — |
| `granted_by_user_id` | `grantedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `user_permission_overrides_permission_id_fkey`: `FOREIGN KEY (permission_id) REFERENCES permissions(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `user_permission_overrides_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `user_permission_overrides_pkey`: `PRIMARY KEY (user_id, permission_id)`

Índices adicionales:

- `CREATE INDEX user_permission_overrides_permission_id_idx ON public.user_permission_overrides USING btree (permission_id)`

Relaciones Prisma: `user: User` `@relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `permission: Permission` `@relation(fields: [permissionId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### EnrolledDevice — `enrolled_devices`

Dispositivo enrolado por la app. La MAC no se usa como identidad.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `userId: String` | `uuid` | No | — |
| `install_id` | `installId: String` | `character varying(80)` | No | — |
| `platform` | `platform: String` | `character varying(20)` | No | — |
| `model` | `model: String?` | `character varying(80)` | Sí | — |
| `app_version` | `appVersion: String?` | `character varying(40)` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | `'ACTIVE'::character varying` |
| `enrolled_at` | `enrolledAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `revoked_at` | `revokedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `revoked_by_user_id` | `revokedByUserId: String?` | `uuid` | Sí | — |

Restricciones:

- Clave foránea `enrolled_devices_revoked_by_fkey`: `FOREIGN KEY (revoked_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `enrolled_devices_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `enrolled_devices_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX enrolled_devices_user_idx ON public.enrolled_devices USING btree (user_id, status)`

Relaciones Prisma: `user: User` `@relation("DeviceOwner", fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `revokedBy: User?` `@relation("DeviceRevokedBy", fields: [revokedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### MobileAppAccess — `mobile_app_accesses`

Autorización administrativa para H-ISP App. Distinta del enrolamiento del dispositivo.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `user_id` | `userId: String` | `uuid` | No | — |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'PENDING'::character varying` |
| `reference_mac` | `referenceMac: String?` | `character varying(40)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `mobile_app_accesses_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `mobile_app_accesses_created_by_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `mobile_app_accesses_employee_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `mobile_app_accesses_updated_by_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `mobile_app_accesses_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `mobile_app_accesses_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX mobile_app_accesses_company_status_idx ON public.mobile_app_accesses USING btree (company_id, status)`
- `CREATE UNIQUE INDEX mobile_app_accesses_employee_id_key ON public.mobile_app_accesses USING btree (employee_id)`
- `CREATE UNIQUE INDEX mobile_app_accesses_user_id_key ON public.mobile_app_accesses USING btree (user_id)`

Relaciones Prisma: `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `user: User` `@relation("MobileAppAccessUser", fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User?` `@relation("MobileAppAccessCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("MobileAppAccessUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ProductCategory — `product_categories`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(50)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `parent_id` | `parentId: String?` | `uuid` | Sí | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `product_categories_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `product_categories_parent_fkey`: `FOREIGN KEY (parent_id) REFERENCES product_categories(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `product_categories_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX product_categories_company_code_key ON public.product_categories USING btree (company_id, code)`
- `CREATE INDEX product_categories_parent_idx ON public.product_categories USING btree (company_id, parent_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `parent: ProductCategory?` `@relation("CategoryTree", fields: [parentId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `children: ProductCategory[]` `@relation("CategoryTree")`; `products: Product[]`.

#### Brand — `brands`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `brands_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `brands_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX brands_company_name_key ON public.brands USING btree (company_id, name)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `products: Product[]`.

#### UnitOfMeasure — `units_of_measure`

Catálogo global de unidades. No pertenece a una empresa.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `name` | `name: String` | `character varying(80)` | No | — |
| `symbol` | `symbol: String` | `character varying(20)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave primaria `units_of_measure_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX units_of_measure_name_key ON public.units_of_measure USING btree (name)`
- `CREATE UNIQUE INDEX units_of_measure_symbol_key ON public.units_of_measure USING btree (symbol)`

Relaciones Prisma: `products: Product[]`.

#### Warehouse — `warehouses`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(50)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `address` | `address: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `warehouses_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `warehouses_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX warehouses_company_code_key ON public.warehouses USING btree (company_id, code)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `origins: InventoryMovement[]` `@relation("MovementOrigin")`; `destinations: InventoryMovement[]` `@relation("MovementDestination")`; `warehouseMovements: WarehouseMovement[]`; `serviceEquipment: CustomerServiceEquipment[]`.

#### Product — `products`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(50)` | No | — |
| `name` | `name: String` | `character varying(200)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `category_id` | `categoryId: String` | `uuid` | No | — |
| `brand_id` | `brandId: String?` | `uuid` | Sí | — |
| `model` | `model: String?` | `character varying(120)` | Sí | — |
| `unit_id` | `unitId: String` | `uuid` | No | — |
| `barcode` | `barcode: String?` | `character varying(100)` | Sí | — |
| `image_path` | `imagePath: String?` | `text` | Sí | — |
| `minimum_stock` | `minimumStock: Decimal` | `numeric(12,2)` | No | `0` |
| `requires_serial` | `requiresSerial: Boolean` | `boolean` | No | `false` |
| `observations` | `observations: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- CHECK `products_minimum_stock_check`: `CHECK ((minimum_stock >= (0)::numeric))`
- Clave foránea `products_brand_fkey`: `FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `products_category_fkey`: `FOREIGN KEY (category_id) REFERENCES product_categories(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `products_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `products_unit_fkey`: `FOREIGN KEY (unit_id) REFERENCES units_of_measure(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `products_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX products_brand_idx ON public.products USING btree (brand_id)`
- `CREATE INDEX products_category_idx ON public.products USING btree (category_id)`
- `CREATE UNIQUE INDEX products_company_barcode_key ON public.products USING btree (company_id, barcode)`
- `CREATE UNIQUE INDEX products_company_code_key ON public.products USING btree (company_id, code)`
- `CREATE INDEX products_company_name_idx ON public.products USING btree (company_id, name)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `category: ProductCategory` `@relation(fields: [categoryId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `brand: Brand?` `@relation(fields: [brandId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `unit: UnitOfMeasure` `@relation(fields: [unitId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `movements: InventoryMovement[]`; `warehouseMovementItems: WarehouseMovementItem[]`; `serviceAssignments: CustomerServiceEquipment[]`.

#### InventoryMovement — `inventory_movements`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `movement_code` | `movementCode: String` | `character varying(50)` | No | — |
| `movement_type` | `movementType: String` | `character varying(30)` | No | — |
| `product_id` | `productId: String` | `uuid` | No | — |
| `warehouse_origin_id` | `warehouseOriginId: String?` | `uuid` | Sí | — |
| `warehouse_destination_id` | `warehouseDestinationId: String?` | `uuid` | Sí | — |
| `technician_id` | `technicianId: String?` | `uuid` | Sí | — |
| `quantity` | `quantity: Decimal` | `numeric(12,2)` | No | — |
| `operational_status` | `operationalStatus: String` | `character varying(30)` | No | — |
| `adjustment_sign` | `adjustmentSign: Int?` | `integer` | Sí | — |
| `reference` | `reference: String?` | `character varying(100)` | Sí | — |
| `reason` | `reason: String?` | `text` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | — |
| `registered_by` | `registeredByUserId: String` | `uuid` | No | — |
| `confirmed_at` | `confirmedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `task_id` | `taskId: String?` | `uuid` | Sí | — |
| `device_id` | `deviceId: String?` | `uuid` | Sí | — |
| `idempotency_key` | `idempotencyKey: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `document_id` | `documentId: String?` | `uuid` | Sí | — |
| `document_item_id` | `documentItemId: String?` | `uuid` | Sí | — |

Restricciones:

- CHECK `inventory_movements_condition_check`: `CHECK (((operational_status)::text = ANY ((ARRAY['NEW'::character varying, 'USED'::character varying, 'DAMAGED'::character varying])::text[])))`
- CHECK `inventory_movements_confirmed_check`: `CHECK ((((status)::text <> 'CONFIRMED'::text) OR (confirmed_at IS NOT NULL)))`
- CHECK `inventory_movements_quantity_check`: `CHECK ((quantity > (0)::numeric))`
- CHECK `inventory_movements_sign_check`: `CHECK (((adjustment_sign IS NULL) OR (adjustment_sign = ANY (ARRAY['-1'::integer, 1]))))`
- CHECK `inventory_movements_status_check`: `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'CONFIRMED'::character varying, 'VOIDED'::character varying])::text[])))`
- CHECK `inventory_movements_type_check`: `CHECK (((movement_type)::text = ANY ((ARRAY['ENTRY'::character varying, 'EXIT'::character varying, 'RETURN'::character varying, 'TRANSFER'::character varying, 'ADJUSTMENT'::character varying, 'WRITE_OFF'::character varying])::text[])))`
- Clave foránea `inventory_movements_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_destination_fkey`: `FOREIGN KEY (warehouse_destination_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_document_item_id_fkey`: `FOREIGN KEY (document_item_id) REFERENCES warehouse_movement_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_origin_fkey`: `FOREIGN KEY (warehouse_origin_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_product_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_technician_fkey`: `FOREIGN KEY (technician_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `inventory_movements_user_fkey`: `FOREIGN KEY (registered_by) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `inventory_movements_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX inventory_movements_company_code_key ON public.inventory_movements USING btree (company_id, movement_code)`
- `CREATE UNIQUE INDEX inventory_movements_company_idempotency_key ON public.inventory_movements USING btree (company_id, idempotency_key)`
- `CREATE INDEX inventory_movements_destination_idx ON public.inventory_movements USING btree (warehouse_destination_id, created_at)`
- `CREATE INDEX inventory_movements_document_id_idx ON public.inventory_movements USING btree (document_id)`
- `CREATE INDEX inventory_movements_origin_idx ON public.inventory_movements USING btree (warehouse_origin_id, created_at)`
- `CREATE INDEX inventory_movements_product_idx ON public.inventory_movements USING btree (product_id, created_at)`
- `CREATE INDEX inventory_movements_status_idx ON public.inventory_movements USING btree (status, movement_type)`
- `CREATE INDEX inventory_movements_task_idx ON public.inventory_movements USING btree (task_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `product: Product` `@relation(fields: [productId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `origin: Warehouse?` `@relation("MovementOrigin", fields: [warehouseOriginId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `destination: Warehouse?` `@relation("MovementDestination", fields: [warehouseDestinationId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `technician: Employee?` `@relation("MovementTechnician", fields: [technicianId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `registeredBy: User` `@relation("MovementRegisteredBy", fields: [registeredByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `document: WarehouseMovement?` `@relation(fields: [documentId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `documentItem: WarehouseMovementItem?` `@relation(fields: [documentItemId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### WarehouseMovement — `warehouse_movements`

Documento de movimiento de almacén: cabecera de entradas y salidas.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `movement_type` | `movementType: String` | `character varying(10)` | No | — |
| `movement_at` | `movementAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `warehouse_id` | `warehouseId: String` | `uuid` | No | — |
| `origin` | `origin: String` | `character varying(20)` | No | — |
| `reason` | `reason: String?` | `character varying(40)` | Sí | — |
| `destination` | `destination: String?` | `character varying(80)` | Sí | — |
| `destination_detail` | `destinationDetail: String?` | `character varying(200)` | Sí | — |
| `reference` | `reference: String?` | `character varying(120)` | Sí | — |
| `notes` | `notes: String?` | `text` | Sí | — |
| `requires_return` | `requiresReturn: Boolean` | `boolean` | No | `false` |
| `expected_return_at` | `expectedReturnAt: DateTime?` | `date` | Sí | — |
| `return_status` | `returnStatus: String` | `character varying(20)` | No | `'NONE'::character varying` |
| `source_movement_id` | `sourceMovementId: String?` | `uuid` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | — |
| `registered_by_user_id` | `registeredByUserId: String` | `uuid` | No | — |
| `confirmed_by_user_id` | `confirmedByUserId: String?` | `uuid` | Sí | — |
| `confirmed_at` | `confirmedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `voided_by_user_id` | `voidedByUserId: String?` | `uuid` | Sí | — |
| `voided_at` | `voidedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `idempotency_key` | `idempotencyKey: String?` | `character varying(80)` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `warehouse_movements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movements_confirmed_by_user_id_fkey`: `FOREIGN KEY (confirmed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movements_registered_by_user_id_fkey`: `FOREIGN KEY (registered_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movements_source_movement_id_fkey`: `FOREIGN KEY (source_movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movements_voided_by_user_id_fkey`: `FOREIGN KEY (voided_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movements_warehouse_id_fkey`: `FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `warehouse_movements_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX warehouse_movements_company_id_code_key ON public.warehouse_movements USING btree (company_id, code)`
- `CREATE UNIQUE INDEX warehouse_movements_company_id_idempotency_key_key ON public.warehouse_movements USING btree (company_id, idempotency_key)`
- `CREATE INDEX warehouse_movements_company_id_movement_at_idx ON public.warehouse_movements USING btree (company_id, movement_at)`
- `CREATE INDEX warehouse_movements_company_id_movement_type_status_idx ON public.warehouse_movements USING btree (company_id, movement_type, status)`
- `CREATE INDEX warehouse_movements_source_movement_id_idx ON public.warehouse_movements USING btree (source_movement_id)`
- `CREATE INDEX warehouse_movements_warehouse_id_movement_at_idx ON public.warehouse_movements USING btree (warehouse_id, movement_at)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `warehouse: Warehouse` `@relation(fields: [warehouseId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `sourceMovement: WarehouseMovement?` `@relation("WarehouseMovementReturn", fields: [sourceMovementId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `returns: WarehouseMovement[]` `@relation("WarehouseMovementReturn")`; `registeredBy: User` `@relation("WarehouseMovementRegisteredBy", fields: [registeredByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `confirmedBy: User?` `@relation("WarehouseMovementConfirmedBy", fields: [confirmedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `voidedBy: User?` `@relation("WarehouseMovementVoidedBy", fields: [voidedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `items: WarehouseMovementItem[]`; `responsibles: WarehouseMovementResponsible[]`; `kardex: InventoryMovement[]`.

#### WarehouseMovementItem — `warehouse_movement_items`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `movement_id` | `movementId: String` | `uuid` | No | — |
| `product_id` | `productId: String` | `uuid` | No | — |
| `warehouse_id` | `warehouseId: String` | `uuid` | No | — |
| `sku_snapshot` | `skuSnapshot: String` | `character varying(50)` | No | — |
| `product_name_snapshot` | `productNameSnapshot: String` | `character varying(200)` | No | — |
| `brand_snapshot` | `brandSnapshot: String?` | `character varying(120)` | Sí | — |
| `model_snapshot` | `modelSnapshot: String?` | `character varying(120)` | Sí | — |
| `serial_number` | `serialNumber: String?` | `character varying(80)` | Sí | — |
| `qr_code` | `qrCode: String?` | `character varying(80)` | Sí | — |
| `quantity` | `quantity: Decimal` | `numeric(12,2)` | No | — |
| `unit_symbol` | `unitSymbol: String` | `character varying(20)` | No | — |
| `condition` | `condition: String?` | `character varying(20)` | Sí | — |
| `source_item_id` | `sourceItemId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `warehouse_movement_items_movement_id_fkey`: `FOREIGN KEY (movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movement_items_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movement_items_source_item_id_fkey`: `FOREIGN KEY (source_item_id) REFERENCES warehouse_movement_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `warehouse_movement_items_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX warehouse_movement_items_movement_id_idx ON public.warehouse_movement_items USING btree (movement_id)`
- `CREATE INDEX warehouse_movement_items_product_id_idx ON public.warehouse_movement_items USING btree (product_id)`
- `CREATE INDEX warehouse_movement_items_source_item_id_idx ON public.warehouse_movement_items USING btree (source_item_id)`

Relaciones Prisma: `movement: WarehouseMovement` `@relation(fields: [movementId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `product: Product` `@relation(fields: [productId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `sourceItem: WarehouseMovementItem?` `@relation("WarehouseMovementItemReturn", fields: [sourceItemId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `returns: WarehouseMovementItem[]` `@relation("WarehouseMovementItemReturn")`; `kardex: InventoryMovement[]`.

#### WarehouseMovementResponsible — `warehouse_movement_responsibles`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `movement_id` | `movementId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String` | `uuid` | No | — |

Restricciones:

- Clave foránea `warehouse_movement_responsibles_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `warehouse_movement_responsibles_movement_id_fkey`: `FOREIGN KEY (movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `warehouse_movement_responsibles_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX warehouse_movement_responsibles_employee_id_idx ON public.warehouse_movement_responsibles USING btree (employee_id)`
- `CREATE UNIQUE INDEX warehouse_movement_responsibles_movement_id_employee_id_key ON public.warehouse_movement_responsibles USING btree (movement_id, employee_id)`

Relaciones Prisma: `movement: WarehouseMovement` `@relation(fields: [movementId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ServiceType — `service_types`

Tipo de servicio administrable. Sin catálogo inventado; se carga por negocio.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `category` | `category: String?` | `character varying(80)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `service_types_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `service_types_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX service_types_company_id_code_key ON public.service_types USING btree (company_id, code)`
- `CREATE INDEX service_types_company_id_deleted_at_idx ON public.service_types USING btree (company_id, deleted_at)`
- `CREATE INDEX service_types_company_id_is_active_idx ON public.service_types USING btree (company_id, is_active)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `plans: ServicePlan[]`.

#### ServicePlan — `service_plans`

Plan comercial reutilizable. No es el servicio contratado del cliente.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `service_type_id` | `serviceTypeId: String?` | `uuid` | Sí | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `capacity` | `capacity: String?` | `character varying(40)` | Sí | — |
| `capacity_unit` | `capacityUnit: String?` | `character varying(20)` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `installation_price` | `installationPrice: Decimal?` | `numeric(12,2)` | Sí | — |
| `rent_price` | `rentPrice: Decimal?` | `numeric(12,2)` | Sí | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `valid_from` | `validFrom: DateTime?` | `date` | Sí | — |
| `valid_until` | `validUntil: DateTime?` | `date` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `segment` | `segment: String?` | `character varying(20)` | Sí | — |
| `technology` | `technology: String?` | `character varying(80)` | Sí | — |
| `billing_period` | `billingPeriod: String?` | `character varying(20)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `service_plans_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `service_plans_service_type_id_fkey`: `FOREIGN KEY (service_type_id) REFERENCES service_types(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `service_plans_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX service_plans_company_id_code_key ON public.service_plans USING btree (company_id, code)`
- `CREATE INDEX service_plans_company_id_deleted_at_idx ON public.service_plans USING btree (company_id, deleted_at)`
- `CREATE INDEX service_plans_company_id_is_active_idx ON public.service_plans USING btree (company_id, is_active)`
- `CREATE INDEX service_plans_service_type_id_idx ON public.service_plans USING btree (service_type_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `serviceType: ServiceType?` `@relation(fields: [serviceTypeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customerServices: CustomerService[]`.

#### CommercialAgreement — `commercial_agreements`

Convenio/acuerdo comercial o de infraestructura. Vinculado a cliente sin duplicar ficha.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String?` | `uuid` | Sí | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `agreement_type` | `agreementType: String?` | `character varying(80)` | Sí | — |
| `description` | `description: String?` | `text` | Sí | — |
| `location_label` | `locationLabel: String?` | `character varying(200)` | Sí | — |
| `node_label` | `nodeLabel: String?` | `character varying(120)` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'ACTIVE'::character varying` |
| `starts_on` | `startsOn: DateTime?` | `date` | Sí | — |
| `ends_on` | `endsOn: DateTime?` | `date` | Sí | — |
| `responsible` | `responsible: String?` | `character varying(150)` | Sí | — |
| `conditions` | `conditions: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `commercial_agreements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_agreements_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `commercial_agreements_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX commercial_agreements_company_id_code_key ON public.commercial_agreements USING btree (company_id, code)`
- `CREATE INDEX commercial_agreements_company_id_status_idx ON public.commercial_agreements USING btree (company_id, status)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer?` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ServiceContract — `service_contracts`

Contrato estructurado. Fase 1 no almacena archivos adjuntos.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(60)` | No | — |
| `modality` | `modality: String` | `character varying(40)` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `signed_on` | `signedOn: DateTime?` | `date` | Sí | — |
| `starts_on` | `startsOn: DateTime?` | `date` | Sí | — |
| `ends_on` | `endsOn: DateTime?` | `date` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `amount` | `amount: Decimal?` | `numeric(14,2)` | Sí | — |
| `payment_terms` | `paymentTerms: String?` | `text` | Sí | — |
| `exchange_rate` | `exchangeRate: Decimal?` | `numeric(12,6)` | Sí | — |
| `internal_responsible` | `internalResponsible: String?` | `character varying(150)` | Sí | — |
| `presentation_note` | `presentationNote: String?` | `text` | Sí | — |
| `requirements_note` | `requirementsNote: String?` | `text` | Sí | — |
| `economic_proposal_note` | `economicProposalNote: String?` | `text` | Sí | — |
| `installation_business_days` | `installationBusinessDays: Int?` | `integer` | Sí | — |
| `deadline_starts_on` | `deadlineStartsOn: DateTime?` | `date` | Sí | — |
| `deadline_target_on` | `deadlineTargetOn: DateTime?` | `date` | Sí | — |
| `corporate_flow` | `corporateFlow: String?` | `character varying(40)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `service_contracts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `service_contracts_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `service_contracts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX service_contracts_company_id_code_key ON public.service_contracts USING btree (company_id, code)`
- `CREATE INDEX service_contracts_company_id_status_modality_idx ON public.service_contracts USING btree (company_id, status, modality)`
- `CREATE INDEX service_contracts_customer_id_idx ON public.service_contracts USING btree (customer_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `stages: ContractStageEntry[]`; `modifications: ContractModification[]`; `serviceLinks: ContractServiceLink[]`; `workOrders: WorkOrder[]`.

#### ContractStageEntry — `contract_stage_entries`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `contract_id` | `contractId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `stage_type` | `stageType: String?` | `character varying(80)` | Sí | — |
| `occurred_on` | `occurredOn: DateTime?` | `date` | Sí | — |
| `responsible` | `responsible: String?` | `character varying(150)` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `result` | `result: String?` | `text` | Sí | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | `0` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `contract_stage_entries_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `contract_stage_entries_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX contract_stage_entries_contract_id_sort_order_idx ON public.contract_stage_entries USING btree (contract_id, sort_order)`

Relaciones Prisma: `contract: ServiceContract` `@relation(fields: [contractId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### ContractModification — `contract_modifications`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `contract_id` | `contractId: String` | `uuid` | No | — |
| `field` | `field: String` | `character varying(80)` | No | — |
| `previous_value` | `previousValue: String?` | `text` | Sí | — |
| `next_value` | `nextValue: String?` | `text` | Sí | — |
| `effective_on` | `effectiveOn: DateTime?` | `date` | Sí | — |
| `reason` | `reason: String?` | `text` | Sí | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `contract_modifications_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `contract_modifications_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX contract_modifications_contract_id_created_at_idx ON public.contract_modifications USING btree (contract_id, created_at)`

Relaciones Prisma: `contract: ServiceContract` `@relation(fields: [contractId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### ContractServiceLink — `contract_service_links`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `contract_id` | `contractId: String` | `uuid` | No | — |
| `service_id` | `serviceId: String` | `uuid` | No | — |

Restricciones:

- Clave foránea `contract_service_links_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `contract_service_links_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `contract_service_links_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX contract_service_links_contract_id_service_id_key ON public.contract_service_links USING btree (contract_id, service_id)`

Relaciones Prisma: `contract: ServiceContract` `@relation(fields: [contractId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `service: CustomerService` `@relation(fields: [serviceId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### WorkOrder — `work_orders`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `service_id` | `serviceId: String?` | `uuid` | Sí | — |
| `contract_id` | `contractId: String?` | `uuid` | Sí | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `work_type` | `workType: String` | `character varying(40)` | No | — |
| `address` | `address: String?` | `text` | Sí | — |
| `latitude` | `latitude: Decimal?` | `numeric(9,6)` | Sí | — |
| `longitude` | `longitude: Decimal?` | `numeric(9,6)` | Sí | — |
| `description` | `description: String?` | `text` | Sí | — |
| `expected_result` | `expectedResult: String?` | `text` | Sí | — |
| `priority` | `priority: String?` | `character varying(40)` | Sí | — |
| `scheduled_on` | `scheduledOn: DateTime?` | `date` | Sí | — |
| `due_on` | `dueOn: DateTime?` | `date` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'PLANNED'::character varying` |
| `supervisor_employee_id` | `supervisorEmployeeId: String?` | `uuid` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `work_orders_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_orders_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_orders_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_orders_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_orders_supervisor_employee_id_fkey`: `FOREIGN KEY (supervisor_employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `work_orders_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX work_orders_company_id_code_key ON public.work_orders USING btree (company_id, code)`
- `CREATE INDEX work_orders_company_id_status_work_type_idx ON public.work_orders USING btree (company_id, status, work_type)`
- `CREATE INDEX work_orders_customer_id_idx ON public.work_orders USING btree (customer_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `service: CustomerService?` `@relation(fields: [serviceId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `contract: ServiceContract?` `@relation(fields: [contractId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `supervisor: Employee?` `@relation("WorkOrderSupervisor", fields: [supervisorEmployeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `tasks: WorkTask[]`.

#### WorkTask — `work_tasks`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `work_order_id` | `workOrderId: String?` | `uuid` | Sí | — |
| `title` | `title: String` | `character varying(200)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `expected_result` | `expectedResult: String?` | `text` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `scheduled_at` | `scheduledAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `due_at` | `dueAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `assigned_by_user_id` | `assignedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `code` | `code: String` | `character varying(40)` | No | — |
| `customer_id` | `customerId: String?` | `uuid` | Sí | — |
| `predecessor_task_id` | `predecessorTaskId: String?` | `uuid` | Sí | — |
| `task_type` | `taskType: String` | `character varying(40)` | No | `'OTHER'::character varying` |
| `internal_notes` | `internalNotes: String?` | `text` | Sí | — |
| `priority` | `priority: String` | `character varying(40)` | No | `'NORMAL'::character varying` |
| `progress` | `progress: Int` | `integer` | No | `0` |
| `created_by_user_id` | `createdByUserId: String?` | `uuid` | Sí | — |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `approval_status` | `approvalStatus: String` | `character varying(40)` | No | `'NONE'::character varying` |
| `approved_by_user_id` | `approvedByUserId: String?` | `uuid` | Sí | — |
| `approved_at` | `approvedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `approval_comment` | `approvalComment: String?` | `text` | Sí | — |

Restricciones:

- Clave foránea `work_tasks_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_tasks_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_tasks_predecessor_task_id_fkey`: `FOREIGN KEY (predecessor_task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `work_tasks_work_order_id_fkey`: `FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave primaria `work_tasks_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX work_tasks_approval_status_idx ON public.work_tasks USING btree (approval_status)`
- `CREATE UNIQUE INDEX work_tasks_company_id_code_key ON public.work_tasks USING btree (company_id, code)`
- `CREATE INDEX work_tasks_company_id_status_deleted_at_idx ON public.work_tasks USING btree (company_id, status, deleted_at)`
- `CREATE INDEX work_tasks_company_id_status_idx ON public.work_tasks USING btree (company_id, status)`
- `CREATE INDEX work_tasks_customer_id_idx ON public.work_tasks USING btree (customer_id)`
- `CREATE INDEX work_tasks_predecessor_task_id_idx ON public.work_tasks USING btree (predecessor_task_id)`
- `CREATE INDEX work_tasks_work_order_id_idx ON public.work_tasks USING btree (work_order_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `workOrder: WorkOrder?` `@relation(fields: [workOrderId], references: [id], onDelete: SetNull, onUpdate: Restrict)`; `customer: Customer?` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `predecessorTask: WorkTask?` `@relation("TaskDependency", fields: [predecessorTaskId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `successorTasks: WorkTask[]` `@relation("TaskDependency")`; `assignments: TaskAssignment[]`; `statusHistory: TaskStatusHistory[]`; `evidences: TaskEvidence[]`; `conformityActs: ConformityAct[]`; `checklistItems: TaskChecklistItem[]`; `evidenceRequirements: TaskEvidenceRequirement[]`; `comments: TaskComment[]`; `locationReports: TechnicianLocationReport[]`.

#### TaskComment — `task_comments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String?` | `uuid` | Sí | — |
| `stage` | `stage: String?` | `character varying(40)` | Sí | — |
| `body` | `body: String` | `text` | No | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `task_comments_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_comments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_comments_task_id_created_at_idx ON public.task_comments USING btree (task_id, created_at)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### TechnicianLocationReport — `technician_location_reports`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `task_id` | `taskId: String?` | `uuid` | Sí | — |
| `latitude` | `latitude: Decimal` | `numeric(9,6)` | No | — |
| `longitude` | `longitude: Decimal` | `numeric(9,6)` | No | — |
| `accuracy_meters` | `accuracyMeters: Decimal?` | `numeric(8,2)` | Sí | — |
| `device_id` | `deviceId: String?` | `character varying(120)` | Sí | — |
| `recorded_at` | `recordedAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `technician_location_reports_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `technician_location_reports_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave primaria `technician_location_reports_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX technician_location_reports_company_id_recorded_at_idx ON public.technician_location_reports USING btree (company_id, recorded_at)`
- `CREATE INDEX technician_location_reports_employee_id_recorded_at_idx ON public.technician_location_reports USING btree (employee_id, recorded_at)`
- `CREATE INDEX technician_location_reports_task_id_idx ON public.technician_location_reports USING btree (task_id)`

Relaciones Prisma: `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `task: WorkTask?` `@relation(fields: [taskId], references: [id], onDelete: SetNull, onUpdate: Restrict)`.

#### TaskChecklistItem — `task_checklist_items`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `title` | `title: String` | `character varying(240)` | No | — |
| `position` | `position: Int` | `integer` | No | `0` |
| `is_required` | `isRequired: Boolean` | `boolean` | No | `true` |
| `completed` | `completed: Boolean` | `boolean` | No | `false` |
| `completed_at` | `completedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `completed_by_user_id` | `completedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `task_checklist_items_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_checklist_items_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_checklist_items_task_id_position_idx ON public.task_checklist_items USING btree (task_id, "position")`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### TaskEvidenceRequirement — `task_evidence_requirements`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `stage` | `stage: String` | `character varying(40)` | No | — |
| `required_count` | `requiredCount: Int` | `integer` | No | `0` |
| `is_required` | `isRequired: Boolean` | `boolean` | No | `false` |
| `position` | `position: Int` | `integer` | No | `0` |

Restricciones:

- Clave foránea `task_evidence_requirements_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_evidence_requirements_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_evidence_requirements_task_id_idx ON public.task_evidence_requirements USING btree (task_id)`
- `CREATE UNIQUE INDEX task_evidence_requirements_task_id_stage_key ON public.task_evidence_requirements USING btree (task_id, stage)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### TaskAssignment — `task_assignments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `is_primary` | `isPrimary: Boolean` | `boolean` | No | `false` |
| `assigned_by_user_id` | `assignedByUserId: String` | `uuid` | No | — |
| `assigned_at` | `assignedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `unassigned_at` | `unassignedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `reason` | `reason: String?` | `text` | Sí | — |

Restricciones:

- Clave foránea `task_assignments_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `task_assignments_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_assignments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_assignments_employee_id_idx ON public.task_assignments USING btree (employee_id)`
- `CREATE INDEX task_assignments_task_id_idx ON public.task_assignments USING btree (task_id)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `employee: Employee` `@relation("TaskAssignee", fields: [employeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### TaskStatusHistory — `task_status_history`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `from_status` | `fromStatus: String?` | `character varying(40)` | Sí | — |
| `to_status` | `toStatus: String` | `character varying(40)` | No | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `source` | `source: String` | `character varying(20)` | No | `'web'::character varying` |
| `observation` | `observation: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `task_status_history_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_status_history_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_status_history_task_id_created_at_idx ON public.task_status_history USING btree (task_id, created_at)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### TaskEvidence — `task_evidences`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `category` | `category: String` | `character varying(40)` | No | — |
| `file_path` | `filePath: String` | `text` | No | — |
| `file_name` | `fileName: String` | `character varying(255)` | No | — |
| `mime_type` | `mimeType: String` | `character varying(100)` | No | — |
| `size_bytes` | `sizeBytes: BigInt` | `bigint` | No | — |
| `captured_by_user_id` | `capturedByUserId: String` | `uuid` | No | — |
| `captured_at` | `capturedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `task_evidences_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `task_evidences_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX task_evidences_task_id_category_idx ON public.task_evidences USING btree (task_id, category)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### ConformityAct — `conformity_acts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `task_id` | `taskId: String` | `uuid` | No | — |
| `work_type` | `workType: String` | `character varying(40)` | No | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `technician_employee_id` | `technicianEmployeeId: String?` | `uuid` | Sí | — |
| `signed_at` | `signedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `conformity_acts_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `conformity_acts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX conformity_acts_task_id_idx ON public.conformity_acts USING btree (task_id)`

Relaciones Prisma: `task: WorkTask` `@relation(fields: [taskId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `signatures: ActSignature[]`.

#### ActSignature — `act_signatures`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `act_id` | `actId: String` | `uuid` | No | — |
| `signature_path` | `signaturePath: String` | `text` | No | — |
| `signed_at` | `signedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `signer_label` | `signerLabel: String?` | `character varying(150)` | Sí | — |

Restricciones:

- Clave foránea `act_signatures_act_id_fkey`: `FOREIGN KEY (act_id) REFERENCES conformity_acts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `act_signatures_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX act_signatures_act_id_idx ON public.act_signatures USING btree (act_id)`

Relaciones Prisma: `act: ConformityAct` `@relation(fields: [actId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### DocumentSeries — `document_series`

Serie y correlativo por empresa y tipo documental. Reserva en transacciónn.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `document_type` | `documentType: String` | `character varying(40)` | No | — |
| `series` | `series: String` | `character varying(20)` | No | — |
| `next_number` | `nextNumber: Int` | `integer` | No | `1` |
| `padding` | `padding: Int` | `integer` | No | `6` |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `document_series_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `document_series_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX document_series_company_id_document_type_is_active_idx ON public.document_series USING btree (company_id, document_type, is_active)`
- `CREATE UNIQUE INDEX document_series_company_id_document_type_series_key ON public.document_series USING btree (company_id, document_type, series)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### BillingConcept — `billing_concepts`

Concepto facturable. Los precios históricos no alteran documentos emitidos.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `concept_kind` | `conceptKind: String` | `character varying(40)` | No | `'OTHER'::character varying` |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `unit_price` | `unitPrice: Decimal` | `numeric(12,2)` | No | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `billing_concepts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `billing_concepts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX billing_concepts_company_id_code_key ON public.billing_concepts USING btree (company_id, code)`
- `CREATE INDEX billing_concepts_company_id_is_active_idx ON public.billing_concepts USING btree (company_id, is_active)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `prices: BillingConceptPrice[]`.

#### BillingConceptPrice — `billing_concept_prices`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `concept_id` | `conceptId: String` | `uuid` | No | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `unit_price` | `unitPrice: Decimal` | `numeric(12,2)` | No | — |
| `valid_from` | `validFrom: DateTime` | `date` | No | — |
| `valid_until` | `validUntil: DateTime?` | `date` | Sí | — |
| `changed_by_user_id` | `changedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `billing_concept_prices_concept_id_fkey`: `FOREIGN KEY (concept_id) REFERENCES billing_concepts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `billing_concept_prices_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX billing_concept_prices_concept_id_valid_from_idx ON public.billing_concept_prices USING btree (concept_id, valid_from)`

Relaciones Prisma: `concept: BillingConcept` `@relation(fields: [conceptId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### BillingDocument — `billing_documents`

Documento emitido o en borrador. Emisión electrónica productiva deshabilitada hasta validación.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `service_id` | `serviceId: String?` | `uuid` | Sí | — |
| `document_type` | `documentType: String` | `character varying(40)` | No | — |
| `series` | `series: String` | `character varying(20)` | No | — |
| `number` | `number: Int` | `integer` | No | — |
| `full_number` | `fullNumber: String` | `character varying(40)` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `delivery_status` | `deliveryStatus: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `delivery_note` | `deliveryNote: String?` | `text` | Sí | — |
| `delivered_on` | `deliveredOn: DateTime?` | `date` | Sí | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `subtotal` | `subtotal: Decimal` | `numeric(14,2)` | No | — |
| `tax_amount` | `taxAmount: Decimal` | `numeric(14,2)` | No | `0` |
| `total` | `total: Decimal` | `numeric(14,2)` | No | — |
| `exchange_rate` | `exchangeRate: Decimal?` | `numeric(12,6)` | Sí | — |
| `period_label` | `periodLabel: String?` | `character varying(40)` | Sí | — |
| `issued_on` | `issuedOn: DateTime?` | `date` | Sí | — |
| `due_on` | `dueOn: DateTime?` | `date` | Sí | — |
| `previous_debt` | `previousDebt: Decimal?` | `numeric(14,2)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `is_tax_document` | `isTaxDocument: Boolean` | `boolean` | No | `false` |
| `tax_disclaimer` | `taxDisclaimer: String?` | `text` | Sí | — |
| `electronic_enabled` | `electronicEnabled: Boolean` | `boolean` | No | `false` |
| `electronic_provider` | `electronicProvider: String?` | `character varying(80)` | Sí | — |
| `electronic_external_id` | `electronicExternalId: String?` | `character varying(120)` | Sí | — |
| `electronic_status` | `electronicStatus: String?` | `character varying(40)` | Sí | — |
| `electronic_payload` | `electronicPayload: Json?` | `jsonb` | Sí | — |
| `idempotency_key` | `idempotencyKey: String?` | `uuid` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |
| `tax_exempt` | `taxExempt: Decimal` | `numeric(14,2)` | No | `0` |
| `tax_unaffected` | `taxUnaffected: Decimal` | `numeric(14,2)` | No | `0` |
| `operation_type` | `operationType: String?` | `character varying(40)` | Sí | — |
| `payment_form` | `paymentForm: String?` | `character varying(20)` | Sí | — |
| `payment_method` | `paymentMethod: String?` | `character varying(40)` | Sí | — |
| `payment_term` | `paymentTerm: String?` | `character varying(80)` | Sí | — |
| `payment_reference` | `paymentReference: String?` | `character varying(120)` | Sí | — |
| `party_document_type` | `partyDocumentType: String?` | `character varying(20)` | Sí | — |
| `party_document_number` | `partyDocumentNumber: String?` | `character varying(30)` | Sí | — |
| `party_name` | `partyName: String?` | `character varying(200)` | Sí | — |
| `party_email` | `partyEmail: String?` | `character varying(254)` | Sí | — |
| `party_phone` | `partyPhone: String?` | `character varying(30)` | Sí | — |
| `party_address` | `partyAddress: String?` | `text` | Sí | — |
| `exchange_rate_date` | `exchangeRateDate: DateTime?` | `date` | Sí | — |
| `subtotal_pen` | `subtotalPen: Decimal?` | `numeric(14,2)` | Sí | — |
| `tax_amount_pen` | `taxAmountPen: Decimal?` | `numeric(14,2)` | Sí | — |
| `total_pen` | `totalPen: Decimal?` | `numeric(14,2)` | Sí | — |
| `status_reason` | `statusReason: String?` | `text` | Sí | — |
| `status_changed_by_user_id` | `statusChangedByUserId: String?` | `uuid` | Sí | — |
| `status_changed_at` | `statusChangedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `billing_documents_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `billing_documents_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `billing_documents_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `billing_documents_status_changed_by_fkey`: `FOREIGN KEY (status_changed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `billing_documents_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX billing_documents_company_id_document_type_series_number_key ON public.billing_documents USING btree (company_id, document_type, series, number)`
- `CREATE UNIQUE INDEX billing_documents_company_id_idempotency_key_key ON public.billing_documents USING btree (company_id, idempotency_key)`
- `CREATE INDEX billing_documents_company_id_status_document_type_idx ON public.billing_documents USING btree (company_id, status, document_type)`
- `CREATE INDEX billing_documents_customer_id_issued_on_idx ON public.billing_documents USING btree (customer_id, issued_on)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `service: CustomerService?` `@relation(fields: [serviceId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `lines: BillingDocumentLine[]`; `attachments: BillingDocumentAttachment[]`; `obligation: CollectionObligation?`; `statusChangedBy: User?` `@relation("BillingDocumentStatusChangedBy", fields: [statusChangedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### BillingDocumentLine — `billing_document_lines`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `document_id` | `documentId: String` | `uuid` | No | — |
| `concept_id` | `conceptId: String?` | `uuid` | Sí | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `description` | `description: String` | `character varying(240)` | No | — |
| `quantity` | `quantity: Decimal` | `numeric(12,2)` | No | — |
| `unit_price` | `unitPrice: Decimal` | `numeric(12,2)` | No | — |
| `amount` | `amount: Decimal` | `numeric(14,2)` | No | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | `0` |
| `unit_code` | `unitCode: String?` | `character varying(40)` | Sí | — |
| `tax_affectation` | `taxAffectation: String?` | `character varying(20)` | Sí | — |
| `tax_amount` | `taxAmount: Decimal` | `numeric(14,2)` | No | `0` |

Restricciones:

- Clave foránea `billing_document_lines_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `billing_document_lines_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX billing_document_lines_document_id_sort_order_idx ON public.billing_document_lines USING btree (document_id, sort_order)`

Relaciones Prisma: `document: BillingDocument` `@relation(fields: [documentId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### BillingDocumentAttachment — `billing_document_attachments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `document_id` | `documentId: String` | `uuid` | No | — |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `original_name` | `originalName: String` | `character varying(255)` | No | — |
| `storage_key` | `storageKey: String` | `character varying(400)` | No | — |
| `extension` | `extension: String` | `character varying(10)` | No | — |
| `mime_type` | `mimeType: String` | `character varying(120)` | No | — |
| `size_bytes` | `sizeBytes: Int` | `integer` | No | — |
| `version` | `version: Int` | `integer` | No | `1` |
| `is_current` | `isCurrent: Boolean` | `boolean` | No | `true` |
| `uploaded_by_user_id` | `uploadedByUserId: String` | `uuid` | No | — |
| `uploaded_at` | `uploadedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `replaced_at` | `replacedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `billing_document_attachments_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `billing_document_attachments_document_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `billing_document_attachments_uploaded_by_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `billing_document_attachments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX billing_document_attachments_document_idx ON public.billing_document_attachments USING btree (document_id, is_current)`

Relaciones Prisma: `document: BillingDocument` `@relation(fields: [documentId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `uploadedBy: User` `@relation("BillingAttachmentUploadedBy", fields: [uploadedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ReceivedBillingDocument — `received_billing_documents`

Comprobante recibido de proveedor. Independiente de la emisión de COTAS.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `supplier_id` | `supplierId: String` | `uuid` | No | — |
| `document_type` | `documentType: String` | `character varying(40)` | No | `'SALES_RECEIPT'::character varying` |
| `series` | `series: String` | `character varying(20)` | No | — |
| `number` | `number: String` | `character varying(20)` | No | — |
| `full_number` | `fullNumber: String` | `character varying(40)` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `subtotal` | `subtotal: Decimal` | `numeric(14,2)` | No | — |
| `tax_amount` | `taxAmount: Decimal` | `numeric(14,2)` | No | `0` |
| `tax_exempt` | `taxExempt: Decimal` | `numeric(14,2)` | No | `0` |
| `tax_unaffected` | `taxUnaffected: Decimal` | `numeric(14,2)` | No | `0` |
| `total` | `total: Decimal` | `numeric(14,2)` | No | — |
| `received_on` | `receivedOn: DateTime` | `date` | No | — |
| `issued_on` | `issuedOn: DateTime?` | `date` | Sí | — |
| `due_on` | `dueOn: DateTime?` | `date` | Sí | — |
| `concept_summary` | `conceptSummary: String?` | `character varying(240)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `operation_type` | `operationType: String?` | `character varying(40)` | Sí | — |
| `payment_form` | `paymentForm: String?` | `character varying(20)` | Sí | — |
| `payment_method` | `paymentMethod: String?` | `character varying(40)` | Sí | — |
| `payment_term` | `paymentTerm: String?` | `character varying(80)` | Sí | — |
| `payment_reference` | `paymentReference: String?` | `character varying(120)` | Sí | — |
| `party_document_type` | `partyDocumentType: String?` | `character varying(20)` | Sí | — |
| `party_document_number` | `partyDocumentNumber: String?` | `character varying(30)` | Sí | — |
| `party_name` | `partyName: String?` | `character varying(200)` | Sí | — |
| `party_email` | `partyEmail: String?` | `character varying(254)` | Sí | — |
| `party_phone` | `partyPhone: String?` | `character varying(30)` | Sí | — |
| `party_address` | `partyAddress: String?` | `text` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `received_billing_documents_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `received_billing_documents_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `received_billing_documents_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX received_billing_documents_company_idx ON public.received_billing_documents USING btree (company_id, status, received_on)`
- `CREATE INDEX received_billing_documents_supplier_idx ON public.received_billing_documents USING btree (supplier_id, received_on)`
- `CREATE UNIQUE INDEX received_billing_documents_unique ON public.received_billing_documents USING btree (company_id, supplier_id, document_type, series, number)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `supplier: Supplier` `@relation(fields: [supplierId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `lines: ReceivedBillingDocumentLine[]`.

#### ReceivedBillingDocumentLine — `received_billing_document_lines`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `document_id` | `documentId: String` | `uuid` | No | — |
| `description` | `description: String` | `character varying(240)` | No | — |
| `unit_code` | `unitCode: String?` | `character varying(40)` | Sí | — |
| `quantity` | `quantity: Decimal` | `numeric(12,2)` | No | — |
| `unit_price` | `unitPrice: Decimal` | `numeric(12,2)` | No | — |
| `tax_affectation` | `taxAffectation: String?` | `character varying(20)` | Sí | — |
| `tax_amount` | `taxAmount: Decimal` | `numeric(14,2)` | No | `0` |
| `amount` | `amount: Decimal` | `numeric(14,2)` | No | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | `0` |

Restricciones:

- Clave foránea `received_billing_document_lines_doc_fkey`: `FOREIGN KEY (document_id) REFERENCES received_billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `received_billing_document_lines_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX received_billing_document_lines_doc_idx ON public.received_billing_document_lines USING btree (document_id, sort_order)`

Relaciones Prisma: `document: ReceivedBillingDocument` `@relation(fields: [documentId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### CollectionObligation — `collection_obligations`

Obligaciónn de cobranza. No se marca pagada al emitir el documento.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `service_id` | `serviceId: String?` | `uuid` | Sí | — |
| `document_id` | `documentId: String?` | `uuid` | Sí | — |
| `period_label` | `periodLabel: String?` | `character varying(40)` | Sí | — |
| `concept_kind` | `conceptKind: String` | `character varying(40)` | No | `'OTHER'::character varying` |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `original_amount` | `originalAmount: Decimal` | `numeric(14,2)` | No | — |
| `applied_amount` | `appliedAmount: Decimal` | `numeric(14,2)` | No | `0` |
| `balance_amount` | `balanceAmount: Decimal` | `numeric(14,2)` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `issued_on` | `issuedOn: DateTime?` | `date` | Sí | — |
| `due_on` | `dueOn: DateTime?` | `date` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `collection_obligations_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_obligations_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_obligations_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_obligations_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `collection_obligations_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX collection_obligations_company_id_status_currency_idx ON public.collection_obligations USING btree (company_id, status, currency)`
- `CREATE INDEX collection_obligations_customer_id_due_on_idx ON public.collection_obligations USING btree (customer_id, due_on)`
- `CREATE UNIQUE INDEX collection_obligations_document_id_key ON public.collection_obligations USING btree (document_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `service: CustomerService?` `@relation(fields: [serviceId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `document: BillingDocument?` `@relation(fields: [documentId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `payments: CollectionPayment[]`.

#### CollectionPayment — `collection_payments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `obligation_id` | `obligationId: String` | `uuid` | No | — |
| `paid_on` | `paidOn: DateTime` | `date` | No | — |
| `amount` | `amount: Decimal` | `numeric(14,2)` | No | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `method` | `method: String` | `character varying(40)` | No | — |
| `application_kind` | `applicationKind: String` | `character varying(40)` | No | `'PAYMENT'::character varying` |
| `payer_name` | `payerName: String?` | `character varying(150)` | Sí | — |
| `observations` | `observations: String?` | `text` | Sí | — |
| `idempotency_key` | `idempotencyKey: String?` | `uuid` | Sí | — |
| `registered_by_user_id` | `registeredByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `customer_id` | `customerId: String?` | `uuid` | Sí | — |
| `paid_at` | `paidAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `amount_received` | `amountReceived: Decimal?` | `numeric(14,2)` | Sí | — |
| `receiving_account_id` | `receivingAccountId: String?` | `uuid` | Sí | — |
| `evidence_storage_key` | `evidenceStorageKey: String?` | `character varying(400)` | Sí | — |
| `evidence_file_name` | `evidenceFileName: String?` | `character varying(255)` | Sí | — |
| `evidence_mime_type` | `evidenceMimeType: String?` | `character varying(120)` | Sí | — |
| `evidence_size_bytes` | `evidenceSizeBytes: Int?` | `integer` | Sí | — |
| `evidence_uploaded_at` | `evidenceUploadedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'CONFIRMED'::character varying` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `collection_payments_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_payments_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_payments_obligation_id_fkey`: `FOREIGN KEY (obligation_id) REFERENCES collection_obligations(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_payments_receiving_account_id_fkey`: `FOREIGN KEY (receiving_account_id) REFERENCES collection_receiving_accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_payments_registered_by_user_id_fkey`: `FOREIGN KEY (registered_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `collection_payments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX collection_payments_company_id_application_kind_idx ON public.collection_payments USING btree (company_id, application_kind)`
- `CREATE UNIQUE INDEX collection_payments_company_id_idempotency_key_key ON public.collection_payments USING btree (company_id, idempotency_key)`
- `CREATE INDEX collection_payments_customer_id_idx ON public.collection_payments USING btree (customer_id)`
- `CREATE INDEX collection_payments_obligation_id_paid_on_idx ON public.collection_payments USING btree (obligation_id, paid_on)`
- `CREATE INDEX collection_payments_receiving_account_id_idx ON public.collection_payments USING btree (receiving_account_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `customer: Customer?` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `obligation: CollectionObligation` `@relation(fields: [obligationId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `receivingAccount: CollectionReceivingAccount?` `@relation(fields: [receivingAccountId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `registeredBy: User` `@relation("CollectionPaymentRegisteredBy", fields: [registeredByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `charges: CollectionPaymentCharge[]`.

#### CollectionPaymentCharge — `collection_payment_charges`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `payment_id` | `paymentId: String` | `uuid` | No | — |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `charge_type` | `chargeType: String` | `character varying(40)` | No | — |
| `description` | `description: String` | `character varying(200)` | No | — |
| `amount` | `amount: Decimal` | `numeric(14,2)` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `collection_payment_charges_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `collection_payment_charges_payment_id_fkey`: `FOREIGN KEY (payment_id) REFERENCES collection_payments(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `collection_payment_charges_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX collection_payment_charges_company_id_idx ON public.collection_payment_charges USING btree (company_id)`
- `CREATE INDEX collection_payment_charges_payment_id_idx ON public.collection_payment_charges USING btree (payment_id)`

Relaciones Prisma: `payment: CollectionPayment` `@relation(fields: [paymentId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### CollectionReceivingAccount — `collection_receiving_accounts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `account_kind` | `accountKind: String` | `character varying(40)` | No | — |
| `accepted_methods` | `acceptedMethods: Json` | `jsonb` | No | — |
| `requires_account` | `requiresAccount: Boolean` | `boolean` | No | `true` |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `collection_receiving_accounts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `collection_receiving_accounts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX collection_receiving_accounts_company_id_code_key ON public.collection_receiving_accounts USING btree (company_id, code)`
- `CREATE INDEX collection_receiving_accounts_company_id_is_active_idx ON public.collection_receiving_accounts USING btree (company_id, is_active)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `payments: CollectionPayment[]`.

#### CollectionChargeType — `collection_charge_types`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `name` | `name: String` | `character varying(80)` | No | — |
| `is_active` | `isActive: Boolean` | `boolean` | No | `true` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `collection_charge_types_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `collection_charge_types_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX collection_charge_types_company_id_code_key ON public.collection_charge_types USING btree (company_id, code)`
- `CREATE INDEX collection_charge_types_company_id_is_active_idx ON public.collection_charge_types USING btree (company_id, is_active)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### CashHandover — `cash_handovers`

Rendiciónn de efectivo / visto bueno operativo.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `handed_over_on` | `handedOverOn: DateTime` | `date` | No | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `amount` | `amount: Decimal` | `numeric(14,2)` | No | — |
| `handed_by_label` | `handedByLabel: String` | `character varying(150)` | No | — |
| `approved_by_label` | `approvedByLabel: String?` | `character varying(150)` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `observations` | `observations: String?` | `text` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `cash_handovers_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `cash_handovers_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX cash_handovers_company_id_handed_over_on_idx ON public.cash_handovers USING btree (company_id, handed_over_on)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### FlowTemplate — `flow_templates`

Plantilla reutilizable de flujo contractual (sin empresa obligatoria).

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `name` | `name: String` | `character varying(160)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `flow_type` | `flowType: String` | `character varying(40)` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `current_version` | `currentVersion: Int` | `integer` | No | `0` |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `flow_templates_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `flow_templates_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX flow_templates_deleted_at_updated_at_idx ON public.flow_templates USING btree (deleted_at, updated_at)`
- `CREATE INDEX flow_templates_status_flow_type_idx ON public.flow_templates USING btree (status, flow_type)`

Relaciones Prisma: `createdBy: User` `@relation("FlowTemplateCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `versions: FlowTemplateVersion[]`; `contracts: CommercialContract[]`; `processes: ContractualProcess[]`; `instances: ContractFlowInstance[]`.

#### FlowTemplateVersion — `flow_template_versions`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `template_id` | `templateId: String` | `uuid` | No | — |
| `version_number` | `versionNumber: Int` | `integer` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `published_by_user_id` | `publishedByUserId: String?` | `uuid` | Sí | — |
| `published_at` | `publishedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `flow_template_versions_published_by_user_id_fkey`: `FOREIGN KEY (published_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `flow_template_versions_template_id_fkey`: `FOREIGN KEY (template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `flow_template_versions_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX flow_template_versions_template_id_status_idx ON public.flow_template_versions USING btree (template_id, status)`
- `CREATE UNIQUE INDEX flow_template_versions_template_id_version_number_key ON public.flow_template_versions USING btree (template_id, version_number)`

Relaciones Prisma: `template: FlowTemplate` `@relation(fields: [templateId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `publishedBy: User?` `@relation("FlowTemplateVersionPublishedBy", fields: [publishedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `stages: FlowStage[]`; `contracts: CommercialContract[]`; `processes: ContractualProcess[]`; `instances: ContractFlowInstance[]`.

#### FlowStage — `flow_stages`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `template_version_id` | `templateVersionId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `default_responsible_role` | `defaultResponsibleRole: String?` | `character varying(80)` | Sí | — |
| `position` | `position: Int` | `integer` | No | — |
| `advance_rule` | `advanceRule: String` | `character varying(40)` | No | `'ALL_REQUIREMENTS'::character varying` |
| `approval_mode` | `approvalMode: String?` | `character varying(40)` | Sí | — |
| `published_status` | `publishedStatus: String` | `character varying(40)` | No | `'DRAFT'::character varying` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `flow_stages_template_version_id_fkey`: `FOREIGN KEY (template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `flow_stages_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX flow_stages_template_version_id_position_idx ON public.flow_stages USING btree (template_version_id, "position")`

Relaciones Prisma: `templateVersion: FlowTemplateVersion` `@relation(fields: [templateVersionId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `blocks: FlowStageBlock[]`.

#### FlowStageBlock — `flow_stage_blocks`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `stage_id` | `stageId: String` | `uuid` | No | — |
| `block_type` | `blockType: String` | `character varying(40)` | No | — |
| `title` | `title: String?` | `character varying(160)` | Sí | — |
| `position` | `position: Int` | `integer` | No | — |
| `configuration` | `configuration: Json` | `jsonb` | No | `'{}'::jsonb` |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `flow_stage_blocks_stage_id_fkey`: `FOREIGN KEY (stage_id) REFERENCES flow_stages(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `flow_stage_blocks_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX flow_stage_blocks_stage_id_position_idx ON public.flow_stage_blocks USING btree (stage_id, "position")`

Relaciones Prisma: `stage: FlowStage` `@relation(fields: [stageId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### CommercialContract — `commercial_contracts`

Registro comercial de contratos, adendas y órdenes de servicio.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `contract_number` | `contractNumber: String` | `character varying(80)` | No | — |
| `registration_date` | `registrationDate: DateTime` | `date` | No | — |
| `document_type` | `documentType: String` | `character varying(40)` | No | — |
| `service_order_number` | `serviceOrderNumber: String?` | `character varying(80)` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'ACTIVE'::character varying` |
| `counterparty_name` | `counterpartyName: String?` | `character varying(200)` | Sí | — |
| `object_description` | `objectDescription: String?` | `text` | Sí | — |
| `amount` | `amount: Decimal?` | `numeric(14,2)` | Sí | — |
| `currency` | `currency: String?` | `character varying(3)` | Sí | — |
| `internal_owner_label` | `internalOwnerLabel: String?` | `character varying(150)` | Sí | — |
| `effective_start_date` | `effectiveStartDate: DateTime?` | `date` | Sí | — |
| `expiration_date` | `expirationDate: DateTime?` | `date` | Sí | — |
| `document_references` | `documentReferences: String?` | `text` | Sí | — |
| `internal_notes` | `internalNotes: String?` | `text` | Sí | — |
| `flow_template_id` | `flowTemplateId: String?` | `uuid` | Sí | — |
| `flow_template_version_id` | `flowTemplateVersionId: String?` | `uuid` | Sí | — |
| `flow_linked_at` | `flowLinkedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `flow_linked_by_user_id` | `flowLinkedByUserId: String?` | `uuid` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `commercial_contracts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_contracts_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_contracts_flow_linked_by_user_id_fkey`: `FOREIGN KEY (flow_linked_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_contracts_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_contracts_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `commercial_contracts_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `commercial_contracts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX commercial_contracts_company_id_contract_number_key ON public.commercial_contracts USING btree (company_id, contract_number)`
- `CREATE INDEX commercial_contracts_company_id_status_document_type_idx ON public.commercial_contracts USING btree (company_id, status, document_type)`
- `CREATE INDEX commercial_contracts_deleted_at_created_at_idx ON public.commercial_contracts USING btree (deleted_at, created_at)`
- `CREATE INDEX commercial_contracts_expiration_date_idx ON public.commercial_contracts USING btree (expiration_date)`
- `CREATE INDEX commercial_contracts_flow_template_id_idx ON public.commercial_contracts USING btree (flow_template_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowTemplate: FlowTemplate?` `@relation(fields: [flowTemplateId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowTemplateVersion: FlowTemplateVersion?` `@relation(fields: [flowTemplateVersionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("CommercialContractCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("CommercialContractUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowLinkedBy: User?` `@relation("CommercialContractFlowLinkedBy", fields: [flowLinkedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowInstance: ContractFlowInstance?`; `files: CommercialContractFile[]`.

#### CommercialContractFile — `commercial_contract_files`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `contract_id` | `contractId: String` | `uuid` | No | — |
| `original_name` | `originalName: String` | `character varying(255)` | No | — |
| `stored_name` | `storedName: String` | `character varying(255)` | No | — |
| `mime_type` | `mimeType: String` | `character varying(120)` | No | — |
| `size_bytes` | `sizeBytes: Int` | `integer` | No | — |
| `storage_path` | `storagePath: String` | `text` | No | — |
| `uploaded_by_user_id` | `uploadedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `commercial_contract_files_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES commercial_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `commercial_contract_files_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `commercial_contract_files_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX commercial_contract_files_contract_id_deleted_at_idx ON public.commercial_contract_files USING btree (contract_id, deleted_at)`

Relaciones Prisma: `contract: CommercialContract` `@relation(fields: [contractId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `uploadedBy: User` `@relation("CommercialContractFileUploadedBy", fields: [uploadedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ContractualProcess — `contractual_processes`

Proceso precontractual. No es un contrato formal.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `record_status` | `recordStatus: String` | `character varying(40)` | No | `'OPEN'::character varying` |
| `counterparty_type` | `counterpartyType: String` | `character varying(40)` | No | — |
| `counterparty_name` | `counterpartyName: String` | `character varying(200)` | No | — |
| `document_number` | `documentNumber: String` | `character varying(20)` | No | — |
| `contact_name` | `contactName: String?` | `character varying(150)` | Sí | — |
| `contact_email` | `contactEmail: String?` | `character varying(254)` | Sí | — |
| `contact_phone` | `contactPhone: String?` | `character varying(40)` | Sí | — |
| `object_description` | `objectDescription: String` | `character varying(400)` | No | — |
| `initial_notes` | `initialNotes: String?` | `text` | Sí | — |
| `priority` | `priority: String` | `character varying(20)` | No | `'NORMAL'::character varying` |
| `start_date` | `startDate: DateTime` | `date` | No | — |
| `flow_template_id` | `flowTemplateId: String` | `uuid` | No | — |
| `flow_template_version_id` | `flowTemplateVersionId: String` | `uuid` | No | — |
| `flow_linked_at` | `flowLinkedAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `flow_status_at_link` | `flowStatusAtLink: String` | `character varying(40)` | No | — |
| `current_owner_label` | `currentOwnerLabel: String?` | `character varying(150)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `contractual_processes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contractual_processes_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contractual_processes_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contractual_processes_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contractual_processes_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `contractual_processes_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX contractual_processes_code_key ON public.contractual_processes USING btree (code)`
- `CREATE INDEX contractual_processes_company_id_record_status_idx ON public.contractual_processes USING btree (company_id, record_status)`
- `CREATE INDEX contractual_processes_deleted_at_created_at_idx ON public.contractual_processes USING btree (deleted_at, created_at)`
- `CREATE INDEX contractual_processes_flow_template_id_idx ON public.contractual_processes USING btree (flow_template_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowTemplate: FlowTemplate` `@relation(fields: [flowTemplateId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowTemplateVersion: FlowTemplateVersion` `@relation(fields: [flowTemplateVersionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("ContractualProcessCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("ContractualProcessUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `owners: ContractualProcessOwner[]`; `flowInstance: ContractFlowInstance?`.

#### ContractualProcessOwner — `contractual_process_owners`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `process_id` | `processId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `contractual_process_owners_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contractual_process_owners_process_id_fkey`: `FOREIGN KEY (process_id) REFERENCES contractual_processes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `contractual_process_owners_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX contractual_process_owners_employee_id_idx ON public.contractual_process_owners USING btree (employee_id)`
- `CREATE UNIQUE INDEX contractual_process_owners_process_id_employee_id_key ON public.contractual_process_owners USING btree (process_id, employee_id)`

Relaciones Prisma: `process: ContractualProcess` `@relation(fields: [processId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ContractFlowInstance — `contract_flow_instances`

Instancia operativa del flujo vinculada a un contrato o a un proceso precontractual.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `contract_id` | `contractId: String?` | `uuid` | Sí | — |
| `flow_template_id` | `flowTemplateId: String` | `uuid` | No | — |
| `flow_template_version_id` | `flowTemplateVersionId: String` | `uuid` | No | — |
| `status` | `status: String` | `character varying(40)` | No | `'IN_PROGRESS'::character varying` |
| `started_at` | `startedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `completed_at` | `completedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `process_id` | `processId: String?` | `uuid` | Sí | — |

Restricciones:

- CHECK `contract_flow_instances_owner_chk`: `CHECK ((((contract_id IS NOT NULL) AND (process_id IS NULL)) OR ((contract_id IS NULL) AND (process_id IS NOT NULL))))`
- Clave foránea `contract_flow_instances_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES commercial_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `contract_flow_instances_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contract_flow_instances_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contract_flow_instances_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contract_flow_instances_process_id_fkey`: `FOREIGN KEY (process_id) REFERENCES contractual_processes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `contract_flow_instances_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX contract_flow_instances_contract_id_key ON public.contract_flow_instances USING btree (contract_id)`
- `CREATE INDEX contract_flow_instances_flow_template_id_idx ON public.contract_flow_instances USING btree (flow_template_id)`
- `CREATE UNIQUE INDEX contract_flow_instances_process_id_key ON public.contract_flow_instances USING btree (process_id)`
- `CREATE INDEX contract_flow_instances_status_idx ON public.contract_flow_instances USING btree (status)`

Relaciones Prisma: `contract: CommercialContract?` `@relation(fields: [contractId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `process: ContractualProcess?` `@relation(fields: [processId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `flowTemplate: FlowTemplate` `@relation(fields: [flowTemplateId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `flowTemplateVersion: FlowTemplateVersion` `@relation(fields: [flowTemplateVersionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("ContractFlowInstanceCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `stages: ContractFlowStage[]`; `events: ContractFlowEvent[]`.

#### ContractFlowStage — `contract_flow_stages`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `instance_id` | `instanceId: String` | `uuid` | No | — |
| `source_template_stage_id` | `sourceTemplateStageId: String?` | `uuid` | Sí | — |
| `sequence` | `sequence: Int` | `integer` | No | — |
| `name` | `name: String` | `character varying(160)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `default_responsible_role` | `defaultResponsibleRole: String?` | `character varying(80)` | Sí | — |
| `advance_rule` | `advanceRule: String` | `character varying(40)` | No | — |
| `approval_mode` | `approvalMode: String?` | `character varying(40)` | Sí | — |
| `status` | `status: String` | `character varying(40)` | No | `'PENDING'::character varying` |
| `definition_json` | `definitionJson: Json` | `jsonb` | No | — |
| `execution_json` | `executionJson: Json` | `jsonb` | No | `'{}'::jsonb` |
| `started_at` | `startedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `due_at` | `dueAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `completed_at` | `completedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `completed_by_user_id` | `completedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `contract_flow_stages_completed_by_user_id_fkey`: `FOREIGN KEY (completed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contract_flow_stages_instance_id_fkey`: `FOREIGN KEY (instance_id) REFERENCES contract_flow_instances(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `contract_flow_stages_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX contract_flow_stages_instance_id_sequence_key ON public.contract_flow_stages USING btree (instance_id, sequence)`
- `CREATE INDEX contract_flow_stages_instance_id_status_idx ON public.contract_flow_stages USING btree (instance_id, status)`

Relaciones Prisma: `instance: ContractFlowInstance` `@relation(fields: [instanceId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `completedBy: User?` `@relation("ContractFlowStageCompletedBy", fields: [completedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `events: ContractFlowEvent[]`.

#### ContractFlowEvent — `contract_flow_events`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `instance_id` | `instanceId: String` | `uuid` | No | — |
| `stage_id` | `stageId: String?` | `uuid` | Sí | — |
| `event_type` | `eventType: String` | `character varying(80)` | No | — |
| `description` | `description: String` | `text` | No | — |
| `metadata` | `metadata: Json` | `jsonb` | No | `'{}'::jsonb` |
| `actor_user_id` | `actorUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `contract_flow_events_actor_user_id_fkey`: `FOREIGN KEY (actor_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `contract_flow_events_instance_id_fkey`: `FOREIGN KEY (instance_id) REFERENCES contract_flow_instances(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `contract_flow_events_stage_id_fkey`: `FOREIGN KEY (stage_id) REFERENCES contract_flow_stages(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave primaria `contract_flow_events_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX contract_flow_events_instance_id_created_at_idx ON public.contract_flow_events USING btree (instance_id, created_at)`
- `CREATE INDEX contract_flow_events_stage_id_created_at_idx ON public.contract_flow_events USING btree (stage_id, created_at)`

Relaciones Prisma: `instance: ContractFlowInstance` `@relation(fields: [instanceId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `stage: ContractFlowStage?` `@relation(fields: [stageId], references: [id], onDelete: SetNull, onUpdate: Restrict)`; `actor: User` `@relation("ContractFlowEventActor", fields: [actorUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### Activity — `activities`

Programación del Centro de actividad (recordatorios y avisos).

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `title` | `title: String` | `character varying(200)` | No | — |
| `description` | `description: String?` | `text` | Sí | — |
| `category` | `category: String` | `character varying(40)` | No | `'MANUAL'::character varying` |
| `priority` | `priority: String` | `character varying(20)` | No | `'NORMAL'::character varying` |
| `start_at` | `startAt: DateTime` | `timestamp with time zone` | No | — |
| `all_day` | `allDay: Boolean` | `boolean` | No | `false` |
| `timezone` | `timezone: String` | `character varying(64)` | No | `'America/Lima'::character varying` |
| `recurrence_rule` | `recurrenceRule: String` | `character varying(40)` | No | `'NONE'::character varying` |
| `recurrence_until` | `recurrenceUntil: DateTime?` | `date` | Sí | — |
| `responsible_area_id` | `responsibleAreaId: String?` | `uuid` | Sí | — |
| `responsible_area_label` | `responsibleAreaLabel: String?` | `character varying(120)` | Sí | — |
| `audience_type` | `audienceType: String` | `character varying(20)` | No | `'STAFF'::character varying` |
| `recipient_mode` | `recipientMode: String` | `character varying(20)` | No | `'INDIVIDUAL'::character varying` |
| `segment_resolution` | `segmentResolution: String` | `character varying(20)` | No | `'FIXED'::character varying` |
| `source_type` | `sourceType: String` | `character varying(20)` | No | `'MANUAL'::character varying` |
| `source_module` | `sourceModule: String?` | `character varying(40)` | Sí | — |
| `source_record_id` | `sourceRecordId: String?` | `uuid` | Sí | — |
| `source_record_label` | `sourceRecordLabel: String?` | `character varying(200)` | Sí | — |
| `source_scope` | `sourceScope: String` | `character varying(20)` | No | `'NONE'::character varying` |
| `source_filters_json` | `sourceFiltersJson: Json` | `jsonb` | No | `'{}'::jsonb` |
| `recipient_filters_json` | `recipientFiltersJson: Json` | `jsonb` | No | `'{}'::jsonb` |
| `status` | `status: String` | `character varying(20)` | No | `'PENDING'::character varying` |
| `email_subject` | `emailSubject: String?` | `character varying(250)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `updatedAt: DateTime` | `timestamp with time zone` | No | `now()` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp with time zone` | Sí | — |

Restricciones:

- Clave foránea `activities_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `activities_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `activities_responsible_area_id_fkey`: `FOREIGN KEY (responsible_area_id) REFERENCES company_areas(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave foránea `activities_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `activities_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX activities_category_idx ON public.activities USING btree (category)`
- `CREATE INDEX activities_company_start_idx ON public.activities USING btree (company_id, start_at)`
- `CREATE INDEX activities_company_status_idx ON public.activities USING btree (company_id, status)`
- `CREATE INDEX activities_deleted_at_idx ON public.activities USING btree (deleted_at)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `responsibleArea: CompanyArea?` `@relation(fields: [responsibleAreaId], references: [id], onDelete: SetNull, onUpdate: Restrict)`; `createdBy: User` `@relation("ActivityCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("ActivityUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `recipients: ActivityRecipient[]`; `segments: ActivitySegment[]`; `channels: ActivityChannel[]`; `reminders: ActivityReminder[]`; `deliveries: ActivityNotificationDelivery[]`.

#### ActivityRecipient — `activity_recipients`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `activity_id` | `activityId: String` | `uuid` | No | — |
| `recipient_type` | `recipientType: String` | `character varying(20)` | No | — |
| `recipient_id` | `recipientId: String?` | `uuid` | Sí | — |
| `display_name` | `displayName: String` | `character varying(200)` | No | — |
| `email` | `email: String?` | `character varying(254)` | Sí | — |
| `role_label` | `roleLabel: String?` | `character varying(120)` | Sí | — |
| `area_label` | `areaLabel: String?` | `character varying(120)` | Sí | — |
| `delivery_status` | `deliveryStatus: String` | `character varying(20)` | No | `'PENDING'::character varying` |
| `read_at` | `readAt: DateTime?` | `timestamp with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `activity_recipients_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `activity_recipients_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX activity_recipients_activity_idx ON public.activity_recipients USING btree (activity_id)`
- `CREATE INDEX activity_recipients_lookup_idx ON public.activity_recipients USING btree (recipient_type, recipient_id)`

Relaciones Prisma: `activity: Activity` `@relation(fields: [activityId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `deliveries: ActivityNotificationDelivery[]`.

#### ActivitySegment — `activity_segments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `activity_id` | `activityId: String` | `uuid` | No | — |
| `target_type` | `targetType: String` | `character varying(20)` | No | — |
| `module` | `module: String?` | `character varying(40)` | Sí | — |
| `scope_type` | `scopeType: String` | `character varying(20)` | No | — |
| `filters_json` | `filtersJson: Json` | `jsonb` | No | `'{}'::jsonb` |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `activity_segments_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `activity_segments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX activity_segments_activity_idx ON public.activity_segments USING btree (activity_id)`

Relaciones Prisma: `activity: Activity` `@relation(fields: [activityId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### ActivityChannel — `activity_channels`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `activity_id` | `activityId: String` | `uuid` | No | — |
| `channel_type` | `channelType: String` | `character varying(20)` | No | — |
| `enabled` | `enabled: Boolean` | `boolean` | No | `true` |
| `configuration_json` | `configurationJson: Json` | `jsonb` | No | `'{}'::jsonb` |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `activity_channels_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `activity_channels_pkey`: `PRIMARY KEY (id)`
- Única `activity_channels_unique`: `UNIQUE (activity_id, channel_type)`

Relaciones Prisma: `activity: Activity` `@relation(fields: [activityId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### ActivityReminder — `activity_reminders`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `activity_id` | `activityId: String` | `uuid` | No | — |
| `lead_minutes` | `leadMinutes: Int` | `integer` | No | — |
| `scheduled_at` | `scheduledAt: DateTime` | `timestamp with time zone` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'SCHEDULED'::character varying` |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `activity_reminders_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `activity_reminders_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX activity_reminders_activity_idx ON public.activity_reminders USING btree (activity_id)`
- `CREATE INDEX activity_reminders_schedule_idx ON public.activity_reminders USING btree (status, scheduled_at)`

Relaciones Prisma: `activity: Activity` `@relation(fields: [activityId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `deliveries: ActivityNotificationDelivery[]`.

#### UserNotification — `user_notifications`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String?` | `uuid` | Sí | — |
| `recipient_user_id` | `recipientUserId: String` | `uuid` | No | — |
| `event_type` | `eventType: String` | `character varying(80)` | No | — |
| `category` | `category: String` | `character varying(40)` | No | — |
| `title` | `title: String` | `character varying(200)` | No | — |
| `message` | `message: String` | `text` | No | — |
| `source_module` | `sourceModule: String` | `character varying(40)` | No | — |
| `entity_type` | `entityType: String?` | `character varying(80)` | Sí | — |
| `entity_id` | `entityId: String?` | `uuid` | Sí | — |
| `priority` | `priority: String` | `character varying(20)` | No | `'normal'::character varying` |
| `is_read` | `isRead: Boolean` | `boolean` | No | `false` |
| `read_at` | `readAt: DateTime?` | `timestamp with time zone` | Sí | — |
| `source_audit_id` | `sourceAuditId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `user_notifications_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `user_notifications_recipient_user_id_fkey`: `FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `user_notifications_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX user_notifications_audit_recipient_uidx ON public.user_notifications USING btree (source_audit_id, recipient_user_id) WHERE (source_audit_id IS NOT NULL)`
- `CREATE INDEX user_notifications_company_idx ON public.user_notifications USING btree (company_id, created_at DESC)`
- `CREATE INDEX user_notifications_recipient_created_idx ON public.user_notifications USING btree (recipient_user_id, created_at DESC)`
- `CREATE INDEX user_notifications_recipient_read_idx ON public.user_notifications USING btree (recipient_user_id, is_read, created_at DESC)`

Relaciones Prisma: `company: Company?` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `recipient: User` `@relation(fields: [recipientUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### ActivityNotificationDelivery — `activity_notification_deliveries`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `activity_id` | `activityId: String` | `uuid` | No | — |
| `recipient_id` | `recipientId: String?` | `uuid` | Sí | — |
| `reminder_id` | `reminderId: String?` | `uuid` | Sí | — |
| `channel` | `channel: String` | `character varying(20)` | No | — |
| `scheduled_at` | `scheduledAt: DateTime` | `timestamp with time zone` | No | — |
| `sent_at` | `sentAt: DateTime?` | `timestamp with time zone` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | `'SCHEDULED'::character varying` |
| `attempts` | `attempts: Int` | `integer` | No | `0` |
| `error_message` | `errorMessage: String?` | `text` | Sí | — |
| `idempotency_key` | `idempotencyKey: String` | `character varying(120)` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp with time zone` | No | `now()` |

Restricciones:

- Clave foránea `activity_notification_deliveries_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `activity_notification_deliveries_recipient_id_fkey`: `FOREIGN KEY (recipient_id) REFERENCES activity_recipients(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave foránea `activity_notification_deliveries_reminder_id_fkey`: `FOREIGN KEY (reminder_id) REFERENCES activity_reminders(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave primaria `activity_notification_deliveries_pkey`: `PRIMARY KEY (id)`
- Única `activity_notification_deliveries_idempotency`: `UNIQUE (idempotency_key)`

Índices adicionales:

- `CREATE INDEX activity_deliveries_activity_idx ON public.activity_notification_deliveries USING btree (activity_id)`
- `CREATE INDEX activity_deliveries_schedule_idx ON public.activity_notification_deliveries USING btree (status, scheduled_at)`

Relaciones Prisma: `activity: Activity` `@relation(fields: [activityId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `recipient: ActivityRecipient?` `@relation(fields: [recipientId], references: [id], onDelete: SetNull, onUpdate: Restrict)`; `reminder: ActivityReminder?` `@relation(fields: [reminderId], references: [id], onDelete: SetNull, onUpdate: Restrict)`.

#### WhatsAppSession — `whatsapp_sessions`

Sesión de WhatsApp vinculada mediante Baileys. El frontend solo consulta estado e identificador.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `label` | `label: String` | `character varying(120)` | No | — |
| `session_name` | `sessionName: String` | `character varying(80)` | No | — |
| `phone_e164` | `phoneE164: String?` | `character varying(20)` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | `'DISCONNECTED'::character varying` |
| `last_error` | `lastError: String?` | `text` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `whatsapp_sessions_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `whatsapp_sessions_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX whatsapp_sessions_company_id_session_name_key ON public.whatsapp_sessions USING btree (company_id, session_name)`
- `CREATE INDEX whatsapp_sessions_company_id_status_idx ON public.whatsapp_sessions USING btree (company_id, status)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `rules: CustomerReminderRule[]`; `dispatches: CustomerReminderDispatch[]`.

#### CustomerReminderRule — `customer_reminder_rules`

Regla de recordatorio automático de clientes por WhatsApp.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `name` | `name: String` | `character varying(120)` | No | — |
| `description` | `description: String?` | `character varying(240)` | Sí | — |
| `event_code` | `eventCode: String` | `character varying(40)` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'ACTIVE'::character varying` |
| `whatsapp_session_id` | `whatsappSessionId: String` | `uuid` | No | — |
| `recipient_mode` | `recipientMode: String` | `character varying(20)` | No | — |
| `audience_type` | `audienceType: String?` | `character varying(20)` | Sí | — |
| `audience_filters` | `audienceFilters: Json` | `jsonb` | No | `'{}'::jsonb` |
| `message_body` | `messageBody: String` | `text` | No | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `customer_reminder_rules_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_rules_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_rules_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_rules_whatsapp_session_id_fkey`: `FOREIGN KEY (whatsapp_session_id) REFERENCES whatsapp_sessions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `customer_reminder_rules_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX customer_reminder_rules_company_id_status_deleted_at_idx ON public.customer_reminder_rules USING btree (company_id, status, deleted_at)`
- `CREATE INDEX customer_reminder_rules_whatsapp_session_id_idx ON public.customer_reminder_rules USING btree (whatsapp_session_id)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `whatsappSession: WhatsAppSession` `@relation(fields: [whatsappSessionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("ReminderRuleCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("ReminderRuleUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `moments: CustomerReminderMoment[]`; `recipients: CustomerReminderRecipient[]`; `dispatches: CustomerReminderDispatch[]`.

#### CustomerReminderMoment — `customer_reminder_moments`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `rule_id` | `ruleId: String` | `uuid` | No | — |
| `sequence` | `sequence: Int` | `integer` | No | — |
| `amount` | `amount: Int` | `integer` | No | — |
| `unit` | `unit: String` | `character varying(10)` | No | — |
| `direction` | `direction: String` | `character varying(10)` | No | — |

Restricciones:

- Clave foránea `customer_reminder_moments_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `customer_reminder_moments_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX customer_reminder_moments_rule_id_amount_unit_direction_key ON public.customer_reminder_moments USING btree (rule_id, amount, unit, direction)`
- `CREATE UNIQUE INDEX customer_reminder_moments_rule_id_sequence_key ON public.customer_reminder_moments USING btree (rule_id, sequence)`

Relaciones Prisma: `rule: CustomerReminderRule` `@relation(fields: [ruleId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `dispatches: CustomerReminderDispatch[]`.

#### CustomerReminderRecipient — `customer_reminder_recipients`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `rule_id` | `ruleId: String` | `uuid` | No | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |

Restricciones:

- Clave foránea `customer_reminder_recipients_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_recipients_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `customer_reminder_recipients_pkey`: `PRIMARY KEY (rule_id, customer_id)`

Índices adicionales:

- `CREATE INDEX customer_reminder_recipients_customer_id_idx ON public.customer_reminder_recipients USING btree (customer_id)`

Relaciones Prisma: `rule: CustomerReminderRule` `@relation(fields: [ruleId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### CustomerReminderDispatch — `customer_reminder_dispatches`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `rule_id` | `ruleId: String` | `uuid` | No | — |
| `moment_id` | `momentId: String?` | `uuid` | Sí | — |
| `customer_id` | `customerId: String` | `uuid` | No | — |
| `whatsapp_session_id` | `whatsappSessionId: String` | `uuid` | No | — |
| `source_type` | `sourceType: String` | `character varying(40)` | No | — |
| `source_id` | `sourceId: String` | `uuid` | No | — |
| `event_date` | `eventDate: DateTime` | `date` | No | — |
| `scheduled_at` | `scheduledAt: DateTime` | `timestamp(6) with time zone` | No | — |
| `next_attempt_at` | `nextAttemptAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `status` | `status: String` | `character varying(20)` | No | `'PENDING'::character varying` |
| `skip_reason` | `skipReason: String?` | `character varying(80)` | Sí | — |
| `error_message` | `errorMessage: String?` | `text` | Sí | — |
| `provider_response` | `providerResponse: String?` | `text` | Sí | — |
| `attempts` | `attempts: Int` | `integer` | No | `0` |
| `sent_at` | `sentAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `idempotency_key` | `idempotencyKey: String` | `character varying(180)` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `customer_reminder_dispatches_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_dispatches_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_dispatches_moment_id_fkey`: `FOREIGN KEY (moment_id) REFERENCES customer_reminder_moments(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- Clave foránea `customer_reminder_dispatches_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `customer_reminder_dispatches_whatsapp_session_id_fkey`: `FOREIGN KEY (whatsapp_session_id) REFERENCES whatsapp_sessions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `customer_reminder_dispatches_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX customer_reminder_dispatches_company_id_sent_at_idx ON public.customer_reminder_dispatches USING btree (company_id, sent_at)`
- `CREATE UNIQUE INDEX customer_reminder_dispatches_idempotency_key_key ON public.customer_reminder_dispatches USING btree (idempotency_key)`
- `CREATE INDEX customer_reminder_dispatches_rule_id_status_idx ON public.customer_reminder_dispatches USING btree (rule_id, status)`
- `CREATE INDEX customer_reminder_dispatches_status_scheduled_at_idx ON public.customer_reminder_dispatches USING btree (status, scheduled_at)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `rule: CustomerReminderRule` `@relation(fields: [ruleId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `moment: CustomerReminderMoment?` `@relation(fields: [momentId], references: [id], onDelete: SetNull, onUpdate: Restrict)`; `customer: Customer` `@relation(fields: [customerId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `whatsappSession: WhatsAppSession` `@relation(fields: [whatsappSessionId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### EmployeeFile — `employee_files`

Archivo adjunto de la ficha de personal. Máximo cinco archivos vigentes por registro.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `original_name` | `originalName: String` | `character varying(255)` | No | — |
| `stored_name` | `storedName: String` | `character varying(255)` | No | — |
| `mime_type` | `mimeType: String` | `character varying(120)` | No | — |
| `size_bytes` | `sizeBytes: Int` | `integer` | No | — |
| `storage_path` | `storagePath: String` | `text` | No | — |
| `uploaded_by_user_id` | `uploadedByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `deleted_at` | `deletedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |

Restricciones:

- Clave foránea `employee_files_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `employee_files_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `employee_files_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX employee_files_employee_id_deleted_at_idx ON public.employee_files USING btree (employee_id, deleted_at)`

Relaciones Prisma: `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `uploadedBy: User` `@relation("EmployeeFileUploadedBy", fields: [uploadedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

#### PayrollSettlement — `payroll_settlements`

Liquidación de pago de un trabajador en un periodo.

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `employee_id` | `employeeId: String` | `uuid` | No | — |
| `code` | `code: String` | `character varying(40)` | No | — |
| `period_year` | `periodYear: Int` | `integer` | No | — |
| `period_month` | `periodMonth: Int` | `integer` | No | — |
| `period_type` | `periodType: String` | `character varying(20)` | No | — |
| `period_half` | `periodHalf: String?` | `character varying(20)` | Sí | — |
| `period_start` | `periodStart: DateTime` | `date` | No | — |
| `period_end` | `periodEnd: DateTime` | `date` | No | — |
| `admission_date_snapshot` | `admissionDateSnapshot: DateTime?` | `date` | Sí | — |
| `payment_date` | `paymentDate: DateTime?` | `date` | Sí | — |
| `paid_on` | `paidOn: DateTime?` | `date` | Sí | — |
| `currency` | `currency: String` | `character varying(3)` | No | — |
| `work_schedule_snapshot` | `workScheduleSnapshot: String?` | `text` | Sí | — |
| `daily_rate` | `dailyRate: Decimal?` | `numeric(12,2)` | Sí | — |
| `hourly_rate` | `hourlyRate: Decimal?` | `numeric(12,2)` | Sí | — |
| `total_earnings` | `totalEarnings: Decimal` | `numeric(12,2)` | No | — |
| `total_deductions` | `totalDeductions: Decimal` | `numeric(12,2)` | No | — |
| `net_amount` | `netAmount: Decimal` | `numeric(12,2)` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'DRAFT'::character varying` |
| `observations` | `observations: String?` | `text` | Sí | — |
| `complementary` | `complementary: Boolean` | `boolean` | No | `false` |
| `justification` | `justification: String?` | `text` | Sí | — |
| `employee_name_snapshot` | `employeeNameSnapshot: String` | `character varying(260)` | No | — |
| `document_type_snapshot` | `documentTypeSnapshot: String` | `character varying(20)` | No | — |
| `document_number_snapshot` | `documentNumberSnapshot: String` | `character varying(30)` | No | — |
| `company_name_snapshot` | `companyNameSnapshot: String` | `character varying(200)` | No | — |
| `job_title_snapshot` | `jobTitleSnapshot: String` | `character varying(120)` | No | — |
| `area_name_snapshot` | `areaNameSnapshot: String?` | `character varying(120)` | Sí | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `updated_by_user_id` | `updatedByUserId: String?` | `uuid` | Sí | — |
| `paid_by_user_id` | `paidByUserId: String?` | `uuid` | Sí | — |
| `paid_at` | `paidAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `paid_note` | `paidNote: String?` | `text` | Sí | — |
| `voided_at` | `voidedAt: DateTime?` | `timestamp(6) with time zone` | Sí | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |
| `updated_at` | `updatedAt: DateTime` | `timestamp(6) with time zone` | No | `(Prisma @updatedAt)` |

Restricciones:

- Clave foránea `payroll_settlements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `payroll_settlements_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `payroll_settlements_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `payroll_settlements_paid_by_user_id_fkey`: `FOREIGN KEY (paid_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `payroll_settlements_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `payroll_settlements_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE UNIQUE INDEX payroll_settlements_company_id_code_key ON public.payroll_settlements USING btree (company_id, code)`
- `CREATE INDEX payroll_settlements_company_id_payment_date_idx ON public.payroll_settlements USING btree (company_id, payment_date)`
- `CREATE INDEX payroll_settlements_company_id_period_year_period_month_status_ ON public.payroll_settlements USING btree (company_id, period_year, period_month, status)`
- `CREATE INDEX payroll_settlements_employee_id_period_year_period_month_idx ON public.payroll_settlements USING btree (employee_id, period_year, period_month)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `employee: Employee` `@relation(fields: [employeeId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("PayrollSettlementCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `updatedBy: User?` `@relation("PayrollSettlementUpdatedBy", fields: [updatedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `paidBy: User?` `@relation("PayrollSettlementPaidBy", fields: [paidByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `concepts: PayrollConcept[]`; `cashItems: CashBoxRequestItem[]`.

#### PayrollConcept — `payroll_concepts`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `settlement_id` | `settlementId: String` | `uuid` | No | — |
| `concept_type` | `conceptType: String` | `character varying(20)` | No | — |
| `description` | `description: String` | `character varying(200)` | No | — |
| `quantity` | `quantity: Decimal?` | `numeric(12,2)` | Sí | — |
| `unit` | `unit: String?` | `character varying(40)` | Sí | — |
| `unit_amount` | `unitAmount: Decimal?` | `numeric(12,2)` | Sí | — |
| `line_amount` | `lineAmount: Decimal` | `numeric(12,2)` | No | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `payroll_concepts_settlement_id_fkey`: `FOREIGN KEY (settlement_id) REFERENCES payroll_settlements(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave primaria `payroll_concepts_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX payroll_concepts_settlement_id_concept_type_sort_order_idx ON public.payroll_concepts USING btree (settlement_id, concept_type, sort_order)`

Relaciones Prisma: `settlement: PayrollSettlement` `@relation(fields: [settlementId], references: [id], onDelete: Cascade, onUpdate: Restrict)`.

#### CashBoxRequest — `cash_box_requests`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `company_id` | `companyId: String` | `uuid` | No | — |
| `request_number` | `requestNumber: String` | `character varying(40)` | No | — |
| `administrative_unit` | `administrativeUnit: String` | `character varying(200)` | No | — |
| `fund_responsible` | `fundResponsible: String` | `character varying(200)` | No | — |
| `request_date` | `requestDate: DateTime` | `date` | No | — |
| `period_label` | `periodLabel: String` | `character varying(80)` | No | — |
| `request_description` | `requestDescription: String` | `character varying(300)` | No | — |
| `status` | `status: String` | `character varying(20)` | No | `'ISSUED'::character varying` |
| `total_amount` | `totalAmount: Decimal` | `numeric(12,2)` | No | — |
| `created_by_user_id` | `createdByUserId: String` | `uuid` | No | — |
| `created_at` | `createdAt: DateTime` | `timestamp(6) with time zone` | No | `CURRENT_TIMESTAMP` |

Restricciones:

- Clave foránea `cash_box_requests_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave foránea `cash_box_requests_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `cash_box_requests_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX cash_box_requests_company_id_request_date_idx ON public.cash_box_requests USING btree (company_id, request_date)`
- `CREATE UNIQUE INDEX cash_box_requests_company_id_request_number_key ON public.cash_box_requests USING btree (company_id, request_number)`

Relaciones Prisma: `company: Company` `@relation(fields: [companyId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `createdBy: User` `@relation("CashBoxRequestCreatedBy", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)`; `items: CashBoxRequestItem[]`.

#### CashBoxRequestItem — `cash_box_request_items`

| Columna PostgreSQL | Campo Prisma | Tipo SQL | Nulo | Valor predeterminado SQL |
|---|---|---|---|---|
| `id` | `id: String` | `uuid` | No | `gen_random_uuid()` |
| `cash_box_request_id` | `cashBoxRequestId: String` | `uuid` | No | — |
| `settlement_id` | `settlementId: String?` | `uuid` | Sí | — |
| `expense_type` | `expenseType: String` | `character varying(120)` | No | — |
| `period_label` | `periodLabel: String` | `character varying(80)` | No | — |
| `detail` | `detail: String` | `character varying(300)` | No | — |
| `document_number` | `documentNumber: String?` | `character varying(40)` | Sí | — |
| `amount` | `amount: Decimal` | `numeric(12,2)` | No | — |
| `sort_order` | `sortOrder: Int` | `integer` | No | — |

Restricciones:

- Clave foránea `cash_box_request_items_cash_box_request_id_fkey`: `FOREIGN KEY (cash_box_request_id) REFERENCES cash_box_requests(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- Clave foránea `cash_box_request_items_settlement_id_fkey`: `FOREIGN KEY (settlement_id) REFERENCES payroll_settlements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- Clave primaria `cash_box_request_items_pkey`: `PRIMARY KEY (id)`

Índices adicionales:

- `CREATE INDEX cash_box_request_items_cash_box_request_id_sort_order_idx ON public.cash_box_request_items USING btree (cash_box_request_id, sort_order)`

Relaciones Prisma: `request: CashBoxRequest` `@relation(fields: [cashBoxRequestId], references: [id], onDelete: Cascade, onUpdate: Restrict)`; `settlement: PayrollSettlement?` `@relation(fields: [settlementId], references: [id], onDelete: Restrict, onUpdate: Restrict)`.

### 4.5. Triggers de PostgreSQL

- `audit_logs` / `audit_logs_append_only`: `CREATE TRIGGER audit_logs_append_only BEFORE DELETE OR UPDATE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION hisp_reject_audit_mutation()`
- `companies` / `companies_initialize_areas`: `CREATE TRIGGER companies_initialize_areas AFTER INSERT ON public.companies FOR EACH ROW EXECUTE FUNCTION initialize_company_areas()`

## 5. Convenciones HTTP y errores

### 5.1. URL base y encabezados

Todas las rutas usan el prefijo `/api/v1`. URL local: `http://127.0.0.1:3000/api/v1`.

| Encabezado | Cuándo enviarlo | Descripción |
|---|---|---|
| `Content-Type: application/json` | Solicitudes con cuerpo JSON | El cuerpo JSON tiene un límite de 1 048 576 bytes (1 MiB) |
| `Content-Type: multipart/form-data; boundary=...` | Carga de archivos | Dejar que el cliente genere el boundary. Límite global: 10 MiB por archivo y 3 archivos; cada servicio puede imponer límites menores |
| `Cookie: hisp_session=<sesión>; hisp_csrf=<csrf>` | Todas las rutas protegidas | Cookies emitidas por `POST /api/v1/auth/verification` |
| `X-CSRF-Token: <csrf>` | POST, PUT, PATCH y DELETE protegidos | Debe coincidir con el token CSRF de la sesión |
| `Origin: http://localhost:5173` | POST, PUT, PATCH y DELETE protegidos | Debe estar incluido en `CORS_ORIGINS`. Si falta, el backend intenta usar `Referer`; si tampoco existe, rechaza la solicitud |
| `X-Request-Id` | Opcional | UUID. Si no es válido, el servidor genera uno. Se devuelve en la respuesta y en `error.correlationId` |

La autenticación se basa exclusivamente en cookies de sesión opacas. CORS permite el encabezado `Authorization`, pero `SessionGuard` no lee tokens Bearer. No existe un encabezado de empresa activa: la empresa se cambia con `POST /api/v1/auth/company` y queda guardada en la sesión.

Las cookies tienen `Path=/` y `SameSite=Lax`. `hisp_session` es `HttpOnly`; `hisp_csrf` puede leerse. En producción ambas son `Secure`.

### 5.2. Validación, respuestas y permisos

- El `ValidationPipe` global usa `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true` y `enableImplicitConversion: false`. Los campos JSON no declarados en un DTO provocan un error 400.
- Los parámetros declarados con `ParseUUIDPipe` deben ser UUID.
- Las respuestas no tienen un envoltorio global. Según el endpoint, devuelven un objeto, un arreglo, un resultado paginado o contenido binario. La paginación cambia entre módulos.
- Por defecto, NestJS responde 201 a POST y 200 a GET, PUT, PATCH y DELETE. Los controladores que escriben directamente en la respuesta pueden definir otro estado.
- `@Public()` indica una ruta sin sesión.
- `@RequirePermission('a', 'b')` permite el acceso si el usuario tiene **al menos uno** de esos permisos en la empresa activa.
- Una ruta protegida sin `@RequirePermission` exige sesión y puede aplicar comprobaciones adicionales dentro del servicio.
- Cada solicitud protegida vuelve a cargar los permisos y las membresías desde PostgreSQL.
- Para usuarios con acceso limitado, el guard también comprueba los campos `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds` presentes en parámetros, consulta y cuerpo.

### 5.3. Formato de errores

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Debe iniciar sesión.",
    "correlationId": "e3c74298-66ef-4237-bc5d-4bfcd8924f76"
  }
}
```

Los mensajes de validación se concatenan en una sola cadena; no se devuelve un arreglo de errores por campo.

| HTTP | Código habitual | Significado |
|---|---|---|
| 400 | `BAD_REQUEST` o código específico | Datos inválidos |
| 401 | `UNAUTHENTICATED`, `UNAUTHORIZED` | Falta la sesión, es inválida o expiró |
| 403 | `FORBIDDEN`, `CSRF_REJECTED` | Permiso insuficiente, empresa no autorizada, CSRF u origen rechazado |
| 404 | `NOT_FOUND` | Recurso inexistente o no visible |
| 409 | `CONFLICT` o código específico | Duplicado o conflicto con el estado actual |
| 429 | `TOO_MANY_REQUESTS` | Límite de solicitudes, cuando la excepción HTTP llega al filtro |
| 500 | `INTERNAL_ERROR` | Error interno |
| 503 | Código específico | Servicio externo o dependencia no disponible; `/health/ready` tiene su propio formato |

El límite actual es de 100 solicitudes por 60 segundos. Las rutas de salud están excluidas de ese límite. Nginx puede devolver respuestas propias en HTML, por ejemplo 413 o 429; el cliente debe tolerar cuerpos de error que no sean JSON.

### 5.4. Documentación OpenAPI

En desarrollo, Swagger está en `http://127.0.0.1:3000/api/docs` y el JSON en `http://127.0.0.1:3000/api/docs-json`. Se comparó ese documento con el código: los **330 endpoints** coinciden. OpenAPI generado automáticamente no describe por completo las respuestas, por lo que este informe obtiene sus estructuras de los controladores y servicios.

### 5.5. Política de sesión almacenada actualmente

En `platform_settings` no existe actualmente `session.control_policy`. Existe la clave anterior `session.idle_timeout_ms` con el valor `{"milliseconds":86400000}`, por lo que la política efectiva es **cierre por inactividad de 1440 minutos (24 horas)**. No existe `mobile.max_devices`, por lo que se aplica el límite predeterminado de **un dispositivo activo por usuario**. Flutter debe leer siempre los tiempos devueltos por la sesión.

## 6. Identidad, roles, permisos y acceso móvil

### Identidad, autenticación y acceso móvil

Esta sección documenta el contrato del backend NestJS/Fastify de H-ISP para un desarrollador Flutter. Se basa en el código actual del árbol de trabajo de `backend/src/modules/identity`, `backend/src/platform/security`, `backend/src/shared/errors` y la configuración de arranque. No se consultó la base de datos, por lo que los valores efectivamente almacenados en `platform_settings` y los roles activos pueden diferir de los valores predeterminados. Los ejemplos usan marcadores entre `<...>`. Las recomendaciones se identifican como tales.

El módulo registra tres controladores con **58 endpoints**: `IdentityController` (41), `MobileAccessController` (14) y `UserAccessController` (3).

#### Convenciones generales de la API

- El prefijo es `/${API_PREFIX}/${API_VERSION}`. La configuración local de `backend/.env` y su ejemplo usan `api` y `v1`, es decir, `/api/v1`. El puerto local es `3000`.
- Las respuestas exitosas devuelven directamente el objeto o arreglo, sin envoltorio `data`. Los identificadores de entidad son UUID y las fechas se serializan como cadenas ISO 8601.
- Los tres controladores no definen `@HttpCode`. Por tanto, según los valores predeterminados de NestJS, **POST responde 201** y GET, PUT, PATCH y DELETE responden **200**. Esto incluye login, verificación, logout y cambio de empresa.
- Cuando un manejador devuelve `null` o `undefined`, Fastify envía un cuerpo vacío conservando el código de éxito. Ocurre en la lectura de un borrador inexistente, el restablecimiento administrativo de contraseña y la revocación de un rol.
- El cuerpo de las solicitudes JSON tiene un límite de 1 048 576 bytes (1 MiB).
- La validación global usa `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true` y conversión implícita desactivada. Un campo desconocido produce 400 `BAD_REQUEST`. Los números y booleanos deben enviarse con su tipo JSON correcto.
- Los campos con `@IsOptional()` admiten omisión y, a nivel de DTO, también `null`, porque ese decorador omite la validación en ambos casos. Para omitir un valor, es preferible no enviar el campo, salvo que el endpoint documente explícitamente `null`.
- Los parámetros de ruta con `ParseUUIDPipe` devuelven 400 `BAD_REQUEST` si no son UUID. Los parámetros de consulta se leen como cadenas y cada servicio aplica su propia conversión o ignora valores no reconocidos.
- Cabecera opcional `X-Request-Id`: si contiene un UUID válido (versiones 1 a 8), el servidor lo reutiliza en minúsculas; en otro caso genera uno nuevo. La respuesta incluye `x-request-id`, y los errores lo repiten en `error.correlationId`.
- `User-Agent` y la IP se registran para auditoría. El User-Agent se recorta a 512 caracteres. La IP proviene de `request.ip`; `TRUST_PROXY` determina si se confía en el proxy.
- Las cargas de archivos usan `multipart/form-data`. El controlador toma el **primer archivo** recibido, sin exigir un nombre de campo concreto. Se recomienda usar `file`. El plugin admite hasta 10 MiB por archivo y 3 archivos, pero cada endpoint aplica límites menores.
- Swagger se publica en `/api/docs` únicamente cuando `NODE_ENV=development`.

#### Autenticación en dos pasos

Todos los usuarios usan el mismo flujo, compartido entre web y móvil. El segundo factor es un código de seis dígitos enviado por correo SMTP. Es obligatorio para cada inicio de sesión; no hay TOTP, SMS, dispositivos de confianza ni omisión del segundo paso.

1. **Primer paso:** `POST /api/v1/auth/login`.

```json
{
  "email": "<correo>",
  "password": "<contraseña>"
}
```

Respuesta 201:

```json
{
  "status": "verification_required",
  "challengeId": "<uuid>",
  "expiresAt": "<fecha ISO 8601>"
}
```

El servidor normaliza el correo eliminando espacios exteriores y convirtiéndolo a minúsculas. Exige que el usuario exista, `isActive=true`, `accountStatus=ACTIVE` y que la contraseña coincida con el hash Argon2id. Cualquier fallo devuelve el mismo 401 `INVALID_CREDENTIALS` («Credenciales no válidas.»).

Cada login correcto invalida los códigos de login anteriores del usuario que sigan sin usar y crea un desafío nuevo en `user_verification_codes` con `purpose=login`. El código se genera con `randomInt`, se completa con ceros a la izquierda y se almacena como HMAC-SHA256 de `<challengeId>.<código>`. Este paso no emite cookies.

2. **Reenvío opcional:** `POST /api/v1/auth/verification/resend`.

```json
{ "challengeId": "<uuid>" }
```

```json
{
  "status": "verification_required",
  "expiresAt": "<nueva fecha ISO 8601>"
}
```

El `challengeId` se conserva. El código anterior queda invalidado y el nuevo tiene un plazo completo.

3. **Segundo paso:** `POST /api/v1/auth/verification`.

```json
{
  "challengeId": "<uuid>",
  "code": "<seis dígitos>"
}
```

La verificación consume el código de forma condicional para impedir su reutilización, crea una fila en `user_sessions`, actualiza `lastLoginAt`, registra `auth.login.succeeded` y envía dos cabeceras `Set-Cookie`. Responde 201 con el objeto **Sesión** definido más adelante.

4. **Integración móvil:** después de guardar las cookies, llamar a `POST /api/v1/mobile/devices/enroll`. El login en sí no comprueba permisos móviles ni dispositivos.

##### Límites del código de verificación

| Variable | Rango admitido | Valor en `backend/.env` y ejemplo |
|---|---|---|
| `VERIFICATION_CODE_TTL_SECONDS` | 60–600 | 300 segundos |
| `VERIFICATION_MAX_ATTEMPTS` | 1–10 | 5 |
| `VERIFICATION_MAX_RESENDS` | 0–5 | 3 |

Estas variables son obligatorias; el código no define valores predeterminados para ellas.

- Cada código incorrecto incrementa `attemptCount`. Al alcanzar el máximo, incluso el código correcto se rechaza.
- El reenvío solo funciona mientras el código actual siga vigente, sin usar y sin invalidar. Se permiten `maxResends` reenvíos adicionales al envío inicial.
- No existe un tiempo mínimo de espera entre reenvíos. Cada reenvío crea una fila nueva con contador de intentos en cero.
- Si falla el envío SMTP durante el login, se audita `mail_failed` y se responde 503 `VERIFICATION_DELIVERY_FAILED`. El desafío ya creado permanece almacenado, pero su identificador no se devuelve al cliente.
- Si falla el SMTP durante un reenvío, también se responde 503; el código nuevo ya reemplazó al anterior.
- El desafío no queda vinculado a la IP ni al dispositivo que inició el login.
- En la verificación se comprueba `user.isActive`; la comprobación adicional de `accountStatus=ACTIVE` para cuentas limitadas ocurre al cargar el actor.

##### Intentos fallidos y límite de solicitudes

Los fallos de contraseña incrementan en Redis dos contadores con ventana de 15 minutos: uno por hash del correo y otro por IP. Desde el segundo fallo se añade una demora de `min(max(contador) * 200 ms, 2000 ms)`. Este mecanismo retrasa la respuesta; no bloquea la cuenta.

Además existe un límite global por IP. En la configuración local es de 100 solicitudes cada 60 segundos (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS`). Solo las rutas cuyo prefijo es `/api/v1/health` quedan exentas.

#### Contraseñas y criptografía

- Las contraseñas nuevas deben cumplir `^(?=.*[A-Za-z])(?=.*\d).{12,128}$`: entre 12 y 128 caracteres, al menos una letra ASCII y un dígito.
- Se almacenan con Argon2id. Mínimos exigidos: memoria 19 456 KiB, 2 iteraciones y paralelismo 1; esos son también los valores locales.
- `PasswordHasher.needsRehash()` existe, pero el flujo de login no lo utiliza.
- El registro informa `requireChangeOnFirstLogin: false`.
- Los tokens de sesión y CSRF son valores opacos aleatorios de 32 bytes codificados en base64url. En la base se guarda su SHA-256 hexadecimal. No son JWT.
- Las credenciales tributarias de empresas se cifran con AES-256-GCM y nunca se devuelven en claro.

#### Cookies

Solo `POST /api/v1/auth/verification` emite las cookies. Los tokens no aparecen en el cuerpo JSON.

| Atributo | `hisp_session` | `hisp_csrf` |
|---|---|---|
| Contenido | Token opaco de sesión | Token CSRF independiente |
| `Path` | `/` | `/` |
| `SameSite` | `Lax` | `Lax` |
| `HttpOnly` | `true` | `false` |
| `Secure` | Solo si `NODE_ENV=production` | Solo si `NODE_ENV=production` |
| `Max-Age` | Duración en segundos de la política activa al iniciar sesión | Igual que la sesión |
| `Domain` | No se establece; cookie exclusiva del host | No se establece |
| Firma del plugin de cookies | Sin firmar | Sin firmar |

Ejemplo de emisión con la política predeterminada de 30 minutos en producción:

```http
Set-Cookie: hisp_session=<token>; Max-Age=1800; Path=/; HttpOnly; Secure; SameSite=Lax
Set-Cookie: hisp_csrf=<csrf>; Max-Age=1800; Path=/; Secure; SameSite=Lax
```

Al cerrar sesión se envían ambas cookies vacías, con `Max-Age=0`, `Expires` en la época Unix y los mismos atributos `Path`, `SameSite`, `Secure` y `HttpOnly`.

La autenticación lee exclusivamente la cookie `hisp_session`. CORS permite la cabecera `Authorization`, pero `SessionGuard` no acepta `Authorization: Bearer`.

**Recomendación para Flutter:** usar un cliente HTTP nativo con almacenamiento de cookies, capturar todas las cabeceras `Set-Cookie` y conservar `hisp_csrf` en almacenamiento seguro. No registrar cookies ni cuerpos de autenticación. En Flutter Web, habilitar credenciales y respetar CORS.

#### CSRF, Origin y CORS

`SessionGuard` es un guard global. Los únicos endpoints públicos de identidad son aceptar invitación, login, reenviar código y verificar código. El guard omite por completo la sesión, el Origin y el CSRF en esos cuatro endpoints.

Para cualquier otro endpoint, el orden es:

1. Si falta `hisp_session`: 401 `UNAUTHENTICATED`.
2. Si el método es distinto de GET, HEAD y OPTIONS, se valida el origen.
3. Se resuelve la sesión y su expiración.
4. En métodos que modifican estado, se exige la cabecera `x-csrf-token`. El servidor calcula su SHA-256 y lo compara con `csrfTokenHash` de la sesión. No lee la cookie `hisp_csrf` para esta comprobación.
5. Se actualiza la actividad de la sesión y se carga el usuario con sus permisos.
6. Se comprueban los permisos declarados y las restricciones por empresa.

Reglas de origen:

- Se usa la cabecera `Origin`. Solo si está ausente o vacía se deriva el origen de `Referer`.
- Si ninguna está presente, o el origen no está permitido: 403 `CSRF_REJECTED`.
- La comparación es exacta con los valores de `CORS_ORIGINS`, una lista separada por comas de orígenes HTTP/HTTPS. No se permite `*`.
- Fuera de producción, `localhost` y `127.0.0.1` se consideran equivalentes si coinciden protocolo y puerto.
- Un cliente Flutter nativo normalmente no envía `Origin` por sí mismo. Debe enviar explícitamente un `Origin` incluido en `CORS_ORIGINS` en POST, PUT, PATCH y DELETE.

Cabeceras de una mutación autenticada:

```http
Cookie: hisp_session=<token>; hisp_csrf=<csrf>
Origin: <origen permitido>
x-csrf-token: <csrf>
Content-Type: application/json
```

CORS habilita credenciales para `CORS_ORIGINS`, métodos GET, POST, PUT, PATCH, DELETE y OPTIONS, y cabeceras `Content-Type`, `Authorization`, `X-Request-Id`, `X-CSRF-Token` y `x-csrf-token`. La equivalencia local entre `localhost` y `127.0.0.1` está implementada en el guard; la configuración CORS usa la lista exacta. No se configuran `exposedHeaders`, lo que afecta a la lectura de cabeceras de respuesta desde un navegador en otro origen.

También se activa Helmet: HSTS en producción con 180 días e inclusión de subdominios, y Content Security Policy desactivada.

#### Expiración, renovación y cierre de sesión

La política es institucional y solo un modo está activo. Se lee de `platform_settings`, clave `session.control_policy`, en cada solicitud autenticada.

| Modo | Comportamiento | Valores permitidos (minutos) |
|---|---|---|
| `IDLE_TIMEOUT` | Expira tras el tiempo indicado sin actividad. Cada solicitud autenticada válida actualiza `lastActivityAt` y `expiresAt`. | 15, 30, 60, 120, 240, 1440 |
| `ABSOLUTE_TIMEOUT` | Expira cuando transcurre el tiempo indicado desde `createdAt`. La actividad actualiza `lastActivityAt`, pero no extiende `expiresAt`. | 60, 240, 480, 720, 1440, 10080, 43200 |

- Predeterminado: `IDLE_TIMEOUT`, 30 minutos. El valor absoluto almacenado por defecto es 480 minutos.
- Si no existe `session.control_policy` y existe la clave heredada `session.idle_timeout_ms`, se usa el modo de inactividad con el valor permitido más cercano.
- En ambos modos, la sesión también expira si el `expiresAt` almacenado es menor o igual a la hora actual. Una sesión expirada se marca como revocada y se audita `auth.session.expired` cuando llega una solicitud.
- Cambiar la política no revoca inmediatamente todas las sesiones. La siguiente solicitud aplica la nueva política junto con el `expiresAt` ya guardado. Reducir el tiempo puede expirar antes una sesión; aumentarlo no extiende por sí solo el `expiresAt` previo.
- `SESSION_ABSOLUTE_TIMEOUT_MINUTES` (3–720; localmente 480) solo sirve como respaldo para `Max-Age` de la cookie si el servicio no proporciona una duración. El servicio actual siempre la proporciona.
- El README del backend describe el esquema anterior (`session.idle_timeout_ms`, mínimo de 3 minutos y expiración absoluta desde la variable de entorno). El código actual prevalece.

**Renovación:** no existe refresh token ni endpoint de renovación o rotación de tokens. En modo de inactividad, cualquier solicitud autenticada, incluido `GET /api/v1/auth/session`, prolonga la sesión en el servidor. Sin embargo, **ninguna respuesta posterior vuelve a emitir las cookies**. Un cliente que respete el `Max-Age` original descartará las cookies al cumplirse la duración inicial, aunque el servidor todavía considere válida la sesión. Al expirar, el usuario debe repetir los dos pasos de autenticación.

La respuesta de sesión incluye las duraciones configuradas, pero no incluye `expiresAt`, `lastActivityAt` ni `sessionId`.

**Sesiones concurrentes:** cada verificación crea una sesión nueva. No hay límite de sesiones simultáneas y un nuevo login no revoca las anteriores. La tabla `user_sessions` no tiene relación con un dispositivo enrolado.

**Logout:** `POST /api/v1/auth/logout` requiere sesión válida, Origin y CSRF. Revoca únicamente la sesión actual, audita `auth.logout`, borra las cookies y responde 201:

```json
{ "status": "signed_out" }
```

Si la sesión ya expiró o fue revocada, el guard responde 401 antes de ejecutar el controlador y no envía cabeceras para borrar cookies. El cierre de sesión no revoca el dispositivo enrolado. No hay endpoints para listar sesiones propias ni para cerrar todas las sesiones a petición del usuario.

Revocación de todas las sesiones de un usuario:

- Desactivación de la cuenta.
- Restablecimiento administrativo de contraseña.
- Cambio administrativo del correo.
- Restablecimiento de un dispositivo móvil, que también cierra las sesiones web del usuario.

#### Invitaciones y recuperación de contraseña

##### Invitaciones

- Un administrador crea la cuenta desde una ficha de personal existente mediante `POST /api/v1/users`. La modalidad predeterminada es `invitation`: la cuenta queda `PENDING_ACTIVATION`, inactiva y sin contraseña.
- La modalidad alternativa `admin_password` crea la cuenta activa con la contraseña definida por el administrador y no envía invitación.
- La invitación dura **48 horas**. El token es aleatorio de 32 bytes y se guarda como HMAC-SHA256 en `user_invitations`.
- El correo contiene `<primer origen de CORS_ORIGINS>/activar?token=<token>`. No hay un esquema de deep link específico para móvil.
- Reenviar la invitación invalida las anteriores aún no usadas. Solo se permite para cuentas pendientes.
- `POST /api/v1/auth/invitations/accept` consume el token, guarda la contraseña y activa la cuenta. No inicia sesión; después hay que completar el login de dos pasos.
- Cambiar el correo de una cuenta pendiente invalida la invitación y envía una nueva.

##### Recuperación de contraseña

No existe recuperación de contraseña por autoservicio: no hay endpoint público de «olvidé mi contraseña», ni token de recuperación, ni cambio de contraseña por el propio usuario indicando la contraseña actual. El README raíz también la lista como pendiente.

La única opción implementada es `POST /api/v1/users/:userId/password`, con `users.manage`. El administrador define la nueva contraseña y se revocan todas las sesiones del usuario. No se envía correo en ese método y no se permite sobre cuentas pendientes de activación.

#### Roles y catálogo completo de permisos

`ROLE_DEFINITIONS` define tres roles, que `run-seed.ts` escribe en la base. La autorización en ejecución lee los permisos almacenados en la base de datos.

| Código | Nombre | Permisos predeterminados |
|---|---|---|
| `general_administrator` | Administrador general | Todos excepto los 13 permisos de uso de la aplicación móvil. Incluye `mobile.devices.reset`. |
| `administrator` | Administrador | Todos excepto los 13 permisos móviles y las exclusiones: `companies.manage`, `billing.environment.manage`, `access.manage`, `settings.view`, `settings.manage`, `users.mobile.view`, `employees.compensation.view`, `employees.compensation.manage`, `suppliers.banking.view`, `suppliers.banking.manage`, `mobile.devices.reset`. |
| `operator` | Operador | `home.view`, `dashboard.view` |

Los 13 permisos móviles son todos los códigos `mobile.*` salvo `mobile.devices.reset`. El acceso web no concede por defecto acceso a la aplicación móvil.

`direct_grant` aparece en las respuestas como origen sintético de permisos directos o personalizados; no es un rol base.

Catálogo de `ACCESS_PERMISSIONS` (61 permisos). La columna «Dependencias» corresponde a `permissionDependencies()`: en general, un permiso `.manage` requiere el `.view` equivalente si existe.

| Código | Módulo | Nombre | Acción | Dependencias | Roles predeterminados |
|---|---|---|---|---|---|
| `home.view` | platform | Ver inicio | view | — | `general_administrator`, `administrator`, `operator` |
| `dashboard.view` | platform | Ver dashboard | view | — | `general_administrator`, `administrator`, `operator` |
| `platform.health` | platform | Ver estado técnico | view | — | `general_administrator`, `administrator` |
| `customers.view` | commercial | Consultar clientes | view | — | `general_administrator`, `administrator` |
| `customers.manage` | commercial | Administrar clientes | manage | `customers.view` | `general_administrator`, `administrator` |
| `customers.equipment.view` | commercial | Consultar acceso técnico de equipos | view | `customers.view` | `general_administrator`, `administrator` |
| `reminders.view` | commercial | Consultar alertas y recordatorios | view | — | `general_administrator`, `administrator` |
| `reminders.manage` | commercial | Administrar alertas y recordatorios | manage | `reminders.view` | `general_administrator`, `administrator` |
| `services.view` | commercial | Consultar servicios y planes | view | — | `general_administrator`, `administrator` |
| `services.manage` | commercial | Administrar servicios asociados | manage | `services.view` | `general_administrator`, `administrator` |
| `contracts.view` | commercial | Consultar contratos | view | — | `general_administrator`, `administrator` |
| `contracts.manage` | commercial | Administrar contratos | manage | `contracts.view` | `general_administrator`, `administrator` |
| `flow_templates.view` | commercial | Consultar plantillas de flujo | view | — | `general_administrator`, `administrator` |
| `flow_templates.manage` | commercial | Administrar plantillas de flujo | manage | `flow_templates.view` | `general_administrator`, `administrator` |
| `staff.view` | operations | Consultar personal | view | — | `general_administrator`, `administrator` |
| `employees.manage` | operations | Administrar personal | manage | `staff.view` | `general_administrator`, `administrator` |
| `employees.compensation.view` | operations | Consultar remuneración | view | `staff.view` | `general_administrator` |
| `employees.compensation.manage` | operations | Modificar remuneración | manage | `employees.compensation.view` | `general_administrator` |
| `work_orders.view` | operations | Consultar tareas y órdenes | view | — | `general_administrator`, `administrator` |
| `work_orders.manage` | operations | Administrar tareas y órdenes | manage | `work_orders.view` | `general_administrator`, `administrator` |
| `warehouse.view` | logistics | Consultar almacén | view | — | `general_administrator`, `administrator` |
| `warehouse.manage` | logistics | Administrar almacén | manage | `warehouse.view` | `general_administrator`, `administrator` |
| `network_nodes.view` | network | Consultar infraestructura de red | view | — | `general_administrator`, `administrator` |
| `network_nodes.manage` | network | Administrar nodos de red | manage | `network_nodes.view` | `general_administrator`, `administrator` |
| `suppliers.view` | finance | Consultar proveedores | view | — | `general_administrator`, `administrator` |
| `suppliers.manage` | finance | Administrar proveedores | manage | `suppliers.view` | `general_administrator`, `administrator` |
| `suppliers.banking.view` | finance | Consultar datos bancarios | view | `suppliers.view` | `general_administrator` |
| `suppliers.banking.manage` | finance | Modificar datos bancarios | manage | `suppliers.banking.view` | `general_administrator` |
| `company_service_records.view` | finance | Consultar registro de servicios | view | — | `general_administrator`, `administrator` |
| `company_service_records.manage` | finance | Administrar registro de servicios | manage | `company_service_records.view` | `general_administrator`, `administrator` |
| `billing.view` | finance | Consultar facturación | view | — | `general_administrator`, `administrator` |
| `billing.manage` | finance | Administrar facturación | manage | `billing.view` | `general_administrator`, `administrator` |
| `collections.view` | finance | Consultar cobranza | view | — | `general_administrator`, `administrator` |
| `collections.manage` | finance | Administrar cobranza | manage | `collections.view` | `general_administrator`, `administrator` |
| `notifications.view` | control | Consultar notificaciones | view | — | `general_administrator`, `administrator` |
| `notifications.manage` | control | Administrar centro de actividad | manage | `notifications.view` | `general_administrator`, `administrator` |
| `companies.view` | administration | Consultar empresas | view | — | `general_administrator`, `administrator` |
| `companies.manage` | administration | Administrar empresas | manage | `companies.view` | `general_administrator` |
| `billing.environment.manage` | finance | Cambiar el entorno de facturación | manage | `billing.view` | `general_administrator` |
| `users.view` | administration | Consultar usuarios | view | — | `general_administrator`, `administrator` |
| `users.manage` | administration | Administrar usuarios web | manage | `users.view` | `general_administrator`, `administrator` |
| `users.mobile.view` | administration | Consultar usuarios móviles | view | — | `general_administrator` |
| `mobile.access` | administration | Acceder a la aplicación móvil | view | — | — |
| `mobile.profile.read` | administration | Consultar perfil móvil | view | `mobile.access` | — |
| `mobile.tasks.read` | administration | Consultar tareas móviles | view | `mobile.access` | — |
| `mobile.tasks.update` | administration | Actualizar tareas móviles | manage | `mobile.access`, `mobile.tasks.read` | — |
| `mobile.installations.read` | administration | Consultar instalaciones | view | `mobile.access` | — |
| `mobile.installations.register` | administration | Registrar instalaciones | manage | `mobile.access`, `mobile.installations.read` | — |
| `mobile.installations.verify` | administration | Verificar instalaciones | manage | `mobile.access`, `mobile.installations.read` | — |
| `mobile.inventory.read` | administration | Consultar inventario móvil | view | `mobile.access` | — |
| `mobile.inventory.entry` | administration | Registrar entrada móvil | manage | `mobile.access`, `mobile.inventory.read` | — |
| `mobile.inventory.exit` | administration | Registrar salida móvil | manage | `mobile.access`, `mobile.inventory.read` | — |
| `mobile.inventory.transfer` | administration | Transferir inventario móvil | manage | `mobile.access`, `mobile.inventory.read` | — |
| `mobile.evidence.capture` | administration | Capturar evidencia | manage | `mobile.access` | — |
| `mobile.sync.execute` | administration | Sincronizar operaciones | manage | `mobile.access` | — |
| `mobile.devices.reset` | administration | Restablecer dispositivo móvil | manage | — | `general_administrator` |
| `access.view` | administration | Consultar roles | view | — | `general_administrator`, `administrator` |
| `access.manage` | administration | Administrar permisos | manage | `access.view` | `general_administrator` |
| `audit.view` | administration | Consultar auditoría | view | — | `general_administrator`, `administrator` |
| `settings.view` | administration | Consultar configuración | view | — | `general_administrator` |
| `settings.manage` | administration | Modificar configuración | manage | `settings.view` | `general_administrator` |

No hay permisos obligatorios para registrar una cuenta (`MANDATORY_REGISTRATION_PERMISSIONS` está vacío). Los tres controladores no exponen endpoints para crear, editar o eliminar roles.

#### Reglas de autorización

- **Administrador general global:** usuario con `scopedAccess=false` y rol `general_administrator` asignado con `companyId=null`. Puede acceder a todas las empresas. Aun así, el guard comprueba que posea el permiso requerido; el rol no omite automáticamente esa comprobación.
- **Cuenta limitada (`scopedAccess=true`):** todas las cuentas creadas por `POST /api/v1/users` se crean así. Solo accede a sus membresías activas de empresas activas, aunque tenga el rol `general_administrator`.
- **Cuenta heredada no global:** `scopedAccess=false` sin rol general global. Su acceso a empresas también depende de sus membresías.
- Los permisos efectivos se recalculan desde la base en cada solicitud. Combinan roles activos, concesiones directas (`user_permission_grants`) y personalizaciones (`user_permission_overrides`). Una personalización negativa retira el permiso.
- En cuentas limitadas se descartan las concesiones de empresas sin membresía activa. Las personalizaciones positivas se aplican en las empresas donde existe un rol base. Después se eliminan los permisos cuyas dependencias falten.
- Para una empresa, se suman los permisos asignados a esa empresa, los del administrador general global y las concesiones directas globales.
- `@RequirePermission('a', 'b')` tiene semántica **OR**: basta uno de los permisos. El guard evalúa el permiso en `activeCompanyId`.
- Para cuentas limitadas, el guard también inspecciona el primer nivel de `params`, `query` y `body`, buscando `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds`. Cada empresa indicada debe ser accesible y, si la ruta exige permisos, el usuario debe tener alguno de ellos en esa empresa. El cuerpo de `form-drafts` queda excluido de esta revisión. Estas cuentas tampoco pueden crear empresas.
- Un endpoint sin `@RequirePermission` requiere sesión, salvo que sea `@Public()`. Algunos de esos endpoints aplican comprobaciones adicionales dentro del servicio.
- Un administrador limitado no puede administrar a un administrador general global ni a usuarios con permisos superiores. Para cambios de toda la cuenta debe administrar todas las empresas del usuario. Solo un usuario con el rol de administrador general puede asignar ese rol.
- Se protege al último administrador general y, en ciertas operaciones, al último administrador de una empresa.

#### Multiempresa: asignación y cambio

1. Al crear un usuario se envía `companyId` o `companyIds`, junto con `defaultCompanyId` cuando hay varias empresas. Se crean membresías en `user_company_memberships`.
2. `POST /api/v1/users/:userId/access` agrega un rol y activa la membresía en una empresa. No retira los roles anteriores.
3. `POST /api/v1/users/bulk` con `assign_role` asigna la empresa y reemplaza los roles del usuario en esa empresa.
4. `PUT /api/v1/users/:userId/edit` reemplaza el conjunto completo de empresas, la empresa predeterminada, el rol y los permisos. Es la vía para retirar empresas.
5. Al iniciar sesión, la empresa activa es la membresía activa predeterminada o, si no hay, la más antigua. Para cuentas limitadas solo se consideran empresas activas.
6. `POST /api/v1/auth/company` con `{ "companyId": "<uuid>" }` cambia `activeCompanyId` **solo en la sesión actual**. La empresa debe existir y estar activa, y el usuario debe tener acceso. No cambia la empresa predeterminada ni rota las cookies.
7. Si se retira una empresa mediante la edición completa, las sesiones que la tenían activa pasan a la nueva empresa predeterminada y el acceso móvil de esa empresa queda `SUSPENDED`.
8. En una cuenta limitada, si la empresa activa deja de estar disponible, la carga del actor usa la predeterminada u otra membresía activa. En una cuenta heredada se conserva el valor almacenado en la sesión.

La empresa activa reside en el servidor. Estos controladores no usan una cabecera de empresa para cambiarla. Dos clientes que compartan la misma cookie comparten la empresa activa; sesiones distintas pueden tener empresas distintas.

Diferencias entre respuestas:

- La respuesta inmediata de verificación contiene en `companies` las membresías activas del usuario.
- `GET /api/v1/auth/session` y `POST /api/v1/auth/company` devuelven las empresas visibles: para el administrador general global, todas las empresas, incluidas las inactivas.
- `GET /api/v1/account/profile` devuelve únicamente las membresías.

#### Administración del acceso móvil

- El acceso móvil se registra por trabajador en `mobile_app_accesses`. Hay como máximo un registro por usuario y por trabajador. La empresa debe coincidir con la de la ficha de personal y no puede cambiarse después.
- Estados: `PENDING`, `AUTHORIZED`, `SUSPENDED`.
- El catálogo administrable por estos endpoints contiene 11 permisos: `mobile.access`, `mobile.profile.read`, `mobile.tasks.read`, `mobile.tasks.update`, `mobile.installations.read`, `mobile.installations.register`, `mobile.inventory.read`, `mobile.inventory.entry`, `mobile.inventory.exit`, `mobile.evidence.capture` y `mobile.sync.execute`.
- `mobile.installations.verify`, `mobile.inventory.transfer` y `mobile.devices.reset` existen en el catálogo general, pero la administración de acceso móvil descarta silenciosamente esos códigos y cualquier otro código ajeno a su lista.
- Si el estado es `AUTHORIZED`, se agrega automáticamente `mobile.access`. Si es `PENDING` o `SUSPENDED`, se retira `mobile.access`; los demás permisos móviles pueden conservarse.
- Los permisos móviles se materializan como concesiones directas. La sincronización busca y elimina concesiones móviles del usuario sin filtrar por empresa.
- Suspender el acceso móvil no revoca sesiones ni dispositivos.
- `referenceMac` es un dato de referencia: se recorta y se convierte a mayúsculas, sin validar el formato MAC y sin compararlo durante el login o el enrolamiento.
- La creación y edición de accesos móviles declaran `users.mobile.view` en el controlador. El servicio exige ese mismo permiso en la empresa activa o ser administrador general global.

#### Enrolamiento y política de dispositivos

La política está en `application/device-policy.ts` y `MobileAccessService.enroll()`.

- El usuario debe haber iniciado sesión y tener `mobile.access` en la empresa activa.
- Si existe un registro de acceso móvil y su estado no es `AUTHORIZED`, se rechaza el enrolamiento. Si **no existe** ese registro, basta con tener `mobile.access`.
- El límite se lee de `platform_settings`, clave `mobile.max_devices`, con la forma `{ "max": <entero> }`. Se acepta un entero de 1 a 5; cualquier otro valor o la ausencia de la clave produce el límite **1**. No hay endpoint en estos controladores para modificar esa clave.
- Si el `installId` ya está activo para el usuario, se devuelve el dispositivo existente sin actualizar plataforma, modelo ni versión.
- Si es nuevo y hay cupo, se crea con estado `ACTIVE`. Si no hay cupo: 409 `DEVICE_BOUND`.
- El límite es por usuario, no por empresa. El mismo `installId` no tiene una restricción de unicidad global entre usuarios.
- `installId` es un identificador proporcionado por el cliente, de 8 a 80 caracteres después de recortar espacios. `platform` es texto libre de hasta 20 caracteres; no se restringe a Android o iOS.
- No hay atestación del dispositivo, clave criptográfica, aprobación manual, control de versión mínima ni registro de tokens push.
- La comprobación del cupo y la creación no se ejecutan dentro de una transacción ni con bloqueo, por lo que dos enrolamientos simultáneos podrían superar el límite.
- El restablecimiento administrativo marca el dispositivo como `REVOKED` y revoca todas las sesiones del usuario. Después, el usuario puede volver a iniciar sesión y enrolar un dispositivo.

#### Aplicación de restricciones móviles en endpoints generales

`SessionGuard` no distingue entre clientes web y móviles. No consulta `mobile_app_accesses` ni `enrolled_devices`, y no exige una cabecera de dispositivo. Por ello, un usuario con sesión válida puede llamar a los endpoints generales según sus permisos efectivos aunque no haya enrolado un dispositivo.

La revisión de `backend/src` muestra estas aplicaciones concretas:

| Permiso o control | Aplicación encontrada |
|---|---|
| Estado `PENDING`/`SUSPENDED` del acceso móvil | Bloquea el enrolamiento. También se refleja en el perfil administrativo. |
| `mobile.access` | Requerido para enrolar. |
| `mobile.inventory.read` | Alternativa de acceso a consultas de productos, personal y movimientos de almacén. |
| `mobile.inventory.entry` | Alternativa para consultar devoluciones y registrar devoluciones de inventario. |
| `mobile.inventory.exit` | Alternativa para buscar productos y personal y registrar salidas de inventario. |
| `mobile.devices.reset` | Restablecimiento administrativo de dispositivos. |
| `mobile.profile.read`, `mobile.tasks.read`, `mobile.tasks.update`, `mobile.installations.read`, `mobile.installations.register`, `mobile.installations.verify`, `mobile.inventory.transfer`, `mobile.evidence.capture`, `mobile.sync.execute` | No se encontró una comprobación de autorización fuera del catálogo y de la gestión de permisos. |

En almacén, los permisos móviles funcionan como alternativas OR a los permisos web. El origen `WEB` o `MOBILE` de un movimiento se determina a partir del cuerpo y de los permisos; no verifica el dispositivo. Las rutas de almacén afectadas son:

- `GET /api/v1/warehouse/products/search`
- `GET /api/v1/warehouse/staff`
- `GET /api/v1/warehouse/movements/indicators`
- `GET /api/v1/warehouse/movements/registrars`
- `GET /api/v1/warehouse/movements/documents`
- `GET /api/v1/warehouse/movements/documents/:id`
- `GET /api/v1/warehouse/movements/out/pending-returns`
- `GET /api/v1/warehouse/movements/out/:id/returnable-items`
- `POST /api/v1/warehouse/movements/out`
- `POST /api/v1/warehouse/movements/in/returns`

Los permisos móviles retirados sí dejan de ser efectivos en las solicitudes siguientes, porque los permisos se recalculan. Si el usuario conserva permisos web equivalentes, puede seguir usando esas funciones.

#### Fotografía de cuenta y borradores: resumen

- La fotografía pertenece al usuario autenticado. Se carga y se lee mediante `/api/v1/account/photo`. Admite JPEG, PNG y WebP detectados por la firma binaria, hasta 5 MiB. No existe endpoint para eliminarla sin reemplazarla.
- Los borradores se guardan en `user_form_drafts`, con un registro único por usuario y `formKey`. No están separados por empresa, no tienen expiración y la última escritura reemplaza a la anterior. El logout no los elimina.

#### Formato global de errores

`AllExceptionsFilter` devuelve siempre:

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Credenciales no válidas.",
    "correlationId": "<uuid>"
  }
}
```

`code` y `message` son cadenas. `correlationId` es una cadena o `null`. Los errores de validación se unen con espacios en un solo mensaje, truncado a 500 caracteres; no hay un arreglo de errores por campo.

| Origen | HTTP | Código |
|---|---|---|
| `AppError` de la aplicación | El definido por el error | El definido por el error |
| Validación de DTO, UUID inválido, JSON incorrecto | 400 | `BAD_REQUEST` |
| Excepción HTTP de NestJS | 401, 403, 404, 409, 429 | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS` |
| Otra excepción HTTP 4xx, por ejemplo 406 o 413 | El mismo estado | `REQUEST_REJECTED` |
| Prisma `P2025` | 404 | `NOT_FOUND` |
| Prisma `P2002` o `P2003` | 409 | `CONFLICT` |
| Excepción HTTP 5xx | El mismo estado | `INTERNAL_ERROR` |
| Otro error de Prisma o excepción desconocida | 500 | `INTERNAL_ERROR` |

Los errores internos responden con el mensaje genérico «No se pudo completar la operación.» y se registran en el servidor.

Errores comunes a los endpoints protegidos:

- 401 `UNAUTHENTICATED`: falta la cookie, la sesión no existe, expiró, fue revocada o el usuario está inactivo.
- 403 `CSRF_REJECTED`: origen ausente o no permitido, o token CSRF ausente o incorrecto en una mutación.
- 403 `FORBIDDEN`: falta el permiso o no hay acceso a la empresa.
- 400 `BAD_REQUEST`: validación del cuerpo o de un UUID de ruta.
- 413 `REQUEST_REJECTED`: cuerpo o archivo que supera el límite de la plataforma.
- Exceso del límite global de solicitudes: el plugin genera un error con estado 429. El adaptador de NestJS convierte los errores de Fastify 4xx en excepciones HTTP, lo que corresponde a 429 `TOO_MANY_REQUESTS`.

En la referencia siguiente solo se repiten los errores específicos. Salvo indicación contraria, cada endpoint requiere cookie de sesión y, si modifica datos, Origin y `x-csrf-token`.

#### Estructuras de respuesta reutilizadas

En las definiciones siguientes, `?` indica que el campo puede no estar presente y `| null` indica un valor nulo.

##### Sesión

```json
{
  "user": {
    "id": "<uuid>",
    "email": "<correo>",
    "firstName": "<nombres>",
    "lastName": "<apellidos>",
    "photoUpdatedAt": null
  },
  "activeCompanyId": "<uuid>",
  "companies": [
    {
      "companyId": "<uuid>",
      "legalName": "<razón social>",
      "tradeName": null,
      "isDefault": true
    }
  ],
  "permissions": ["home.view", "dashboard.view"],
  "roles": [
    { "code": "operator", "name": "Operador", "companyId": "<uuid>" }
  ],
  "sessionPolicy": "IDLE_TIMEOUT",
  "idleTimeoutMs": 1800000,
  "absoluteTimeoutMs": 28800000,
  "sessionTimeoutMs": 1800000
}
```

`activeCompanyId` puede ser `null`; `companies[].tradeName` y `roles[].companyId` también. `permissions` contiene, ordenados, los permisos de la empresa activa. `roles` incluye todas las concesiones, también `direct_grant`. `sessionTimeoutMs` es la duración del modo activo.

##### Empresa

```ts
{
  id: string; code: string; legalName: string;
  tradeName: string | null; taxId: string | null;
  email: string | null; phone: string | null; address: string | null;
  ubigeo: string | null; locationDepartment: string | null;
  locationProvince: string | null; locationDistrict: string | null;
  taxpayerStatus: string | null; taxpayerCondition: string | null;
  taxpayerType: string | null;
  billingEnvironment: "SANDBOX" | "PRODUCTION";
  isActive: boolean; createdAt: string; hasLogo: boolean;
  certificateStatus: "NONE" | "CONFIGURED" | "ERROR";
  solUserHint: string | null
}
```

##### Cuenta y detalle de cuenta

```ts
Cuenta = {
  id: string; firstName: string; lastName: string; email: string;
  phone: string | null; isActive: boolean;
  accountStatus: string; // ACTIVE, PENDING_ACTIVATION, INACTIVE
  activatedAt: string | null; createdAt: string; lastLoginAt: string | null;
  companies: { companyId: string; legalName: string; isDefault: boolean }[];
  roles: { assignmentId: string; code: string; name: string;
           companyId: string | null; companyName: string | null }[]
}

DetalleCuenta = Cuenta & {
  scopedAccess?: true;              // solo si la cuenta es limitada
  credentialMode?: string | null;   // solo si la cuenta es limitada
  accesses: {
    source: "role"; roleName: string; companyName: string;
    modules: { name: string; permissions: string[] }[]
  }[];
  directGrants: { code: string; name: string; moduleName: string }[]
}
```

En `accesses`, una asignación sin empresa muestra `companyName: "Plataforma"`, y los permisos se devuelven como nombres legibles. Para un actor limitado, las empresas, roles y concesiones del usuario consultado se filtran según las empresas accesibles; se conservan los roles sin empresa.

##### Catálogo de permisos

```ts
Catalogo = {
  permissions: {
    id: string; code: string; name: string; description: string;
    dependsOn: string[]; mandatory: boolean;
    action?: "view" | "manage"   // presente en UserAccessController
  }[];
  modules: { code: string; name: string; permissions: string[] }[]
}
```

Solo incluye permisos conocidos cuyo módulo esté activo. Los grupos son de presentación: `home`, `customers`, `services`, `personnel`, `work_orders`, `warehouse`, `network`, `suppliers`, `service_records`, `billing`, `collections`, `activity`, `administration` y, si corresponde, `other`.

##### Auditoría

```ts
AuditoriaSimple = {
  id: string; action: string; category: string; entityType: string;
  companyId: string | null; companyName: string | null; createdAt: string;
  ipAddress: string | null; actorEmail: string | null;
  actorName: string | null; result: string | null
}

Auditoria = {
  id: string; action: string; title: string; description: string;
  eventType: "sign_in" | "sign_out" | "create" | "update" |
             "deactivate" | "denied" | "other";
  eventTypeName: string; category: string; categoryName: string;
  moduleName: string; entityType: string; entityName: string;
  entityId: string | null; companyId: string | null;
  companyName: string | null; actorName: string | null;
  actorEmail: string | null; createdAt: string; ipAddress: string | null;
  origin: string | null; correlationId: string | null;
  severity: "info" | "warning" | "critical"; severityName: string;
  result: "success" | "denied"; resultName: string
}

DetalleAuditoria = Auditoria & {
  changes: { field: string; before: string; after: string }[];
  readOnly: true
}
```

Los cambios de campos cuyo nombre sugiere contraseñas, tokens, secretos, hashes, CSRF o credenciales se enmascaran.

##### Dispositivo, permiso directo y acceso móvil

```ts
Dispositivo = {
  id: string; installId: string; platform: string;
  model: string | null; appVersion: string | null;
  status: string; // ACTIVE o REVOKED
  enrolledAt: string; revokedAt: string | null
}

PermisoDirecto = {
  id: string; userId: string; companyId: string | null;
  permissionCode: string; grantedByUserId: string; createdAt: string
}

PermisoMovil = { code: string; name: string; description: string }

AccesoMovil = {
  id: string; employeeId: string; userId: string;
  companyId: string; companyName: string;
  status: "PENDING" | "AUTHORIZED" | "SUSPENDED";
  referenceMac: string | null;
  fullName: string; firstName: string; lastName: string;
  jobTitle: string; documentType: string; documentNumber: string;
  email: string | null; phone: string | null; address: string | null;
  permissionCount: number;
  deviceStatus: "ENROLLED" | "PENDING" | "UNAVAILABLE";
  lastAccessAt: string | null; createdAt: string; updatedAt: string
}

DetalleAccesoMovil = AccesoMovil & {
  permissions: (PermisoMovil & { enabled: boolean })[];
  device: {
    id: string; installId: string; platform: string; model: string | null;
    status: string; enrolledAt: string
  } | null;
  permissionCatalog: PermisoMovil[]
}
```

`deviceStatus` es `UNAVAILABLE` si el acceso está suspendido; de lo contrario, `ENROLLED` si hay un dispositivo activo o `PENDING` si no lo hay. `lastAccessAt` es el último inicio de sesión del usuario, sin distinguir web y móvil. `permissions` y `permissionCount` reflejan solo concesiones directas.

##### Perfil propio

```ts
PerfilPropio = {
  user: {
    id: string; email: string; firstName: string; lastName: string;
    accountStatus: string; isActive: boolean;
    accessType: "Plataforma web";
    hasPhoto: boolean; photoUpdatedAt: string | null
  };
  companies: { companyId: string; legalName: string;
               tradeName: string | null; isDefault: boolean }[];
  roles: { code: string; name: string; companyId: string | null }[];
  permissions: string[];
  employee: {
    id: string; jobTitle: string; companyName: string;
    areaName: string | null; department: string | null;
    employmentStatus: string; employmentType: string | null;
    workModality: string | null
  } | null;
  devices: Dispositivo[]
}
```

##### Perfil administrativo

```ts
PerfilAdministrativo = {
  id: string; firstName: string; lastName: string;
  username: string; // parte del correo anterior a @
  email: string; phone: string | null; isActive: boolean;
  accountStatus: string; activatedAt: string | null; createdAt: string;
  lastLoginAt: string | null; emailVerified: boolean;
  credentialMode: string | null; authentication: string;
  platforms: ("Web" | "Móvil")[];
  globalAccess: boolean; scopedAccess: boolean;
  roleId: string | null;
  roles: { id: string; code: string; name: string; description: string | null }[];
  roleAssignments: { roleId: string; roleName: string;
                     companyId: string | null; companyName: string | null }[];
  companies: { companyId: string; legalName: string; tradeName: string | null;
               code: string; taxId: string | null; isActive: boolean;
               isDefault: boolean }[];
  defaultCompanyId: string | null;
  permissions: string[]; inheritedPermissions: string[];
  removedPermissions: string[];
  permissionCompanies: { [codigo: string]: string[] };
  localizedPermissions: string[];
  catalog: Catalogo;
  employee: {
    id: string; name: string; documentType: string; documentNumber: string;
    jobTitle: string; area: string | null; company: string | null
  } | null;
  canEdit: boolean; editRestriction: string | null;
  canEditAccess: boolean; canEditEmail: boolean; isSelf: boolean;
  pending: {
    [companyId: string]: {
      tasks: number; workOrders: number;
      contractualProcesses: number; mobileAccess: boolean
    }
  };
  version: string | null
}
```

`version` es un hash SHA-256 de 64 caracteres del estado del usuario y solo se entrega si el actor puede editarlo. `pending` también queda vacío cuando no puede editarlo. `platforms` es informativo.

#### Referencia de endpoints: IdentityController

Cuando se indica «Sin parámetros», el endpoint no define parámetros de ruta ni de consulta. Las cabeceras comunes de autenticación, CSRF y correlación son las descritas anteriormente.

##### 1. POST /api/v1/auth/invitations/accept

- **Propósito:** activar una cuenta invitada y establecer su contraseña.
- **Acceso:** público.
- **Parámetros:** ninguno.
- **Cuerpo:** `token`: string obligatorio, 20–200 caracteres; `password`: string obligatorio, 12–128 caracteres, con letra y número.
- **Respuesta 201:** `{ "status": "activated" }`. No emite cookies.
- **Errores:** 400 `INVALID_PASSWORD`; 400 `INVALID_INVITATION` si el token no existe, fue usado, fue invalidado, expiró o la cuenta ya no está pendiente.

##### 2. POST /api/v1/auth/login

- **Propósito:** validar credenciales y enviar el código de verificación por correo.
- **Acceso:** público.
- **Parámetros:** ninguno.
- **Cuerpo:** `email`: string obligatorio, correo válido, máximo 254; `password`: string obligatorio, 1–128 caracteres.
- **Respuesta 201:** `{ "status": "verification_required", "challengeId": "<uuid>", "expiresAt": "<fecha>" }`.
- **Errores:** 400 `INVALID_EMAIL`; 401 `INVALID_CREDENTIALS`; 503 `VERIFICATION_DELIVERY_FAILED`.

##### 3. POST /api/v1/auth/verification/resend

- **Propósito:** reemplazar y reenviar el código de un desafío vigente.
- **Acceso:** público.
- **Parámetros:** ninguno.
- **Cuerpo:** `challengeId`: UUID obligatorio.
- **Respuesta 201:** `{ "status": "verification_required", "expiresAt": "<fecha>" }`.
- **Errores:** 401 `INVALID_VERIFICATION_CODE` si el desafío no existe, expiró, se usó, fue invalidado o agotó los reenvíos; 503 `VERIFICATION_DELIVERY_FAILED`.

##### 4. POST /api/v1/auth/verification

- **Propósito:** verificar el código y crear la sesión.
- **Acceso:** público.
- **Parámetros:** ninguno.
- **Cuerpo:** `challengeId`: UUID obligatorio; `code`: string obligatorio que cumple `^\d{6}$`. Enviarlo como texto para conservar ceros iniciales.
- **Respuesta 201:** **Sesión**, más `Set-Cookie` para `hisp_session` y `hisp_csrf`. En esta respuesta, `user.photoUpdatedAt` es siempre `null`; consultar después `GET /api/v1/auth/session` para obtener el valor real.
- **Errores:** 401 `INVALID_VERIFICATION_CODE`; 500 `SESSION_UNAVAILABLE`.

##### 5. POST /api/v1/auth/logout

- **Propósito:** revocar la sesión actual.
- **Acceso:** sesión, sin permiso específico.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta 201:** `{ "status": "signed_out" }`, con cookies de borrado.
- **Errores específicos:** ninguno adicional.

##### 6. GET /api/v1/auth/session

- **Propósito:** obtener la sesión actual, empresas visibles, permisos y política.
- **Acceso:** sesión, sin permiso específico.
- **Parámetros:** ninguno.
- **Respuesta 200:** **Sesión**.
- **Errores específicos:** ninguno adicional. Esta consulta cuenta como actividad.

##### 7. GET /api/v1/form-drafts/:formKey

- **Propósito:** leer un borrador propio.
- **Acceso:** sesión, sin permiso específico.
- **Ruta:** `formKey`: `^[a-z0-9-]{3,40}$`.
- **Respuesta 200:** `{ "formKey": "<clave>", "step": 0, "payload": {}, "status": "OPEN", "updatedAt": "<fecha>" }`. Si no existe o no está `OPEN`, el servicio devuelve `null` y la respuesta queda vacía.
- **Errores:** 400 `INVALID_DRAFT`.

##### 8. PUT /api/v1/form-drafts/:formKey

- **Propósito:** crear o reemplazar un borrador propio y marcarlo `OPEN`.
- **Acceso:** sesión, sin permiso específico.
- **Ruta:** `formKey`, igual que en la lectura.
- **Cuerpo:** `step`: entero obligatorio de 0 a 10; `payload`: objeto JSON obligatorio. El JSON serializado admite hasta 80 000 caracteres.
- **Respuesta 200:** el mismo objeto de borrador.
- **Errores:** 400 `INVALID_DRAFT` por clave inválida o contenido demasiado grande.

##### 9. DELETE /api/v1/form-drafts/:formKey

- **Propósito:** eliminar físicamente un borrador propio.
- **Acceso:** sesión, sin permiso específico.
- **Ruta:** `formKey`, igual que en la lectura.
- **Cuerpo:** ninguno.
- **Respuesta 200:** `{ "status": "cleared" }`, incluso si no existía.
- **Errores:** 400 `INVALID_DRAFT`.

##### 10. POST /api/v1/auth/company

- **Propósito:** cambiar la empresa activa de la sesión actual.
- **Acceso:** sesión, sin permiso específico; se exige acceso a la empresa.
- **Parámetros:** ninguno.
- **Cuerpo:** `companyId`: UUID obligatorio.
- **Respuesta 201:** **Sesión** con los permisos de la nueva empresa.
- **Errores:** 404 `NOT_FOUND` si la empresa no existe o está inactiva; 403 `FORBIDDEN`. Para una cuenta limitada, el guard puede devolver 403 antes de que el servicio compruebe la existencia.

##### 11. GET /api/v1/companies

- **Propósito:** listar empresas visibles.
- **Acceso:** `companies.view`.
- **Consulta:** `page`, `pageSize`, `search`, `status`, todos opcionales.
  - Sin `page`: devuelve un arreglo completo ordenado por razón social e ignora los demás filtros.
  - Con `page`: activa la paginación. `page` empieza en **0**; valores negativos o no enteros se convierten en 0.
  - `pageSize`: 10, 20 o 50; cualquier otro valor usa 10.
  - `search`: busca sin distinguir mayúsculas en razón social, nombre comercial, RUC y código.
  - `status`: `active` o `inactive`; otros valores no filtran.
- **Respuesta 200:** `Empresa[]` o `{ items: Empresa[], total: number, page: number, pageSize: number, indicators: { total: number, active: number, inactive: number } }`. Los indicadores corresponden a todo el alcance visible.
- **Errores específicos:** ninguno adicional.

##### 12. GET /api/v1/companies/:companyId

- **Propósito:** consultar una empresa.
- **Acceso:** `companies.view` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Respuesta 200:** **Empresa**.
- **Errores:** 404 `NOT_FOUND`.

##### 13. POST /api/v1/companies/lookup/ruc

- **Propósito:** consultar datos tributarios en el proveedor externo Factiliza y auditar la consulta.
- **Acceso:** `companies.manage`.
- **Cuerpo:** `taxId`: string obligatorio de 11 dígitos.
- **Respuesta 201:**

```ts
{
  source: "ruc"; documentNumber: string;
  firstName: null; paternalSurname: null; maternalSurname: null;
  fullName: null; birthDate: null; sex: null;
  address: string | null; locationDepartment: string | null;
  locationProvince: string | null; locationDistrict: string | null;
  ubigeo: string | null; taxId: string | null;
  legalName: string | null; tradeName: string | null;
  taxpayerType: string | null; taxStatus: string | null;
  taxpayerCondition: string | null; retentionAgent: string | null;
  perceptionAgent: string | null; fuelPerceptionAgent: string | null;
  goodTaxpayer: string | null
}
```

- **Errores:** 400 `INVALID_TAX_ID`; 404 `LOOKUP_NOT_FOUND`; 503 `LOOKUP_UNAVAILABLE`, `LOOKUP_LIMIT` o `LOOKUP_UNAUTHORIZED`; 504 `LOOKUP_TIMEOUT`.

##### 14. POST /api/v1/companies

- **Propósito:** crear una empresa en entorno de facturación `SANDBOX`.
- **Acceso:** `companies.manage`. Las cuentas limitadas no pueden crear empresas.
- **Cuerpo:**

| Campo | Tipo | Validación |
|---|---|---|
| `code` | string opcional | `^[A-Za-z0-9_-]{2,30}$`; se guarda en mayúsculas. Si se omite, se genera `EMP-00001`, etc. |
| `legalName` | string obligatorio | 2–200 caracteres |
| `tradeName` | string opcional | máximo 200 |
| `taxId` | string opcional | máximo 20 en DTO; tras recortar, debe tener 11 dígitos o quedar vacío |
| `email` | string opcional | correo válido, máximo 254 |
| `phone` | string opcional | máximo 30 |
| `address` | string opcional | máximo 500 |
| `ubigeo` | string opcional | 6 dígitos |
| `locationDepartment`, `locationProvince`, `locationDistrict`, `taxpayerStatus`, `taxpayerCondition` | string opcionales | máximo 80 cada uno |
| `taxpayerType` | string opcional | máximo 120 |
| `isActive` | boolean opcional | predeterminado `true` |

- **Respuesta 201:** **Empresa**. La creación no agrega automáticamente una membresía para el creador.
- **Errores:** 400 `INVALID_TAX_ID`, `INVALID_UBIGEO`; 403 `FORBIDDEN`; 409 `DUPLICATE_COMPANY`.

##### 15. DELETE /api/v1/companies/:companyId

- **Propósito:** eliminar una empresa sin registros relacionados.
- **Acceso:** `companies.manage` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Respuesta 200:** `{ "status": "deleted" }`.
- **Errores:** 404 `NOT_FOUND`; 409 `COMPANY_IN_USE` si tiene membresías, roles, sesiones, auditoría, configuración o personal; 409 `CONFLICT` por otras relaciones de base de datos.

##### 16. POST /api/v1/companies/:companyId/logo

- **Propósito:** cargar o reemplazar el logo de una empresa.
- **Acceso:** `companies.manage` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Cuerpo:** multipart con un archivo JPEG, PNG o WebP de hasta 5 MiB. El MIME declarado debe coincidir con el contenido detectado.
- **Respuesta 201:** **Empresa**.
- **Errores:** 400 `INVALID_LOGO`, `INVALID_FILE`; 404 `NOT_FOUND`; 406 `REQUEST_REJECTED` si no es multipart; 413 `REQUEST_REJECTED`.

##### 17. GET /api/v1/companies/:companyId/logo

- **Propósito:** descargar el logo.
- **Acceso:** `companies.view` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Respuesta 200:** bytes de la imagen; `Content-Type` detectado, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`; 500 si el archivo registrado no puede leerse.

##### 18. DELETE /api/v1/companies/:companyId/logo

- **Propósito:** eliminar el logo.
- **Acceso:** `companies.manage` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Respuesta 200:** **Empresa**, con `hasLogo: false`.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`.

##### 19. POST /api/v1/companies/:companyId/certificate

- **Propósito:** cargar o reemplazar el certificado digital de una empresa.
- **Acceso:** `companies.manage` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Cuerpo:** multipart con un archivo no vacío de hasta 1 MiB, extensión `.pfx`, `.p12`, `.pem`, `.cer` o `.crt`. Se valida la extensión y el tamaño.
- **Respuesta 201:** `{ "certificateStatus": "NONE" | "CONFIGURED", "solUserHint": string | null }`. Queda `CONFIGURED` si ya existe una contraseña de certificado almacenada.
- **Errores:** 400 `INVALID_CERTIFICATE`, `INVALID_FILE`; 404 `NOT_FOUND`; 406 o 413 `REQUEST_REJECTED`.

##### 20. PATCH /api/v1/companies/:companyId/tax-credentials

- **Propósito:** guardar credenciales SOL y la contraseña del certificado.
- **Acceso:** `companies.manage` y acceso a la empresa.
- **Ruta:** `companyId`: UUID.
- **Cuerpo:** `solUser`: string opcional, máximo 40; `solSecret`: string opcional, máximo 80; `certificatePassword`: string opcional, máximo 80. Los valores se recortan; los omitidos, nulos o vacíos conservan el valor anterior.
- **Respuesta 200:** `{ "certificateStatus": "NONE" | "CONFIGURED", "solUserHint": string | null }`.
- **Errores:** 404 `NOT_FOUND`; 503 `TAX_ENCRYPTION_UNAVAILABLE` si no hay una clave de cifrado válida.

##### 21. PATCH /api/v1/companies/:companyId

- **Propósito:** actualizar parcialmente una empresa.
- **Acceso:** `companies.manage` y acceso a la empresa. Cambiar el entorno de facturación exige además `billing.environment.manage` en esa empresa.
- **Ruta:** `companyId`: UUID.
- **Cuerpo:** los mismos campos de creación, todos opcionales y con las mismas validaciones, **excepto `code`**, que no se admite. Agrega `billingEnvironment`: `"SANDBOX"` o `"PRODUCTION"`.
  - Se convierten a `null` los textos vacíos de `taxId`, `tradeName`, `address`, `ubigeo`, ubicación y datos tributarios. Esos campos también admiten `null`.
- **Respuesta 200:** **Empresa**.
- **Errores:** 400 `INVALID_TAX_ID`, `INVALID_UBIGEO`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `BILLING_NOT_READY` al pasar a producción sin certificado configurado y credenciales SOL; 409 `CONFLICT` por duplicados.

##### 22. GET /api/v1/users

- **Propósito:** listar usuarios visibles.
- **Acceso:** `users.view`.
- **Consulta opcional:**
  - `page`: activa la paginación; base 0, igual que en empresas. Sin este parámetro se devuelve un arreglo ordenado por correo y se ignoran los filtros.
  - `pageSize`: 10, 20 o 50; predeterminado 10.
  - `search`: se recorta a 80 caracteres; busca por nombres, apellidos, correo y razón social.
  - `companyId`: UUID; un valor con formato inválido se ignora.
  - `role`: código `^[a-z_]+$`; otros valores se ignoran.
  - `status`: `active`, `pending` o `inactive`; otros valores se ignoran.
- **Respuesta 200:** `Cuenta[]` o:

```ts
{
  items: Cuenta[]; total: number; page: number; pageSize: number;
  indicators: { total: number; active: number; pending: number; disabled: number };
  companies: { id: string; legalName: string; isActive: boolean }[];
  roles: { code: string; name: string }[]
}
```

La lista paginada se ordena por apellidos y nombres.

- **Errores:** 403 `FORBIDDEN` si se filtra por una empresa inaccesible.

##### 23. GET /api/v1/users/email-available

- **Propósito:** comprobar si un correo está libre en toda la plataforma.
- **Acceso:** `users.manage`.
- **Consulta:** `email`: string; si falta se usa una cadena vacía, que resulta inválida.
- **Respuesta 200:** `{ "available": true }` o `{ "available": false }`.
- **Errores:** 400 `INVALID_EMAIL`.

##### 24. GET /api/v1/users/registration-options

- **Propósito:** obtener empresas, roles, permisos delegables y política para registrar usuarios.
- **Acceso:** `users.manage`.
- **Parámetros:** ninguno.
- **Respuesta 200:**

```ts
{
  companies: {
    id: string; code: string; legalName: string; tradeName: string | null;
    taxId: string | null; isActive: boolean; delegablePermissions: string[]
  }[];
  roles: {
    id: string; code: string; name: string; description: string | null;
    requiresCompany: true; canSelectAllCompanies: true; permissions: string[]
  }[];
  permissions: Catalogo["permissions"];
  modules: Catalogo["modules"];
  passwordPolicy: {
    minLength: 12; maxLength: 128; requireLetter: true; requireNumber: true;
    message: string; requireChangeOnFirstLogin: false
  };
  invitationTtlHours: 48
}
```

- **Errores específicos:** ninguno adicional.

##### 25. GET /api/v1/users/:userId

- **Propósito:** consultar el detalle de un usuario.
- **Acceso:** `users.view`; el actor debe compartir una empresa con el usuario o ser administrador general global.
- **Ruta:** `userId`: UUID.
- **Respuesta 200:** **DetalleCuenta**.
- **Errores:** 404 `NOT_FOUND`.

##### 26. POST /api/v1/users/bulk

- **Propósito:** activar, desactivar o asignar un rol a varios usuarios.
- **Acceso:** `users.manage`.
- **Cuerpo:**
  - `userIds`: arreglo obligatorio de 1 a 100 UUID v4.
  - `action`: `"activate"`, `"deactivate"` o `"assign_role"`.
  - `companyId`: UUID, obligatorio para `assign_role`.
  - `roleCode`: string `^[a-z_]+$`, obligatorio para `assign_role`.
- **Respuesta 201:** `{ "results": [{ "id": "<uuid>", "status": "updated" }, { "id": "<uuid>", "status": "rejected", "message": "<motivo>" }] }`.
- **Comportamiento:** procesa cada usuario por separado, sin transacción global. Los fallos individuales se devuelven dentro de la respuesta 201. En `assign_role`, primero asigna la empresa y luego reemplaza el rol; si falla el segundo paso, la membresía puede quedar asignada.
- **Errores:** los comunes de validación y autorización; los errores por usuario aparecen en `results`.

##### 27. POST /api/v1/users

- **Propósito:** crear una cuenta limitada vinculada a un trabajador.
- **Acceso:** `users.manage` en cada empresa seleccionada y en la empresa del trabajador.
- **Cuerpo:**

| Campo | Tipo | Validación y comportamiento |
|---|---|---|
| `employeeId` | UUID obligatorio | Trabajador no eliminado y sin cuenta vinculada. Los nombres se toman de su ficha. |
| `email` | string obligatorio | Correo válido, máximo 254; se normaliza. |
| `companyId` | UUID condicional | Obligatorio si no se envía `companyIds`. Si se envían ambos, debe coincidir con la empresa predeterminada. |
| `companyIds` | UUID[] opcional | 1–500 UUID únicos. |
| `defaultCompanyId` | UUID condicional | Obligatorio con varias empresas si no se envía `companyId`; debe pertenecer a la lista. |
| `roleCode` | string condicional | `^[a-z_]+$`; obligatorio si no se envía `roleId`. |
| `roleId` | UUID opcional | Tiene prioridad para buscar el rol; si también se envía `roleCode`, ambos deben coincidir. |
| `permissions` | string[] condicional | Hasta 500 códigos únicos, máximo 120 caracteres cada uno. Obligatorio si se envía `companyIds`; admite arreglo vacío. Si se omite, se usan los permisos delegables del rol. |
| `credentialMode` | string opcional | `invitation` (predeterminado) o `admin_password`. |
| `initialPassword` | string condicional | 12–128 caracteres; obligatoria con `admin_password` y prohibida con `invitation`. |
| `confirmPassword` | string condicional | 1–128 caracteres; obligatoria con `admin_password`, debe coincidir con `initialPassword`. |

- **Respuesta 201:**

```json
{
  "id": "<uuid>",
  "email": "<correo>",
  "accountStatus": "PENDING_ACTIVATION",
  "credentialMode": "invitation",
  "companyIds": ["<uuid>"],
  "defaultCompanyId": "<uuid>"
}
```

Con `admin_password`, `accountStatus` es `ACTIVE`.

- **Errores:** 400 `COMPANY_REQUIRED`, `DUPLICATE_COMPANY`, `DEFAULT_COMPANY_REQUIRED`, `INVALID_DEFAULT_COMPANY`, `INVALID_COMPANY`, `INVALID_CREDENTIAL_MODE`, `INVALID_ROLE`, `PERMISSIONS_REQUIRED`, `INVALID_PASSWORD`, `PASSWORD_MISMATCH`, `INVALID_CREDENTIALS`, `INVALID_EMAIL`, `DUPLICATE_PERMISSION`, `UNKNOWN_PERMISSION`, `MANDATORY_PERMISSION`, `PERMISSION_DEPENDENCY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_USER`, `EMPLOYEE_ALREADY_LINKED`; 503 `INVITATION_DELIVERY_FAILED`. En este último caso la cuenta ya quedó creada y puede reenviarse la invitación.

##### 28. PATCH /api/v1/users/:userId

- **Propósito:** actualizar datos personales o activar/desactivar una cuenta.
- **Acceso:** `users.manage`, con las restricciones de administración del usuario.
- **Ruta:** `userId`: UUID.
- **Cuerpo:** `firstName`: string opcional, 1–100; `lastName`: string opcional, 1–150; `phone`: string opcional o `null`, máximo 30; `isActive`: boolean opcional.
- **Respuesta 200:** `{ "id": "<uuid>", "email": "<correo>", "isActive": true, "accountStatus": "ACTIVE" }`.
- **Comportamiento:** desactivar revoca todas las sesiones. No se puede desactivar la propia cuenta ni activar una cuenta pendiente sin aceptar la invitación.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `ACTIVATION_REQUIRED`, `LAST_ADMINISTRATOR`.

##### 29. POST /api/v1/users/:userId/access

- **Propósito:** agregar un rol y una membresía de empresa al usuario.
- **Acceso:** `users.manage` en la empresa indicada.
- **Ruta:** `userId`: UUID.
- **Cuerpo:** `companyId`: UUID obligatorio; `roleCode`: string obligatorio, 2–50 caracteres.
- **Respuesta 201:** `{ "status": "assigned" }`.
- **Comportamiento:** conserva otros roles existentes. Si el mismo rol ya está asignado, no lo duplica. Primero crea la asignación de rol y después la membresía, en operaciones separadas. Una membresía nueva se crea con `isDefault: false`.
- **Errores:** 400 `INVALID_COMPANY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `CONFLICT`.

##### 30. POST /api/v1/users/:userId/invitation

- **Propósito:** reenviar una invitación pendiente e invalidar la anterior.
- **Acceso:** `users.manage`; el usuario debe estar visible.
- **Ruta:** `userId`: UUID.
- **Cuerpo:** ninguno.
- **Respuesta 201:** `{ "status": "invitation_sent" }`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 503 `INVITATION_DELIVERY_FAILED`.

##### 31. POST /api/v1/users/:userId/password

- **Propósito:** restablecimiento administrativo de contraseña.
- **Acceso:** `users.manage`, con restricciones de administración del usuario.
- **Ruta:** `userId`: UUID.
- **Cuerpo:** `password`: string obligatorio, 12–128 caracteres; debe incluir letra ASCII y número.
- **Respuesta 201:** cuerpo vacío. Revoca todas las sesiones del usuario.
- **Errores:** 400 `BAD_REQUEST` por longitud o tipo; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `ACTIVATION_REQUIRED`. Si la contraseña cumple la longitud pero no contiene letra y número, el servicio lanza un error genérico que termina en 500 `INTERNAL_ERROR`, porque este método no captura esa excepción de política.

##### 32. POST /api/v1/users/role-assignments/:assignmentId/revoke

- **Propósito:** desactivar una asignación de rol.
- **Acceso:** `users.manage`, más comprobaciones sobre la empresa y el usuario.
- **Ruta:** `assignmentId`: UUID, obtenido de `roles[].assignmentId` de la cuenta.
- **Cuerpo:** ninguno.
- **Respuesta 201:** cuerpo vacío. La membresía de empresa se conserva.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `CONFLICT` si se intenta retirar al último administrador general.

##### 33. GET /api/v1/access/roles

- **Propósito:** listar roles activos y sus permisos concedidos.
- **Acceso:** `access.view`.
- **Parámetros:** ninguno.
- **Respuesta 200:** arreglo ordenado por nombre de `{ id: string, code: string, name: string, description: string | null, permissions: string[] }`.
- **Errores específicos:** ninguno adicional.

##### 34. GET /api/v1/audit

- **Propósito:** consultar eventos de auditoría.
- **Acceso:** `audit.view`. El administrador general global ve todos; los demás ven eventos de sus empresas y eventos propios.
- **Consulta opcional:**
  - `page`: activa la paginación, base 0. El tamaño es fijo en 25.
  - `category`: `access`, `users`, `companies`, `web`, `mobile`, `warehouse`, `modules`.
  - `period`: `today`, `7`, `30`; otro valor u omisión equivale a todo el periodo. Usa la zona `America/Lima`.
  - `eventType`: `sign_in`, `sign_out`, `create`, `update`, `deactivate`, `denied`.
  - `severity`: `info`, `warning`, `critical`.
  - `companyId`: UUID; si el formato es inválido se ignora.
  - `search`: máximo efectivo de 80 caracteres.
- **Respuesta 200 sin `page`:** `{ categories: [{ code, name, description, count }], items: AuditoriaSimple[] }`. Se toman los 300 eventos más recientes y después se filtra por categoría; los conteos se calculan sobre esos 300.
- **Respuesta 200 con `page`:**

```ts
{
  items: Auditoria[]; total: number; page: number; pageSize: 25;
  indicators: { total: number; access: number; administrative: number; critical: number };
  categories: { code: string; name: string; count: number }[]; // incluye "all"
  companies: { id: string; legalName: string }[];
  eventTypes: { code: string; name: string }[]
}
```

- **Errores:** 403 `FORBIDDEN` por una empresa inaccesible en la consulta paginada.

##### 35. GET /api/v1/audit/export

- **Propósito:** exportar auditoría a CSV y registrar la exportación.
- **Acceso:** `audit.view`, con el mismo alcance.
- **Consulta:** `category`, `period`, `eventType`, `severity`, `companyId`, `search`, con las reglas de la consulta paginada.
- **Respuesta 200:** CSV UTF-8 con BOM; `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="auditoria-hisp.csv"`, `Cache-Control: private, no-store`.
- **Columnas:** ID, Evento, Tipo, Categoría, Usuario, Correo, Empresa, Módulo, Entidad, Registro, Fecha, IP, Origen, Severidad, Resultado, Correlación, Cambios. Las celdas que podrían interpretarse como fórmulas se neutralizan.
- **Errores:** 403 `FORBIDDEN`; 413 `EXPORT_TOO_LARGE` si supera 5000 eventos.

##### 36. GET /api/v1/audit/:eventId

- **Propósito:** consultar un evento y sus cambios.
- **Acceso:** `audit.view` y visibilidad del evento.
- **Ruta:** `eventId`: UUID.
- **Respuesta 200:** **DetalleAuditoria**.
- **Errores:** 404 `NOT_FOUND`.

##### 37. GET /api/v1/staff

- **Propósito:** listar las mismas cuentas que `GET /api/v1/users` sin paginación.
- **Acceso:** `staff.view`.
- **Parámetros:** ninguno.
- **Respuesta 200:** `Cuenta[]`, ordenado por correo.
- **Errores específicos:** ninguno adicional.

##### 38. GET /api/v1/settings/session

- **Propósito:** consultar la política institucional de sesiones.
- **Acceso:** `settings.view`.
- **Parámetros:** ninguno.
- **Respuesta 200:**

```json
{
  "sessionPolicy": "IDLE_TIMEOUT",
  "idleTimeoutMinutes": 30,
  "absoluteTimeoutMinutes": 480,
  "idleTimeoutOptions": [15, 30, 60, 120, 240, 1440],
  "absoluteTimeoutOptions": [60, 240, 480, 720, 1440, 10080, 43200],
  "updatedAt": null
}
```

`updatedAt` siempre se devuelve como `null`, aunque la base almacene una fecha de actualización.

- **Errores específicos:** ninguno adicional.

##### 39. PATCH /api/v1/settings/session

- **Propósito:** cambiar la política global de sesiones.
- **Acceso:** `settings.manage`.
- **Cuerpo:** `sessionPolicy`: obligatorio, `IDLE_TIMEOUT` o `ABSOLUTE_TIMEOUT`; `idleTimeoutMinutes`: entero, obligatorio para el primer modo, uno de 15, 30, 60, 120, 240, 1440; `absoluteTimeoutMinutes`: entero, obligatorio para el segundo modo, uno de 60, 240, 480, 720, 1440, 10080, 43200. Solo se actualiza la duración del modo seleccionado.
- **Respuesta 200:** `{ "sessionPolicy": "ABSOLUTE_TIMEOUT", "idleTimeoutMinutes": 30, "absoluteTimeoutMinutes": 480 }`.
- **Errores:** 400 `INVALID_SETTING` si falta la duración correspondiente; 400 `BAD_REQUEST`.

##### 40. GET /api/v1/dashboard/summary

- **Propósito:** obtener un resumen de las empresas visibles.
- **Acceso:** `dashboard.view`. Cada bloque adicional depende de los permisos del usuario en alguna empresa visible.
- **Parámetros:** ninguno.
- **Respuesta 200:**

```ts
{
  companies: { total: number; active: number };
  users: { total: number; active: number; pendingActivation: number; inactive: number };
  personnel: { total: number } | null;
  customers: { total: number; domestic: number; corporate: number } | null;
  suppliers: { total: number } | null;
  products: { total: number } | null;
  billing: null; collections: null;
  timezone: "America/Lima";
  auditEventsToday: number;
  usersByCompany: { companyId: string; legalName: string; total: number; active: number }[];
  recentAccess: EventoReciente[];
  recentAudit: EventoReciente[]
}

EventoReciente = {
  id: string; companyId: string | null; userId: string | null;
  action: string; entityType: string; entityId: string | null;
  oldValues: unknown | null; newValues: unknown | null;
  ipAddress: string | null; userAgent: string | null;
  correlationId: string | null; createdAt: string;
  user: { email: string; firstName: string; lastName: string } | null
}
```

Se leen los 12 eventos más recientes: `recentAudit` toma los 6 primeros y `recentAccess` hasta 6 eventos `auth.*` de esos 12. Estos eventos recientes se devuelven como registros de auditoría, sin la transformación de presentación de `/audit`.

- **Errores específicos:** ninguno adicional.

##### 41. GET /api/v1/dashboard/executive

- **Propósito:** obtener indicadores ejecutivos.
- **Acceso:** `dashboard.view`. Los bloques se calculan solo para empresas donde el usuario tiene `customers.view`, `suppliers.view`, `services.view` o `warehouse.view`, respectivamente.
- **Consulta opcional:**
  - `period`: `today`, `7d`, `30d`, `month`, `previous`, `quarter`, `year`, `custom`. Predeterminado: `30d`.
  - `from`, `to`: fechas `YYYY-MM-DD`, obligatorias si `period=custom`. Ambos días se incluyen.
  - `companyId`: empresa visible. Sin filtro se agregan todas las visibles.
  - `customerType`: `DOMESTIC` o `CORPORATE`; otros valores se ignoran.
  - `district`, `serviceType`: texto.
- **Respuesta 200:**

```ts
type Oculto = { status: "forbidden" };
type NoDisponible = { status: "unavailable" };
type Valor = { status: "ok"; value: number } | Oculto;

{
  generatedAt: string; timezone: "America/Lima"; environment: string;
  period: { key: string; from: string; to: string; label: string };
  filters: { companyId: string | null; customerType: string | null;
             district: string | null; serviceType: string | null };
  companies: { id: string; legalName: string }[];
  options: { districts: string[]; serviceTypes: string[] };
  indicators: {
    customers: { status: "ok"; total: number; domestic: number; corporate: number } | Oculto;
    domestic: Valor; corporate: Valor; activeCustomers: Valor; inactiveCustomers: Valor;
    suspendedCustomers: NoDisponible | Oculto;
    pendingInstallation: NoDisponible | Oculto;
    suppliers: Valor; activeServices: Valor;
    billing: NoDisponible; collections: NoDisponible; receivable: NoDisponible
  };
  growth: { status: "ok"; points: { day: string; signups: number }[] } | Oculto;
  portfolio: { status: "ok"; active: number; inactive: number;
               suspended: null; pending: null } | Oculto;
  plans: { status: "ok"; rows: { plan: string; currency: string;
           count: number; amount: string | null }[] } | Oculto;
  composition: { status: "ok"; domestic: number; corporate: number; total: number } | Oculto;
  activity: NoDisponible; heatmap: NoDisponible; quality: NoDisponible;
  finance: NoDisponible; aging: NoDisponible;
  geo: { status: "ok"; located: number; missing: number;
         points: { latitude: number; longitude: number;
                   customerType: string; district: string | null }[] } | Oculto;
  districts: { status: "ok"; rows: { district: string; count: number }[] } | Oculto;
  serviceTypes: { status: "ok"; rows: { type: string; count: number }[];
                  unit: "servicios" } | Oculto;
  churn: { status: "ok"; signups: number; cancellations: null } | Oculto;
  workOrders: NoDisponible;
  inventory: {
    status: "ok"; products: number;
    low: { code: string; name: string; warehouse: string;
           stock: string; minimum: string }[];
    outOfStock: number; entries: number; exits: number; movements: number
  } | Oculto
}
```

`period.to` es un límite exclusivo. `geo.points` contiene como máximo 300 puntos.

- **Errores:** 400 `INVALID_RANGE`; 403 `FORBIDDEN`.

#### Referencia de endpoints: MobileAccessController

##### 42. GET /api/v1/account/profile

- **Propósito:** consultar el perfil del usuario autenticado y su ficha laboral.
- **Acceso:** sesión, sin permiso específico. No exige `mobile.profile.read`.
- **Parámetros:** ninguno.
- **Respuesta 200:** **PerfilPropio**.
  - En cuentas limitadas, `permissions` corresponde a la empresa activa. En cuentas heredadas concatena los permisos de todas las concesiones y puede contener duplicados.
  - `devices` solo se llena para el administrador general global o quien tenga `users.mobile.view` en la empresa activa; para los demás es `[]`.
  - `user.accessType` es siempre `"Plataforma web"`.
- **Errores:** 404 `NOT_FOUND` si la cuenta no está disponible.

##### 43. POST /api/v1/account/photo

- **Propósito:** cargar o reemplazar la fotografía propia.
- **Acceso:** sesión, sin permiso específico.
- **Cuerpo:** multipart con un archivo JPEG, PNG o WebP, no vacío, de hasta 5 MiB. El formato se determina por los bytes; no se exige coincidencia con el MIME declarado.
- **Respuesta 201:** **PerfilPropio** actualizado.
- **Errores:** 400 `INVALID_PHOTO`; 404 `NOT_FOUND`; 406 o 413 `REQUEST_REJECTED`; 500 `PHOTO_STORE_FAILED`.

##### 44. GET /api/v1/account/photo

- **Propósito:** descargar la fotografía propia.
- **Acceso:** sesión, sin permiso específico.
- **Parámetros:** ninguno.
- **Respuesta 200:** bytes de imagen con `Content-Type: image/jpeg`, `image/png` o `image/webp`; `Cache-Control: private, no-store`; `X-Content-Type-Options: nosniff`.
- **Errores:** 404 `NOT_FOUND` si no hay fotografía; 500 `PHOTO_UNAVAILABLE` si no puede leerse el archivo.

##### 45. GET /api/v1/users/:userId/grants

- **Propósito:** listar concesiones directas de un usuario.
- **Acceso:** `users.view` y, además, `users.mobile.view` en la empresa activa o administrador general global.
- **Ruta:** `userId`: UUID.
- **Respuesta 200:** `PermisoDirecto[]`, del más reciente al más antiguo. Para un actor limitado solo incluye concesiones de sus empresas. No comprueba por separado que el usuario exista.
- **Errores específicos:** 403 `FORBIDDEN`.

##### 46. POST /api/v1/users/:userId/grants

- **Propósito:** conceder un permiso directo.
- **Acceso:** sesión. El controlador no declara un permiso fijo. El administrador general global puede conceder cualquier permiso conocido. Los demás deben poseer el permiso en la empresa indicada. Un actor limitado necesita además `users.manage` en esa empresa y no puede concederse permisos a sí mismo.
- **Ruta:** `userId`: UUID.
- **Cuerpo:** `permissionCode`: string obligatorio, máximo 80, debe existir en el catálogo; `companyId`: UUID opcional. Si se omite o es `null`, la concesión es global.
- **Respuesta 201:** **PermisoDirecto**. Si ya existe la misma concesión, devuelve la existente.
- **Reglas:** un destinatario limitado requiere una empresa en la que tenga membresía activa. Este endpoint no valida dependencias al crear la concesión; estas se aplican después al calcular permisos efectivos.
- **Errores:** 400 `UNKNOWN_PERMISSION`; 403 `FORBIDDEN`; 409 `PERMISSION_REVOKED` si el permiso fue retirado al destinatario limitado mediante una personalización; 409 `CONFLICT` si la clave foránea del usuario no existe.

##### 47. DELETE /api/v1/users/:userId/grants/:grantId

- **Propósito:** eliminar una concesión directa.
- **Acceso:** sesión y las mismas reglas de delegación que para conceder el permiso.
- **Ruta:** `userId`: UUID; `grantId`: UUID. El controlador valida `userId`, pero **no lo pasa al servicio**: la concesión se busca únicamente por `grantId`.
- **Respuesta 200:** `{ "status": "revoked" }`.
- **Errores:** 404 `NOT_FOUND`; 403 `FORBIDDEN`; 400 `UNKNOWN_PERMISSION`.

##### 48. GET /api/v1/mobile/accesses

- **Propósito:** listar accesos móviles administrables.
- **Acceso:** `users.mobile.view`.
- **Consulta opcional:**
  - `q`: busca por nombre, apellido, documento, correos del trabajador y correo del usuario.
  - `companyId`: filtra por empresa accesible.
  - `status`: `PENDING`, `AUTHORIZED`, `SUSPENDED`; otros valores se ignoran.
  - `page`: empieza en **1**, a diferencia de los listados de IdentityController. Predeterminado 1.
  - `pageSize`: predeterminado 10, limitado entre 1 y 50.
- **Respuesta 200:**

```ts
{
  items: AccesoMovil[]; total: number; page: number; pageSize: number;
  indicators: { authorized: number; pending: number; suspended: number; enrolled: number };
  companies: { id: string; legalName: string }[]; // activas, máximo 200
  permissionCatalog: PermisoMovil[]
}
```

Los indicadores abarcan todo el alcance del actor, independientemente de los filtros. `enrolled` cuenta dispositivos activos de usuarios que tienen un acceso móvil dentro de ese alcance.

- **Errores:** 403 `FORBIDDEN`. La paginación no exige enteros; enviar valores enteros para evitar errores de consulta.

##### 49. GET /api/v1/mobile/accesses/employees

- **Propósito:** buscar trabajadores elegibles para registrar acceso móvil: no eliminados, con cuenta vinculada y sin acceso móvil previo.
- **Acceso:** `users.mobile.view`.
- **Consulta:** `q`: string, predeterminado vacío; con menos de 2 caracteres devuelve `[]`. `companyId`: filtro opcional de empresa.
- **Respuesta 200:** máximo 12 elementos:

```ts
{
  id: string; userId: string | null;
  firstName: string; lastName: string; fullName: string;
  documentType: string; documentNumber: string; jobTitle: string;
  companyId: string; companyName: string; areaName: string | null;
  phone: string | null; email: string | null; address: string | null
}[]
```

- **Errores:** 403 `FORBIDDEN`.

##### 50. GET /api/v1/mobile/accesses/:id

- **Propósito:** consultar el detalle de un acceso móvil.
- **Acceso:** `users.mobile.view` y acceso a la empresa del registro.
- **Ruta:** `id`: UUID del acceso móvil, distinto del ID de usuario.
- **Respuesta 200:** **DetalleAccesoMovil**.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### 51. POST /api/v1/mobile/accesses

- **Propósito:** registrar el acceso móvil de un trabajador y sincronizar sus permisos.
- **Acceso:** `users.mobile.view`, declarado tanto para lectura como para escritura, y acceso a la empresa.
- **Cuerpo:**
  - `employeeId`: UUID obligatorio.
  - `companyId`: UUID obligatorio; debe coincidir con la empresa del trabajador.
  - `status`: obligatorio, `PENDING`, `AUTHORIZED` o `SUSPENDED`.
  - `referenceMac`: string opcional o `null`, máximo 40.
  - `permissions`: string[] obligatorio de elementos únicos. Los códigos fuera de los 11 administrables se descartan.
- **Respuesta 201:** **DetalleAccesoMovil**.
- **Reglas adicionales:** un actor limitado no puede modificar su propio acceso ni conceder permisos que no tenga. Si el destinatario es limitado, debe pertenecer a la empresa y no tener denegados los permisos solicitados.
- **Errores:** 400 `INVALID_COMPANY`, `ACCOUNT_REQUIRED`, `INVALID_STATUS`, `INVALID_MAC`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_ACCESS`, `PERMISSION_REVOKED`, `CONFLICT`.

##### 52. PATCH /api/v1/mobile/accesses/:id

- **Propósito:** modificar estado, MAC de referencia o permisos de un acceso móvil.
- **Acceso:** `users.mobile.view` y acceso a la empresa.
- **Ruta:** `id`: UUID.
- **Cuerpo:** todos opcionales: `companyId` (UUID; solo se acepta la empresa actual), `status` (`PENDING`, `AUTHORIZED`, `SUSPENDED`), `referenceMac` (string máximo 40 o `null`; `null` o vacío la elimina), `permissions` (string[] único; reemplaza el conjunto administrable).
- **Comportamiento:** si cambia el estado y no se envían permisos, se resincronizan las concesiones móviles existentes. Al pasar de `SUSPENDED` a `AUTHORIZED` se vuelve a agregar `mobile.access`.
- **Respuesta 200:** **DetalleAccesoMovil**.
- **Errores:** 400 `INVALID_COMPANY`, `INVALID_STATUS`, `INVALID_MAC`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `PERMISSION_REVOKED`.

##### 53. GET /api/v1/mobile/devices

- **Propósito:** listar dispositivos activos y revocados.
- **Acceso:** `users.mobile.view`. Un actor limitado solo ve dispositivos de usuarios que comparten alguna de sus empresas.
- **Consulta:** `userId`: string opcional; se usa como filtro directo sin validación UUID en el controlador.
- **Respuesta 200:** arreglo de `Dispositivo & { user: { email: string; firstName: string; lastName: string } }`, ordenado por fecha de enrolamiento descendente. Sin paginación.
- **Errores:** 403 `FORBIDDEN`.

##### 54. POST /api/v1/mobile/devices/enroll

- **Propósito:** enrolar la instalación actual para el usuario autenticado.
- **Acceso:** sesión y `mobile.access` en la empresa activa; comprobado en el servicio.
- **Cuerpo:**

```json
{
  "installId": "<identificador estable de instalación>",
  "platform": "android",
  "model": "<modelo>",
  "appVersion": "<versión>"
}
```

| Campo | Tipo | Validación |
|---|---|---|
| `installId` | string obligatorio | máximo 80; al menos 8 caracteres después de recortar espacios |
| `platform` | string obligatorio | máximo 20; texto libre |
| `model` | string opcional | máximo 80 |
| `appVersion` | string opcional | máximo 40 |

- **Respuesta 201:** **Dispositivo**, tanto si es nuevo como si ya estaba enrolado.
- **Errores:** 400 `INVALID_DEVICE`; 403 `FORBIDDEN` por falta de permiso o acceso pendiente/suspendido; 409 `DEVICE_BOUND` si se alcanzó el límite de dispositivos.

##### 55. POST /api/v1/mobile/devices/:id/reset

- **Propósito:** revocar un dispositivo y todas las sesiones de su propietario.
- **Acceso:** `mobile.devices.reset` en la empresa activa. Un actor limitado debe tener ese permiso en todas las empresas activas del propietario.
- **Ruta:** `id`: UUID del dispositivo (`id`), no su `installId`.
- **Cuerpo:** ninguno.
- **Respuesta 201:** `{ "status": "revoked" }`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND` si no existe o ya no está activo.

#### Referencia de endpoints: UserAccessController

##### 56. GET /api/v1/users/:userId/profile

- **Propósito:** consultar el perfil administrativo, permisos efectivos y pendientes de un usuario.
- **Acceso:** `users.view`. Un actor que no sea administrador general global debe compartir una membresía activa donde tenga `users.view` o `users.manage`.
- **Ruta:** `userId`: UUID.
- **Respuesta 200:** **PerfilAdministrativo**.
- **Errores:** 404 `NOT_FOUND`.

##### 57. GET /api/v1/users/:userId/edit

- **Propósito:** obtener el perfil y las opciones disponibles para editarlo.
- **Acceso:** `users.manage` y visibilidad del usuario.
- **Ruta:** `userId`: UUID.
- **Respuesta 200:**

```ts
{
  profile: PerfilAdministrativo;
  options: {
    companies: {
      id: string; code: string; legalName: string; tradeName: string | null;
      taxId: string | null; isActive: boolean; delegablePermissions: string[]
    }[];
    roles: {
      id: string; code: string; name: string; description: string | null;
      requiresCompany: true; canSelectAllCompanies: true; permissions: string[]
    }[];
    permissions: Catalogo["permissions"];
    modules: Catalogo["modules"]
  }
}
```

- **Errores:** 404 `NOT_FOUND`.

##### 58. PUT /api/v1/users/:userId/edit

- **Propósito:** editar datos personales y, opcionalmente, reemplazar el acceso completo del usuario.
- **Acceso:** `users.manage`. La autorización se vuelve a comprobar dentro de la transacción.
- **Ruta:** `userId`: UUID.
- **Cuerpo:**

| Campo | Tipo | Validación |
|---|---|---|
| `version` | string obligatorio | Exactamente 64 caracteres; usar `profile.version` o la versión de la consulta anterior. |
| `firstName` | string obligatorio | 1–100 caracteres; no puede quedar vacío tras recortar. |
| `lastName` | string obligatorio | 1–150 caracteres; no puede quedar vacío tras recortar. |
| `email` | string obligatorio | Correo válido, máximo 254. |
| `phone` | string o `null`, obligatorio en el contrato | Máximo 30. Un teléfono nuevo debe cumplir `^\+?[0-9][0-9 ()-]{5,29}$`. Enviar `null` o vacío lo elimina; omitirlo también lo guarda como `null`. |
| `access` | objeto opcional | Si se envía, no puede ser `null`. Omitirlo conserva el acceso actual. |
| `access.roleId` | UUID obligatorio | Rol activo. |
| `access.companyIds` | UUID[] obligatorio | 1–500 UUID únicos. |
| `access.defaultCompanyId` | UUID obligatorio | Debe pertenecer a `companyIds`. |
| `access.permissions` | string[] obligatorio | Hasta 500 códigos únicos de máximo 120 caracteres. Representa el conjunto efectivo deseado. |
| `access.applyRoleTemplate` | boolean opcional | Si es `true`, fuerza el procesamiento del acceso aunque los valores coincidan. El servidor guarda los permisos recibidos; no sustituye automáticamente la lista por la plantilla del rol. |
| `acknowledgePending` | boolean opcional | `true` confirma el retiro de empresas con tareas, órdenes, procesos o acceso móvil pendientes. |

- **Respuesta 200:** `{ "id": "<uuid>", "warning": null }`. Si se guardó un cambio de correo de una cuenta pendiente pero falló el envío de la nueva invitación, `warning` contiene el mensaje correspondiente.
- **Reglas:**
  - El usuario no puede cambiar su propio correo, rol, empresas ni permisos mediante este endpoint.
  - Cambiar el correo revoca sesiones e invalida invitaciones y códigos de verificación pendientes.
  - Retirar una empresa desactiva la membresía, mueve las sesiones afectadas a la empresa predeterminada y suspende el acceso móvil asociado.
  - Retirar `mobile.access` suspende el acceso móvil del usuario.
  - Al terminar se verifica que los permisos efectivos coincidan con los solicitados; si no, se revierte la transacción.
  - Los fallos de edición se registran en auditoría como `user.edit.failed`.
- **Errores:** 400 `INVALID_FIRST_NAME`, `INVALID_LAST_NAME`, `INVALID_EMAIL`, `INVALID_PHONE`, `COMPANY_REQUIRED`, `DUPLICATE_COMPANY`, `DEFAULT_COMPANY_REQUIRED`, `INVALID_DEFAULT_COMPANY`, `INVALID_COMPANY`, `INVALID_ROLE`, `DUPLICATE_PERMISSION`, `UNKNOWN_PERMISSION`, `MANDATORY_PERMISSION`, `PERMISSION_DEPENDENCY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `USER_EDIT_CONFLICT`, `DUPLICATE_USER`, `PENDING_ASSIGNMENTS`, `LAST_ADMINISTRATOR`, `ACCESS_CONFLICT`. Ante `USER_EDIT_CONFLICT`, volver a cargar el perfil antes de reenviar.

#### Secuencia recomendada para Flutter

Las siguientes indicaciones son recomendaciones de integración basadas en el contrato existente:

1. Ejecutar login y verificación, guardando ambas cookies.
2. Llamar a `GET /api/v1/auth/session` para obtener el estado completo, incluida la fecha de la fotografía.
3. Si el usuario tiene varias empresas, seleccionar la empresa donde posee `mobile.access`.
4. Generar un `installId` estable por instalación, conservarlo en almacenamiento seguro y llamar a `POST /api/v1/mobile/devices/enroll`.
5. Usar `permissions` para adaptar la interfaz y actualizarlos después de cada cambio de empresa.
6. Ante un 401, borrar las credenciales locales y volver al login. Ante un 403 `CSRF_REJECTED`, revisar las cabeceras antes de descartar la sesión.
7. Al cerrar sesión, llamar al logout y borrar las cookies locales incluso si el servidor responde 401.

#### Matriz de identidad y acceso móvil

| Capacidad | Estado actual | Impacto para móvil | Recomendación |
|---|---|---|---|
| Autenticación Bearer o contrato específico para clientes nativos | Pendiente; solo cookies | Flutter debe gestionar cookies y enviar un `Origin` permitido | Definir un contrato móvil o documentar y configurar el origen que usará la aplicación |
| Refresh token y rotación | Pendiente | Al vencer la sesión se requiere repetir contraseña y código | Implementar renovación si se necesita persistencia prolongada |
| Renovación de cookies en modo de inactividad | Incompleto | Las cookies conservan el `Max-Age` inicial aunque el servidor extienda la sesión | Reemitir cookies durante la actividad o devolver la expiración exacta |
| Fecha exacta de expiración en la respuesta | Pendiente | El cliente solo conoce duraciones configuradas | Agregar `expiresAt` a la respuesta de sesión |
| Recuperación de contraseña por autoservicio | Pendiente | El usuario depende de un administrador | Implementar un flujo seguro de recuperación |
| Cambio de contraseña por el propio usuario | Pendiente | No hay endpoint de autoservicio | Agregar cambio con verificación de la contraseña actual |
| Edición del perfil personal | Pendiente | Solo se puede cambiar la fotografía; los demás datos los edita un administrador | Definir qué campos puede editar el usuario |
| Eliminación de fotografía | Pendiente | Solo se puede reemplazar | Agregar eliminación si la interfaz lo requiere |
| Consulta del propio estado de acceso móvil | Pendiente | Los endpoints de consulta de accesos son administrativos; el perfil solo muestra dispositivos a ciertos administradores | Exponer al usuario su estado móvil y sus dispositivos |
| Aplicación global de restricciones móviles | Pendiente | El guard general no exige dispositivo enrolado ni comprueba el estado del acceso móvil | Vincular sesiones móviles a dispositivos y aplicar la política en el servidor |
| Permisos móviles de tareas, instalaciones, perfil, evidencias y sincronización | Incompleto | Están en el catálogo, pero no se encontró su aplicación en endpoints | Implementar y exigir estos permisos en las operaciones correspondientes |
| Revocación inmediata al suspender acceso móvil | Incompleto | La suspensión retira `mobile.access`, pero conserva sesiones y dispositivos | Revocar sesiones móviles al suspender |
| Verificación de MAC | No aplicada | `referenceMac` es solo informativo | Mantenerla como dato administrativo o implementar otra identificación verificable |
| Atestación y control de versiones de la aplicación | Pendiente | El servidor confía en los datos enviados por el cliente | Incorporar atestación y versión mínima si el riesgo lo requiere |
| Concurrencia del enrolamiento | Incompleto | Solicitudes simultáneas pueden superar el límite | Usar transacción, bloqueo o restricción de base de datos |
| Actualización de metadatos del dispositivo | Incompleto | Reenrolar el mismo dispositivo no actualiza modelo ni versión | Actualizar metadatos en cada enrolamiento |
| Administración del límite de dispositivos | Pendiente en la API | Solo se lee `mobile.max_devices` de la base | Agregar configuración administrativa si es necesario |
| Gestión de sesiones del usuario | Pendiente | No hay listado de sesiones ni cierre global por autoservicio | Agregar consulta y revocación de sesiones propias |
| Deep links móviles para invitaciones | Pendiente | El enlace apunta a la ruta web `/activar` | Configurar App Links o Universal Links |
| Sincronización sin conexión y notificaciones push | Pendiente en el módulo de identidad | No hay registro de tokens push ni protocolo de sincronización en estos controladores | Definir contratos específicos antes de implementar esas funciones |
| Borradores por empresa y control de concurrencia | Incompleto | Un borrador es único por usuario y formulario; prevalece la última escritura | Separar por empresa y agregar versión si se comparten formularios |
| Permiso diferenciado para administrar acceso móvil | Incompleto | `users.mobile.view` permite consultar, crear y modificar accesos | Separar permisos de lectura y escritura |
| Coherencia de la revocación de concesiones directas | Incompleto | El `userId` de la ruta de revocación no se utiliza | Verificar que la concesión pertenezca al usuario indicado |
| Error de política en restablecimiento administrativo | Incompleto | Una contraseña sin letra o número produce 500 | Devolver 400 `INVALID_PASSWORD`, como en los demás flujos |

### Roles registrados actualmente en PostgreSQL

Esta tabla refleja la plantilla de cada rol en la base de datos al momento de la consulta. Los permisos efectivos de cada usuario pueden diferir por concesiones y restricciones individuales.

**Administrador** (`administrator`) — activo; 37 permisos.

`access.view`, `audit.view`, `billing.manage`, `billing.view`, `collections.manage`, `collections.view`, `companies.view`, `company_service_records.manage`, `company_service_records.view`, `contracts.manage`, `contracts.view`, `customers.equipment.view`, `customers.manage`, `customers.view`, `dashboard.view`, `employees.manage`, `flow_templates.manage`, `flow_templates.view`, `home.view`, `network_nodes.manage`, `network_nodes.view`, `notifications.manage`, `notifications.view`, `platform.health`, `reminders.manage`, `reminders.view`, `services.manage`, `services.view`, `staff.view`, `suppliers.manage`, `suppliers.view`, `users.manage`, `users.view`, `warehouse.manage`, `warehouse.view`, `work_orders.manage`, `work_orders.view`

**Administrador general** (`general_administrator`) — activo; 48 permisos.

`access.manage`, `access.view`, `audit.view`, `billing.environment.manage`, `billing.manage`, `billing.view`, `collections.manage`, `collections.view`, `companies.manage`, `companies.view`, `company_service_records.manage`, `company_service_records.view`, `contracts.manage`, `contracts.view`, `customers.equipment.view`, `customers.manage`, `customers.view`, `dashboard.view`, `employees.compensation.manage`, `employees.compensation.view`, `employees.manage`, `flow_templates.manage`, `flow_templates.view`, `home.view`, `mobile.devices.reset`, `network_nodes.manage`, `network_nodes.view`, `notifications.manage`, `notifications.view`, `platform.health`, `reminders.manage`, `reminders.view`, `services.manage`, `services.view`, `settings.manage`, `settings.view`, `staff.view`, `suppliers.banking.manage`, `suppliers.banking.view`, `suppliers.manage`, `suppliers.view`, `users.manage`, `users.mobile.view`, `users.view`, `warehouse.manage`, `warehouse.view`, `work_orders.manage`, `work_orders.view`

**Operador** (`operator`) — activo; 2 permisos.

`dashboard.view`, `home.view`

## 7. Módulos funcionales y detalle de endpoints

### Operaciones, almacén e infraestructura

Documentación obtenida de `backend/src/modules/operations`, `backend/src/modules/warehouse` y `backend/src/modules/infrastructure`, junto con la configuración HTTP, la autorización y el esquema Prisma. Comprende **88 endpoints**: 41 de operaciones, 33 de almacén y 14 de infraestructura. Los tres controladores acceden directamente a Prisma; estos módulos no tienen una capa de repositorios separada.

#### Convenciones comunes

- **Prefijo.** El prefijo se construye con `API_PREFIX` y `API_VERSION` (`configure-app.ts`). Aquí se usa `/api/v1`, que coincide con las URL relativas que generan los propios servicios.
- **Respuestas.** Los objetos y arreglos JSON se devuelven directamente, sin envoltorio general. Los controladores no definen `@HttpCode`, por lo que rigen los códigos predeterminados de NestJS: **201** para POST y **200** para GET, PATCH y DELETE, incluido un POST repetido con la misma clave de idempotencia.
- **Parámetros de ruta.** Todos los identificadores de ruta (`id`, `employeeId`, `taskId`, `evidenceId`, `mediaId`) pasan por `ParseUUIDPipe`; un valor que no sea UUID produce 400 `BAD_REQUEST`. Los filtros de consulta se leen como cadenas individuales, sin DTO de validación, salvo que se indique otra cosa. Un filtro UUID mal formado puede terminar en un error de base de datos.
- **Cuerpos.** El cuerpo normal es JSON (`Content-Type: application/json`), con un límite de 1 048 576 bytes. `ValidationPipe` usa `whitelist: true`, `forbidNonWhitelisted: true` y `transform: true`, sin conversión implícita: los campos desconocidos se rechazan con 400. Solo se convierten los campos que tienen `@Type` o `@Transform`. Los campos con `@IsOptional()` admiten `null` en la validación del DTO.
- **PATCH de operaciones.** Salvo el PATCH de nodos de red, los PATCH reutilizan el DTO de creación y reescriben el registro completo. Enviar siempre todos los campos que deban conservarse.
- **Tipos en Flutter.** Los importes y cantidades de operaciones y almacén se envían como cadenas. Los campos presentados como importes con dos decimales son cadenas (`"12.50"`). Los `Decimal` de Prisma devueltos sin transformar se serializan mediante `toJSON()` de Prisma Decimal. Las fechas `DateTime` se serializan como ISO 8601; las fechas de calendario presentadas usan `YYYY-MM-DD`. En Dart conviene aceptar `num` o `String` para decimales no transformados.
- **Fechas de entrada.** En operaciones, los campos de día se interpretan como `${valor}T00:00:00.000Z`; usar `YYYY-MM-DD`. Los DTO solo limitan su longitud. Para instantes, usar ISO 8601 con zona horaria.
- **Paginación.** Solo están paginados `GET /tasks`, `GET /warehouse/products`, `GET /warehouse/movements/documents` y, opcionalmente, `GET /network-nodes`. Los demás listados no paginan.

##### Cabeceras y autenticación

Todos los endpoints requieren sesión; ninguno es `@Public()`.

| Cabecera | Uso |
|---|---|
| `Cookie: hisp_session=...` | Obligatoria. `SessionGuard` obtiene la sesión únicamente de esta cookie. Aunque CORS permite `Authorization`, este guard no autentica mediante Bearer. |
| `X-CSRF-Token` | Obligatoria en POST, PATCH y DELETE. Debe corresponder al valor CSRF de la sesión; existe la cookie `hisp_csrf`. |
| `Origin` | Obligatoria en POST, PATCH y DELETE, o en su defecto `Referer`. Debe estar entre los orígenes CORS permitidos. Un cliente Flutter nativo debe enviar una de estas cabeceras en las mutaciones. |
| `X-Request-Id` | Opcional. Si es un UUID válido se reutiliza; si no, el servidor genera uno. Se devuelve en la respuesta y sirve para correlacionar errores. |
| `Content-Type` | `application/json`, o `multipart/form-data` con boundary en las cargas de imágenes. |
| `User-Agent` | Opcional. Junto con la IP, se guarda en la auditoría de las escrituras. |

Ningún endpoint de estos módulos lee una cabecera `Idempotency-Key`; la idempotencia existente se envía en el cuerpo JSON de almacén.

##### Errores comunes

Formato: `{ "error": { "code": "...", "message": "...", "correlationId": "..." } }`.

| HTTP | Código | Causa |
|---|---|---|
| 400 | `BAD_REQUEST` | DTO inválido, propiedad desconocida o UUID de ruta inválido. Los mensajes de validación se concatenan en un solo texto. |
| 401 | `UNAUTHENTICATED` | Cookie ausente, sesión inválida o expirada. |
| 403 | `CSRF_REJECTED` | Origen no permitido o CSRF ausente/incorrecto. |
| 403 | `FORBIDDEN` | Falta de permiso o de acceso a la empresa. |
| 404 | `NOT_FOUND` | Registro inexistente o, en la mayoría de detalles, perteneciente a otra empresa o sin permiso sobre su empresa. También Prisma P2025. |
| 409 | `CONFLICT` | Prisma P2002 (unicidad) o P2003 (clave foránea), cuando el servicio no lo transforma. |
| 409 | `DUPLICATE_RECORD` | Duplicado capturado por los servicios de almacén o infraestructura. |
| 500 | `INTERNAL_ERROR` | Excepción no controlada: fechas inválidas, decimales inválidos, archivo ausente al leer imágenes de productos o nodos, restricciones de base de datos no mapeadas. |

Hay un límite global de solicitudes configurable. El filtro global solo trata como errores HTTP las instancias de `HttpException`, `AppError` y `PrismaClientKnownRequestError`; los errores nativos de plugins de Fastify (por ejemplo, exceso del límite global de multipart) pueden responder 500 `INTERNAL_ERROR`.

En adelante, los errores se anotan como `HTTP CÓDIGO`. Los errores comunes anteriores aplican a todos los endpoints.

##### Permisos y alcance multiempresa

- `@RequirePermission(...)` funciona como **OR**: basta uno de los permisos. El guard lo evalúa sobre `actor.activeCompanyId`, la empresa activa de la sesión.
- Un permiso se obtiene de asignaciones a esa empresa, de `direct_grant` global o del rol de administrador general global. El administrador general sin `scopedAccess` accede a todas las empresas; aun así, la comprobación de un permiso concreto depende de los permisos contenidos en sus asignaciones, salvo donde el servicio llama explícitamente a `isGeneralAdministrator`.
- Las cuentas con `scopedAccess` solo tienen permisos en empresas donde son miembros. Para ellas, el guard también revisa `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds` en parámetros, consulta y cuerpo.
- En los servicios, crear exige acceso a `companyId` y el permiso correspondiente **en esa empresa**. Los listados con `companyId` hacen la misma comprobación y devuelven 403 `FORBIDDEN`.
- Los detalles y las modificaciones por `id` toman la empresa del registro almacenado. Si el usuario no tiene acceso, normalmente responden 404.
- **Listados sin `companyId`:** no se limitan a la empresa activa. Devuelven todas las empresas de las membresías del usuario. `OperationsService`, `CatalogService`, `WarehouseService`, `WarehouseMovementsService` e `InfrastructureService` devuelven todas las empresas para un administrador general. `WorkTasksService` (`/tasks`, `/tasks/search`) y `TechnicalFollowUpService` (`/technical-follow-up`) usan siempre solo las membresías, incluso para el administrador general.
- Esos listados sin filtro no vuelven a comprobar el permiso en cada empresa. Para una aplicación móvil, enviar siempre `companyId` cuando el endpoint lo admita.
- Las consultas de órdenes y tareas no filtran por el técnico que inició sesión: cualquier usuario con `work_orders.view` en la empresa puede consultarlas.
- Las escrituras registran auditoría en `AuditLog`. En varios servicios la auditoría se escribe después de la transacción principal.
- Las unidades de medida de almacén son globales, compartidas por todas las empresas.

#### Modelo de datos de las respuestas

Cuando una respuesta indica un modelo, contiene sus campos escalares. `?` significa que puede ser nulo. Las relaciones solo aparecen si el endpoint indica que las incluye.

| Modelo | Tabla | Campos escalares |
|---|---|---|
| `ServiceType` | `service_types` | `id: String`, `companyId: String`, `code: String`, `name: String`, `category: String?`, `description: String?`, `isActive: Boolean`, `createdByUserId: String?`, `updatedByUserId: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?` |
| `ServicePlan` | `service_plans` | `id: String`, `companyId: String`, `serviceTypeId: String?`, `code: String`, `name: String`, `description: String?`, `segment: String?`, `capacity: String?`, `capacityUnit: String?`, `technology: String?`, `currency: String?`, `installationPrice: Decimal?`, `rentPrice: Decimal?`, `billingPeriod: String?`, `isActive: Boolean`, `validFrom: DateTime?`, `validUntil: DateTime?`, `createdByUserId: String?`, `updatedByUserId: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?` |
| `CommercialAgreement` | `commercial_agreements` | `id: String`, `companyId: String`, `customerId: String?`, `code: String`, `name: String`, `agreementType: String?`, `description: String?`, `locationLabel: String?`, `nodeLabel: String?`, `status: String`, `startsOn: DateTime?`, `endsOn: DateTime?`, `responsible: String?`, `conditions: String?`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `ServiceContract` | `service_contracts` | `id: String`, `companyId: String`, `customerId: String`, `code: String`, `modality: String`, `status: String`, `signedOn: DateTime?`, `startsOn: DateTime?`, `endsOn: DateTime?`, `currency: String?`, `amount: Decimal?`, `paymentTerms: String?`, `exchangeRate: Decimal?`, `internalResponsible: String?`, `presentationNote: String?`, `requirementsNote: String?`, `economicProposalNote: String?`, `installationBusinessDays: Int?`, `deadlineStartsOn: DateTime?`, `deadlineTargetOn: DateTime?`, `corporateFlow: String?`, `observations: String?`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `ContractServiceLink` | `contract_service_links` | `id: String`, `contractId: String`, `serviceId: String` |
| `ContractStageEntry` | `contract_stage_entries` | `id: String`, `contractId: String`, `name: String`, `stageType: String?`, `occurredOn: DateTime?`, `responsible: String?`, `status: String`, `result: String?`, `sortOrder: Int`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `ContractModification` | `contract_modifications` | `id: String`, `contractId: String`, `field: String`, `previousValue: String?`, `nextValue: String?`, `effectiveOn: DateTime?`, `reason: String?`, `changedByUserId: String`, `createdAt: DateTime` |
| `Customer` | `customers` | `id: String`, `companyId: String`, `customerType: String`, `code: String`, `displayName: String`, `documentType: String`, `documentNumber: String`, `email: String`, `phone: String?`, `billingAddress: String?`, `installationAddress: String?`, `zone: String?`, `district: String?`, `province: String?`, `department: String?`, `latitude: Decimal?`, `longitude: Decimal?`, `housingImagePath: String?`, `housingImageFileName: String?`, `housingImageMimeType: String?`, `housingImageSizeBytes: BigInt?`, `housingImageUpdatedAt: DateTime?`, `notes: String?`, `customerKind: String`, `givenNames: String?`, `paternalSurname: String?`, `maternalSurname: String?`, `birthDate: DateTime?`, `sex: String?`, `tradeName: String?`, `sunatCondition: String?`, `sunatStatus: String?`, `legalRepresentativeName: String?`, `legalRepresentativeDocument: String?`, `alternatePhone: String?`, `billingReference: String?`, `installationReference: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?` |
| `CustomerService` | `customer_services` | `id: String`, `companyId: String`, `customerId: String`, `name: String`, `serviceType: String?`, `technology: String?`, `capacity: String?`, `capacityUnit: String?`, `planName: String?`, `nodeName: String?`, `distributionBox: String?`, `agreement: String?`, `currency: String?`, `installationPrice: Decimal?`, `rentPrice: Decimal?`, `contractDocumentType: String?`, `contractNumber: String?`, `contractDate: DateTime?`, `serviceOrderReference: String?`, `serviceOrderDate: DateTime?`, `validFrom: DateTime?`, `validUntil: DateTime?`, `activatedOn: DateTime?`, `deactivatedOn: DateTime?`, `recordedStatus: String?`, `installationBusinessDays: Int?`, `equipmentDeliveryMode: String?`, `equipmentDescription: String?`, `equipmentIp: String?`, `equipmentSecretCipher: String?`, `technicianName: String?`, `technicianEmployeeId: String?`, `nodeId: String?`, `iptvEnabled: Boolean`, `iptvNote: String?`, `equipmentPickupStatus: String?`, `validityAmount: Int?`, `validityUnit: String?`, `validUntilManual: Boolean`, `openEndedValidity: Boolean`, `requiresEquipment: Boolean`, `remittanceReference: String?`, `recordReference: String?`, `observations: String?`, `planId: String?`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `WorkOrder` | `work_orders` | `id: String`, `companyId: String`, `customerId: String`, `serviceId: String?`, `contractId: String?`, `code: String`, `workType: String`, `address: String?`, `latitude: Decimal?`, `longitude: Decimal?`, `description: String?`, `expectedResult: String?`, `priority: String?`, `scheduledOn: DateTime?`, `dueOn: DateTime?`, `status: String`, `supervisorEmployeeId: String?`, `observations: String?`, `createdByUserId: String`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `WorkTask` | `work_tasks` | `id: String`, `companyId: String`, `code: String`, `workOrderId: String?`, `customerId: String?`, `predecessorTaskId: String?`, `title: String`, `taskType: String`, `description: String?`, `expectedResult: String?`, `internalNotes: String?`, `status: String`, `priority: String`, `progress: Int`, `scheduledAt: DateTime?`, `dueAt: DateTime?`, `assignedByUserId: String?`, `createdByUserId: String?`, `approvalStatus: String`, `approvedByUserId: String?`, `approvedAt: DateTime?`, `approvalComment: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?` |
| `TaskAssignment` | `task_assignments` | `id: String`, `taskId: String`, `employeeId: String`, `isPrimary: Boolean`, `assignedByUserId: String`, `assignedAt: DateTime`, `unassignedAt: DateTime?`, `reason: String?` |
| `TaskStatusHistory` | `task_status_history` | `id: String`, `taskId: String`, `fromStatus: String?`, `toStatus: String`, `changedByUserId: String`, `source: String`, `observation: String?`, `createdAt: DateTime` |
| `TaskEvidence` | `task_evidences` | `id: String`, `taskId: String`, `category: String`, `filePath: String`, `fileName: String`, `mimeType: String`, `sizeBytes: BigInt`, `capturedByUserId: String`, `capturedAt: DateTime` |
| `ConformityAct` | `conformity_acts` | `id: String`, `taskId: String`, `workType: String`, `observations: String?`, `technicianEmployeeId: String?`, `signedAt: DateTime?`, `createdAt: DateTime` |
| `ActSignature` | `act_signatures` | `id: String`, `actId: String`, `signaturePath: String`, `signedAt: DateTime`, `signerLabel: String?` |
| `ProductCategory` | `product_categories` | `id: String`, `companyId: String`, `code: String`, `name: String`, `parentId: String?`, `description: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `Brand` | `brands` | `id: String`, `companyId: String`, `name: String`, `description: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `UnitOfMeasure` | `units_of_measure` | `id: String`, `name: String`, `symbol: String`, `description: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `Warehouse` | `warehouses` | `id: String`, `companyId: String`, `code: String`, `name: String`, `description: String?`, `address: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime` |
| `InventoryMovement` | `inventory_movements` | `id: String`, `companyId: String`, `movementCode: String`, `movementType: String`, `productId: String`, `warehouseOriginId: String?`, `warehouseDestinationId: String?`, `technicianId: String?`, `quantity: Decimal`, `operationalStatus: String`, `adjustmentSign: Int?`, `reference: String?`, `reason: String?`, `status: String`, `registeredByUserId: String`, `confirmedAt: DateTime?`, `observations: String?`, `taskId: String?`, `deviceId: String?`, `idempotencyKey: String?`, `documentId: String?`, `documentItemId: String?`, `createdAt: DateTime` |

#### Operaciones: catálogo de servicios

El catálogo usa `ServiceType` como servicio y `ServicePlan` como sus planes. Un **Servicio de catálogo** devuelto tiene:

`id`, `companyId`, `companyName`, `code`, `name`, `category` (si es nula, `"Otros"`), `description`, `status` (`ACTIVE`/`INACTIVE`), `createdAt`, `updatedAt`, `planCount`, `segments[]`, `characteristic` (unidades distintas unidas por `" / "`, o la primera tecnología), `plans[]`.

Cada plan: `id`, `name`, `segment` (nulo → `BOTH`), `capacity`, `capacityUnit`, `technology`, `installationPrice` (cadena; nulo → `"0.00"`), `recurringPrice` (cadena o nulo), `currency` (nulo → `PEN`), `billingPeriod` (nulo → `MONTHLY`), `description`, `status`.

**DTO `CatalogServiceDto`** (creación y edición):

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | En edición debe ser la empresa actual. |
| `name` | string | Sí | 2–120 caracteres; al menos 2 tras recortar espacios; único por empresa sin distinguir mayúsculas, entre servicios no eliminados. |
| `category` | string | Sí | `Conectividad`, `Televisión`, `Telefonía`, `Paquete combinado`, `Otros`. |
| `description` | string | No | Máximo 2000. |
| `isActive` | boolean | No | Si se omite, queda activo. |
| `plans` | `CatalogPlanDto[]` | Sí | Entre 1 y 40 planes; nombres únicos dentro del servicio, sin distinguir mayúsculas. |
| `plans[].id` | UUID | No | Solo en edición, para actualizar un plan existente del mismo servicio. Sin `id` se crea un plan. |
| `plans[].name` | string | Sí | 1–120; no puede quedar vacío al recortar. |
| `plans[].segment` | string | Sí | `DOMESTIC`, `CORPORATE`, `BOTH`. |
| `plans[].capacity` | string | Condicional | Máximo 40; número positivo. Obligatoria salvo en `Otros` sin unidad o con `No aplica`. |
| `plans[].capacityUnit` | string | Condicional | `Kbps`, `Mbps`, `Gbps`, `Canales`, `Dispositivos`, `Líneas`, `Minutos`, `No aplica`, `""`. |
| `plans[].technology` | string | Condicional | Máximo 80; obligatoria en `Conectividad`. |
| `plans[].installationPrice` | string | No | Máximo 16; numérico ≥ 0; por defecto 0. |
| `plans[].recurringPrice` | string | Sí | Máximo 16; no vacío; numérico ≥ 0. Se guarda en `rentPrice`. |
| `plans[].currency` | string | Sí | `PEN`, `USD`. |
| `plans[].billingPeriod` | string | Sí | `MONTHLY`, `WEEKLY`, `YEARLY`, `ONE_TIME`. |
| `plans[].description` | string | No | Máximo 2000. |
| `plans[].isActive` | boolean | No | Si se omite, queda activo. |

Unidades permitidas: Conectividad → `Kbps`, `Mbps`, `Gbps`; Televisión → `Canales`, `Dispositivos`; Telefonía → `Líneas`, `Minutos`; Paquete combinado → `Mbps`, `Gbps`, `Canales`, `Dispositivos`; Otros → todas. `No aplica` se almacena como nulo.

##### GET /api/v1/catalog/services/summary
- **Propósito:** indicadores del catálogo. **Parámetros/cuerpo:** ninguno; no admite filtro por empresa.
- **Permiso:** `services.view`. Alcance: todas las empresas visibles.
- **Respuesta:** `{ activeServices, configuredPlans, servicesWithPlans, inactiveServices }`, todos enteros; excluye eliminados.
- **Errores específicos:** ninguno adicional.

##### GET /api/v1/catalog/services/available-for-contract
- **Propósito:** servicios activos con al menos un plan activo, para contratación.
- **Query:** `companyId` opcional; si falta usa la empresa activa. `segment` opcional: `CORPORATE` o `DOMESTIC` filtra ese segmento más `BOTH` y planes sin segmento; otros valores no filtran.
- **Permisos:** cualquiera de `customers.view`, `customers.manage`, `services.view`, `services.manage`, también en la empresa consultada.
- **Respuesta:** arreglo de Servicios de catálogo.
- **Errores:** 400 `INVALID_COMPANY` si no hay empresa; 403 `FORBIDDEN`.
- **Nota:** los identificadores devueltos son de `ServiceType` y `ServicePlan`. Los campos `serviceIds` de contratos y `serviceId` de órdenes apuntan a `CustomerService`.

##### GET /api/v1/catalog/services
- **Propósito:** listar el catálogo ordenado por nombre.
- **Query:** `q` busca sin distinguir mayúsculas en nombre, código, descripción y nombres de planes; `status`: `ACTIVE` o `INACTIVE` (otros valores se ignoran); `category`: coincidencia exacta.
- **Permiso:** `services.view`.
- **Respuesta:** `{ items: Servicio de catálogo[], categories: string[] }`. `categories` incluye todas las categorías existentes en el alcance, sin aplicar los filtros.
- **Errores específicos:** ninguno adicional.

##### GET /api/v1/catalog/services/:id
- **Propósito:** detalle de un servicio no eliminado. **Permiso:** `services.view` en la empresa del servicio.
- **Respuesta:** Servicio de catálogo. **Errores:** 404 `NOT_FOUND`.

##### POST /api/v1/catalog/services
- **Propósito:** crear un servicio y sus planes en una transacción. **Cuerpo:** `CatalogServiceDto`. **Permiso:** `services.manage`.
- **Respuesta:** Servicio de catálogo. Genera códigos `SRV-<4 caracteres>-0001` y `PLN-<8 caracteres del servicio>-001`.
- **Errores:** 400 `INVALID_CATEGORY`, `INVALID_NAME`, `PLAN_REQUIRED`, `INVALID_PLAN`, `DUPLICATE_PLAN`; 404 `NOT_FOUND` si se envía un `plans[].id`; 409 `DUPLICATE_SERVICE`, `CONFLICT`.

##### PATCH /api/v1/catalog/services/:id
- **Propósito:** reemplazar los datos del servicio y sincronizar sus planes. **Cuerpo:** `CatalogServiceDto` completo. **Permiso:** `services.manage`.
- **Reglas:** conserva el código. Los planes existentes omitidos se desactivan si algún `CustomerService` los usa; de lo contrario se eliminan lógicamente. Omitir `description` la borra; omitir `isActive` activa el servicio.
- **Respuesta:** Servicio de catálogo.
- **Errores:** 400 `INVALID_COMPANY` si cambia la empresa; mismos errores de validación que la creación; 404 `NOT_FOUND`; 409 `DUPLICATE_SERVICE`, `CONFLICT`.

##### PATCH /api/v1/catalog/services/:id/activate
- **Propósito:** marcar el servicio como activo, sin cambiar el estado individual de sus planes. **Cuerpo:** ninguno. **Permiso:** `services.manage`.
- **Respuesta:** Servicio de catálogo. **Errores:** 404 `NOT_FOUND`.

##### PATCH /api/v1/catalog/services/:id/deactivate
- **Propósito:** marcar el servicio como inactivo. **Cuerpo:** ninguno. **Permiso:** `services.manage`.
- **Respuesta:** Servicio de catálogo. **Errores:** 404 `NOT_FOUND`.

##### DELETE /api/v1/catalog/services/:id
- **Propósito:** eliminación lógica del servicio y sus planes. Requiere que el servicio esté inactivo.
- **Permiso:** `services.manage`. **Cuerpo:** ninguno.
- **Reglas:** bloquea si existen servicios de clientes de la misma empresa vinculados a sus planes, con el mismo nombre de servicio, o cuyo `planName` o `serviceType` coincida con el nombre de algún plan.
- **Respuesta:** `{ id, deleted: true }`.
- **Errores:** 404 `NOT_FOUND`; 409 `CATALOG_ACTIVE`, `CATALOG_IN_USE`.

#### Operaciones: tipos de servicio, planes y convenios

**DTO `ServiceTypeDto`**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | En edición se ignora y se conserva la empresa original. |
| `code` | string | Sí | 1–40; único por empresa. |
| `name` | string | Sí | 1–120. |
| `description` | string | No | Máximo 2000. |
| `isActive` | boolean | No | Omitido → `true`. |

**DTO `ServicePlanDto`**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | En edición se conserva la empresa original. |
| `serviceTypeId` | UUID | No | Debe pertenecer a la misma empresa. |
| `code` | string | Sí | 1–40; único por empresa. |
| `name` | string | Sí | 1–120. |
| `description` | string | No | Máximo 2000. |
| `capacity` | string | No | Máximo 40. |
| `capacityUnit` | string | No | Máximo 20. |
| `currency` | string | Condicional | `PEN`, `USD`, `""`; obligatoria si hay algún precio. |
| `installationPrice` | string | No | Máximo 16; patrón `^\d+(\.\d{1,2})?$`. |
| `rentPrice` | string | No | Igual que `installationPrice`. |
| `isActive` | boolean | No | Omitido → `true`. |
| `validFrom`, `validUntil` | string | No | Máximo 10; fecha de día. |

Un **Plan** devuelto es `ServicePlan` con `installationPrice` y `rentPrice` como cadenas de dos decimales o nulos, `validFrom` y `validUntil` como `YYYY-MM-DD` o nulos, y `serviceType` completo o nulo.

##### GET /api/v1/service-types
- **Propósito:** listar tipos no eliminados, por nombre. **Query:** `companyId` opcional. **Permiso:** `services.view`.
- **Respuesta:** `ServiceType[]`. **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/service-types
- **Propósito:** crear un tipo. **Cuerpo:** `ServiceTypeDto`. **Permiso:** `services.manage`.
- **Respuesta:** `ServiceType`. **Errores:** 403 `FORBIDDEN`; 409 `CONFLICT` por código duplicado.

##### PATCH /api/v1/service-types/:id
- **Propósito:** reemplazar código, nombre, descripción y estado activo. **Cuerpo:** `ServiceTypeDto`. **Permiso:** `services.manage` en la empresa del tipo.
- **Respuesta:** `ServiceType`. **Errores:** 404 `NOT_FOUND`; 409 `CONFLICT`.
- **Nota:** no comprueba `deletedAt`.

##### GET /api/v1/service-plans
- **Propósito:** listar planes no eliminados, por nombre. **Query:** `companyId` opcional; `active=true` devuelve solo activos. Cualquier otro valor de `active` devuelve todos.
- **Permiso:** `services.view`. **Respuesta:** `Plan[]`. **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/service-plans
- **Propósito:** crear un plan. **Cuerpo:** `ServicePlanDto`. **Permiso:** `services.manage`.
- **Respuesta:** Plan. **Errores:** 400 `INVALID_PLAN`; 403 `FORBIDDEN`; 404 `NOT_FOUND` (tipo inexistente); 409 `CONFLICT`.

##### PATCH /api/v1/service-plans/:id
- **Propósito:** reemplazar los campos básicos del plan. **Cuerpo:** `ServicePlanDto`. **Permiso:** `services.manage`.
- **Reglas:** los opcionales omitidos se guardan como nulos. No modifica `segment`, `technology` ni `billingPeriod`. No comprueba `deletedAt`.
- **Respuesta:** Plan. **Errores:** 400 `INVALID_PLAN`; 404 `NOT_FOUND`; 409 `CONFLICT`.

##### GET /api/v1/agreements
- **Propósito:** listar convenios comerciales por nombre. **Query:** `companyId` opcional. **Permiso:** `services.view`.
- **Respuesta:** arreglo de `CommercialAgreement` con `customer`: `{ id, displayName, code, customerKind }` o nulo. Las fechas se devuelven como DateTime sin transformar.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/agreements
- **Propósito:** crear un convenio. **Permiso:** `services.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Empresa del convenio. |
| `customerId` | UUID | No | Cliente no eliminado de la misma empresa. |
| `code` | string | Sí | 1–40; único por empresa. |
| `name` | string | Sí | 1–160. |
| `agreementType` | string | No | Máximo 80. |
| `description` | string | No | Máximo 2000. |
| `locationLabel` | string | No | Máximo 200; texto libre. |
| `nodeLabel` | string | No | Máximo 120; texto libre, sin relación con un nodo. |
| `status` | string | No | Máximo 40; texto libre; por defecto `ACTIVE`. |
| `startsOn`, `endsOn` | string | No | Máximo 10; fecha de día. |
| `responsible` | string | No | Máximo 150. |
| `conditions` | string | No | Máximo 4000. |

- **Reglas:** si se indica cliente, en la misma transacción cambia su `customerKind` a `AGREEMENT`.
- **Respuesta:** `CommercialAgreement`, sin incluir el cliente.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND` (cliente); 409 `CONFLICT`.

#### Operaciones: contratos

**DTO `ContractDto`**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | En edición se conserva la empresa original. |
| `customerId` | UUID | Sí | Cliente de la misma empresa al crear. En edición se conserva el cliente original. |
| `code` | string | Sí | 1–60; único por empresa. |
| `modality` | string | Sí | `DIRECT_PURCHASE`, `PROCUREMENT`, `TENDER`. |
| `status` | string | No | Máximo 40; texto libre; omitido → `DRAFT`. |
| `signedOn`, `startsOn`, `endsOn` | string | No | Máximo 10 cada uno; fecha de día. |
| `currency` | string | Condicional | `PEN`, `USD`, `""`; obligatoria al crear si hay `amount`. |
| `amount` | string | No | Máximo 20; al crear, no negativo con hasta 2 decimales. |
| `paymentTerms` | string | No | Máximo 2000. |
| `exchangeRate` | string | No | Máximo 20; se convierte a Decimal. |
| `internalResponsible` | string | No | Máximo 150. |
| `presentationNote`, `requirementsNote`, `economicProposalNote`, `observations` | string | No | Máximo 4000 cada uno. |
| `installationBusinessDays` | int | No | 0–3650; convierte valores numéricos con `@Type(() => Number)`. |
| `deadlineStartsOn`, `deadlineTargetOn` | string | No | Máximo 10; fecha de día. |
| `corporateFlow` | string | No | `NEW_CORPORATE`, `RETURNING_CORPORATE`, `""`. |
| `serviceIds` | UUID v4[] | No | Máximo 50; identificadores de `CustomerService`. |

Un **Contrato** devuelto es `ServiceContract` con `amount` como cadena de dos decimales o nulo, `exchangeRate` como cadena o nulo, y `signedOn`, `startsOn`, `endsOn`, `deadlineStartsOn`, `deadlineTargetOn` como `YYYY-MM-DD` o nulos.

##### GET /api/v1/contracts
- **Propósito:** listar contratos, del más reciente al más antiguo. **Permiso:** `contracts.view`.
- **Query:** `companyId`, `customerId`, `modality`, `status`, todos opcionales y de coincidencia exacta.
- **Respuesta:** arreglo de Contratos con `customer: { id, displayName, code }` y `serviceLinks: ContractServiceLink[]`.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/contracts/:id
- **Propósito:** detalle del contrato. **Permiso:** `contracts.view` en la empresa del contrato.
- **Respuesta:** Contrato más `customer` (`Customer` completo), `stages: ContractStageEntry[]` por `sortOrder`, `modifications: ContractModification[]` descendentes, `serviceLinks[]` con su `service`, y `services: CustomerService[]`.
- **Errores:** 404 `NOT_FOUND`.
- **Nota:** el detalle devuelve los registros completos de cliente y servicios del cliente, incluidos datos personales y campos internos de almacenamiento. Evitar persistir esta respuesta completa en el dispositivo.

##### POST /api/v1/contracts
- **Propósito:** crear un contrato y vincular servicios en una transacción. **Cuerpo:** `ContractDto`. **Permiso:** `contracts.manage`.
- **Reglas:** verifica que cada servicio pertenezca a la empresa; no verifica que el servicio pertenezca al mismo cliente.
- **Respuesta:** Contrato creado, sin relaciones.
- **Errores:** 400 `INVALID_CONTRACT`; 403 `FORBIDDEN`; 404 `NOT_FOUND` (cliente o servicio); 409 `CONFLICT`.

##### PATCH /api/v1/contracts/:id
- **Propósito:** reemplazar los datos editables del contrato. **Cuerpo:** `ContractDto` completo. **Permiso:** `contracts.manage`.
- **Reglas:** conserva empresa y cliente. Si se omite `status`, vuelve a `DRAFT`; la mayoría de opcionales omitidos se borran. Registra en `ContractModification` los cambios de `status`, `amount`, `currency` y `endsOn`. Si se envía `serviceIds`, reemplaza todos los vínculos (un arreglo vacío los elimina); si se omite, los conserva. En esta edición el servicio no repite la validación monetaria ni la comprobación de empresa de `serviceIds`.
- **Respuesta:** Contrato actualizado.
- **Errores:** 400 `INVALID_CONTRACT`; 404 `NOT_FOUND`; 409 `CONFLICT`.

##### POST /api/v1/contracts/:id/stages
- **Propósito:** agregar una etapa al contrato. **Permiso:** `contracts.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `name` | string | Sí | 1–120. |
| `stageType` | string | No | Máximo 80. |
| `occurredOn` | string | No | Máximo 10; fecha de día. |
| `responsible` | string | No | Máximo 150. |
| `status` | string | No | Máximo 40; por defecto `PENDING`. |
| `result` | string | No | Máximo 2000. |
| `sortOrder` | int | No | 0–999; conversión numérica; por defecto 0. |

- **Respuesta:** `ContractStageEntry`. No cambia el estado del contrato.
- **Errores:** 404 `NOT_FOUND`.

#### Operaciones: órdenes de trabajo

Una **Orden** devuelta es `WorkOrder` con `latitude` y `longitude` convertidas a cadena o nulo, y `scheduledOn` y `dueOn` como `YYYY-MM-DD` o nulo.

##### GET /api/v1/work-orders
- **Propósito:** listar órdenes, más recientes primero. **Permiso:** `work_orders.view`.
- **Query:** `companyId`, `status`, `workType`, opcionales, coincidencia exacta.
- **Respuesta:** arreglo de Órdenes con `customer: { id, displayName, code }`, `service: { id, name, planName }` o nulo, y `tasks: WorkTask[]`. Cada tarea incluye `assignments` activas (`unassignedAt = null`), y cada asignación incluye `employee: { id, firstName, lastName }`.
- **Nota:** las tareas incluidas no excluyen las eliminadas lógicamente.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/work-orders/dashboard
- **Propósito:** indicadores operativos. **Permiso:** `work_orders.view`.
- **Query:** `companyId` opcional; `period`: `week` (desde el lunes), `month` (desde el día 1; predeterminado), `quarter` (últimos 90 días contando hoy). Otro valor usa `month`. Zona `America/Lima`. El intervalo termina en el instante actual y se compara con el intervalo anterior de igual duración.
- **Respuesta:**
  - `period`: `{ key, from, to, label, timezone }`.
  - `kpis.ordersRegistered`, `kpis.tasksCompleted`: `{ value, variationPercent }`; la variación es nula si el periodo anterior fue cero.
  - `kpis.inExecution`: `{ value, orders, tasks }`.
  - `kpis.requireAttention`: `{ value, overdue, unassigned }`; `value` cuenta tareas únicas.
  - `taskStatus`: `{ total, items: [{ code, label, count, color, percent }] }`, con `COMPLETED`, `IN_PROGRESS`, `PENDING`, `OVERDUE`.
  - `ordersByType`: `{ total, items: [{ code, label, count, percent }] }`.
  - `technicianWorkload`: `{ items: [{ employeeId, name, assigned, completed, compliancePercent }], note }`, máximo 8 técnicos.
  - `deadlineCompliance`: `{ percent, deltaPoints, onTime, dueToday, overdueCompleted, withDueDate, withoutDueDate }`.
  - `ordersByPriority`: `{ total, items: [{ code, label, color, count, percent }] }`.
  - `empty`: boolean.
- **Reglas:** completadas = `COMPLETED`, `DONE`; en ejecución = `IN_PROGRESS`, `IN_EXECUTION`, `EXECUTING`, `STARTED`, `WORKING`; excluye canceladas `CANCELLED`, `CANCELED`, `ANULLED`, `VOID` de los indicadores actuales. Una tarea está vencida si su límite es anterior al inicio del día actual en Lima. El KPI de tareas completadas cuenta eventos del historial y, si no hay ninguno, usa tareas completadas actualizadas en el periodo. Estas consultas no excluyen tareas eliminadas lógicamente.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/work-orders/dashboard/trend
- **Propósito:** tendencia de tareas creadas, excluyendo canceladas. **Permiso:** `work_orders.view`.
- **Query:** `companyId` opcional; `granularity`: `week` (días de la semana actual; predeterminado), `month` (bloques de 7 días del mes actual), `year` (meses del año actual).
- **Respuesta:** `{ granularity, period: { from, to, timezone, label }, total, previousPeriodTotal, variationPercent, peak: { label, value }, insight, unit, points: [{ label, date, value }], empty }`.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/work-orders/:id
- **Propósito:** detalle completo de una orden. **Permiso:** `work_orders.view`.
- **Respuesta:** Orden con:
  - `customer`: `Customer` completo.
  - `service`: `CustomerService` completo o nulo.
  - `contract`: `ServiceContract` completo o nulo, sin la presentación del contrato.
  - `tasks[]`: `WorkTask`, con `assignments` (todas, incluidas las finalizadas) y su `employee: { id, firstName, lastName }`, `statusHistory` descendente, `evidences: TaskEvidence[]` y `conformityActs: ConformityAct[]`, cada acta con `signatures: ActSignature[]`.
- **Errores:** 404 `NOT_FOUND`.
- **Advertencia de integración:** `TaskEvidence.sizeBytes` y `Customer.housingImageSizeBytes` son `BigInt` en Prisma. En `backend/src` no se encontró un serializador global de BigInt. Si alguno de esos valores está presente, la serialización JSON estándar puede fallar. El seguimiento técnico sí convierte `sizeBytes` a número. Esta respuesta también incluye `filePath` de evidencias y `signaturePath` de firmas.

##### POST /api/v1/work-orders
- **Propósito:** crear una orden de trabajo. **Permiso:** `work_orders.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Empresa de la orden. |
| `customerId` | UUID | Sí | Cliente no eliminado de la misma empresa. |
| `serviceId` | UUID | No | `CustomerService` de la misma empresa. |
| `contractId` | UUID | No | Se guarda directamente; la integridad depende de la clave foránea. |
| `code` | string | No | Máximo 40; si falta genera `OT-00001`, `OT-00002`, etc. |
| `workType` | string | Sí | `INSTALLATION`, `MAINTENANCE`, `REMOVAL`, `OTHER`. |
| `address` | string | No | Máximo 2000. |
| `latitude`, `longitude` | string | No | Máximo 20; se convierten a Decimal. El servicio no valida rangos geográficos ni que se envíen juntas. |
| `description`, `expectedResult` | string | No | Máximo 4000 y 2000, respectivamente. |
| `priority` | string | No | Máximo 40; texto libre. |
| `scheduledOn`, `dueOn` | string | No | Máximo 10; fecha de día. |
| `status` | string | No | Máximo 40; texto libre; por defecto `PLANNED`. |
| `supervisorEmployeeId` | UUID | No | Se guarda directamente; integridad por clave foránea. |
| `observations` | string | No | Máximo 4000. |

- **Respuesta:** Orden creada. Guarda `createdByUserId` del actor.
- **Errores:** 400 `INVALID_WORK_ORDER`; 403 `FORBIDDEN`; 404 `NOT_FOUND` (cliente o servicio); 409 `CONFLICT`; 500 si una coordenada o fecha no se puede convertir.

##### POST /api/v1/work-orders/:id/tasks
- **Propósito:** crear una tarea dentro de una orden. **Permiso:** `work_orders.manage` en la empresa de la orden.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `title` | string | Sí | 1–200. |
| `description` | string | No | Máximo 4000. |
| `expectedResult` | string | No | Máximo 2000. |
| `status` | string | No | Máximo 40; texto libre; por defecto `PENDING`. |
| `scheduledAt`, `dueAt` | string | No | Máximo 40; una fecha inválida se guarda como nulo. |
| `employeeIds` | UUID v4[] | No | Máximo 20; empleados no eliminados de la empresa. |
| `primaryEmployeeId` | UUID | No | Marca al responsable principal si está en `employeeIds`; no agrega por sí solo una asignación. Con un único empleado, ese empleado queda como principal. |

- **Reglas:** genera `TAR-<año>-001` según el año de Lima. Hereda empresa y cliente de la orden. Tipo: `INSTALLATION` → `INSTALLATION`, `MAINTENANCE` → `CORRECTIVE_MAINTENANCE`, otros → `OTHER`. Hereda prioridad `HIGH` o `URGENT`; en otro caso `NORMAL`. Crea historial inicial con `source: "web"`. No crea checklist ni requisitos de evidencia.
- **Respuesta:** `WorkTask` creado.
- **Errores:** 404 `NOT_FOUND` (orden o personal); 409 `CONFLICT`.

#### Operaciones: tareas

**Estado mostrado de una tarea.** `DONE` se muestra como `COMPLETED`. Los estados completados y cancelados conservan su presentación. Si la tarea sigue abierta y `dueAt` ya pasó, se muestra `OVERDUE`, incluso si está `IN_REVIEW`. `ASSIGNED` se muestra como `PENDING`. Es un cálculo de lectura; no modifica la base de datos.

**Elemento de lista de tareas:** `id`, `code`, `title`, `description`, `taskType`, `taskTypeLabel`, `status`, `statusLabel`, `priority`, `priorityLabel`, `progress`, `scheduledAt`, `dueAt`, `createdAt`, `company: { id, name }`, `customer: { id, name, code } | null`, `workOrder: { id, code } | null`, `responsible: { id, fullName, initials, role } | null`, `assigneesCount`.

##### GET /api/v1/tasks
- **Propósito:** listar tareas no eliminadas. **Permiso:** `work_orders.view`.
- **Query:**
  - `companyId`: opcional.
  - `q`: busca en código, título, nombre del cliente, código de orden y nombre o apellido de empleados con asignación activa.
  - `taskType`, `priority`: coincidencia exacta.
  - `status`: filtra por el estado mostrado.
  - `page`: entero desde 1; predeterminado 1.
  - `pageSize`: 1–100; predeterminado 20.
  - `sort`: `new` (creación descendente), `priority` (orden alfabético ascendente del texto almacenado); cualquier otro valor ordena por `dueAt` ascendente.
- **Respuesta:** `{ items: Elemento de lista[], pagination: { page, pageSize, total, totalPages } }`.
- **Limitación:** el filtro `status` se aplica **después** de paginar. Una página puede traer menos elementos, y `total` y `totalPages` cuentan las tareas sin ese filtro. No hay filtro por empleado o por usuario actual. Enviar enteros positivos: el servicio no normaliza valores fraccionarios o no numéricos.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/tasks/search
- **Propósito:** búsqueda rápida, útil para elegir una tarea predecesora. **Permiso:** `work_orders.view`.
- **Query:** `companyId`, `q` (código o título), `excludeId` (excluye una tarea), todos opcionales.
- **Respuesta:** hasta 12 tareas, más recientes primero: `[{ id, code, title, status, statusLabel, companyName, responsible }]`. `responsible` es el nombre del principal o `"Sin asignar"`.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/tasks/:id/summary
- **Propósito:** resumen de una tarea no eliminada. **Permiso:** `work_orders.view`.
- **Respuesta:**
  - `id`, `code`, `title`, `description`, `expectedResult`, `internalNotes`, `taskType`, `taskTypeLabel`, `status`, `statusLabel`, `statusNote`, `priority`, `priorityLabel`, `progress`, `scheduledAt`, `dueAt`, `createdAt`.
  - `company`, `customer`, `workOrder`, como en la lista.
  - `predecessorTask`: `{ id, code, title, status, statusLabel }` o nulo.
  - `assignees[]`: `{ id, fullName, role, initials, isPrimary }`; `id` es el del empleado.
  - `events[]`: `{ id, eventType, title, description, createdAt, actorUserId }`, primeros 50 eventos ascendentes. Si no hay historial, devuelve un evento sintético `CREATED`.
  - `checklist`: `{ items: [{ id, title, completed, position, completedAt }], completedCount, totalCount }`.
  - `evidenceRequirements[]`: `{ stage, requiredCount, isRequired }`.
  - `permissions`: `{ canEdit, canDelete }`.
  - `operationalNote`: texto o nulo.
- **Errores:** 404 `NOT_FOUND`.

##### POST /api/v1/tasks
- **Propósito:** registrar una tarea independiente o vinculada a una orden. **Permiso:** `work_orders.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Empresa de la tarea. |
| `title` | string | Sí | 1–200; no vacío tras recortar. |
| `taskType` | string | Sí | `INSTALLATION`, `PREVENTIVE_MAINTENANCE`, `CORRECTIVE_MAINTENANCE`, `INCIDENT`, `INSPECTION`, `ADMINISTRATIVE`, `OTHER`. |
| `description` | string | Sí | 1–8000; no vacía tras recortar. |
| `expectedResult`, `internalNotes` | string | No | Máximo 4000 cada uno. |
| `customerId` | UUID o null | No | Cliente no eliminado de la misma empresa. |
| `workOrderId` | UUID o null | No | Orden de la misma empresa. |
| `predecessorTaskId` | UUID o null | No | Tarea no eliminada de la misma empresa. |
| `priority` | string | No | `URGENT`, `HIGH`, `NORMAL`, `LOW`; predeterminado `NORMAL`. |
| `status` | string | No | `PENDING`, `IN_PROGRESS`; predeterminado `PENDING`. |
| `progress` | int | No | 0–100; conversión numérica. Solo se conserva si el estado es `IN_PROGRESS`; si no, 0. |
| `scheduledAt`, `dueAt` | string | Sí | Máximo 40; fechas válidas; `dueAt` ≥ `scheduledAt`. |
| `assignees` | objeto[] | No | Máximo 20. |
| `assignees[].employeeId` | UUID | Sí | Empleado de la misma empresa. |
| `assignees[].isPrimary` | boolean | No | Si ninguno es principal, se marca el primero. |
| `checklist` | objeto | No | `{ enabled?: boolean, items?: string[] }`. |
| `checklist.items` | string[] | Condicional | Máximo 40; se descartan vacíos. Si `enabled` es `true`, debe quedar al menos uno. |
| `evidenceRequirements` | objeto[] | No | Máximo 4. |
| `evidenceRequirements[].stage` | string | Sí | `ARRIVAL`, `INITIAL`, `PROCESS`, `CLOSURE`. |
| `evidenceRequirements[].requiredCount` | int | Sí | 0–20; conversión numérica. |

- **Reglas:** crea en una transacción la tarea (`TAR-<año>-NNN`), el historial inicial, las asignaciones sin duplicados, el checklist y los cuatro requisitos de evidencia. Cada elemento del checklist se guarda como obligatorio. Los requisitos predeterminados son `ARRIVAL` 1, `INITIAL` 1, `PROCESS` 3 y `CLOSURE` 2; las etapas omitidas conservan ese valor, y 0 marca la etapa como no obligatoria. A diferencia de la creación desde una orden, no hereda el cliente de la orden vinculada. La predecesora no bloquea el inicio ni el cambio de estado.
- **Respuesta:** el mismo resumen que `GET /tasks/:id/summary`.
- **Errores:** 400 `VALIDATION`; 403 `FORBIDDEN`; 409 `CONFLICT`. Como la respuesta final se obtiene mediante `summary`, un usuario con `work_orders.manage` pero sin `work_orders.view` puede recibir 404 después de que la tarea ya se haya creado. Los títulos del checklist no tienen límite de longitud en el DTO; la columna admite 240 caracteres.

##### DELETE /api/v1/tasks/:id
- **Propósito:** eliminación lógica (`deletedAt`), sin restricción por estado. **Cuerpo:** ninguno. **Permiso:** `work_orders.manage`.
- **Respuesta:** `{ ok: true }`. **Errores:** 404 `NOT_FOUND`.

##### PATCH /api/v1/tasks/:id/status
- **Propósito:** cambiar el estado de una tarea. **Permiso:** `work_orders.manage` en la empresa de la tarea.
- **Cuerpo:** `status` string obligatorio, 1–40; `observation` string opcional, máximo 2000.
- **Reglas:** guarda `status` recortado y agrega historial con estado anterior, nuevo estado, usuario, observación y `source: "web"`. No valida una matriz de transiciones, no comprueba que el actor sea el técnico asignado, no revisa checklist ni evidencias, no cambia `progress` ni `approvalStatus`, y no excluye tareas eliminadas.
- **Respuesta:** `WorkTask` actualizado.
- **Errores:** 404 `NOT_FOUND`.

#### Operaciones: seguimiento técnico y evidencias

**Ubicación de técnico:** `{ latitude: number, longitude: number, accuracyMeters: number | null, recordedAt, stale: boolean, relativeLabel, placeLabel }`. `stale` es `true` cuando el reporte tiene más de 60 minutos.

**Tarea breve:** `id`, `code`, `title`, `taskType`, `taskTypeLabel`, `status`, `statusLabel`, `priority`, `priorityLabel`, `progress`, `scheduledAt`, `dueAt`, `createdAt`, `updatedAt`, `customerName`, `companyName`.

**Estado operativo derivado:**
- `off` («Sin señal»): la ubicación está desactualizada, o no hay ubicación ni tarea aplicable.
- `route` («En desplazamiento»): no hay ubicación y la tarea actual está `IN_PROGRESS`.
- `task` («En tarea»): tarea actual `IN_PROGRESS` o `IN_REVIEW`.
- `wait` («Disponible / en espera»): tarea pendiente o asignada, o técnico con ubicación reciente sin tarea activa.

La tarea actual es la primera `IN_PROGRESS` o `IN_REVIEW`; si no existe, la primera vencida; si no, la primera abierta. Estos estados se calculan al consultar; no son marcaciones de asistencia.

##### GET /api/v1/technical-follow-up
- **Propósito:** panorama de empleados `ACTIVE` y `ON_LEAVE` no eliminados. **Permiso:** `work_orders.view`.
- **Query:** `companyId`; `q` busca en nombre, título o código de la tarea actual y cargo; `state`: `task`, `route`, `wait`, `off` o `all`. Todos opcionales.
- **Respuesta:**
  - `kpis`: `{ technicians, inField, inExecution, requireAttention, inFieldPercent }`. `inField` cuenta empleados con cualquier ubicación registrada, aunque esté desactualizada. `requireAttention` cuenta empleados `off` o con tarea actual vencida.
  - `items[]`: `{ id, fullName, initials, mapColor, jobTitle, company: { id, name }, hasPhoto, photoUrl, operationalStatus, operationalStatusLabel, taskCount, currentTask, location }`.
  - `currentTask`: `{ id, code, title, status, statusLabel, progress, customerName }` o nulo.
  - `companies[]`: `{ id, name }`; `empty`; `updatedAt`.
- `photoUrl` apunta a `/api/v1/employees/:id/photo`, endpoint del módulo de personal.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/technical-follow-up/technicians/:employeeId
- **Propósito:** detalle y métricas de un técnico. **Permiso:** `work_orders.view` en la empresa del empleado.
- **Query:** `period`: `week` (últimos 7 días), `month` (últimos 30 días; predeterminado), `year` (últimos 365 días).
- **Respuesta:**
  - `technician`: `{ id, fullName, initials, mapColor, jobTitle, company, area, employmentStatus, hasPhoto, photoUrl, operationalStatus, operationalStatusLabel, location, currentTask, personal, device }`.
  - `personal`: nulo salvo que el actor tenga `staff.view` o `employees.manage` en la empresa, o sea administrador general. Contiene `documentType`, `documentNumber`, `phone`, `email`, `address`, `locationLabel`, `hireDate`, `workSchedule`.
  - `device`: `{ app, lastConnection, sessionStatus }`. `app` es el texto fijo `"H-ISP Técnico"`; `lastConnection` usa el último inicio de sesión o la última ubicación; `sessionStatus` se deriva del estado de la cuenta.
  - `period`: `{ key, label, from, to }`.
  - `metrics`: `{ assigned, completed, open, overdue, punctuality, effectiveness, avgProgress, quality, compliance }`.
  - `charts`: `{ radar, distribution, weeklyProductivity, trends: { week, month, year }, control, periodKey }`.
    - `radar`: `{ punctuality, effectiveness, productivity, quality, compliance }`.
    - `distribution`: `{ completed, open, overdue, total }`.
    - `weeklyProductivity[]`: `{ label, assigned, completed }`.
    - cada serie de `trends`: `{ label, value }[]`.
    - `control[]`: `{ key, label, value, description }`.
  - `tasks[]`: todas las tareas activamente asignadas, como Tarea breve.
  - `permissions`: `{ canApprove, canViewPersonal, canExport }`. `canExport` es solo un indicador; este controlador no expone una exportación de seguimiento.
- **Reglas:** métricas y gráficos usan tareas creadas dentro del periodo; si no hay ninguna, usan todas las tareas asignadas, sin indicar en la respuesta que se aplicó esa alternativa.
- **Errores:** 404 `NOT_FOUND`.

##### GET /api/v1/technical-follow-up/tasks/:taskId
- **Propósito:** seguimiento de ejecución, evidencias y ubicación de una tarea. **Permiso:** `work_orders.view`.
- **Query:** `employeeId` opcional. Selecciona ese asignado; si no corresponde, usa el principal o el primero.
- **Respuesta:**
  - `task`: Tarea breve más `description`, `expectedResult`, `approvalStatus`, `approvalStatusLabel`, `approvedAt`, `approvalComment`, `company: { id, name }`, `customer: { id, name, code, place } | null`.
  - `technician`: `{ id, fullName, jobTitle, initials, mapColor }` o nulo.
  - `execution.events[]`: cuatro hitos `{ id, title, status: "done" | "pending", at, description, place }`: llegada, inicio, proceso y cierre. Se infieren de los primeros 80 registros del historial y del estado actual.
  - `execution.observations`: comentarios unidos por saltos de línea, o las notas internas.
  - `evidences`: `{ total, stagesCovered, lastUploadAt, stages[], comments[] }`.
    - `stages[]`: `{ id, name, icon, count, recordedAt, comment, photos[] }`, con `id` igual a `arrival`, `initial`, `process`, `close`.
    - `photos[]`: `{ id, index, label, capturedAt, mimeType, fileName, sizeBytes, downloadUrl, previewUrl }`.
    - `comments[]`: `{ id, body, stage, createdAt, employeeId }`.
  - `liveLocation`: último reporte asociado a la tarea `{ latitude, longitude, accuracyMeters, recordedAt, stale, placeLabel }` o nulo.
  - `showLiveMap`: `true` si el estado mostrado es `IN_PROGRESS` y existe `liveLocation`.
  - `permissions`: `{ canApprove, canReturn, approvalAvailable }`.
- **Categorías reconocidas:** llegada `ARRIVAL`, `arrival`, `LLEGADA`; inicial `INITIAL`, `initial`, `ESTADO_INICIAL`, `START`; proceso `PROCESS`, `process`, `PROCESO`; cierre `CLOSURE`, `CLOSE`, `close`, `CIERRE`, además de su conversión a mayúsculas. Las categorías `BEFORE`, `AFTER`, `POWER`, `SPEED` y `NAVIGATION`, definidas en `operations-rules.ts`, cuentan en `total` pero no aparecen en ninguna etapa.
- **Errores:** 404 `NOT_FOUND`.

##### POST /api/v1/tasks/:id/approve
- **Propósito:** aprobar administrativamente una tarea. **Permiso:** `work_orders.manage` en la empresa de la tarea.
- **Cuerpo:** `comment` string opcional, máximo 2000. Enviar un objeto JSON, por ejemplo `{}`.
- **Reglas:** permite la revisión si el estado de aprobación normalizado es `PENDING_REVIEW`, o `progress` ≥ 100, o la tarea está `COMPLETED`, `DONE` o `IN_REVIEW`. Deja `status = COMPLETED`, `approvalStatus = APPROVED`, `progress = 100`. No comprueba evidencias ni checklist. Una tarea ya completada puede volver a aprobarse.
- **Respuesta:** `{ id, approvalStatus, approvalStatusLabel, status, progress, approvedAt }`.
- **Errores:** 403 `FORBIDDEN` si la tarea no existe, está eliminada o no hay permiso; 400 `VALIDATION` si aún no está lista para revisión.

##### POST /api/v1/tasks/:id/return
- **Propósito:** devolver una tarea para corrección. **Permiso:** `work_orders.manage`.
- **Cuerpo:** `comment` string, obligatorio en el servicio, no vacío, máximo 2000.
- **Reglas:** mismas condiciones de revisión que la aprobación. Deja `status = IN_PROGRESS`, `approvalStatus = RETURNED`, `progress = min(99, progress)`.
- **Respuesta:** igual que la aprobación.
- **Errores:** 400 `VALIDATION`; 403 `FORBIDDEN`.

##### GET /api/v1/tasks/:taskId/evidences/:evidenceId/download
- **Propósito:** descargar una evidencia existente de la tarea. **Permiso:** `work_orders.view`.
- **Query:** `inline=1` responde `Content-Disposition: inline`; en otro caso, `attachment; filename="..."`.
- **Respuesta:** flujo binario con `Content-Type` almacenado, `Content-Disposition` y `Content-Length`.
- **Errores:** 404 `NOT_FOUND` si la evidencia no pertenece a la tarea, la tarea está eliminada o no hay acceso; 404 `FILE_MISSING` si el archivo no está en disco; 400 `INVALID_FILE` para una ruta de almacenamiento inválida.

##### GET /api/v1/work-performance
- **Propósito:** conteos de rendimiento. **Permiso:** `work_orders.view`. **Query:** `companyId` opcional.
- **Respuesta:** `{ ordersByStatus: { [estado]: number }, tasksByStatus: { [estado]: number }, byEmployee: [{ employeeId, name, assigned, completed }], definitions: { assigned, completed } }`.
- **Reglas:** usa estados almacenados; excluye tareas eliminadas; cuenta asignaciones activas.
- **Errores:** 403 `FORBIDDEN`.

#### Reglas de estado en operaciones

| Entidad | Comportamiento implementado |
|---|---|
| Servicio de catálogo | Activo ↔ inactivo mediante `activate`/`deactivate`. Solo un servicio inactivo y sin dependencias puede eliminarse lógicamente. |
| Contrato | Inicial `DRAFT` si no se indica estado. El estado es texto libre; no hay máquina de transiciones. |
| Convenio | Inicial `ACTIVE`; estado de texto libre. |
| Orden de trabajo | Inicial `PLANNED`. No existe endpoint en estos módulos para editar, cambiar el estado o eliminar una orden. Completar tareas no actualiza automáticamente la orden. |
| Tarea | Registro general: `PENDING` o `IN_PROGRESS`. El cambio manual acepta cualquier texto de 1–40 caracteres. Aprobación → `COMPLETED`; devolución → `IN_PROGRESS`. |
| Aprobación | `NONE`, `PENDING_REVIEW`, `APPROVED`, `RETURNED`. Si no hay un valor explícito de aprobación, se infiere `PENDING_REVIEW` cuando la tarea está `IN_REVIEW` o tiene progreso 100 sin completar, y `APPROVED` cuando está completada. |

El DTO `ReportQueryDto` existe en `operations.dto.ts`, pero ningún endpoint de `OperationsController` lo utiliza.

#### Almacén: catálogos, productos e imágenes

Los POST de categorías, marcas, unidades, almacenes y productos **crean** si no se envía `id` y **actualizan** si se envía. Al actualizar, el registro debe pertenecer a la empresa indicada. Los campos opcionales de texto o relación omitidos se guardan como nulos; `isActive` omitido conserva el valor actual al editar y usa `true` al crear.

**Producto presentado:** `id`, `companyId`, `code`, `name`, `description`, `categoryId`, `parentCategoryId`, `categoryName`, `subcategoryName`, `brandId`, `brandName`, `model`, `unitId`, `unitSymbol`, `unitName`, `barcode`, `minimumStock` (cadena), `requiresSerial`, `observations`, `hasImage`, `createdAt`, `updatedAt`. No incluye `isActive` ni `imagePath`. Si el producto pertenece a una subcategoría, `categoryName` es el nombre de la categoría padre.

**Saldo de stock:** `companyId`, `productId`, `productCode`, `productName`, `warehouseId`, `warehouseName`, `operationalStatus` (`NEW`, `USED`, `DAMAGED`), `quantityCents` (cantidad × 100), `minimumStock` (cadena), `quantity` (cadena).

##### GET /api/v1/warehouse/summary
- **Propósito:** resumen del almacén. **Permiso:** `warehouse.view`.
- **Query:** `companyId` opcional; `period`: `7` o `30` limita solo los movimientos recientes a los últimos 7 o 30 días. Otros valores no aplican límite temporal.
- **Respuesta:**
  - `products`: cantidad de productos activos no eliminados.
  - `warehouses`: cantidad de almacenes activos.
  - `pendingConfirmation`: movimientos del kardex en `DRAFT`.
  - `byWarehouse[]`: `{ warehouseId, warehouseCode, warehouseName, quantity, percentage }`.
  - `conditions[]`: `{ operationalStatus, quantity }` para `NEW`, `USED`, `DAMAGED`.
  - `totalUnits`, `alertTotal`, `empty`.
  - `belowMinimum[]`: `{ productId, code, name, categoryName, unitSymbol, available, minimumStock, deficit }`, ordenado por déficit descendente.
  - `recentMovements[]`: hasta 6 `{ id, movementCode, movementType, status, quantity, unitSymbol, operationalStatus, createdAt, productCode, productName, originName, destinationName }`.
- **Reglas:** la alerta de mínimo suma existencias no dañadas de todos los almacenes y solo considera productos con mínimo mayor que cero.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/stock
- **Propósito:** existencias calculadas a partir de movimientos `CONFIRMED` del kardex. **Permiso:** `warehouse.view`.
- **Query:** `companyId` opcional. No tiene filtro por almacén o producto.
- **Respuesta:** arreglo de Saldos de stock, excluyendo saldos cero.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/categories
- **Propósito:** listar categorías por nombre, incluidas inactivas. **Query:** `companyId` opcional. **Permiso:** `warehouse.view`.
- **Respuesta:** `ProductCategory[]`. **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/warehouse/categories
- **Propósito:** crear o actualizar una categoría jerárquica. **Permiso:** `warehouse.manage`.
- **Cuerpo:** `id` UUID opcional; `companyId` UUID obligatorio; `code` string obligatorio 1–50 (se guarda en mayúsculas); `name` string obligatorio 1–120; `parentId` UUID opcional; `description` string opcional máximo 500; `isActive` boolean opcional.
- **Reglas:** el padre debe ser de la misma empresa; se rechazan autorreferencias y ciclos.
- **Respuesta:** `ProductCategory`.
- **Errores:** 400 `INVALID_CATEGORY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_RECORD`.

##### GET /api/v1/warehouse/brands
- **Propósito:** listar marcas por nombre. **Query:** `companyId` opcional. **Permiso:** `warehouse.view`.
- **Respuesta:** `Brand[]`. **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/warehouse/brands
- **Propósito:** crear o actualizar una marca. **Permiso:** `warehouse.manage`.
- **Cuerpo:** `id` UUID opcional; `companyId` UUID obligatorio; `name` string obligatorio 1–120, único por empresa; `description` string opcional máximo 500; `isActive` boolean opcional.
- **Respuesta:** `Brand`. **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_RECORD`.

##### GET /api/v1/warehouse/units
- **Propósito:** listar el catálogo global de unidades por nombre. **Parámetros:** ninguno. **Permiso:** `warehouse.view`.
- **Respuesta:** `UnitOfMeasure[]`. **Errores específicos:** ninguno adicional.

##### POST /api/v1/warehouse/units
- **Propósito:** crear o actualizar una unidad global. **Permiso:** `warehouse.manage` en la empresa activa para el guard; el servicio exige ser administrador general o tener `warehouse.manage` en alguna membresía.
- **Cuerpo:** `id` UUID opcional; `name` string obligatorio 1–80; `symbol` string obligatorio 1–20, guardado en mayúsculas; `description` string opcional máximo 500; `isActive` boolean opcional. No enviar `companyId`.
- **Respuesta:** `UnitOfMeasure`. **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND` al editar una unidad inexistente; 409 `DUPLICATE_RECORD`.

##### GET /api/v1/warehouse/sites
- **Propósito:** listar almacenes por nombre. **Query:** `companyId` opcional. **Permiso:** `warehouse.view`.
- **Respuesta:** `Warehouse[]`. **Errores:** 403 `FORBIDDEN`.
- **Nota móvil:** este es el único listado de almacenes del módulo y no admite los permisos `mobile.inventory.*`.

##### POST /api/v1/warehouse/sites
- **Propósito:** crear o actualizar un almacén. **Permiso:** `warehouse.manage`.
- **Cuerpo:** `id` UUID opcional; `companyId` UUID obligatorio; `code` string obligatorio 1–50, guardado en mayúsculas; `name` string obligatorio 1–120; `description` string opcional máximo 500; `address` string opcional máximo 500; `isActive` boolean opcional.
- **Respuesta:** `Warehouse`. **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_RECORD`.

##### GET /api/v1/warehouse/products
- **Propósito:** listar productos no eliminados, incluidos inactivos, por nombre. **Permiso:** `warehouse.view`.
- **Query:** `companyId`; `q` busca en código, nombre, descripción, modelo, código de barras y marca; `categoryId` (coincidencia exacta con la categoría almacenada); `brandId`; `page` **base 0**, predeterminado 0; `pageSize` 1–50, predeterminado 20. Todos opcionales.
- **Respuesta:** `{ items: Producto[], total, page, pageSize, indicators: { registered, newUnits, usedUnits, damagedUnits, source: "confirmed-movements" } }`. Los indicadores son numéricos y corresponden a toda la empresa o alcance, sin aplicar `q`, categoría ni marca.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/products/search
- **Propósito:** buscar productos y existencias para registrar salidas, también por serie o QR. **Permiso del guard:** `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o `mobile.inventory.exit`.
- **Permiso del servicio:** acceso a la empresa del almacén y `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o administrador general. **Un usuario que solo tenga `mobile.inventory.exit` recibe 404.**
- **Query:** `warehouseId` obligatorio; `companyId` opcional, debe coincidir con el almacén; `q` opcional.
- **Respuesta:** arreglo de `{ productId, name, sku, brand, model, serialNumber, qrCode, requiresSerial, unit, stock }`. `stock` es una cadena y excluye unidades dañadas.
- **Reglas:** devuelve hasta 20 productos activos por nombre, código, modelo, código de barras o marca. Agrega hasta 12 coincidencias de `serialNumber` o `qrCode` en ítems históricos de documentos de ese almacén. En los resultados normales, `qrCode` es el código de barras del producto y `serialNumber` es ese mismo código solo si el producto requiere serie. Sin `q`, oculta productos con stock cero o negativo.
- **Errores:** 400 `INVALID_WAREHOUSE`; 404 `NOT_FOUND`; 409 `COMPANY_MISMATCH`.

##### GET /api/v1/warehouse/staff
- **Propósito:** buscar personal responsable. **Permiso del guard:** `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o `mobile.inventory.exit`.
- **Permiso del servicio con `companyId`:** `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o administrador general.
- **Query:** `companyId`, `q`, opcionales. Busca por nombre, apellido, documento, cargo, departamento o área.
- **Respuesta:** empleados `ACTIVE` o `ON_LEAVE` no eliminados: `[{ id, name, initials, documentNumber, jobTitle, area }]`. Máximo 12 con `q`, 80 sin `q`.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/products/export
- **Propósito:** exportar productos a CSV. **Permiso:** `warehouse.view`.
- **Query:** `companyId`, `q`, `categoryId`, `brandId`, iguales al listado; `columns`, lista separada por comas de `name`, `code`, `description`, `category`, `brand`, `model`, `unit`, `barcode`, `minimum`, `serial`, `created`, `updated`, `observations`.
- **Respuesta:** CSV UTF-8 con BOM, separador `;`, celdas entre comillas; `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="productos.csv"`, `Cache-Control: private, no-store`. Máximo 5000 filas. Por defecto exporta todas las columnas excepto `observations`; si se seleccionan columnas, `name` siempre se incluye.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/warehouse/products/:id/image
- **Propósito:** subir o reemplazar la imagen única del producto. **Permiso:** `warehouse.manage`.
- **Cuerpo:** `multipart/form-data`; se procesa la primera parte de archivo, sin exigir un nombre de campo concreto.
- **Validación:** JPEG, PNG o WebP detectado por firma binaria; el MIME declarado debe coincidir; máximo 5 MB; nombre original de hasta 180 caracteres.
- **Respuesta:** `{ hasImage: true }`. Elimina la imagen anterior después de guardar la nueva.
- **Errores:** 400 `INVALID_PHOTO`; 404 `NOT_FOUND`; 400 `INVALID_FILE` por ruta de almacenamiento inválida.

##### DELETE /api/v1/warehouse/products/:id/image
- **Propósito:** eliminar la imagen del producto. **Permiso:** `warehouse.manage`. **Cuerpo:** ninguno.
- **Respuesta:** `{ hasImage: false }`, también si no tenía imagen.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`.

##### GET /api/v1/warehouse/products/:id/image
- **Propósito:** leer la imagen. **Permiso:** `warehouse.view`.
- **Respuesta:** binario con `Content-Type`, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`. Requiere la cookie de sesión.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`; 500 si el archivo falta en disco.

##### POST /api/v1/warehouse/products
- **Propósito:** crear o actualizar un producto. **Permiso:** `warehouse.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `id` | UUID | No | Si se envía, actualiza. |
| `companyId` | UUID | Sí | Empresa del producto. |
| `code` | string | No | 1–50. **Se ignora**: al crear se genera `PRD-00001`, etc.; al editar se conserva. |
| `name` | string | Sí | 1–200. |
| `description` | string | No | Máximo 1000. |
| `categoryId` | UUID | Sí | Categoría activa de la empresa. |
| `subcategoryId` | UUID | No | Hija activa de `categoryId`; si se envía, se almacena como categoría del producto. |
| `brandId` | UUID | No | Marca activa de la empresa. |
| `model` | string | No | Máximo 120. |
| `unitId` | UUID | Sí | Unidad activa. |
| `barcode` | string | No | Máximo 100; único por empresa. |
| `minimumStock` | string | No | Máximo 16; ≥ 0, hasta 2 decimales; omitido → 0. |
| `requiresSerial` | boolean | No | Omitido → `false`, también al editar. |
| `observations` | string | No | Máximo 1500. |
| `isActive` | boolean | No | Conserva el valor actual si se omite al editar. |

- **Reglas:** reintenta hasta 5 veces si hay colisión al generar el código.
- **Respuesta:** Producto presentado.
- **Errores:** 400 `INVALID_PRODUCT`, `INVALID_CATEGORY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_RECORD`.

##### DELETE /api/v1/warehouse/products/:id
- **Propósito:** desactivar y eliminar lógicamente un producto (`isActive = false`, `deletedAt`). **Permiso:** `warehouse.manage`. **Cuerpo:** ninguno.
- **Reglas:** no comprueba existencias previas. Los movimientos históricos se conservan y pueden seguir apareciendo en el stock.
- **Respuesta:** `{ status: "deactivated" }`. **Errores:** 404 `NOT_FOUND`.

#### Almacén: kardex

El stock se deriva exclusivamente de `InventoryMovement` en estado `CONFIRMED`. Los borradores no afectan existencias. Las cantidades son cadenas mayores que cero con hasta dos decimales.

| `movementType` | Efecto al confirmar | Almacenes requeridos |
|---|---|---|
| `ENTRY`, `RETURN` | Suma en destino | `destinationId` |
| `EXIT`, `WRITE_OFF` | Resta en origen | `originId` |
| `TRANSFER` | Resta en origen y suma en destino | Ambos, distintos |
| `ADJUSTMENT` | Suma con `adjustmentSign = 1`; resta con `-1` | `destinationId` si es positivo; `originId` si es negativo |

El saldo se controla por producto, almacén y condición (`NEW`, `USED`, `DAMAGED`). Las salidas usan bloqueos transaccionales de PostgreSQL para evitar existencias negativas.

##### GET /api/v1/warehouse/movements
- **Propósito:** consultar el kardex. **Permiso:** `warehouse.view`. **Query:** `companyId` opcional.
- **Respuesta:** hasta 200 `InventoryMovement`, más recientes primero, con `quantity` como cadena de dos decimales y `product: { code, name }`. Incluye movimientos generados por documentos de salida y devolución.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/warehouse/movements
- **Propósito:** registrar un movimiento individual del kardex. **Permiso:** `warehouse.manage`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Empresa del movimiento. |
| `productId` | UUID | Sí | Producto no eliminado de la misma empresa. |
| `movementType` | string | Sí | `ENTRY`, `EXIT`, `RETURN`, `TRANSFER`, `ADJUSTMENT`, `WRITE_OFF`. |
| `status` | string | Sí | `DRAFT` o `CONFIRMED`. |
| `quantity` | string | Sí | 1–16; > 0, hasta 2 decimales. |
| `operationalStatus` | string | Sí | `NEW`, `USED`, `DAMAGED`. |
| `originId`, `destinationId` | UUID | Condicional | Según la tabla anterior; almacenes activos de la empresa. |
| `adjustmentSign` | int | Condicional | `1` o `-1`; obligatorio para `ADJUSTMENT`. |
| `reference` | string | No | Máximo 100. |
| `reason` | string | No | Máximo 1000. |
| `observations` | string | No | Máximo 2000. |
| `technicianId` | UUID | No | Empleado no eliminado de la empresa. |
| `taskId`, `deviceId` | UUID | No | Se almacenan sin comprobación adicional en el servicio; no tienen relación definida en el modelo Prisma. |
| `idempotencyKey` | UUID | No | Única por empresa. |

- **Reglas:** genera `MOV-<8 hexadecimales>`. Si la clave ya existe en la empresa, devuelve el movimiento existente sin comparar el contenido. Este movimiento no exige ni almacena series, aunque el producto tenga `requiresSerial`.
- **Respuesta:** `InventoryMovement` con `quantity` como cadena e `idempotent: false` si es nuevo o `idempotent: true` si es repetido.
- **Errores:** 400 `INVALID_MOVEMENT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `COMPANY_MISMATCH`, `NEGATIVE_STOCK`, `CONFLICT`.

##### POST /api/v1/warehouse/movements/:id/confirm
- **Propósito:** confirmar un movimiento `DRAFT` → `CONFIRMED`, verificando stock. **Permiso:** `warehouse.manage`. **Cuerpo:** ninguno.
- **Respuesta:** `{ status: "confirmed" }`.
- **Errores:** 404 `NOT_FOUND`; 409 `INVALID_MOVEMENT` si no es borrador; 409 `NEGATIVE_STOCK`.

##### POST /api/v1/warehouse/movements/:id/void
- **Propósito:** anular un movimiento `CONFIRMED` → `VOIDED`. **Permiso:** `warehouse.manage`. **Cuerpo:** ninguno.
- **Reglas:** verifica que la reversión no deje stock negativo. No comprueba si el movimiento pertenece a un documento ni actualiza ese documento; para movimientos documentales usar la anulación del documento.
- **Respuesta:** `{ status: "voided" }`.
- **Errores:** 404 `NOT_FOUND`; 409 `INVALID_MOVEMENT`, `NEGATIVE_STOCK`.

#### Almacén: documentos de salida y devolución

Los documentos (`WarehouseMovement`) agrupan varios productos. Al confirmarse generan movimientos del kardex vinculados por `documentId`.

**Permisos de lectura de documentos en el servicio:** `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o administrador general. Los permisos `mobile.inventory.exit` y `mobile.inventory.entry`, por sí solos, no habilitan estas lecturas.

**Persona:** `{ id, name, initials, documentNumber, jobTitle, area }`.

**Documento resumido:** `id`, `code`, `movementType` (`OUT`/`IN`), `movementAt`, `warehouseName`, `origin` (`WEB`/`MOBILE`), `reason`, `reasonLabel`, `destination`, `status`, `returnStatus`, `statusLabel`, `productSummary`, `itemCount`, `quantityTotal`, `unitHint`, `responsibles: Persona[]`, `registeredBy` (nombre), `sourceCode`.

**Documento detallado:** Documento resumido más `warehouseId`, `notes`, `reference`, `destinationDetail`, `requiresReturn`, `expectedReturnAt` (`YYYY-MM-DD` o nulo), `sourceMovementId`, `createdAt`, `confirmedAt`, `confirmedBy` (nombre o nulo), `voidedAt`, `items[]`, `history[]`.
- `items[]`: `{ id, productId, name, brand, model, sku, serialNumber, qrCode, quantity, unit, condition, sourceItemId }`.
- `history[]`: hasta 40 `{ id, action, createdAt, userName }`, en orden ascendente.

##### GET /api/v1/warehouse/movements/indicators
- **Propósito:** indicadores de documentos. **Guard:** `warehouse.view`, `warehouse.manage` o `mobile.inventory.read`.
- **Query:** `companyId`, `warehouseId`, opcionales.
- **Respuesta:** `{ periodMovements, deliveredQuantity, pendingReturns, mobileMovements }`.
  - `periodMovements`: documentos no anulados desde el inicio del mes actual, según la hora del servidor.
  - `deliveredQuantity`: suma de cantidades de todas las salidas confirmadas, como cadena.
  - `pendingReturns`: salidas confirmadas con devolución `PENDING` o `PARTIAL`.
  - `mobileMovements`: documentos móviles no anulados.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/movements/registrars
- **Propósito:** listar usuarios que registraron documentos, para filtros. **Guard:** `warehouse.view`, `warehouse.manage` o `mobile.inventory.read`.
- **Query:** `companyId` opcional. **Respuesta:** hasta 80 `{ id, name }`. **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/warehouse/movements/documents
- **Propósito:** listar documentos por fecha de movimiento descendente. **Guard:** `warehouse.view`, `warehouse.manage` o `mobile.inventory.read`.
- **Query:** se recibe como objeto sin DTO; los parámetros desconocidos se ignoran.

| Parámetro | Efecto |
|---|---|
| `companyId`, `warehouseId` | Filtro exacto. |
| `movementType` | `IN` o `OUT`; otros valores se ignoran. |
| `status` | `DRAFT`, `CONFIRMED`, `VOIDED`. |
| `returnStatus` | `NONE`, `PENDING`, `PARTIAL`, `COMPLETE`. |
| `pendingReturns=1` | Salidas confirmadas con devolución pendiente o parcial; sobrescribe `movementType`, `status` y `returnStatus`. |
| `chip` | `delivered`: salidas confirmadas sin devolución requerida; `returned`: salidas confirmadas devueltas por completo. Sobrescribe filtros anteriores de tipo y estado. |
| `origin` | `WEB` o `MOBILE`. |
| `registeredByUserId` | Usuario que registró. |
| `responsibleId` | Empleado responsable. |
| `code` | Código parcial, sin distinguir mayúsculas. |
| `product` | Nombre, SKU, serie o QR del ítem. |
| `from`, `to` | Rango inclusivo sobre `movementAt`. `YYYY-MM-DD` usa inicio o fin del día en la zona del servidor; otros valores se interpretan como fecha completa. |
| `q` | Código, notas, producto, SKU, serie, QR o responsable. |
| `page` | Base 1; predeterminado 1. |
| `pageSize` | 5–50; predeterminado 10. |

- **Respuesta:** `{ total, page, pageSize, items: Documento resumido[] }`.
- **Errores:** 403 `FORBIDDEN`; 500 si una fecha o identificador no puede procesarse.

##### GET /api/v1/warehouse/movements/documents/:id
- **Propósito:** detalle e historial de un documento. **Guard:** `warehouse.view`, `warehouse.manage` o `mobile.inventory.read`.
- **Respuesta:** Documento detallado. **Errores:** 404 `NOT_FOUND`.

##### GET /api/v1/warehouse/movements/out/pending-returns
- **Propósito:** listar salidas confirmadas pendientes de devolución total o parcial. **Guard:** `warehouse.view`, `warehouse.manage`, `mobile.inventory.read` o `mobile.inventory.entry`.
- **Query:** `companyId`, `warehouseId`, `q`, opcionales. `q` busca por código, producto, SKU, serie, QR o responsable.
- **Respuesta:** hasta 20 Documentos resumidos. No admite paginación.
- **Errores:** 403 `FORBIDDEN` si se envía `companyId` y falta permiso de lectura en esa empresa.

##### GET /api/v1/warehouse/movements/out/:id/returnable-items
- **Propósito:** consultar cantidades pendientes de devolver de una salida. **Guard:** igual que el endpoint anterior.
- **Respuesta:** `{ movement, items[] }`. `movement` es el Documento detallado sin `history`. Cada ítem: `{ id, productId, name, brand, model, sku, serialNumber, qrCode, quantityOut, pendingQuantity, stock, unit }`. Solo descuenta devoluciones confirmadas.
- **Errores:** 404 `NOT_FOUND`; 409 `INVALID_MOVEMENT` si no es una salida confirmada.

**Resolución del origen móvil.** En las dos creaciones siguientes:
- Si el usuario tiene `warehouse.manage` en `companyId` o es administrador general, se guarda `MOBILE` solo cuando envía `origin: "MOBILE"`; en otro caso `WEB`.
- Si no administra almacén y tiene el permiso móvil correspondiente, se fuerza `MOBILE`.
- Todo documento `MOBILE` queda en `DRAFT` y requiere confirmación posterior con `warehouse.manage`. Un documento `WEB` creado por quien administra almacén se confirma en la misma transacción.
- Ambos endpoints terminan llamando a la lectura del detalle. Por ello, un usuario móvil necesita además un permiso de lectura de documentos: si solo tiene `mobile.inventory.exit` o `mobile.inventory.entry`, puede recibir **404 después de haberse guardado el documento**. Asignar también `mobile.inventory.read`.

##### POST /api/v1/warehouse/movements/out
- **Propósito:** registrar una salida de varios productos. **Guard:** `warehouse.manage` o `mobile.inventory.exit`. El servicio exige acceso a la empresa y `warehouse.manage`, el permiso móvil correspondiente al origen resuelto, o administrador general.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Empresa. |
| `warehouseId` | UUID | Sí | Almacén activo de la empresa. |
| `movementAt` | string | No | Fecha interpretable. Solo se usa si el actor administra almacén; si falta o es inválida, hora actual. |
| `reason` | string | Sí | `ASSIGNMENT`, `OPERATIONAL`, `INSTALLATION`, `LOAN`, `CONSUMPTION`, `TRANSFER`, `WRITE_OFF`. |
| `origin` | string | No | `WEB`, `MOBILE`. |
| `responsibleIds` | UUID v4[] | Condicional | Empleados no eliminados de la empresa; se eliminan duplicados. Al menos uno si requiere devolución. |
| `destination` | string | No | Máximo 80; texto libre. |
| `destinationDetail` | string | No | Máximo 200. |
| `reference` | string | No | Máximo 120. |
| `notes` | string | No | Máximo 2000. |
| `requiresReturn` | boolean | No | Predeterminado `true`, excepto `CONSUMPTION` y `WRITE_OFF`. |
| `expectedReturnAt` | string | No | Día `YYYY-MM-DD`; se convierte como `${valor}T00:00:00.000Z`. |
| `idempotencyKey` | string | No | Máximo 80; única por empresa entre documentos de salida y devolución. |
| `items` | objeto[] | Sí | Al menos uno; sin máximo definido en el DTO. |
| `items[].productId` | UUID | Sí | Producto activo, no eliminado, de la empresa. |
| `items[].quantity` | string | Sí | 1–16; > 0, hasta 2 decimales. |
| `items[].serialNumber` | string | Condicional | Máximo 80. |
| `items[].qrCode` | string | No | Máximo 80. |

- **Reglas:**
  - Producto serializado: cantidad exactamente 1. Usa `serialNumber`; si falta, el código de barras del producto. Rechaza series repetidas dentro de la solicitud. No comprueba la serie contra un inventario individual de equipos.
  - Producto no serializado: consolida líneas del mismo producto, descarta la serie y guarda el código de barras del producto como `qrCode`. Las unidades `UND`, `UND.`, `U`, `UN` no admiten fracciones.
  - Guarda una copia de los datos del producto. Genera `SA-<año>-0001`.
  - Un borrador no reserva ni verifica stock. Al confirmar, descuenta primero `NEW` y luego `USED`; nunca `DAMAGED`.
  - Todos los motivos generan kardex `EXIT`, incluidos `TRANSFER` y `WRITE_OFF`; `destination` no genera una entrada en otro almacén.
- **Respuesta:** Documento detallado.
- **Errores:** 400 `INVALID_MOVEMENT`, `INVALID_QUANTITY`, `SERIAL_REQUIRED`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_SERIAL`, `NEGATIVE_STOCK`, `CONFLICT`.

##### POST /api/v1/warehouse/movements/in/returns
- **Propósito:** registrar una devolución total o parcial de una salida. **Guard:** `warehouse.manage` o `mobile.inventory.entry`. El servicio aplica la misma lógica de permisos que en salidas, con `mobile.inventory.entry`.

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `companyId` | UUID | Sí | Misma empresa de la salida. |
| `sourceMovementId` | UUID | Sí | Salida confirmada que requiere devolución y tiene saldo pendiente. |
| `warehouseId` | UUID | No | Almacén activo de la empresa; por defecto, el de la salida. |
| `movementAt` | string | No | Igual que en salidas. |
| `origin` | string | No | `WEB`, `MOBILE`. |
| `notes` | string | No | Máximo 2000. |
| `idempotencyKey` | string | No | Máximo 80. |
| `items` | objeto[] | Sí | Al menos uno. |
| `items[].sourceItemId` | UUID | Sí | Ítem de la salida original. |
| `items[].quantity` | string | Sí | 1–16; > 0, hasta 2 decimales; no mayor que lo pendiente. |
| `items[].condition` | string | Sí | `OPERATIVE`, `OBSERVATIONS`, `DAMAGED`. |
| `items[].serialNumber` | string | No | Máximo 80; si el ítem original tiene serie y se envía otra, se rechaza. |

- **Reglas:** genera `EN-<año>-0001`, con motivo `RETURN`. Copia serie y QR del ítem original. Al confirmar, `DAMAGED` ingresa como `DAMAGED`; `OPERATIVE` y `OBSERVATIONS` ingresan como `USED`. Recalcula la salida original: `PENDING`, `PARTIAL` o `COMPLETE`.
- **Respuesta:** Documento detallado.
- **Errores:** 400 `INVALID_QUANTITY`, `INVALID_ITEM`, `INVALID_CONDITION`; 403 `FORBIDDEN`; 404 `NOT_FOUND`, `SOURCE_NOT_FOUND`; 409 `COMPANY_MISMATCH`, `NO_PENDING_RETURN`, `SERIAL_MISMATCH`, `RETURN_EXCEEDS`, `CONFLICT`.

##### POST /api/v1/warehouse/movements/documents/:id/confirm
- **Propósito:** confirmar un documento `DRAFT` y aplicar sus efectos en el kardex. **Guard:** `warehouse.manage`. **Cuerpo:** ninguno.
- **Comprobación del servicio:** `documentOrThrow` acepta al usuario si tiene el permiso solicitado, permiso de lectura de documentos o `warehouse.manage` en la empresa del documento. Por tanto, la exigencia efectiva de `warehouse.manage` proviene del guard sobre la empresa activa.
- **Reglas:** vuelve a comprobar stock o saldo pendiente de devolución. Las devoluciones bloquean la salida original durante la confirmación.
- **Respuesta:** Documento detallado.
- **Errores:** 404 `NOT_FOUND`, `SOURCE_NOT_FOUND`; 409 `INVALID_MOVEMENT`, `NEGATIVE_STOCK`, `RETURN_EXCEEDS`; 400 `INVALID_ITEM`, `INVALID_QUANTITY`.

##### POST /api/v1/warehouse/movements/documents/:id/void
- **Propósito:** anular un documento confirmado y sus movimientos de kardex. **Guard:** `warehouse.manage`; comprobación del servicio igual que en la confirmación. **Cuerpo:** ninguno.
- **Reglas:** una salida con devoluciones no anuladas, incluidos borradores, no puede anularse. Al anular una devolución se recalcula el estado de la salida original. No recibe motivo de anulación.
- **Respuesta:** Documento detallado.
- **Errores:** 404 `NOT_FOUND`; 409 `INVALID_MOVEMENT`, `NEGATIVE_STOCK`.

##### Estados de almacén

- Kardex y documentos: `DRAFT` → `CONFIRMED` → `VOIDED`. No hay endpoint para anular o eliminar borradores.
- Devolución de una salida: `NONE` si no requiere devolución; si la requiere, `PENDING` → `PARTIAL` → `COMPLETE`.
- Etiquetas: `DRAFT` «Pendiente de confirmación», `VOIDED` «Anulado», entrada confirmada «Ingresado», salida sin devolución «Entregado», y salidas con devolución «Pendiente de devolución», «Devuelto parcialmente» o «Devuelto».

#### Infraestructura: mapas y nodos de red

**Respuesta de geocodificación:** `{ latitude, longitude, formattedAddress, department, province, district, locationType, partialMatch, reliable, ambiguous, candidates[] }`. Los campos principales corresponden al primer resultado; `candidates` contiene hasta 5 resultados con los mismos campos, sin `ambiguous` ni `candidates` anidados. `latitude` y `longitude` son números. `reliable` es verdadero si no es coincidencia parcial y `locationType` es `ROOFTOP` o `RANGE_INTERPOLATED`. `ambiguous` es verdadero si hay varios candidatos o el primero no es fiable.

**Permisos de ambos mapas:** cualquiera de `network_nodes.view`, `network_nodes.manage`, `customers.view`, `customers.manage`, `tasks.view`, `tasks.manage`. El guard lo evalúa en la empresa activa; el servicio admite administrador general o alguno de esos permisos en la empresa activa o en una membresía. `work_orders.view` no da acceso por sí solo.

**Errores comunes de mapas:** 400 `INVALID_GEOCODE`; 403 `FORBIDDEN`; 404 `GEOCODE_NOT_FOUND`; 502 `GEOCODE_FAILED`; 503 `MAPS_NOT_CONFIGURED`, `GEOCODE_UNAVAILABLE`; 504 `GEOCODE_TIMEOUT`. El tiempo de espera es configurable entre 1 y 30 segundos, con 10 segundos por defecto.

##### POST /api/v1/maps/geocode
- **Propósito:** convertir una dirección en coordenadas mediante Google Geocoding, en español y con región `pe`.
- **Cuerpo:** `address` string obligatorio, 3–500 caracteres.
- **Respuesta:** geocodificación. No guarda el resultado.
- **Errores:** los comunes de mapas.

##### POST /api/v1/maps/reverse-geocode
- **Propósito:** obtener una dirección a partir de coordenadas.
- **Cuerpo:** `latitude` number obligatorio, −90 a 90; `longitude` number obligatorio, −180 a 180. Ambos aceptan conversión numérica mediante `@Type(() => Number)`.
- **Respuesta:** geocodificación. No guarda el resultado.
- **Errores:** los comunes de mapas.

**Nodo de red devuelto:** `id`, `companyId`, `companyName`, `code`, `name`, `nodeType`, `nodeTypeLabel`, `description`, `zoneLabel`, `department`, `province`, `district`, `locationReference`, `placeLabel`, `address`, `latitude` (number o null), `longitude` (number o null), `hasCoordinates`, `markerColor`, `operationalStatus`, `operationalStatusLabel`, `landlordKind`, `customerId`, `customerName`, `landlordName`, `landlordDocumentType`, `landlordDocumentNumber`, `landlordPhone`, `landlordEmail`, `propertyCondition`, `agreementCondition`, `paymentModality`, `amount` (number o null), `currency`, `periodicity`, `coveredConcepts[]`, `coveredService`, `economicCondition`, `paymentSummary`, `agreementStartedOn`, `agreementEndedOn`, `agreementNotes`, `hasPrimaryPhoto`, `primaryPhotoUrl`, `isActive`, `createdAt`, `updatedAt`.

El detalle agrega `notes` y `media[]`: `{ id, kind, fileName, mimeType, sizeBytes, sortOrder, url, createdAt }`. En el listado se omite `notes`. El historial de estados se almacena y se carga en algunas consultas, pero el presentador no lo incluye en la respuesta.

**DTO de nodo.** En creación, `companyId`, `name` y `nodeType` son obligatorios. En edición todos son opcionales. Los campos de texto opcionales convierten cadenas vacías en `null`.

| Campo | Tipo | Validación |
|---|---|---|
| `companyId` | UUID | Obligatorio al crear. En edición se ignora; la empresa no cambia. |
| `name` | string | Obligatorio al crear; 2–160. |
| `nodeType` | string | Obligatorio al crear; `PRIMARY`, `DISTRIBUTION`, `ACCESS`. |
| `operationalStatus` | string | `ACTIVE`, `WARNING`, `INACTIVE`, `IMPLEMENTING`; al crear, predeterminado `IMPLEMENTING`. |
| `description`, `agreementNotes`, `notes` | string o null | Máximo 4000 cada uno. |
| `department`, `province`, `district` | string o null | Máximo 80 cada uno. |
| `locationReference`, `zoneLabel` | string o null | Máximo 160 cada uno. |
| `address` | string o null | Máximo 2000. |
| `latitude` | number o null | −90 a 90; hasta 7 decimales; acepta cadena numérica; `""` → null. |
| `longitude` | number o null | −180 a 180; hasta 7 decimales; mismas conversiones. |
| `markerColor` | string o null | `#RRGGBB`; se guarda en minúsculas. |
| `landlordKind` | string o null | `CUSTOMER`, `EXTERNAL`. |
| `customerId` | UUID o null | Cliente no eliminado de la misma empresa. |
| `landlordName` | string o null | Máximo 200. |
| `landlordDocumentType` | string o null | Máximo 10. |
| `landlordDocumentNumber` | string o null | Máximo 20. |
| `landlordPhone` | string o null | Máximo 30. |
| `landlordEmail` | string o null | Máximo 254; no tiene validación de formato de correo. |
| `propertyCondition` | string o null | `RENTED`, `OWNED`, `CEDED`, `AGREEMENT`, `OTHER`. |
| `paymentModality` | string o null | `MONTH_END`, `ADVANCE`, `AGREEMENT`, `NA`. |
| `amount` | number o null | ≥ 0; hasta 2 decimales; acepta cadena numérica. |
| `currency` | string o null | `PEN`, `USD`. |
| `periodicity` | string o null | `MONTHLY`, `ONE_TIME`, `SEMIANNUAL`, `ANNUAL`. |
| `coveredConcepts` | string[] | Máximo 12. Valores: `RENT`, `ENERGY`, `INTERNET`, `OTHER`; también acepta `Alquiler`, `Energía`, `Otros` y los normaliza. Descarta valores desconocidos. Acepta además una cadena JSON o separada por comas. |
| `agreementStartedOn`, `agreementEndedOn` | string o null | Fecha ISO 8601; se almacenan los primeros 10 caracteres. El fin no puede ser anterior al inicio. |
| `isActive` | boolean | Al crear, predeterminado `true`. |

##### GET /api/v1/network-nodes/summary
- **Propósito:** resumen de nodos no eliminados. **Permiso:** `network_nodes.view`. **Query:** `companyId` opcional.
- **Respuesta:** `{ total, localities, companies, byType: { PRIMARY, DISTRIBUTION, ACCESS }, byStatus: { ACTIVE, WARNING, INACTIVE, IMPLEMENTING }, propertyFiles, operative }`. `localities` cuenta distritos o zonas distintos; `propertyFiles` cuenta nodos con algún dato de propiedad o acuerdo.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/network-nodes
- **Propósito:** listar nodos no eliminados. **Permiso:** `network_nodes.view`.
- **Query:**
  - `companyId`: opcional.
  - `q`: código, nombre, zona, distrito, provincia, departamento, dirección o nombre del propietario.
  - `status`: filtro exacto por estado operativo.
  - `type`: filtro exacto por tipo de nodo.
  - `page`: base 1; `pageSize`: 1–100, predeterminado 10 si se pagina.
  - `sortBy`: `name`, `code`, `district`, `nodeType`, `operationalStatus`, `updatedAt`; otro valor ordena por `name`.
  - `sortOrder`: `desc`; cualquier otro valor es `asc`. Desempata por código ascendente.
- **Respuesta:** `{ items: Nodo[], total, page, pageSize, pageCount, withCoordinates, withoutCoordinates }`. `withCoordinates` y `withoutCoordinates` cuentan solo los nodos devueltos en esa respuesta.
- **Reglas:** si no se envían `page` ni `pageSize`, devuelve todos los nodos. El controlador lee parámetros individuales; aunque existe `NetworkNodeListQueryDto`, no se utiliza en esta ruta.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/network-nodes/:id
- **Propósito:** detalle de un nodo. **Permiso:** `network_nodes.view`.
- **Respuesta:** detalle del nodo. **Errores:** 404 `NOT_FOUND`.

##### POST /api/v1/network-nodes
- **Propósito:** crear un nodo. **Permiso:** `network_nodes.manage`. **Cuerpo:** DTO de nodo.
- **Reglas:** genera `NOD-001`, etc., por empresa. Latitud y longitud deben enviarse juntas o quedar ambas vacías. Si falta `zoneLabel`, usa el distrito. Asigna un color de una paleta si no se indica. Infiere `landlordKind` como `CUSTOMER` si hay cliente o `EXTERNAL` si hay nombre de propietario. Genera textos derivados del acuerdo y registra el historial inicial. No geocodifica automáticamente.
- **Respuesta:** detalle del nodo.
- **Errores:** 400 `INVALID_COORDINATES`, `INVALID_DATES`, `INVALID_CUSTOMER`; 403 `FORBIDDEN`; 409 `DUPLICATE_RECORD`.

##### PATCH /api/v1/network-nodes/:id
- **Propósito:** actualizar parcialmente un nodo. **Permiso:** `network_nodes.manage`. **Cuerpo:** DTO de nodo, con todos los campos opcionales.
- **Reglas:** conserva los campos omitidos. Para borrar coordenadas, enviar ambas como `null`. Un cambio de `operationalStatus` registra historial con motivo «Actualización de ficha», pero este PATCH no sincroniza automáticamente `isActive` con ese estado. La validación de fechas solo compara las fechas enviadas en la misma solicitud. Enviar `zoneLabel: null` sin un distrito conserva la zona anterior.
- **Respuesta:** detalle del nodo.
- **Errores:** 400 `INVALID_COORDINATES`, `INVALID_DATES`, `INVALID_CUSTOMER`; 404 `NOT_FOUND`; 409 `DUPLICATE_RECORD`.

##### PATCH /api/v1/network-nodes/:id/status
- **Propósito:** cambiar el estado operativo. **Permiso:** `network_nodes.manage`.
- **Cuerpo:** `operationalStatus` string obligatorio: `ACTIVE`, `WARNING`, `INACTIVE`, `IMPLEMENTING`; `reason` string o null opcional, máximo 2000.
- **Reglas:** permite cualquier transición entre los cuatro estados. `INACTIVE` establece `isActive = false`; los demás, `true`. Registra historial en una transacción. Si el estado es el mismo, devuelve el nodo sin crear historial.
- **Respuesta:** detalle del nodo.
- **Errores:** 404 `NOT_FOUND`.

##### DELETE /api/v1/network-nodes/:id
- **Propósito:** eliminación lógica del nodo y desactivación. **Permiso:** `network_nodes.manage`. **Cuerpo:** ninguno.
- **Reglas:** no comprueba dependencias ni borra archivos.
- **Respuesta:** `{ status: "deleted" }`. **Errores:** 404 `NOT_FOUND`.

##### POST /api/v1/network-nodes/:id/photo
- **Propósito:** subir o reemplazar la foto principal. **Permiso:** `network_nodes.manage`.
- **Cuerpo:** `multipart/form-data`, primera parte de archivo. JPEG, PNG o WebP según firma binaria; máximo 8 MB. Usa el tipo detectado aunque el MIME declarado sea distinto.
- **Respuesta:** detalle del nodo.
- **Errores:** 400 `INVALID_FILE`; 404 `NOT_FOUND`.

##### GET /api/v1/network-nodes/:id/photo
- **Propósito:** leer la foto principal. **Permiso:** `network_nodes.view`.
- **Respuesta:** binario con `Content-Type`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`; 500 si falta el archivo en disco.

##### POST /api/v1/network-nodes/:id/media
- **Propósito:** agregar una imagen adicional al nodo. **Permiso:** `network_nodes.manage`.
- **Cuerpo:** mismo formato y validaciones que la foto principal. Una imagen por solicitud.
- **Reglas:** guarda `kind = "ADDITIONAL"`, usuario que subió y orden igual a la cantidad actual de imágenes + 1. No hay un máximo de imágenes adicionales definido en el servicio.
- **Respuesta:** detalle del nodo, obtenido con `network_nodes.view`. Un usuario que tenga `network_nodes.manage` sin `network_nodes.view` puede recibir 404 después de guardar la imagen.
- **Errores:** 400 `INVALID_FILE`; 404 `NOT_FOUND`.

##### GET /api/v1/network-nodes/:id/media/:mediaId
- **Propósito:** leer una imagen adicional perteneciente al nodo. **Permiso:** `network_nodes.view`.
- **Respuesta:** binario con las mismas cabeceras que la foto principal.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`; 500 si falta el archivo en disco.

##### DELETE /api/v1/network-nodes/:id/media/:mediaId
- **Propósito:** eliminar físicamente una imagen adicional y su registro. **Permiso:** `network_nodes.manage`. **Cuerpo:** ninguno.
- **Respuesta:** detalle del nodo; para construirlo también requiere `network_nodes.view`.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE`.

#### Funciones transversales para la aplicación móvil

##### Carga de archivos y fotos
- **Existe:** imagen única de producto (subir, leer, eliminar; 5 MB), foto principal de nodo (subir/reemplazar y leer; 8 MB) y galería de imágenes de nodos (agregar, leer, eliminar; 8 MB por imagen). Formatos JPEG, PNG y WebP. Almacenamiento en disco del servidor.
- **Límite global:** multipart admite 10 MB por archivo y hasta 3 archivos por configuración, pero cada endpoint procesa solo el primer archivo. El nombre del campo es libre porque se toma la primera parte de archivo. En Flutter, enviar una imagen por solicitud y establecer el `Content-Type` correcto de la parte.
- **Pendiente:** conversión de HEIC/HEIF, carga de videos, PDF u otros documentos, cargas reanudables o por fragmentos, compresión o miniaturas en servidor, extracción de EXIF, eliminación de la foto principal de un nodo y adjuntos para movimientos de almacén.

##### Evidencias, checklist y actas
- **Existe:** al registrar una tarea se definen requisitos de evidencia por etapa y un checklist. El seguimiento técnico muestra evidencias y comentarios almacenados, y permite descargar evidencias. El detalle de una orden devuelve actas de conformidad y registros de firmas.
- **Pendiente en estos módulos:** subir o eliminar evidencias, crear comentarios, marcar elementos del checklist, actualizar el progreso después de crear la tarea, crear actas y capturar firmas. Tampoco se encontraron escrituras de evidencias, ubicaciones o actas en otros módulos de `backend/src`. La aprobación no verifica que se hayan cumplido los requisitos de evidencia o checklist.

##### Códigos QR y códigos de barras
- **Existe:** `Product.barcode`, único por empresa; búsqueda parcial por código de barras en productos; búsqueda de series y QR en ítems históricos mediante `GET /warehouse/products/search`; campos `serialNumber` y `qrCode` en salidas documentales; búsqueda de devoluciones por serie o QR.
- **Pendiente:** generación o impresión de QR/códigos de barras, resolución exacta de un código escaneado a un único recurso, inventario individual de equipos por serie y QR para nodos, órdenes o tareas. Operaciones e infraestructura no implementan QR ni códigos de barras. La aplicación Flutter puede usar su propio escáner y enviar el texto leído en `q`.

##### Geolocalización
- **Existe:** coordenadas de órdenes de trabajo, enviadas como cadenas; coordenadas numéricas de nodos con validación de rangos; geocodificación directa e inversa; lectura de la última ubicación de técnicos y tareas desde `technician_location_reports`, con marca de antigüedad de 60 minutos.
- **Pendiente:** endpoint para enviar ubicaciones del técnico, historial de recorridos, actualización en tiempo real por WebSocket o eventos, búsqueda de nodos por cercanía o radio, geocercas y validación de llegada. Los almacenes solo guardan dirección textual.

##### Asistencia
- **Existe:** únicamente información indirecta: estado operativo derivado del técnico, horario laboral dentro de los datos personales condicionados a permisos, e hitos de ejecución inferidos del historial de la tarea.
- **Pendiente:** registro de entrada y salida, marcación de asistencia, check-in/check-out en sitio y control de jornadas. No hay endpoints de asistencia en estos tres módulos.

##### Trabajo sin conexión y sincronización
- **Existe:** `idempotencyKey` opcional en `POST /warehouse/movements`, `POST /warehouse/movements/out` y `POST /warehouse/movements/in/returns`. La clave es única por empresa dentro de cada tabla. Una repetición secuencial devuelve el registro anterior sin comparar el contenido. Dos solicitudes concurrentes con la misma clave pueden producir un conflicto de unicidad.
- **Existe además:** documentos móviles quedan pendientes de confirmación; algunas entidades tienen `updatedAt` y eliminación lógica.
- **Pendiente:** idempotencia en operaciones, tareas, infraestructura y cargas de archivos; sincronización incremental por cursor o `updatedSince`; listado de eliminados para limpiar caché; envío por lotes; control de concurrencia optimista (`version`, ETag, `If-Match`); resolución de conflictos. En devoluciones y salidas móviles, la fecha enviada por un usuario exclusivamente móvil se ignora y se usa la hora del servidor.
- Fuera del alcance existe un mecanismo de borradores de formularios en identidad (`/api/v1/form-drafts/:formKey`); no constituye sincronización de estos módulos.

##### Permisos del técnico en campo
- **Existe:** permisos móviles específicos de inventario: `mobile.inventory.read`, `mobile.inventory.exit`, `mobile.inventory.entry`.
- **Pendiente:** permisos móviles equivalentes para que un técnico asignado ejecute sus tareas sin `work_orders.manage`, y filtro de tareas asignadas al usuario autenticado.

#### Matriz de operaciones, almacén e infraestructura

| Área | Capacidad móvil | Estado | Situación verificada / pendiente |
|---|---|---|---|
| Operaciones | Consultar órdenes y tareas | Disponible con limitaciones | Hay listados y detalles; falta filtro por técnico asignado o usuario actual. El filtro de estado de tareas se aplica después de paginar. |
| Operaciones | Ejecutar tareas como técnico | Incompleto | Cambiar estado requiere `work_orders.manage`; no hay validación de transiciones ni comprobación de asignación. |
| Operaciones | Editar o cerrar órdenes de trabajo | Pendiente | Solo existen creación y consulta de órdenes. |
| Operaciones | Editar tareas, reasignar personal y actualizar progreso | Pendiente | No hay endpoints para estas operaciones. |
| Operaciones | Subir evidencias fotográficas | Pendiente | Solo se pueden definir requisitos y descargar evidencias existentes. |
| Operaciones | Completar checklist | Pendiente | El checklist se crea y se consulta; no hay endpoint para marcarlo. |
| Operaciones | Comentarios de tarea | Pendiente | Solo lectura en el seguimiento técnico. |
| Operaciones | Actas de conformidad y firma del cliente | Pendiente | Solo lectura dentro del detalle de la orden. |
| Operaciones | Aprobación condicionada a evidencias | Incompleto | Aprobar y devolver existen, pero no verifican evidencias ni checklist. |
| Operaciones | Serialización del detalle de orden | Riesgo | Devuelve campos `BigInt` de evidencias y del cliente sin conversión explícita. |
| Operaciones | Enviar ubicación GPS del técnico | Pendiente | Solo lectura de la última ubicación almacenada. |
| Operaciones | Asistencia y check-in | Pendiente | Solo estados e hitos derivados. |
| Almacén | Salidas y devoluciones desde móvil | Disponible | Crea documentos `MOBILE` en `DRAFT`; la confirmación requiere `warehouse.manage`. |
| Almacén | Flujo móvil solo con permisos móviles | Incompleto | Listar almacenes requiere `warehouse.view`; crear documentos devuelve el detalle y necesita permiso de lectura. |
| Almacén | Escaneo de códigos de barras y QR | Parcial | Búsqueda textual parcial; no hay generación de códigos ni resolución exacta. |
| Almacén | Foto de producto | Disponible | Una imagen JPEG, PNG o WebP de hasta 5 MB. |
| Almacén | Evidencias o firma de entrega de materiales | Pendiente | Los documentos de almacén no tienen adjuntos. |
| Almacén | Entrada inicial desde móvil | Pendiente | La entrada documental solo admite devoluciones; las demás entradas requieren `warehouse.manage` en el kardex. |
| Almacén | Vincular salida documental a una tarea | Pendiente | Solo el movimiento individual del kardex almacena `taskId`. |
| Almacén | Anular borradores | Pendiente | Solo se anulan movimientos y documentos confirmados. |
| Almacén | Ubicación de almacenes | Pendiente | Solo dirección textual. |
| Infraestructura | Consultar y actualizar nodos y coordenadas | Disponible | CRUD y cambio de estado con permisos `network_nodes.*`. |
| Infraestructura | Geocodificación directa e inversa | Disponible | Depende de la configuración del proveedor de mapas; no persiste resultados automáticamente. |
| Infraestructura | Fotos de nodos | Disponible con limitaciones | Foto principal y galería; falta eliminar la foto principal. |
| Infraestructura | Nodos cercanos, mapa por área o QR de nodo | Pendiente | No hay búsqueda espacial ni identificador QR. |
| Infraestructura | Consultar historial de estados del nodo | Pendiente | Se guarda en base de datos, pero no se devuelve. |
| Transversal | Reintentos idempotentes | Parcial | Solo tres endpoints de escritura de almacén. |
| Transversal | Sincronización sin conexión | Pendiente | No hay sincronización incremental, lotes ni resolución de conflictos. |
| Transversal | Autenticación móvil | Requiere adaptación | Sesión por cookie y, en mutaciones, CSRF y `Origin` o `Referer`; no se autentica con Bearer en estos endpoints. |

### Módulos comercial y contractual

Documentación verificada contra `backend/src/modules/commercial` y `backend/src/modules/contractual`. El módulo comercial expone **44 endpoints** y el contractual **40**, un total de **84**. Ambos servicios acceden directamente a PostgreSQL mediante Prisma; estos módulos no tienen una capa de repositorio separada.

#### Convenciones comunes

- **Prefijo.** El servidor construye el prefijo con `API_PREFIX` y `API_VERSION`; los valores de ejemplo son `api` y `v1`, por lo que las rutas se documentan como `/api/v1/...`.
- **Autenticación.** Todos los endpoints requieren la cookie de sesión `hisp_session`. `SessionGuard` solo lee esa cookie; no autentica mediante `Authorization: Bearer`, aunque CORS permita esa cabecera. Flutter debe conservar y reenviar las cookies.
- **CSRF y origen.** POST, PATCH y DELETE (incluidas las exportaciones POST y las cargas multipart) requieren la cabecera `x-csrf-token`, cuyo valor debe corresponder al de la sesión (cookie `hisp_csrf`). Además requieren `Origin` o, en su defecto, `Referer`, con un origen permitido por la configuración CORS. Un cliente Flutter nativo debe enviar explícitamente un origen permitido.
- **Otras cabeceras.** `Content-Type: application/json` para cuerpos JSON y `multipart/form-data` con boundary para archivos. `X-Request-Id` es opcional: si es un UUID válido se reutiliza; si no, el servidor genera uno y lo devuelve en la respuesta. Sirve para correlación y no para idempotencia. `User-Agent` y la IP se usan únicamente como metadatos de auditoría. Ningún endpoint de estos módulos declara cabeceras específicas adicionales.
- **Parámetros de ruta.** Todos los identificadores de ruta usan `ParseUUIDPipe`: `id`, `contactId`, `accountId`, `fileId`, `stageId` y `approvalId`. Un valor que no sea UUID produce 400. Los parámetros de consulta son cadenas y son opcionales salvo que se indique lo contrario.
- **Cuerpos.** Los GET y DELETE no reciben cuerpo. Los POST sin DTO indicado tampoco lo reciben. El límite del cuerpo HTTP es 1 048 576 bytes.
- **Validación.** `ValidationPipe` usa `whitelist: true`, `forbidNonWhitelisted: true` y `transform: true`, sin conversión implícita. Las propiedades no declaradas en el DTO se rechazan con 400. Los campos con `@IsOptional()` aceptan ausencia y `null`; enviar `null` en un campo que el servicio desreferencia puede causar un error interno. Las reglas adicionales del servicio se indican en cada endpoint.
- **Respuestas.** Los servicios devuelven directamente objetos o arreglos, sin envoltura general. NestJS usa por defecto 201 para POST y 200 para GET, PATCH y DELETE; ninguno de estos controladores define `@HttpCode`. Las respuestas binarias se envían con `@Res()`.
- **Fechas e importes.** Las fechas de calendario se envían como `YYYY-MM-DD`. En el módulo comercial se valida que la fecha exista realmente (`INVALID_DATE`, 400). Los importes se envían como cadenas decimales no negativas con hasta dos decimales, por ejemplo `"120.50"` (`INVALID_AMOUNT`, 400). Las monedas son `PEN` o `USD`; en varios DTO se admite `""` para dejar la moneda vacía (`INVALID_CURRENCY`, 400).
- **Actualizaciones.** La mayoría de los PATCH reemplazan el registro: los campos opcionales omitidos se guardan como `null` o recuperan su valor predeterminado. En Flutter, obtener primero el recurso y reenviar el objeto completo, eliminando los campos de solo lectura. Las excepciones parciales son `PATCH /company-service-records/:id`, `PATCH /flow-templates/:id` y la fusión de datos de `PATCH /contract-flow-stages/:stageId/execution`.
- **Errores.** Formato: `{ "error": { "code": "...", "message": "...", "correlationId": "..." } }`.

| HTTP | Código | Causa común |
|---|---|---|
| 400 | `BAD_REQUEST` | DTO inválido, propiedad desconocida o UUID de ruta inválido |
| 401 | `UNAUTHENTICATED` | Falta la cookie, o la sesión no existe o expiró |
| 403 | `CSRF_REJECTED` | Origen ausente o no permitido, o token CSRF incorrecto |
| 403 | `FORBIDDEN` | Permiso insuficiente o empresa no accesible |
| 404 | `NOT_FOUND` | Recurso inexistente, eliminado o inaccesible para el usuario |
| 409 | `CONFLICT` | Unicidad o clave foránea de Prisma no gestionada por el servicio |
| 429 | `TOO_MANY_REQUESTS` | Límite global de solicitudes (configurable) |
| 500 | `INTERNAL_ERROR` | Error no controlado, incluido un archivo ausente en disco |

Estos errores comunes se aplican a todos los endpoints y no se repiten en cada uno. Los errores específicos se escriben como `HTTP CÓDIGO`.

#### Permisos y alcance multiempresa

- `@RequirePermission(...)` se evalúa sobre `actor.activeCompanyId`. Si el decorador enumera varios permisos, basta con tener **uno** de ellos. Después, el servicio vuelve a comprobar el permiso sobre la empresa del recurso.
- El administrador general sin restricción (`GENERAL_ADMINISTRATOR_ROLE` global y sin `scopedAccess`) accede a todas las empresas. Los demás usuarios acceden a las empresas de sus membresías. Una cuenta con `scopedAccess` queda limitada a sus membresías.
- Para cuentas limitadas, el guard también revisa los campos de empresa de nivel superior en parámetros, consulta y cuerpo: `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds`.
- En los listados, si se envía `companyId`, se filtra por esa empresa y se exige el permiso correspondiente. Si se omite, el administrador general ve todas las empresas y los demás usuarios ven todas sus membresías. **Omitir `companyId` no limita el listado a la empresa activa**, y el servicio no vuelve a filtrar cada membresía por permiso. Se recomienda que Flutter envíe siempre `companyId`.
- Los autocompletados de clientes (`/customers/lookups/*`) usan `companyId` o, si falta, la empresa activa.
- Los clientes y proveedores no pueden cambiar de empresa (`COMPANY_MISMATCH`, 409). Al editar un contrato, el servicio conserva la empresa original del contrato.
- Las plantillas de flujo (`flow_templates`) son un catálogo compartido entre todas las empresas.
- Las escrituras y algunas lecturas sensibles registran auditoría con usuario, empresa, IP, agente y correlación.

Abreviaturas de errores usadas en esta sección:

- **E-CLI**: 404 `NOT_FOUND`, «El cliente no existe.» (incluye cliente eliminado lógicamente, otra empresa o falta de permiso en esa empresa).
- **E-PRV**: 404 `NOT_FOUND`, «El proveedor no existe.».
- **E-EMP**: 403 `FORBIDDEN`, sin acceso o sin permiso en la empresa indicada.
- **E-CTR**: 404 `NOT_FOUND`, «El contrato no existe.».
- **E-PRO**: 404 `NOT_FOUND`, «El proceso contractual no existe.».
- **E-ETA**: 404 `NOT_FOUND`, «La etapa no existe.».
- **E-LCK**: 400 `STAGE_LOCKED`, la etapa no está en `IN_PROGRESS`, `OBSERVED` ni `UNDER_REVIEW`.
- **E-DOC**: errores de consulta externa de documentos: 404 `LOOKUP_NOT_FOUND`; 503 `LOOKUP_UNAVAILABLE`, `LOOKUP_LIMIT` o `LOOKUP_UNAUTHORIZED`; 504 `LOOKUP_TIMEOUT`. El servidor reintenta una vez ante timeout o indisponibilidad si queda tiempo.

### Módulo comercial

#### DTO comerciales

##### CustomerDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `customerType` | `'DOMESTIC' \| 'CORPORATE'` | Obligatorio | valores (['DOMESTIC', 'CORPORATE']) |
| `code` | `string` | Opcional | texto ≤ 40 caracteres |
| `displayName` | `string` | Opcional | texto ≤ 200 caracteres |
| `givenNames` | `string` | Opcional | texto ≤ 120 caracteres |
| `paternalSurname` | `string` | Opcional | texto ≤ 80 caracteres |
| `maternalSurname` | `string` | Opcional | texto ≤ 80 caracteres |
| `birthDate` | `string` | Opcional | texto ≤ 10 caracteres |
| `sex` | `string` | Opcional | valores (['FEMALE', 'MALE', 'UNDISCLOSED', '']) |
| `tradeName` | `string` | Opcional | texto ≤ 200 caracteres |
| `sunatCondition` | `string` | Opcional | texto ≤ 80 caracteres |
| `sunatStatus` | `string` | Opcional | texto ≤ 80 caracteres |
| `legalRepresentativeName` | `string` | Opcional | texto ≤ 200 caracteres |
| `legalRepresentativeDocument` | `string` | Opcional | texto ≤ 20 caracteres |
| `alternatePhone` | `string` | Opcional | texto ≤ 30 caracteres |
| `billingReference` | `string` | Opcional | texto ≤ 500 caracteres |
| `installationReference` | `string` | Opcional | texto ≤ 500 caracteres |
| `documentType` | `'DNI' \| 'RUC' \| 'CE'` | Obligatorio | valores (['DNI', 'RUC', 'CE']) |
| `documentNumber` | `string` | Obligatorio | texto longitud 1–20 |
| `email` | `string` | Obligatorio | correo válido ≤ 254 caracteres |
| `phone` | `string` | Opcional | texto ≤ 30 caracteres |
| `billingAddress` | `string` | Opcional | texto ≤ 500 caracteres |
| `installationAddress` | `string` | Opcional | texto ≤ 500 caracteres |
| `zone` | `string` | Opcional | texto ≤ 80 caracteres |
| `district` | `string` | Opcional | texto ≤ 80 caracteres |
| `province` | `string` | Opcional | texto ≤ 80 caracteres |
| `department` | `string` | Opcional | texto ≤ 80 caracteres |
| `latitude` | `string` | Opcional | texto ≤ 20 caracteres |
| `longitude` | `string` | Opcional | texto ≤ 20 caracteres |
| `notes` | `string` | Opcional | texto ≤ 2000 caracteres |
| `customerKind` | `'STANDARD' \| 'AGREEMENT'` | Opcional | valores (['STANDARD', 'AGREEMENT']) |
| `isActive` | `boolean` | Opcional | booleano |

##### ContactDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `name` | `string` | Obligatorio | texto longitud 1–150 |
| `role` | `string` | Opcional | texto ≤ 80 caracteres |
| `email` | `string` | Opcional | correo válido ≤ 254 caracteres |
| `phone` | `string` | Opcional | texto ≤ 30 caracteres |
| `isPrimary` | `boolean` | Opcional | booleano |

##### ServiceDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `name` | `string` | Obligatorio | texto longitud 1–160 |
| `serviceType` | `string` | Opcional | texto ≤ 80 caracteres |
| `technology` | `string` | Opcional | texto ≤ 80 caracteres |
| `capacity` | `string` | Opcional | texto ≤ 40 caracteres |
| `capacityUnit` | `string` | Opcional | texto ≤ 20 caracteres |
| `planName` | `string` | Opcional | texto ≤ 80 caracteres |
| `planId` | `string` | Opcional | UUID |
| `nodeName` | `string` | Opcional | texto ≤ 120 caracteres |
| `nodeId` | `string` | Opcional | UUID |
| `distributionBox` | `string` | Opcional | texto ≤ 80 caracteres |
| `agreement` | `string` | Opcional | texto ≤ 120 caracteres |
| `currency` | `string` | Opcional | valores (['PEN', 'USD', '']) |
| `installationPrice` | `string` | Opcional | texto ≤ 16 caracteres |
| `rentPrice` | `string` | Opcional | texto ≤ 16 caracteres |
| `contractDocumentType` | `string` | Opcional | texto ≤ 40 caracteres |
| `contractNumber` | `string` | Opcional | texto ≤ 60 caracteres |
| `contractDate` | `string` | Opcional | texto ≤ 10 caracteres |
| `serviceOrderReference` | `string` | Opcional | texto ≤ 60 caracteres |
| `serviceOrderDate` | `string` | Opcional | texto ≤ 10 caracteres |
| `validFrom` | `string` | Opcional | texto ≤ 10 caracteres |
| `validUntil` | `string` | Opcional | texto ≤ 10 caracteres |
| `activatedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `deactivatedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `recordedStatus` | `string` | Opcional | texto ≤ 40 caracteres |
| `installationBusinessDays` | `number` | Opcional | convierte a número entero ≥ 0 ≤ 3650 |
| `equipmentDeliveryMode` | `string` | Opcional | texto ≤ 40 caracteres |
| `equipmentDescription` | `string` | Opcional | texto ≤ 1000 caracteres |
| `equipmentIp` | `string` | Opcional | texto ≤ 45 caracteres |
| `equipmentPassword` | `string` | Opcional | texto ≤ 200 caracteres |
| `technicianName` | `string` | Opcional | texto ≤ 150 caracteres |
| `technicianEmployeeId` | `string` | Opcional | UUID |
| `iptvEnabled` | `boolean` | Opcional | booleano |
| `iptvNote` | `string` | Opcional | texto ≤ 500 caracteres |
| `equipmentPickupStatus` | `string` | Opcional | texto ≤ 40 caracteres |
| `validityAmount` | `number` | Opcional | convierte a número entero ≥ 1 ≤ 3650 |
| `validityUnit` | `string` | Opcional | valores (['MONTHS', 'DAYS', '']) |
| `validUntilManual` | `boolean` | Opcional | booleano |
| `openEndedValidity` | `boolean` | Opcional | booleano |
| `requiresEquipment` | `boolean` | Opcional | booleano |
| `equipmentAssignments` | `ServiceEquipmentDto[]` | Opcional | arreglo máx. 20 elementos valida cada elemento elementos ServiceEquipmentDto |
| `remittanceReference` | `string` | Opcional | texto ≤ 60 caracteres |
| `recordReference` | `string` | Opcional | texto ≤ 60 caracteres |
| `observations` | `string` | Opcional | texto ≤ 2000 caracteres |

##### ServiceEquipmentDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `productId` | `string` | Obligatorio | UUID |
| `warehouseId` | `string` | Opcional | UUID |
| `serialNumber` | `string` | Opcional | texto ≤ 80 caracteres |

##### CreateCustomerDto

Hereda todos los campos de `CustomerDto`.

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `services` | `ServiceDto[]` | Opcional | arreglo máx. 10 elementos valida cada elemento elementos ServiceDto |

##### SupplierDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `code` | `string` | Opcional | texto ≤ 40 caracteres |
| `legalName` | `string` | Obligatorio | texto longitud 1–200 |
| `tradeName` | `string` | Opcional | texto ≤ 200 caracteres |
| `taxId` | `string` | Opcional | texto ≤ 11 caracteres |
| `personType` | `string` | Opcional | texto ≤ 40 caracteres |
| `countryCode` | `string` | Opcional | texto ≤ 2 caracteres |
| `email` | `string` | Opcional | correo válido ≤ 254 caracteres |
| `phone` | `string` | Opcional | texto ≤ 30 caracteres |
| `address` | `string` | Opcional | texto ≤ 500 caracteres |
| `contactName` | `string` | Opcional | texto ≤ 150 caracteres |
| `notes` | `string` | Opcional | texto ≤ 2000 caracteres |
| `status` | `'ACTIVE' \| 'INACTIVE' \| 'EVALUATION' \| 'BLOCKED'` | Opcional | valores (['ACTIVE', 'INACTIVE', 'EVALUATION', 'BLOCKED']) |
| `isActive` | `boolean` | Opcional | booleano |
| `billingFrequency` | `string` | Opcional | texto ≤ 40 caracteres |
| `dueDay` | `number` | Opcional | convierte a número entero ≥ 1 ≤ 31 |
| `invoiceEmail` | `string` | Opcional | correo válido ≤ 254 caracteres |
| `paymentReference` | `string` | Opcional | texto ≤ 120 caracteres |
| `supportHours` | `string` | Opcional | texto ≤ 2000 caracteres |
| `supportProcedure` | `string` | Opcional | texto ≤ 4000 caracteres |

##### SupplierServiceDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `name` | `string` | Obligatorio | texto longitud 1–160 |
| `description` | `string` | Opcional | texto ≤ 2000 caracteres |
| `currency` | `string` | Opcional | valores (['PEN', 'USD', '']) |
| `amount` | `string` | Opcional | texto ≤ 16 caracteres |
| `startedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `endedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `status` | `string` | Opcional | texto ≤ 40 caracteres |
| `notes` | `string` | Opcional | texto ≤ 2000 caracteres |
| `serviceType` | `string` | Opcional | texto ≤ 80 caracteres |
| `capacity` | `string` | Opcional | texto ≤ 80 caracteres |
| `contractNumber` | `string` | Opcional | texto ≤ 60 caracteres |
| `contractDate` | `string` | Opcional | texto ≤ 10 caracteres |
| `installationAmount` | `string` | Opcional | texto ≤ 16 caracteres |
| `installationCurrency` | `string` | Opcional | valores (['PEN', 'USD', '']) |
| `clientLabel` | `string` | Opcional | texto ≤ 200 caracteres |
| `serviceAddress` | `string` | Opcional | texto ≤ 500 caracteres |
| `assignedCidr` | `string` | Opcional | texto ≤ 80 caracteres |
| `lanAddress` | `string` | Opcional | texto ≤ 80 caracteres |
| `gateway` | `string` | Opcional | texto ≤ 80 caracteres |
| `dnsPrimary` | `string` | Opcional | texto ≤ 80 caracteres |
| `dnsSecondary` | `string` | Opcional | texto ≤ 80 caracteres |
| `addressPool` | `string` | Opcional | texto ≤ 120 caracteres |
| `vlan` | `string` | Opcional | texto ≤ 20 caracteres |
| `subnetMask` | `string` | Opcional | texto ≤ 80 caracteres |
| `circuitId` | `string` | Opcional | texto ≤ 80 caracteres |
| `additionalIdentifier` | `string` | Opcional | texto ≤ 80 caracteres |
| `billingFrequency` | `string` | Opcional | texto ≤ 40 caracteres |
| `serviceIdentifier` | `string` | Opcional | texto ≤ 80 caracteres |
| `technicalNotes` | `string` | Opcional | texto ≤ 2000 caracteres |

##### DocumentLookupDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `number` | `string` | Obligatorio | texto |

##### SupplierContactDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `level` | `number` | Opcional | convierte a número entero ≥ 0 ≤ 10 |
| `name` | `string` | Obligatorio | texto longitud 1–150 |
| `role` | `string` | Opcional | texto ≤ 80 caracteres |
| `phone` | `string` | Opcional | texto ≤ 30 caracteres |
| `email` | `string` | Opcional | correo válido |
| `channel` | `string` | Opcional | texto ≤ 40 caracteres |
| `schedule` | `string` | Opcional | texto ≤ 120 caracteres |
| `notes` | `string` | Opcional | texto ≤ 500 caracteres |
| `isPrimary` | `boolean` | Opcional | booleano |

##### BankAccountDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `bankName` | `string` | Obligatorio | texto longitud 1–120 |
| `currency` | `'PEN' \| 'USD'` | Obligatorio | valores (['PEN', 'USD']) |
| `accountType` | `string` | Obligatorio | texto longitud 1–40 |
| `accountNumber` | `string` | Obligatorio | texto longitud 6–30 |
| `cci` | `string` | Opcional | texto ≤ 20 caracteres |
| `holderName` | `string` | Obligatorio | texto longitud 1–200 |
| `paymentReference` | `string` | Opcional | texto ≤ 120 caracteres |
| `swift` | `string` | Opcional | texto ≤ 40 caracteres |
| `paymentInstructions` | `string` | Opcional | texto ≤ 2000 caracteres |

##### SupplierRegisterDto

Hereda todos los campos de `SupplierDto`.

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `services` | `SupplierServiceDto[]` | Opcional | arreglo máx. 40 elementos valida cada elemento elementos SupplierServiceDto |
| `contacts` | `SupplierContactDto[]` | Opcional | arreglo máx. 40 elementos valida cada elemento elementos SupplierContactDto |
| `bankAccounts` | `BankAccountDto[]` | Opcional | arreglo máx. 20 elementos valida cada elemento elementos BankAccountDto |

##### CustomerExportDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `format` | `'xlsx' \| 'docx' \| 'pdf'` | Obligatorio | valores (['xlsx', 'docx', 'pdf']) |
| `clientType` | `'all' \| 'domestic' \| 'corporate'` | Obligatorio | valores (['all', 'domestic', 'corporate']) |
| `status` | `'all' \| 'active' \| 'inactive'` | Obligatorio | valores (['all', 'active', 'inactive']) |
| `columns` | `string[]` | Obligatorio | arreglo mín. 1 elemento(s) máx. 12 elementos cada elemento es texto cada elemento ≤ 40 caracteres |
| `q` | `string` | Opcional | texto ≤ 120 caracteres |
| `companyId` | `string` | Opcional | UUID |
| `listCustomerType` | `'DOMESTIC' \| 'CORPORATE' \| ''` | Opcional | valores (['DOMESTIC', 'CORPORATE', '']) |
| `listStatus` | `'ACTIVE' \| 'INACTIVE' \| 'SUSPENDED' \| ''` | Opcional | valores (['ACTIVE', 'INACTIVE', 'SUSPENDED', '']) |
| `ids` | `string[]` | Opcional | arreglo máx. 50 elementos cada elemento UUID v4 |

##### CustomerEditServiceDto

Hereda todos los campos de `ServiceDto`.

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `id` | `string` | Obligatorio | UUID |

##### SaveCustomerEditDto

Hereda todos los campos de `CustomerDto`.

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `updatedServices` | `CustomerEditServiceDto[]` | Opcional | arreglo máx. 20 elementos valida cada elemento elementos CustomerEditServiceDto |
| `newServices` | `ServiceDto[]` | Opcional | arreglo máx. 10 elementos valida cada elemento elementos ServiceDto |
| `removedServiceIds` | `string[]` | Opcional | arreglo máx. 20 elementos cada elemento UUID v4 |

##### CustomerBulkDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `action` | `'status' \| 'deactivate'` | Obligatorio | valores (['status', 'deactivate']) |
| `ids` | `string[]` | Obligatorio | cada elemento UUID v4 mín. 1 elemento(s) máx. 50 elementos |
| `status` | `'ACTIVE' \| 'INACTIVE' \| 'SUSPENDED'` | Opcional | valores (['ACTIVE', 'INACTIVE', 'SUSPENDED']) |
| `reason` | `string` | Opcional | texto ≤ 500 caracteres |

##### NodeRentalDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `nodeName` | `string` | Obligatorio | texto longitud 1–160 |
| `address` | `string` | Opcional | texto ≤ 500 caracteres |
| `currency` | `string` | Opcional | valores (['PEN', 'USD', '']) |
| `amount` | `string` | Opcional | texto ≤ 16 caracteres |
| `startedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `endedOn` | `string` | Opcional | texto ≤ 10 caracteres |
| `notes` | `string` | Opcional | texto ≤ 2000 caracteres |

##### CompanyServiceRecordDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `providerType` | `'REGISTERED' \| 'EXTERNAL'` | Obligatorio | valores (['REGISTERED', 'EXTERNAL']) |
| `supplierId` | `string` | Condicional | validado si value.providerType === 'REGISTERED' UUID v4 |
| `externalDocumentType` | `'RUC' \| 'DNI'` | Condicional | validado si value.providerType === 'EXTERNAL' valores (['RUC', 'DNI']) |
| `externalDocumentNumber` | `string` | Condicional | validado si value.providerType === 'EXTERNAL' texto patrón (/^\d+$/) |
| `externalConfirmed` | `boolean` | Opcional | booleano |
| `documentType` | `string` | Obligatorio | valores (['Factura', 'Recibo por honorarios', 'Boleta', 'Otro']) |
| `documentNumber` | `string` | Opcional | texto ≤ 80 caracteres |
| `modelReference` | `string` | Opcional | texto ≤ 200 caracteres |
| `serviceDescription` | `string` | Obligatorio | texto longitud 1–2000 |
| `issueDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `dueDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `period` | `string` | Opcional | texto ≤ 80 caracteres |
| `amount` | `string` | Obligatorio | texto ≤ 16 caracteres patrón (/^\d+(\.\d{1,2})?$/) |
| `paymentDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `paymentMethod` | `string` | Opcional | valores (['', 'Transferencia', 'Pago en ventanilla (banco)', 'Efectivo', 'Yape', 'Plin', 'Otro']) |
| `observations` | `string` | Opcional | texto ≤ 2000 caracteres |

##### CompanyServiceRecordUpdateDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `documentType` | `string` | Opcional | valores (['Factura', 'Recibo por honorarios', 'Boleta', 'Otro']) |
| `documentNumber` | `string` | Opcional | texto ≤ 80 caracteres |
| `modelReference` | `string` | Opcional | texto ≤ 200 caracteres |
| `serviceDescription` | `string` | Opcional | texto longitud 1–2000 |
| `issueDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `dueDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `period` | `string` | Opcional | texto ≤ 80 caracteres |
| `amount` | `string` | Opcional | texto ≤ 16 caracteres patrón (/^\d+(\.\d{1,2})?$/) |
| `paymentDate` | `string` | Opcional | texto ≤ 10 caracteres patrón (/^$\|^\d{4}-\d{2}-\d{2}$/) |
| `paymentMethod` | `string` | Opcional | valores (['', 'Transferencia', 'Pago en ventanilla (banco)', 'Efectivo', 'Yape', 'Plin', 'Otro']) |
| `observations` | `string` | Opcional | texto ≤ 2000 caracteres |

##### CompanyServiceRecordLookupDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `documentType` | `'RUC' \| 'DNI'` | Obligatorio | valores (['RUC', 'DNI']) |
| `number` | `string` | Obligatorio | texto patrón (/^\d+$/) |

##### CompanyServiceExportDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `format` | `'xlsx' \| 'docx' \| 'pdf'` | Obligatorio | valores (['xlsx', 'docx', 'pdf']) |
| `serviceType` | `'all' \| 'internet' \| 'telephony' \| 'dedicated' \| 'iptv' \| 'other'` | Obligatorio | valores (['all', 'internet', 'telephony', 'dedicated', 'iptv', 'other']) |
| `status` | `'all' \| 'active' \| 'pending' \| 'inactive' \| 'expired'` | Obligatorio | valores (['all', 'active', 'pending', 'inactive', 'expired']) |
| `providerType` | `'all' \| 'registered' \| 'external'` | Obligatorio | valores (['all', 'registered', 'external']) |
| `columns` | `string[]` | Obligatorio | arreglo mín. 1 elemento(s) máx. 21 elementos cada elemento es texto cada elemento ≤ 40 caracteres |
| `q` | `string` | Opcional | texto ≤ 120 caracteres |
| `companyId` | `string` | Opcional | UUID |
| `listPaymentStatus` | `'PAID' \| 'PENDING' \| ''` | Opcional | valores (['PAID', 'PENDING', '']) |

#### Estructuras de respuesta comerciales

**Cliente.** Tabla `customers`. Campos: `id`, `companyId`, `customerType`, `code`, `displayName`, `documentType`, `documentNumber`, `email`, `phone`, `billingAddress`, `installationAddress`, `zone`, `district`, `province`, `department`, `notes`, `customerKind`, `givenNames`, `paternalSurname`, `maternalSurname`, `birthDate` (`YYYY-MM-DD` o `null`), `sex`, `tradeName`, `sunatCondition`, `sunatStatus`, `legalRepresentativeName`, `legalRepresentativeDocument`, `alternatePhone`, `billingReference`, `installationReference`, `isActive`, `createdAt`, `updatedAt`, `deletedAt`, `hasHousingImage` y `latitude`/`longitude`. Las coordenadas se devuelven como cadenas con **dos decimales**, porque el presentador aplica `toFixed(2)`, aunque la base de datos almacena seis. La ruta interna de la imagen y sus metadatos no se exponen.

**Contacto de cliente.** `id`, `customerId`, `name`, `role`, `email`, `phone`, `isPrimary`.

**Servicio de cliente.** Todos los campos de entrada de `ServiceDto`, excepto `equipmentPassword`, más `id`, `companyId`, `customerId`, `createdAt`, `updatedAt`, `hasEquipmentSecret` y `equipmentAssignments`. Los precios son cadenas con dos decimales o `null`; las fechas contractuales y de vigencia son `YYYY-MM-DD` o `null`. La contraseña del equipo nunca se devuelve. `equipmentIp` solo contiene valor si el usuario tiene `customers.equipment.view` en la empresa; en caso contrario es `null`. Cada asignación contiene `id`, `productId`, `warehouseId`, `serialNumber`, `assignedAt`, `status`, `code`, `name`, `type`, `brand`, `model`, `warehouseName`.

**Detalle de cliente.** Cliente + `contacts` + `services`. Cuando el detalle se obtiene mediante `customerOrThrow` (GET del cliente, creación y edición combinada), cada servicio incluye además `contractLinks` (`serviceId`), `workOrders` (`id`), `billingDocuments` (`id`) y `collectionObligations` (`id`).

**Proveedor.** Tabla `suppliers`: `id`, `companyId`, todos los campos de `SupplierDto`, `createdByUserId`, `updatedByUserId`, `createdAt`, `updatedAt`, `deletedAt`.

**Servicio de proveedor.** Todos los campos de `SupplierServiceDto` + `id`, `companyId`, `supplierId`, `createdAt`, `updatedAt` y, según la operación, `changes`. `amount` e `installationAmount` son cadenas con dos decimales o `null`. Sus fechas se devuelven como valores de fecha serializados por Prisma.

**Alquiler de nodo.** `id`, `companyId`, `supplierId`, `nodeName`, `address`, `currency`, `amount` (cadena o `null`), `startedOn`, `endedOn`, `notes`, `createdAt`, `updatedAt`.

**Cuenta bancaria enmascarada.** `id`, `bankName`, `currency`, `accountType`, `accountLast4`, `cciLast4`, `holderName`, `paymentReference`.

**Consulta documental normalizada.** `source` (`dni` o `ruc`), `documentNumber`, `firstName`, `paternalSurname`, `maternalSurname`, `fullName`, `birthDate`, `sex`, `address`, `locationDepartment`, `locationProvince`, `locationDistrict`, `ubigeo`, `taxId`, `legalName`, `tradeName`, `taxpayerType`, `taxStatus`, `taxpayerCondition`, `retentionAgent`, `perceptionAgent`, `fuelPerceptionAgent`, `goodTaxpayer`. Salvo `source` y `documentNumber`, los campos pueden ser `null`. La consulta devuelve `sex` como `M`, `F` o `null`; al guardar un cliente hay que convertirlo a `MALE`, `FEMALE` o `UNDISCLOSED`.

**Registro de servicio de empresa.** `id`, `companyId`, `supplierId`, `providerType`, `externalDocumentType`, `externalDocumentNumber`, `externalProviderName`, `externalProviderStatus`, `externalLookupSource`, `externalLookupAt`, `documentType`, `documentNumber`, `modelReference`, `serviceDescription`, `issueDate`, `dueDate`, `period`, `amount`, `paymentDate`, `paymentMethod`, `paymentStatus` (`PAID` si existe `paymentDate`, si no `PENDING`), `observations`, `historicalId`, `createdAt`, `updatedAt`, `company` (`{id, legalName}` o `null`), `supplier` (`{id, name, tradeName, documentType, documentNumber}` o `null`) y `createdBy` (`{id, name}` o `null`). Para un proveedor externo, `supplier.id` es `null`.

#### Reglas de clientes, servicios y equipos

- **Identidad.** Cliente `CORPORATE`: RUC de 11 dígitos y `displayName` como razón social. Cliente `DOMESTIC`: DNI de 8 dígitos o CE alfanumérico de 9 a 12 caracteres; requiere `givenNames` y `paternalSurname`, y el nombre visible se compone con nombres y apellidos. El documento se guarda recortado y en mayúsculas; el correo, en minúsculas.
- **Teléfono.** Aunque `phone` es opcional en el DTO, el servicio lo exige: elimina los caracteres no numéricos y requiere exactamente 9 dígitos. `alternatePhone`, si se informa, debe quedar con 7 a 15 dígitos.
- **Código.** El servidor ignora `code` en clientes: genera `CLI-00001`, `CLI-00002`, etc. por empresa y lo conserva al editar.
- **Unicidad.** Por empresa son únicos el código y la combinación tipo de documento + número. La restricción de base de datos también alcanza a clientes eliminados lógicamente.
- **Coordenadas.** Ambas vacías o ambas informadas; latitud entre -90 y 90, longitud entre -180 y 180. Enviarlas como cadenas.
- **Conservación al editar clientes.** Si se omiten `customerKind` o `isActive`, se conserva el valor anterior. El resto de los campos opcionales omitidos se borra. Valores iniciales: `customerKind = STANDARD`, `isActive = true`.
- **Servicios.** `name` es obligatorio. Si la empresa tiene tipos de servicio activos, un servicio nuevo requiere `planId`; el plan debe pertenecer a la empresa y estar activo junto con su tipo. Al actualizar, omitir `planId` conserva el plan anterior, incluso si ya está inactivo. `planId` no copia automáticamente datos del plan a `planName` ni a los precios.
- **Capacidad.** Número positivo con unidad `Kbps`, `Mbps`, `Gbps`, `Canales`, `Dispositivos`, `Líneas`, `Minutos` o `No aplica`. El catálogo solo publica las tres primeras.
- **Nodo y técnico.** `nodeId` debe ser un nodo no eliminado de la misma empresa; `technicianEmployeeId`, un empleado activo de la misma empresa. El servidor copia el nombre correspondiente. Sin identificador se puede guardar un nombre libre. Al actualizar, si se omiten ambos campos del par, se conserva la asignación anterior.
- **IPTV.** Si `iptvEnabled` es verdadero, `iptvNote` es obligatorio. Si se omite `iptvEnabled`, se conserva el valor anterior.
- **Vigencia.** El inicio es `validFrom` o, si falta, `contractDate`. Si hay duración (`validityAmount`, 1–3650) y unidad (`MONTHS` o `DAYS`) y no se envía `validUntil`, el servidor calcula el vencimiento, ajustando el día al último del mes cuando corresponde. Un `validUntil` enviado debe coincidir con el cálculo, salvo `validUntilManual = true`. `openEndedValidity = true` deja `validUntil` en `null`. El vencimiento no puede preceder al inicio.
- **Contraseña del equipo.** Se almacena cifrada. Omitir `equipmentPassword` conserva la anterior; enviar `null` o una cadena vacía la elimina. Si el cifrado no está configurado: 503 `SECRET_UNAVAILABLE`.
- **Estado del servicio.** `recordedStatus` es texto libre de hasta 40 caracteres; `activatedOn` y `deactivatedOn` son fechas. El servicio no define una máquina de transiciones.
- **Equipos.** Máximo 20 asignaciones. `equipmentAssignments` reemplaza el conjunto completo: las asignaciones anteriores pasan de `ASSIGNED` a `RELEASED` y se crean las nuevas. Omitirlo o enviar `null` conserva las asignaciones; `[]` o `requiresEquipment = false` las libera. `requiresEquipment` omitido se guarda como `true`, pero no obliga por sí mismo a asignar equipos.
- **Validación de equipos.** Producto activo de la misma empresa; serie obligatoria si `product.requiresSerial`; series sin duplicados dentro de la solicitud ni asignadas a otro servicio de la empresa (sin distinguir mayúsculas); almacén activo de la misma empresa. La disponibilidad es el stock confirmado, excluyendo equipos dañados, menos las asignaciones activas. No se comprueba la cantidad por almacén individual.
- **Errores de equipos.** 400 `INVALID_EQUIPMENT`; 409 `EQUIPMENT_UNAVAILABLE`.

#### Endpoints de clientes

##### GET /api/v1/customers

- **Propósito:** listar clientes no eliminados, ordenados por `displayName`.
- **Permisos:** `customers.view`; en el servicio, sobre `companyId` si se envía.
- **Consulta:** `companyId`; `customerType` (`DOMESTIC`, `CORPORATE`; otros valores se ignoran); `q` (busca en código, nombre, documento, correo y teléfono); `status` (`ACTIVE`, `INACTIVE`, `SUSPENDED`); `page`; `pageSize`; `purpose`.
- **Cuerpo:** ninguno.
- **Respuesta sin `page`:** arreglo de Cliente + `serviceCount`. En este modo se ignoran `status`, `pageSize` y `purpose`, y no hay límite de resultados.
- **Respuesta con `page`:** `{items, total, page, pageSize, summary, statusAvailability}`. Cada elemento es Cliente + `companyName`, `serviceCount`, `planName` (primer servicio sin `deactivatedOn`) y `commercialStatus` (`ACTIVE`/`INACTIVE`). `pageSize` predeterminado 10, máximo 50, o 1000 con `purpose=export`. `summary`: `{total, domestic, corporate, active, inactive}` sobre toda la empresa o empresas, sin aplicar búsqueda. `statusAvailability` es `ok`. Con `SUSPENDED`: `{items: [], total: 0, page: 1, pageSize, summary, statusAvailability: "unavailable"}`.
- **Errores:** E-EMP.

##### POST /api/v1/customers/bulk

- **Propósito:** activar o desactivar hasta 50 clientes.
- **Permisos:** `customers.manage`, comprobado por cada cliente.
- **Parámetros:** ninguno.
- **Cuerpo:** `CustomerBulkDto`. `ids`: 1–50 UUID v4; el DTO no declara `@IsArray()`, pero sí los límites del arreglo. Con `action=status`, `status` debe ser `ACTIVE` o `INACTIVE`. Con `action=deactivate`, `reason` es obligatorio (máximo 500).
- **Respuesta:** `{updated: string[], failed: [{id, message}]}`. Cada cliente se procesa por separado; los fallos parciales se devuelven dentro de una respuesta exitosa. Ambas acciones de desactivación solo ponen `isActive=false`, sin `deletedAt`.
- **Errores:** 400 `STATUS_UNAVAILABLE` (`SUSPENDED`), 400 `INVALID_STATUS`, 400 `REASON_REQUIRED`. Los errores individuales aparecen en `failed`.

##### POST /api/v1/customers

- **Propósito:** crear un cliente y, opcionalmente, hasta 10 servicios en una transacción.
- **Permisos:** `customers.manage` en `companyId`; además `services.manage` si `services` no está vacío.
- **Parámetros:** ninguno.
- **Cuerpo:** `CreateCustomerDto` (`CustomerDto` + `services`).
- **Respuesta:** Detalle de cliente + `serviceCount`.
- **Errores:** E-EMP; 403 `FORBIDDEN` por servicios; 400 `INVALID_CUSTOMER`, `INVALID_DATE`, `INVALID_SERVICE`, `INVALID_AMOUNT`, `INVALID_CURRENCY`, `INVALID_EQUIPMENT`; 409 `DUPLICATE_RECORD`, `EQUIPMENT_UNAVAILABLE`; 503 `SECRET_UNAVAILABLE`. Una colisión de código se reintenta hasta 3 intentos en total.

##### POST /api/v1/customers/lookup/dni

- **Propósito:** consultar un DNI en el proveedor externo Factiliza para autocompletar el formulario.
- **Permisos:** `customers.manage`; el servicio lo exige en la empresa activa, salvo para el administrador general.
- **Parámetros:** ninguno.
- **Cuerpo:** `DocumentLookupDto`: `number`, exactamente 8 dígitos.
- **Respuesta:** Consulta documental normalizada. La consulta se audita.
- **Errores:** E-EMP; 400 `INVALID_DOCUMENT`; E-DOC.

##### POST /api/v1/customers/lookup/ruc

- **Propósito:** consultar un RUC en Factiliza.
- **Permisos:** iguales a la consulta de DNI.
- **Parámetros:** ninguno.
- **Cuerpo:** `DocumentLookupDto`: `number`, exactamente 11 dígitos.
- **Respuesta:** Consulta documental normalizada.
- **Errores:** E-EMP; 400 `INVALID_DOCUMENT`; E-DOC.

##### GET /api/v1/customers/lookups/nodes

- **Propósito:** autocompletar nodos de red.
- **Permisos:** cualquiera de `customers.view`, `customers.manage`, `services.view`, `services.manage`, en la empresa consultada.
- **Consulta:** `companyId` (predeterminado: empresa activa); `q` (nombre, código, distrito o zona).
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 20 elementos `{id, code, name, secondary, operationalStatus}`, ordenados por nombre.
- **Errores:** E-EMP, también si no hay empresa.

##### GET /api/v1/customers/lookups/technicians

- **Propósito:** autocompletar empleados activos. No filtra por un cargo específico de técnico.
- **Permisos:** cualquiera de `customers.view`, `customers.manage`, `services.view`, `services.manage`.
- **Consulta:** `companyId` (predeterminado: empresa activa); `q` (nombre, apellido, documento o cargo).
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 20 elementos `{id, fullName, document, jobTitle, companyName, secondary}`, ordenados por apellido y nombre.
- **Errores:** E-EMP.

##### GET /api/v1/customers/lookups/equipment

- **Propósito:** buscar productos activos con su disponibilidad.
- **Permisos:** cualquiera de `customers.manage`, `services.manage`, `customers.equipment.view`.
- **Consulta:** `companyId` (predeterminado: empresa activa); `q` (código, nombre, modelo, código de barras, marca o categoría); `serviceId`, para sumar de nuevo a la disponibilidad los equipos ya asignados a ese servicio.
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 20 elementos `{id, code, name, type, brand, model, serialNumber, requiresSerial, available, availableQuantity, warehouses: [{id, name, quantity}]}`. `serialNumber` contiene el **código de barras del producto**, no una serie individual. `warehouses` muestra el stock por almacén antes de descontar asignaciones.
- **Errores:** E-EMP. `serviceId` no se valida como UUID en el controlador.

##### GET /api/v1/customers/lookups/catalogs

- **Propósito:** obtener tipos de servicio activos y unidades de capacidad.
- **Permisos:** cualquiera de `customers.view`, `customers.manage`, `services.view`, `services.manage`.
- **Consulta:** `companyId` (predeterminado: empresa activa).
- **Cuerpo:** ninguno.
- **Respuesta:** `{serviceTypes: [{id, code, name}], capacityUnits: ["Kbps", "Mbps", "Gbps"]}`. No devuelve la lista de planes.
- **Errores:** E-EMP.

##### POST /api/v1/customers/export

- **Propósito:** exportar clientes a XLSX, DOCX o PDF.
- **Permisos:** `customers.view`.
- **Parámetros:** ninguno.
- **Cuerpo:** `CustomerExportDto`. Columnas válidas: `code`, `name`, `clientType`, `document`, `status`, `phone`, `email`, `address`, `district`, `coordinates`, `services`, `registeredAt`. Las columnas desconocidas o repetidas se descartan y se usa el orden fijo anterior.
- **Filtros:** `clientType` y `listCustomerType`, así como `status` y `listStatus`, se combinan; si se contradicen, no hay resultados. `ids` limita a un máximo de 50 UUID v4; una lista vacía no restringe.
- **Respuesta:** binario con `Content-Type`, `Content-Disposition: attachment; filename="..."` y `Content-Length`. Nombre: `clientes_YYYY-MM-DD.<formato>`, `clientes_domesticos_...` o `clientes_corporativos_...`, con fecha de Lima. MIME: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` o `application/pdf`.
- **Errores:** 400 `INVALID_EXPORT`; 422 `EMPTY_EXPORT`; E-EMP.

##### GET /api/v1/customers/:id

- **Propósito:** obtener la ficha del cliente.
- **Permisos:** `customers.view` en la empresa del cliente; `customers.equipment.view` para ver la IP del equipo.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de cliente.
- **Errores:** E-CLI.

##### PATCH /api/v1/customers/:id/edit

- **Propósito:** editar en una sola transacción el cliente y sus servicios.
- **Permisos:** `customers.manage`; además `services.manage` si alguna de las tres listas de servicios contiene elementos.
- **Parámetros:** `id`.
- **Cuerpo:** `SaveCustomerEditDto`: `CustomerDto` completo, `updatedServices` (hasta 20, cada uno `ServiceDto` + `id`), `newServices` (hasta 10) y `removedServiceIds` (hasta 20 UUID v4).
- **Comportamiento:** primero elimina los servicios indicados, liberando sus equipos; luego actualiza y crea servicios. Los servicios eliminados se borran físicamente. No se puede eliminar un servicio con contratos, órdenes de trabajo, documentos de facturación u obligaciones de cobranza. El servidor no comprueba explícitamente solapamientos entre las listas.
- **Respuesta:** Detalle de cliente.
- **Errores:** E-CLI; 409 `COMPANY_MISMATCH`; 403 `FORBIDDEN`; 404 `NOT_FOUND` si un servicio no pertenece al cliente; 409 `SERVICE_IN_USE`, `DUPLICATE_RECORD`, `EQUIPMENT_UNAVAILABLE`; errores de validación de cliente y servicio iguales a la creación.

##### PATCH /api/v1/customers/:id

- **Propósito:** reemplazar los datos del cliente.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `CustomerDto` completo, con el mismo `companyId`.
- **Respuesta:** Cliente + `contacts` + `services`. Esta respuesta no carga las asignaciones de equipos, por lo que cada servicio devuelve `equipmentAssignments: []`; volver a consultar `GET /customers/:id` para obtenerlas.
- **Errores:** E-CLI; 409 `COMPANY_MISMATCH`, `DUPLICATE_RECORD`; 400 `INVALID_CUSTOMER`, `INVALID_DATE`.

##### DELETE /api/v1/customers/:id

- **Propósito:** eliminar lógicamente el cliente: `isActive=false` y `deletedAt` con la fecha actual.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** `{status: "deactivated"}`. No exige motivo ni comprueba servicios asociados.
- **Errores:** E-CLI.

##### POST /api/v1/customers/:id/contacts

- **Propósito:** agregar un contacto al cliente.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `ContactDto`. `isPrimary` predeterminado `false`; marcar un contacto como principal no desmarca los demás.
- **Respuesta:** Contacto de cliente.
- **Errores:** E-CLI.

##### DELETE /api/v1/customers/:id/contacts/:contactId

- **Propósito:** eliminar físicamente un contacto del cliente.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`, `contactId`. **Cuerpo:** ninguno.
- **Respuesta:** `{status: "deleted"}`.
- **Errores:** E-CLI; 404 `NOT_FOUND`, «El contacto no existe.».

##### POST /api/v1/customers/:id/services

- **Propósito:** agregar un servicio al cliente y asignar equipos.
- **Permisos:** `services.manage` en la empresa del cliente.
- **Parámetros:** `id` del cliente.
- **Cuerpo:** `ServiceDto`.
- **Respuesta:** Servicio de cliente con sus asignaciones.
- **Errores:** E-CLI; 400 `INVALID_SERVICE`, `INVALID_DATE`, `INVALID_AMOUNT`, `INVALID_CURRENCY`, `INVALID_EQUIPMENT`; 409 `EQUIPMENT_UNAVAILABLE`; 503 `SECRET_UNAVAILABLE`. No comprueba si el cliente está inactivo.

##### PATCH /api/v1/services/:id

- **Propósito:** reemplazar los datos de un servicio y registrar los cambios.
- **Permisos:** `services.manage` en la empresa del servicio.
- **Parámetros:** `id` del servicio.
- **Cuerpo:** `ServiceDto` completo.
- **Respuesta:** Servicio de cliente con sus asignaciones.
- **Errores:** 404 `NOT_FOUND`, «El servicio no existe.»; mismos errores de validación y equipos que al agregar un servicio. No comprueba si el cliente fue eliminado.

##### GET /api/v1/services/:id/changes

- **Propósito:** consultar el historial de cambios del servicio.
- **Permisos:** el controlador exige `services.view`; el servicio acepta `services.view` o `customers.view` en la empresa del servicio.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** arreglo `{id, serviceId, field, previousValue, nextValue, changedByUserId, createdAt}`, del más reciente al más antiguo. Campos registrados: `capacity`, `capacityUnit`, `planName`, `currency`, `installationPrice`, `rentPrice`, `agreement`, `contractNumber`, `contractDate`, `validFrom`, `validUntil`, `recordedStatus`, `installationBusinessDays`.
- **Errores:** 404 `NOT_FOUND`, «El servicio no existe.».

##### POST /api/v1/customers/:id/housing

- **Propósito:** subir o reemplazar la foto de la vivienda del cliente.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `multipart/form-data` con un archivo; el frontend usa el campo `file`. JPEG, PNG o WebP, máximo 5 MB. El MIME declarado en la parte debe coincidir con la firma binaria.
- **Respuesta:** `{hasHousingImage: true}`.
- **Errores:** 400 `INVALID_PHOTO`; E-CLI; errores generales de multipart descritos más adelante.

##### GET /api/v1/customers/:id/housing

- **Propósito:** descargar la foto de la vivienda.
- **Permisos:** `customers.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** bytes de la imagen con su `Content-Type` (`image/jpeg`, `image/png` o `image/webp`). Requiere la cookie de sesión.
- **Errores:** E-CLI; 404 `NOT_FOUND`, «El cliente no tiene imagen de vivienda.».

##### DELETE /api/v1/customers/:id/housing

- **Propósito:** borrar la foto del disco y limpiar sus metadatos.
- **Permisos:** `customers.manage`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** `{hasHousingImage: false}`, incluso si el cliente no tenía foto.
- **Errores:** E-CLI.


#### Reglas de proveedores

- Si se envía `code`, se guarda recortado y en mayúsculas; si no, se genera `PRV-001`, `PRV-002`, etc. por empresa. Al editar sin código se conserva el actual.
- `taxId` es opcional; si existe, debe tener 11 dígitos y ser único entre los proveedores no eliminados de la empresa.
- `countryCode` se guarda en mayúsculas; predeterminado `PE`.
- `status` tiene prioridad sobre `isActive`. Si se omite `status`, `isActive=false` produce `INACTIVE`; en cualquier otro caso, `ACTIVE`. `ACTIVE` y `EVALUATION` implican `isActive=true`; `INACTIVE` y `BLOCKED`, `isActive=false`. No hay restricciones entre transiciones.
- En servicios de proveedor, `startedOn` no puede ser anterior a `contractDate`. `status` es texto libre; si se omite, se guarda `Activado`. Los resúmenes reconocen `Activado`, `En implementación`, `Desactivado` y `Suspendido`.
- `assignedCidr` debe ser un bloque CIDR; `lanAddress`, `gateway`, `dnsPrimary` y `dnsSecondary` deben ser IP. Error: 400 `INVALID_NETWORK`. Si se omite `installationCurrency`, se usa `currency`.
- Cuentas bancarias: `accountNumber` debe contener de 6 a 30 dígitos después de quitar espacios; `cci`, si existe, 20 dígitos. Ambos se guardan cifrados. Error: 400 `INVALID_ACCOUNT`.

#### Endpoints de proveedores

##### GET /api/v1/suppliers

- **Propósito:** listar proveedores no eliminados, ordenados por razón social.
- **Permisos:** `suppliers.view`.
- **Consulta:** `companyId`; `q` (razón social, nombre comercial, código, RUC, contacto, correo, teléfono o empresa); `limit`; `page`; `pageSize`; `status`; `serviceType`; `purpose`.
- **Cuerpo:** ninguno.
- **Respuesta sin `page`:** arreglo de Proveedor. `limit` positivo limita a un máximo de 50; sin `limit` devuelve todos. Se ignoran `status` y `serviceType`.
- **Respuesta con `page`:** `{items, total, page, pageSize, pageCount, summary}`. `pageSize` predeterminado 10, máximo 50, o 1000 con `purpose=export`. Cada elemento: `id`, `companyId`, `companyName`, `code`, `legalName`, `tradeName`, `taxId`, `personType`, `countryCode`, `email`, `phone`, `address`, `contactName`, `notes`, `status`, `isActive`, `serviceCount`, `primaryServiceType`, `servicesPreview` (hasta 3 `{id, name, serviceType, status, capacity}`), `createdAt`, `updatedAt`.
- **Filtros paginados:** `status` acepta `ALL`/`TODOS`, `ACTIVE`/`ACTIVO`, `INACTIVE`/`INACTIVO`, `EVALUATION`/`EN EVALUACIÓN`/`EN EVALUACION`, `BLOCKED`/`BLOQUEADO`, sin distinguir mayúsculas. `serviceType` busca coincidencias parciales en el tipo o nombre de los servicios.
- **Resumen:** `{registered, activeServices, renewSoon, deactivated}`. `renewSoon` cuenta servicios en implementación o que terminan en los próximos 30 días.
- **Errores:** E-EMP.

##### GET /api/v1/provider-services

- **Propósito:** listar servicios de proveedores de forma paginada, por `updatedAt` descendente.
- **Permisos:** `suppliers.view`.
- **Consulta:** `companyId`; `q` (nombre, tipo, etiqueta de cliente, dirección, identificador, contrato y datos del proveedor); `status` (igualdad sin distinguir mayúsculas); `serviceType`; `page`; `pageSize` (predeterminado 20, máximo 50).
- **Cuerpo:** ninguno.
- **Respuesta:** `{items, total, page, pageSize, pageCount, summary}`. Elementos: Servicio de proveedor + `supplier` (`id`, `code`, `legalName`, `tradeName`, `status`), `company` (`id`, `legalName`), `supplierId`, `supplierCode`, `supplierName`, `companyId`, `companyName`; `changes` es `[]`. `summary`: `{registered, active, implementing, deactivated}`; `deactivated` incluye desactivados y suspendidos.
- **Errores:** E-EMP.
- **Nota:** si se envían `q` y `serviceType` a la vez, el filtro `q` sobrescribe la condición `OR` de `serviceType`. La consulta no excluye explícitamente proveedores eliminados.

##### POST /api/v1/suppliers/lookup/ruc

- **Propósito:** consultar el RUC de un proveedor en Factiliza.
- **Permisos:** `suppliers.manage` en la empresa activa; el administrador general omite la comprobación adicional del servicio.
- **Parámetros:** ninguno.
- **Cuerpo:** `DocumentLookupDto`, `number` de 11 dígitos.
- **Respuesta:** Consulta documental normalizada.
- **Errores:** E-EMP; 400 `INVALID_DOCUMENT`; E-DOC.

##### POST /api/v1/suppliers/register

- **Propósito:** registrar en una transacción un proveedor con servicios, contactos y cuentas bancarias.
- **Permisos:** `suppliers.manage`; además `suppliers.banking.manage` si incluye cuentas bancarias. La respuesta requiere `suppliers.view`.
- **Parámetros:** ninguno.
- **Cuerpo:** `SupplierRegisterDto`: `SupplierDto` + `services` (máx. 40), `contacts` (máx. 40), `bankAccounts` (máx. 20). Se omiten servicios o contactos cuyo nombre quede vacío tras recortarlo.
- **Respuesta:** detalle igual a `GET /suppliers/:id`.
- **Errores:** E-EMP; 403 `FORBIDDEN`; 400 `INVALID_SUPPLIER`, `INVALID_SERVICE`, `INVALID_ACCOUNT`, `INVALID_AMOUNT`, `INVALID_CURRENCY`, `INVALID_DATE`, `INVALID_NETWORK`; 409 `DUPLICATE_RECORD`; E-PRV si falta `suppliers.view` al leer el resultado, en cuyo caso el proveedor ya quedó creado.

##### POST /api/v1/suppliers

- **Propósito:** crear un proveedor simple.
- **Permisos:** `suppliers.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:** `SupplierDto`.
- **Respuesta:** Proveedor.
- **Errores:** E-EMP; 400 `INVALID_SUPPLIER`; 409 `DUPLICATE_RECORD`.

##### GET /api/v1/suppliers/:id

- **Propósito:** obtener la ficha completa del proveedor.
- **Permisos:** `suppliers.view`. Las cuentas bancarias se devuelven enmascaradas.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Proveedor + `companyName`, `services` (con historial `changes` descendente: `id`, `supplierServiceId`, `field`, `previousValue`, `nextValue`, `changedByUserId`, `createdAt`), `nodeRentals`, `contacts` (principales primero y luego por nivel), `bankAccounts` enmascaradas y `audit` (últimos 40 registros: `{id, action, entityId, createdAt, userName, userEmail, values}`).
- **Errores:** E-PRV.

##### PATCH /api/v1/suppliers/:id

- **Propósito:** reemplazar los datos del proveedor.
- **Permisos:** `suppliers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `SupplierDto` completo con el mismo `companyId`. Omitir `status` e `isActive` restablece el estado a `ACTIVE`.
- **Respuesta:** Proveedor.
- **Errores:** E-PRV; 409 `COMPANY_MISMATCH`, `DUPLICATE_RECORD`; 400 `INVALID_SUPPLIER`.

##### POST /api/v1/suppliers/:id/contacts

- **Propósito:** agregar un contacto de proveedor.
- **Permisos:** `suppliers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `SupplierContactDto`; `level` de 0 a 10, predeterminado 1.
- **Respuesta:** `{id, supplierId, level, name, role, phone, email, channel, schedule, notes, isPrimary}`.
- **Errores:** E-PRV.

##### POST /api/v1/suppliers/:id/bank-accounts

- **Propósito:** agregar una cuenta bancaria cifrada.
- **Permisos:** `suppliers.banking.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `BankAccountDto`.
- **Respuesta:** Cuenta bancaria enmascarada.
- **Errores:** E-PRV; 400 `INVALID_ACCOUNT`.

##### GET /api/v1/suppliers/:id/bank-accounts/:accountId

- **Propósito:** revelar los datos completos de una cuenta bancaria; la lectura queda auditada.
- **Permisos:** `suppliers.banking.view`.
- **Parámetros:** `id`, `accountId`. **Cuerpo:** ninguno.
- **Respuesta:** `{accountNumber: string, cci: string | null}`.
- **Errores:** E-PRV; 404 `NOT_FOUND`, «La cuenta bancaria no existe.».

##### POST /api/v1/suppliers/:id/services

- **Propósito:** agregar un servicio al proveedor.
- **Permisos:** `suppliers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `SupplierServiceDto`.
- **Respuesta:** Servicio de proveedor con `changes: []`.
- **Errores:** E-PRV; 400 `INVALID_SERVICE`, `INVALID_DATE`, `INVALID_AMOUNT`, `INVALID_CURRENCY`, `INVALID_NETWORK`.

##### PATCH /api/v1/supplier-services/:id

- **Propósito:** reemplazar un servicio de proveedor y registrar cambios de importe, estado y moneda.
- **Permisos:** `suppliers.manage` en la empresa del servicio.
- **Parámetros:** `id` del servicio de proveedor.
- **Cuerpo:** `SupplierServiceDto` completo.
- **Respuesta:** Servicio de proveedor; `changes` contiene solo los cambios de esta operación: `{field, previousValue, nextValue}`.
- **Errores:** 404 `NOT_FOUND`, «El servicio del proveedor no existe.»; mismos errores 400 que al agregar.

##### POST /api/v1/suppliers/:id/rentals

- **Propósito:** registrar el alquiler de un nodo al proveedor.
- **Permisos:** `suppliers.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `NodeRentalDto`. `nodeName` es texto libre; no se vincula a un nodo existente. No se valida el orden entre `startedOn` y `endedOn`.
- **Respuesta:** Alquiler de nodo.
- **Errores:** E-PRV; 400 `INVALID_AMOUNT`, `INVALID_CURRENCY`, `INVALID_DATE`.

#### Endpoints de registros de servicios de la empresa

##### GET /api/v1/company-service-records/summary

- **Propósito:** obtener indicadores de registros de servicios.
- **Permisos:** `company_service_records.view` o `services.view`.
- **Consulta:** `companyId`. **Cuerpo:** ninguno.
- **Respuesta:** `{historicalImported, pendingPayment, paidInPeriod, totalActive, periodLabel}`. `historicalImported` cuenta registros con `historicalId`; `paidInPeriod`, los pagados en el mes UTC actual; `totalActive`, todos los no eliminados; `periodLabel`, `MM/YYYY`.
- **Errores:** E-EMP.

##### GET /api/v1/company-service-records/suppliers

- **Propósito:** buscar proveedores activos para asociarlos a un registro.
- **Permisos:** cualquiera de `company_service_records.view`, `company_service_records.manage`, `services.view`, `services.manage`.
- **Consulta:** `companyId` **obligatorio**; `q`, si está vacío devuelve `[]`.
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 8 elementos `{id, legalName, tradeName, taxId, documentType, status}`. `documentType` es `DNI` si `taxId` tiene 8 caracteres, `RUC` si tiene otro valor, o `null`.
- **Errores:** 400 `INVALID_COMPANY`; E-EMP.

##### POST /api/v1/company-service-records/lookup

- **Propósito:** consultar un proveedor externo y detectar si ya está registrado en la empresa.
- **Permisos:** `company_service_records.manage` o `services.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:** `CompanyServiceRecordLookupDto`; RUC de 11 dígitos o DNI de 8.
- **Respuesta:** `{documentType, documentNumber, name, status, source, lookedUpAt, registeredMatch}`. `source` es `SUNAT` o `RENIEC`; `registeredMatch` es `{id, legalName, taxId, status}` o `null`.
- **Errores:** E-EMP; 400 `INVALID_DOCUMENT`; E-DOC.

##### POST /api/v1/company-service-records/export

- **Propósito:** exportar registros de servicios a XLSX, DOCX o PDF.
- **Permisos:** `company_service_records.view` o `services.view`.
- **Parámetros:** ninguno.
- **Cuerpo:** `CompanyServiceExportDto`. Columnas: `code`, `name`, `serviceType`, `technology`, `provider`, `providerType`, `providerDocument`, `capacity`, `plan`, `node`, `distributionBox`, `agreement`, `currency`, `installationPrice`, `rentalPrice`, `status`, `contractDocumentType`, `contractNumber`, `contractDate`, `validity`, `createdAt`.
- **Filtros:** `serviceType` clasifica por palabras de la descripción: `internet`; `telefon`; `iptv`/`televisi`; `enlace`/`dedicado`/`datos`; el resto es `other`. `status=active`: sin vencimiento o vencimiento desde hoy; `expired`: vencimiento anterior a hoy; `pending`: sin pago; `inactive`: proveedor registrado inactivo o con estado distinto de `ACTIVE`. Se combina con `listPaymentStatus` y `providerType`.
- **Respuesta:** binario con los mismos MIME y cabeceras que la exportación de clientes. Nombre `servicios[_filtros]_YYYY-MM-DD.<formato>`. Las columnas `capacity`, `plan`, `node`, `distributionBox`, `agreement`, `currency` e `installationPrice` se exportan vacías.
- **Errores:** 400 `INVALID_EXPORT`; 422 `EMPTY_EXPORT`; E-EMP.

##### GET /api/v1/company-service-records

- **Propósito:** listar registros no eliminados, del más reciente al más antiguo.
- **Permisos:** `company_service_records.view` o `services.view`.
- **Consulta:** `companyId`; `q` (descripción, comprobante, período, proveedor o documento); `paymentStatus` (`PAID`, `PENDING`; otros valores se ignoran); `page` (predeterminado 1); `pageSize` (predeterminado 20, máximo 100).
- **Cuerpo:** ninguno.
- **Respuesta:** `{items: [Registro de servicio de empresa], pagination: {page, pageSize, total, totalPages}}`.
- **Errores:** E-EMP.

##### POST /api/v1/company-service-records

- **Propósito:** registrar un servicio contratado por la empresa.
- **Permisos:** `company_service_records.manage` o `services.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:** `CompanyServiceRecordDto`. Con `providerType=REGISTERED`, `supplierId` debe ser un proveedor activo de la misma empresa. Con `EXTERNAL`, se requieren `externalDocumentType` y `externalDocumentNumber`; el servidor vuelve a consultar Factiliza y guarda el nombre obtenido. `externalConfirmed=false` rechaza la creación; si se omite, el servicio continúa, por lo que Flutter debe enviar `true` tras la confirmación del usuario.
- **Validaciones adicionales:** `documentNumber` debe comenzar con letra o número y solo admite letras, números, espacios, `-`, `/`, `_` y `.`; `dueDate` no puede ser anterior a `issueDate`; `serviceDescription` no puede quedar vacío.
- **Respuesta:** Registro de servicio de empresa.
- **Errores:** E-EMP; 400 `INVALID_SERVICE_RECORD`, `INVALID_PROVIDER`, `INVALID_AMOUNT`, `INVALID_DATE`, `INVALID_DOCUMENT`; E-DOC para proveedores externos.

##### GET /api/v1/company-service-records/:id

- **Propósito:** obtener un registro.
- **Permisos:** `company_service_records.view` o `services.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Registro de servicio de empresa.
- **Errores:** 404 `NOT_FOUND`, «El registro de servicio no existe.».

##### PATCH /api/v1/company-service-records/:id

- **Propósito:** actualizar parcialmente un registro, incluido el registro de su pago.
- **Permisos:** `company_service_records.manage` o `services.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `CompanyServiceRecordUpdateDto`; todos los campos son opcionales y los omitidos se conservan. Enviar `paymentDate` marca el registro como pagado; enviarlo vacío o `null` lo devuelve a pendiente. No permite cambiar empresa ni proveedor. Evitar `null` en `amount`, porque produce 400 `INVALID_AMOUNT`.
- **Respuesta:** Registro de servicio de empresa.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_SERVICE_RECORD`, `INVALID_AMOUNT`, `INVALID_DATE`.

##### DELETE /api/v1/company-service-records/:id

- **Propósito:** eliminar lógicamente el registro.
- **Permisos:** `company_service_records.manage` o `services.manage`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** `{status: "deleted"}`.
- **Errores:** 404 `NOT_FOUND`.


### Módulo contractual

#### DTO contractuales

##### CommercialContractDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `contractNumber` | `string` | Obligatorio | texto longitud 1–80 |
| `registrationDate` | `string` | Obligatorio | texto longitud 1–10 |
| `documentType` | `string` | Obligatorio | valores (['CONTRACT', 'ADDENDUM', 'SERVICE_ORDER']) |
| `serviceOrderNumber` | `string \| null` | Opcional | texto ≤ 80 caracteres |
| `status` | `string` | Obligatorio | valores (['ACTIVE', 'DEACTIVATED', 'TERMINATED']) |
| `counterpartyName` | `string \| null` | Opcional | texto ≤ 200 caracteres |
| `objectDescription` | `string \| null` | Opcional | texto ≤ 4000 caracteres |
| `amount` | `string \| null` | Opcional | texto ≤ 20 caracteres |
| `currency` | `string \| null` | Opcional | valores (['PEN', 'USD', '']) |
| `internalOwnerLabel` | `string \| null` | Opcional | texto ≤ 150 caracteres |
| `effectiveStartDate` | `string \| null` | Opcional | texto ≤ 10 caracteres |
| `expirationDate` | `string \| null` | Opcional | texto ≤ 10 caracteres |
| `documentReferences` | `string \| null` | Opcional | texto ≤ 4000 caracteres |
| `internalNotes` | `string \| null` | Opcional | texto ≤ 4000 caracteres |
| `flowTemplateId` | `string \| null` | Opcional | UUID |
| `flowTemplateVersionId` | `string \| null` | Opcional | UUID |

##### ContractualProcessDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `counterpartyType` | `string` | Obligatorio | valores (['COMPANY', 'PERSON', 'PUBLIC_ENTITY']) |
| `counterpartyName` | `string` | Obligatorio | texto longitud 1–200 |
| `documentNumber` | `string` | Obligatorio | texto longitud 8–20 |
| `contactName` | `string \| null` | Opcional | texto ≤ 150 caracteres |
| `contactEmail` | `string \| null` | Opcional | texto ≤ 254 caracteres |
| `contactPhone` | `string \| null` | Opcional | texto ≤ 40 caracteres |
| `objectDescription` | `string` | Obligatorio | texto longitud 1–400 |
| `initialNotes` | `string \| null` | Opcional | texto ≤ 4000 caracteres |
| `priority` | `string` | Obligatorio | valores (['LOW', 'NORMAL', 'HIGH', 'URGENT']) |
| `startDate` | `string` | Obligatorio | texto longitud 1–10 |
| `flowTemplateId` | `string` | Obligatorio | UUID |
| `flowTemplateVersionId` | `string \| null` | Opcional | UUID |
| `initialOwnerIds` | `string[]` | Opcional | arreglo cada elemento UUID v4 |
| `asDraft` | `boolean` | Opcional | booleano |
| `confirmedPrecontract` | `boolean` | Opcional | booleano |

##### ContractualProcessLookupDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `kind` | `'dni' \| 'ruc'` | Obligatorio | valores (['dni', 'ruc']) |
| `number` | `string` | Obligatorio | texto longitud 8–11 |

##### CommercialContractUpdateDto

Hereda todos los campos de `CommercialContractDto`.

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `flowType` | `string` | Obligatorio | } export class FlowTemplateDto { valores (['DIRECT_PURCHASE', 'CONTRACTING', 'TENDER']) |
| `name` | `string` | Obligatorio | texto longitud 1–160 |
| `description` | `string \| null` | Opcional | texto ≤ 2000 caracteres |

##### FlowTemplateUpdateDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `flowType` | `string` | Opcional | valores (['DIRECT_PURCHASE', 'CONTRACTING', 'TENDER']) |
| `name` | `string` | Opcional | texto longitud 1–160 |
| `description` | `string \| null` | Opcional | texto ≤ 2000 caracteres |

##### FlowStageBlockDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `id` | `string` | Opcional | UUID |
| `blockType` | `string` | Obligatorio | valores ([ 'INSTRUCTIONS', 'DESCRIPTION', 'PERSONNEL', 'DEADLINE', 'CHECKLIST', 'FORM', 'APPROVAL', 'NOTIFICATION', 'OBSERVATIONS', 'FILE_UPLOAD', ]) |
| `title` | `string \| null` | Opcional | texto ≤ 160 caracteres |
| `position` | `number` | Obligatorio | entero ≥ 0 ≤ 500 |
| `configuration` | `Record<string, unknown>` | Obligatorio | objeto |

##### FlowStageDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `id` | `string` | Opcional | UUID |
| `name` | `string` | Obligatorio | texto longitud 1–160 |
| `description` | `string \| null` | Opcional | texto ≤ 2000 caracteres |
| `defaultResponsibleRole` | `string \| null` | Opcional | texto ≤ 80 caracteres |
| `position` | `number` | Obligatorio | entero ≥ 0 ≤ 500 |
| `advanceRule` | `string` | Obligatorio | valores (['ALL_REQUIREMENTS', 'APPROVAL', 'OPTIONAL']) |
| `approvalMode` | `string \| null` | Opcional | valores (['MANUAL', 'EMAIL', '']) |
| `publishedStatus` | `'DRAFT' \| 'PUBLISHED'` | Opcional | valores (['DRAFT', 'PUBLISHED']) |
| `blocks` | `FlowStageBlockDto[]` | Obligatorio | arreglo valida cada elemento elementos FlowStageBlockDto |

##### FlowBuilderSaveDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `stages` | `FlowStageDto[]` | Obligatorio | arreglo valida cada elemento elementos FlowStageDto |

##### StageExecutionDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `answers` | `Record<string, string \| boolean \| string[] \| null>` | Opcional | objeto |
| `checklist` | `Record<string, boolean>` | Opcional | objeto |

##### StagePeopleDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `people` | `Array<{ id: string; name: string; area?: string \| null; role?: string \| null }>` | Obligatorio | arreglo |

##### StageObservationDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `text` | `string` | Obligatorio | texto longitud 1–4000 |

##### ApprovalDecisionDto

| Campo | Tipo | Presencia | Validación DTO |
|---|---|---|---|
| `decision` | `'APPROVED' \| 'REJECTED'` | Obligatorio | valores (['APPROVED', 'REJECTED']) |
| `comment` | `string` | Opcional | texto ≤ 2000 caracteres |

#### Estructuras de respuesta contractuales

**Contrato.** `id`, `companyId`, `contractNumber`, `registrationDate`, `documentType`, `documentTypeLabel`, `serviceOrderNumber`, `status`, `statusLabel`, `counterpartyName`, `objectDescription`, `amount` (cadena con dos decimales o `null`), `currency`, `internalOwnerLabel`, `effectiveStartDate`, `expirationDate`, `documentReferences`, `internalNotes`, `flowTemplateId`, `flowTemplateVersionId`, `flowLinkedAt`, `createdAt`, `updatedAt`, `company` (`{id, name, code}` o `null`), `flowTemplate` (`{id, name, flowType, flowTypeLabel, status, currentVersion, versionId, versionNumber}` o `null`), `createdBy` (`{id, name}` o `null`), `files` y `maturity`. Cada archivo: `{id, originalName, mimeType, sizeBytes, createdAt}`. `maturity`: `{state, daysRemaining, label}`, con `state` igual a `INACTIVE`, `UNKNOWN`, `OVERDUE`, `EXPIRING` (0–45 días) u `OK`.

**Detalle de plantilla.** `id`, `name`, `description`, `flowType`, `flowTypeLabel`, `status`, `currentVersion`, `updatedAt`, `editableVersion: {id, versionNumber, status, stages}`. Cada etapa: `id`, `name`, `description`, `defaultResponsibleRole`, `position`, `advanceRule`, `approvalMode`, `publishedStatus`, `blocks: [{id, blockType, title, position, configuration}]`.

**Proceso en listado.** `id`, `code`, `recordStatus`, `visualStatus`, `visualStatusLabel`, `counterpartyName`, `counterpartyType`, `counterpartyTypeLabel`, `documentNumber`, `flow: {id, name, stagesCount}`, `currentStageName`, `currentStageNumber`, `stagesTotal`, `progressPercent`, `currentOwner`, `nextDueAt`, `startDate`, `nextAction`.

**Evento.** `{id, eventType, description, createdAt, actor: {id, name, initials}}`.

**Plazo.** `null` o `{startDate, endDate, duration, unit, unitLabel, remainingLabel, statusLabel}`. Unidades reconocidas: `HOURS`, `BUSINESS_DAYS`, `CALENDAR_DAYS`, `WEEKS`.

**Resumen de requisitos.** `{checklist, form, documents, approvals}`, cada uno `{done, total}`.

**Detalle de etapa.** `id`, `sequence` (base 0), `name`, `description`, `defaultResponsibleRole`, `owner`, `advanceRule`, `advanceRuleLabel`, `approvalMode`, `status`, `statusLabel`, `startedAt`, `dueAt`, `completedAt`, `blocks` (copia de los bloques de la plantilla), `execution`, `requirementsSummary`, `deadline`.

`execution` contiene:

- `answers`: objeto con claves `"<blockId>:<questionId>"` y valores `string`, `boolean`, `string[]` o `null`.
- `checklist`: objeto con claves `"<blockId>:<itemId>"` y valores booleanos.
- `people`: `[{id, name, area?, role?}]`.
- `approvals`: `[{id, personId, personName, status, mode, decidedAt?, decidedByName?, comment?}]`.
- `observations`: `[{id, text, createdAt, createdBy, createdByName}]`.
- `files`: objeto cuyas claves son `"<blockId>:<requirementId>"` y cuyos valores son arreglos de `{id, requirementId, blockId, originalName, mimeType, sizeBytes, storagePath, uploadedAt, uploadedBy, uploadedByName, replacedAt?, deletedAt?, deletedBy?}`. Se ocultan los eliminados; `storagePath` siempre se devuelve como cadena vacía. Los archivos reemplazados siguen apareciendo con `replacedAt`; Flutter debe considerar vigentes solo los que no tienen `replacedAt`.

**Seguimiento de contrato.** `{contract, instance}`. `contract`: `id`, `contractNumber`, `documentType`, `documentTypeLabel`, `objectDescription`, `status`, `statusLabel`, `company` (`{id, name}` o `null`), `counterpartyName`, `serviceOrderNumber`, `effectiveStartDate`, `expirationDate`, `amount`, `currency`, `internalOwnerLabel`. `instance`: `null` o `{id, status, statusLabel, startedAt, completedAt, flowTemplate: {id, name, flowType, flowTypeLabel}, version: {id, versionNumber}, progress: {completed, total, percent}, stages}`. Cada etapa resumida: `{id, sequence, name, description, owner, status, statusLabel, startedAt, dueAt, completedAt}`, con `sequence` en base 0.

**Expediente.**

- `process`: `id`, `code`, `recordStatus`, `visualStatus`, `visualStatusLabel`, `counterpartyName`, `documentNumber`, `documentKind`, `priority`, `priorityLabel`, `startDate`, `createdAt`, `company: {id, name}`.
- `flow`: `{id, name, versionNumber, versionLabel}`.
- `summary`: `companyName`, `currentOwner`, `currentOwnerHint`, `startedAt`, `startedHint`, `dueAt`, `remainingLabel`, `completed`, `total`, `percent`, `progressLabel`.
- `instance`: `null` o `{id, status, statusLabel, currentStageId, stages}`. Cada etapa: `id`, `sequence` (base 1), `total`, `name`, `description`, `owner`, `status` (puede ser `OVERDUE`), `rawStatus` (estado almacenado), `statusLabel`, `startedAt`, `dueAt`, `completedAt`, `lockReason`, `deadline`.
- `draft`, `canManage` (permiso `contracts.manage` en la empresa), `canFormalize` (todas las etapas completadas), `events` (últimos 12 Eventos), `eventsTotal`, `milestones: [{label, value}]`.

#### Reglas y transiciones contractuales

- **Contratos.** Estados: `ACTIVE`, `DEACTIVATED`, `TERMINATED`. El cliente puede cambiar entre cualquiera de ellos mediante la actualización; no hay una matriz de transiciones. El vencimiento no cambia automáticamente el estado almacenado: solo modifica `maturity`.
- **Plantillas.** Se crean en `DRAFT` con versión 1. Al publicar pasan a `PUBLISHED`. Si la última versión está publicada, la siguiente consulta de detalle crea una nueva versión borrador copiando la anterior. Eliminar una plantilla sin uso la marca como `ARCHIVED` y establece `deletedAt`.
- **Instancias.** Al crear un contrato con plantilla, o un proceso que no sea borrador, se copia la definición de la versión publicada. La instancia queda `IN_PROGRESS` (`NOT_STARTED` si no tiene etapas); la primera etapa queda `IN_PROGRESS` y las demás `PENDING`. Las fechas límite de todas las etapas se calculan al crear la instancia, a partir del primer bloque `DEADLINE` con `endDate`, a las 23:59:59 UTC.
- **Etapas.** Estados reconocidos: `PENDING`, `IN_PROGRESS`, `UNDER_REVIEW`, `OBSERVED`, `COMPLETED`, `BLOCKED`, `CANCELLED`. Son editables `IN_PROGRESS`, `OBSERVED` y `UNDER_REVIEW`.
- **Aprobaciones.** Solicitar aprobación cambia la etapa a `UNDER_REVIEW`. Las aprobaciones individuales pasan por `PENDING`, `REQUESTED`, `BLOCKED`, `APPROVED` y `REJECTED`. Por defecto son secuenciales; `configuration.sequence` (o `mode`) igual a `PARALLEL` en el primer bloque `APPROVAL` habilita todas a la vez. Un rechazo deja la etapa `OBSERVED`; si todas aprueban, vuelve a `IN_PROGRESS`; si faltan aprobaciones, queda `UNDER_REVIEW`.
- **Finalización.** Completar una etapa la marca `COMPLETED` y activa la siguiente si está `PENDING`. Al completar la última, la instancia pasa a `COMPLETED`.
- **Procesos.** `recordStatus` almacenado: `DRAFT` u `OPEN`. Estado visual: `DRAFT`; `READY_TO_FORMALIZE` si todas las etapas terminaron; `DELAYED` si la etapa actual venció; `PENDING_ACTION` si no hay etapa actual, falta responsable o la etapa está en revisión u observada; en otro caso `IN_PROGRESS`. El expediente usa una regla ligeramente distinta para `PENDING_ACTION`: solo considera `UNDER_REVIEW` u `OBSERVED`.
- **Autorización de etapas.** Cualquier usuario con `contracts.manage` en la empresa puede editar, completar y decidir aprobaciones. El servicio no comprueba que el usuario sea la persona asignada a la etapa o a la aprobación.
- **Requisitos para avanzar.**
  - `ALL_REQUIREMENTS`: todo el checklist, todas las preguntas, todos los documentos y todas las aprobaciones.
  - `APPROVAL`: todo el checklist, preguntas y documentos marcados `required`, y todas las aprobaciones.
  - `OPTIONAL`: preguntas y documentos marcados `required`; si existen aprobaciones, también deben estar aprobadas para completar.
  - En cualquier regla, un bloque `OBSERVATIONS` con `requireObservation=true` exige al menos una observación.
- **Configuración de bloques.** `configuration` es un objeto JSON libre en el DTO. El backend interpreta:
  - `FORM`: `questions: [{id, label, responseType, options, required, minLength, maxLength}]`. Tipos con validación: `YES_NO`, `OPTIONS`, `EMAIL`, `URL`, `NUMBER`, `CURRENCY`, `DATE`; el tipo predeterminado es `TEXT`.
  - `CHECKLIST`: `items: [{id, label}]`.
  - `FILE_UPLOAD`: `documents: [{id, title, allowedExtensions, maxFiles, required}]`.
  - `PERSONNEL`: `people: [{id, name, area}]`.
  - `APPROVAL`: `people: [{id, name}]`, `sequence` o `mode`.
  - `DEADLINE`: `startDate`, `endDate`, `unit`.
  - `OBSERVATIONS`: `requireObservation`.
  - `INSTRUCTIONS`, `DESCRIPTION` y `NOTIFICATION`: tipos admitidos; estos servicios no ejecutan lógica específica para ellos.

#### Endpoints de contratos

##### GET /api/v1/commercial-contracts/summary

- **Propósito:** indicadores de contratos y vencimientos.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId`. **Cuerpo:** ninguno.
- **Respuesta:** `{expiringThresholdDays: 45, kpis: {total, active, expiring, inactive}, maturity: {activeTotal, overdue, expiring, between46And90, over90, withoutExpiration, attentionRequired}, byCompany: [{companyId, name, code, count}]}`. `inactive` suma desactivados y terminados.
- **Errores:** E-EMP.

##### GET /api/v1/commercial-contracts/export

- **Propósito:** exportar contratos a CSV.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId`, `q`, `status`, `documentType`, con los mismos filtros que el listado.
- **Cuerpo:** ninguno.
- **Respuesta:** `text/csv; charset=utf-8`, con BOM UTF-8, como adjunto `contratos_YYYY-MM-DD.csv`. Máximo 5000 filas. Columnas: Número, Fecha de registro, Empresa prestadora, Tipo documental, Cliente / contraparte, Objeto / servicio, Orden de servicio, Inicio de vigencia, Vencimiento, Responsable interno, Importe referencial, Moneda, Situación, Documentos asociados, Observaciones, Plantilla de flujo, Tipo de flujo. Si no hay resultados devuelve solo la cabecera.
- **Errores:** E-EMP.

##### GET /api/v1/commercial-contracts

- **Propósito:** listar contratos no eliminados, del más reciente al más antiguo.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId`; `q` (número, orden de servicio, contraparte, objeto, tipo documental, empresa o plantilla); `status` (`ACTIVE`, `DEACTIVATED`, `TERMINATED`); `documentType` (`CONTRACT`, `ADDENDUM`, `SERVICE_ORDER`); `page`; `pageSize` (predeterminado 20, máximo 100).
- **Cuerpo:** ninguno.
- **Respuesta:** `{items: [Contrato], pagination: {page, pageSize, total, totalPages}, expiringThresholdDays}`.
- **Errores:** E-EMP.

##### POST /api/v1/commercial-contracts

- **Propósito:** crear un contrato, adenda u orden de servicio y, opcionalmente, iniciar su flujo.
- **Permisos:** `contracts.manage` en `companyId`. Si se vincula una plantilla, también se aplica la comprobación de lectura de plantillas.
- **Parámetros:** ninguno.
- **Cuerpo:** `CommercialContractDto`. `contractNumber` es único por empresa. `expirationDate` no puede preceder a `effectiveStartDate`. `amount`, si se envía, debe ser numérico y no negativo. La plantilla debe estar publicada; sin `flowTemplateVersionId` se usa la última versión publicada. Una versión indicada debe pertenecer a la plantilla y estar publicada. Si se envía solo `flowTemplateVersionId`, se ignora.
- **Respuesta:** Contrato.
- **Errores:** E-EMP; 400 `INVALID_CONTRACT`, `INVALID_DATE`, `INVALID_FLOW`; 409 `DUPLICATE_CONTRACT`.

##### GET /api/v1/commercial-contracts/:id

- **Propósito:** obtener un contrato y los metadatos de sus archivos.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Contrato.
- **Errores:** E-CTR.

##### PATCH /api/v1/commercial-contracts/:id

- **Propósito:** reemplazar los datos del contrato, incluido su estado.
- **Permisos:** `contracts.manage` en la empresa actual del contrato.
- **Parámetros:** `id`.
- **Cuerpo:** `CommercialContractUpdateDto`, idéntico a `CommercialContractDto`; todos los campos obligatorios deben reenviarse. `companyId` es obligatorio en el DTO, pero el servicio conserva la empresa original.
- **Comportamiento del flujo:** omitir la plantilla o enviarla como `null` conserva la existente; no se puede desvincular. Cambiar la plantilla o versión solo actualiza la referencia del contrato: **no recrea ni modifica** la instancia de flujo existente. Si el contrato no tenía instancia, el siguiente `GET .../follow-up` la crea.
- **Respuesta:** Contrato.
- **Errores:** E-CTR; E-EMP; 400 `INVALID_CONTRACT`, `INVALID_DATE`, `INVALID_FLOW`; 409 `DUPLICATE_CONTRACT`.

##### POST /api/v1/commercial-contracts/:id/files

- **Propósito:** adjuntar un documento al contrato.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `id`.
- **Cuerpo:** `multipart/form-data`, un archivo por solicitud; el frontend usa `file`. Máximo 3 archivos vigentes por contrato y 10 MB por archivo. Formatos: `.pdf`, `.docx`, `.xlsx`, `.doc`, `.xls`, con firma binaria correspondiente. No admite archivos vacíos ni imágenes.
- **Respuesta:** `{id, originalName, mimeType, sizeBytes, createdAt}`.
- **Errores:** 400 `INVALID_FILE`; E-CTR; errores generales de multipart.

##### GET /api/v1/commercial-contracts/:id/files/:fileId

- **Propósito:** descargar un archivo del contrato.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`, `fileId`. **Cuerpo:** ninguno.
- **Respuesta:** binario con el `Content-Type` almacenado y `Content-Disposition: attachment; filename="..."`.
- **Errores:** E-CTR; 404 `NOT_FOUND`, «El archivo no existe.».

##### DELETE /api/v1/commercial-contracts/:id/files/:fileId

- **Propósito:** eliminar lógicamente el registro del archivo y borrarlo del disco.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `id`, `fileId`. **Cuerpo:** ninguno.
- **Respuesta:** `{removed: true}`.
- **Errores:** E-CTR; 404 `NOT_FOUND`, «El archivo no existe.».

#### Endpoints de procesos contractuales

##### GET /api/v1/contractual-processes/summary

- **Propósito:** indicadores de procesos.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId`. **Cuerpo:** ninguno.
- **Respuesta:** `{kpis: {active, waitingAction, delayed, readyToFormalize}, flows: [{id, name}]}`. `active` cuenta procesos que no son borrador ni están listos para formalizar.
- **Errores:** E-EMP.

##### GET /api/v1/contractual-processes/counterparties

- **Propósito:** buscar clientes y proveedores como posibles contrapartes.
- **Permisos:** `contracts.view`; no exige permisos adicionales de clientes o proveedores.
- **Consulta:** `companyId` **obligatorio**; `q`, si está vacío devuelve `[]`.
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 8 clientes y 8 proveedores: `{id, source, name, documentNumber, documentType, contactName, email, phone, counterpartyType}`. `source`: `CUSTOMER` o `SUPPLIER`.
- **Errores:** 400 `INVALID_PROCESS`; E-EMP.

##### GET /api/v1/contractual-processes/staff

- **Propósito:** buscar empleados activos para asignarlos como responsables.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId` **obligatorio**; `q` (nombre, apellido o cargo).
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 12 elementos `{id, name, jobTitle, area}`.
- **Errores:** 400 `INVALID_PROCESS`; E-EMP.

##### POST /api/v1/contractual-processes/lookup

- **Propósito:** consultar DNI o RUC de una contraparte.
- **Permisos:** el controlador exige `contracts.manage`; el servicio acepta `contracts.manage` o `contracts.view` en cualquier empresa.
- **Parámetros:** ninguno.
- **Cuerpo:** `ContractualProcessLookupDto`: `kind` (`dni`, `ruc`) y `number` (8 u 11 dígitos respectivamente).
- **Respuesta:** Consulta documental normalizada.
- **Errores:** 403 `FORBIDDEN`; 400 `INVALID_DOCUMENT`; E-DOC.

##### GET /api/v1/contractual-processes/flows

- **Propósito:** listar flujos publicados disponibles para iniciar un proceso.
- **Permisos:** `contracts.manage`.
- **Consulta:** `companyId` **obligatorio**, 36 caracteres hexadecimales o guiones; la empresa debe estar activa. `q` busca sin distinguir acentos en nombre, código y tipo.
- **Cuerpo:** ninguno.
- **Respuesta:** `{items: [{id, code, name, flowTypeLabel, status, statusLabel, versionId, versionNumber}], draftCount}`, máximo 50 elementos. `draftCount` es el número de plantillas en borrador que coinciden.
- **Errores:** 400 `INVALID_PROCESS`; E-EMP.

##### GET /api/v1/contractual-processes

- **Propósito:** listar procesos contractuales.
- **Permisos:** `contracts.view`.
- **Consulta:** `companyId`; `q` (código, contraparte o documento); `status` (estado visual: `DRAFT`, `IN_PROGRESS`, `PENDING_ACTION`, `DELAYED`, `READY_TO_FORMALIZE`); `flowTemplateId`; `page`; `pageSize` (predeterminado 12, máximo 50).
- **Cuerpo:** ninguno.
- **Respuesta:** `{items: [Proceso en listado], pagination: {page, pageSize, total, totalPages}}`.
- **Errores:** E-EMP.

##### POST /api/v1/contractual-processes

- **Propósito:** crear un proceso precontractual, abierto o como borrador.
- **Permisos:** `contracts.manage` en `companyId`.
- **Parámetros:** ninguno.
- **Cuerpo:** `ContractualProcessDto`. `PERSON` requiere DNI de 8 dígitos; `COMPANY` y `PUBLIC_ENTITY`, RUC de 11. La empresa debe estar activa y el flujo publicado. `initialOwnerIds` son empleados no eliminados de la empresa, sin duplicados; el DTO no fija un máximo. Si `asDraft` no es verdadero, `confirmedPrecontract` debe ser `true`. `contactEmail` solo valida longitud.
- **Respuesta:** detalle igual a `GET /contractual-processes/:id`. El código generado es `PC-YYYY-0001`, secuencial por año. Los responsables iniciales se asignan a la primera etapa. Un borrador no crea instancia de flujo.
- **Errores:** E-EMP; 400 `INVALID_PROCESS`, `INVALID_FLOW`, `INVALID_DATE`; 409 `CONFLICT` por colisión de código; E-PRO si el creador no tiene `contracts.view`, en cuyo caso el proceso ya quedó creado.

##### GET /api/v1/contractual-processes/:id/expediente

- **Propósito:** obtener el expediente, el progreso y la actividad reciente.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Expediente.
- **Errores:** E-PRO.

##### GET /api/v1/contractual-processes/:id/expediente/historial

- **Propósito:** obtener todo el historial del proceso, sin paginación.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** `{items: [Evento]}`, del más reciente al más antiguo; `{items: []}` si no hay instancia.
- **Errores:** E-PRO.

##### GET /api/v1/contractual-processes/:id

- **Propósito:** obtener el detalle del proceso.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Proceso en listado, con estos datos adicionales:
  - `general`: `code`, `visualStatusLabel`, `companyName`, `counterpartyName`, `counterpartyTypeLabel`, `documentNumber`, `contactName`, `contactEmail`, `contactPhone`, `objectDescription`, `initialNotes`, `priorityLabel`, `createdByName`, `createdAt`.
  - `flow`: `id`, `name`, `stagesCount`, `code`, `versionNumber`, `statusAtLink`, `linkedAt`, `stagesTotal`, `blocksCount`, `completed`, `pending`, `inProgress`.
  - `progress`: `currentStageName`, `currentStageNumber`, `stagesTotal`, `percent`, `startDate`, `currentDueAt`, `remainingLabel`, `currentOwner`, `nextAction`.
  - `stages`: `[{id, sequence, name, status, statusLabel, owners, startedAt, dueAt, completedAt, current}]`; `sequence` en base 1, `owners` es texto y `status` puede ser `OVERDUE`.
  - `owners`: `{initial, current, participants}`, con personas `{id, name, jobTitle, area}`. `current` puede contener un elemento sintético con `id: "current"`.
  - `dates`: `createdAt`, `startDate`, `currentStageStartedAt`, `nextDueAt`, `updatedAt`, `completedAt`.
  - `activity`: hasta 20 elementos `{id, action, userName, createdAt}`.
- **Errores:** E-PRO.

#### Endpoints de plantillas de flujo

Permisos comunes de plantillas: **lectura**, controlador `contracts.view` o `flow_templates.view`; el servicio acepta cualquiera de `flow_templates.view`, `flow_templates.manage`, `contracts.view`, `contracts.manage` en alguna empresa. **Escritura**, controlador y servicio `contracts.manage` o `flow_templates.manage`. Las plantillas son globales. Errores comunes: 403 `FORBIDDEN`; 404 `NOT_FOUND`, «La plantilla de flujo no existe.».

##### GET /api/v1/flow-templates/search

- **Propósito:** buscar plantillas para seleccionarlas.
- **Permisos:** lectura de plantillas.
- **Consulta:** `q` (nombre o tipo); `publishedOnly`: solo el valor `false` incluye plantillas no publicadas; cualquier otro valor, o su ausencia, devuelve únicamente publicadas.
- **Cuerpo:** ninguno.
- **Respuesta:** hasta 30 elementos `{id, name, flowType, flowTypeLabel, status, currentVersion, versionId, versionNumber}`, ordenados por nombre.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/flow-templates

- **Propósito:** listar todas las plantillas no eliminadas, por actualización descendente.
- **Permisos:** lectura de plantillas.
- **Consulta:** `q` (nombre, descripción, tipo o estado); `status` (igualdad exacta, por ejemplo `DRAFT` o `PUBLISHED`).
- **Cuerpo:** ninguno.
- **Respuesta:** arreglo `{id, name, description, flowType, flowTypeLabel, status, currentVersion, stagesCount, updatedAt}`, sin paginación.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/flow-templates

- **Propósito:** crear una plantilla en borrador con la versión 1.
- **Permisos:** escritura de plantillas.
- **Parámetros:** ninguno.
- **Cuerpo:** `FlowTemplateDto`; `name` no puede quedar vacío tras recortarlo.
- **Respuesta:** Detalle de plantilla.
- **Errores:** 400 `INVALID_FLOW`; 403 `FORBIDDEN`.

##### GET /api/v1/flow-templates/:id

- **Propósito:** obtener la versión editable de una plantilla.
- **Permisos:** lectura de plantillas.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de plantilla.
- **Efecto secundario:** si la última versión no es borrador, esta lectura crea una nueva versión `DRAFT` copiando etapas y bloques, incluso para usuarios de solo lectura. Para seleccionar una versión publicada, usar `/flow-templates/search` o `/contractual-processes/flows`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### PATCH /api/v1/flow-templates/:id

- **Propósito:** actualizar parcialmente nombre, descripción o tipo.
- **Permisos:** escritura de plantillas.
- **Parámetros:** `id`.
- **Cuerpo:** `FlowTemplateUpdateDto`. `description: null` borra la descripción. No enviar `null` en `name`.
- **Respuesta:** Detalle de plantilla.
- **Errores:** 400 `INVALID_FLOW`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/flow-templates/:id/duplicate

- **Propósito:** duplicar la última versión en una plantilla nueva en borrador, con el sufijo ` (copia)`.
- **Permisos:** escritura de plantillas.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de plantilla de la copia.
- **Errores:** 400 `INVALID_FLOW`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### DELETE /api/v1/flow-templates/:id

- **Propósito:** archivar y eliminar lógicamente una plantilla que no esté vinculada a contratos o procesos no eliminados.
- **Permisos:** escritura de plantillas.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** `{ok: true}`.
- **Errores:** 409 `FLOW_IN_USE`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/flow-templates/:id/draft

- **Propósito:** reemplazar todas las etapas y bloques del borrador.
- **Permisos:** escritura de plantillas.
- **Parámetros:** `id`.
- **Cuerpo:** `FlowBuilderSaveDto`. `stages` es obligatorio y puede ser un arreglo vacío; no tiene máximo en el DTO. Los `id` enviados se validan como UUID, pero se ignoran: el servidor elimina y recrea etapas y bloques con identificadores nuevos. Los bloques se reordenan por `position` y se renumeran desde 0. Una etapa con `advanceRule=APPROVAL` necesita un bloque `APPROVAL` con al menos una persona.
- **Respuesta:** Detalle de plantilla.
- **Errores:** 400 `INVALID_FLOW`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/flow-templates/:id/publish

- **Propósito:** publicar la versión editable.
- **Permisos:** escritura de plantillas.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Validaciones:** al menos una etapa; nombres de etapas; aprobadores cuando corresponda; texto de preguntas y opciones; elementos de checklist no vacíos; documentos con título y extensiones; coherencia de fechas de los plazos.
- **Respuesta:** Detalle de plantilla. La respuesta ya contiene el **nuevo borrador** creado por la lectura posterior; la versión recién publicada es la anterior a ese borrador.
- **Errores:** 400 `FLOW_VALIDATION`, `INVALID_FLOW`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

#### Endpoints de seguimiento y etapas

##### GET /api/v1/commercial-contracts/:id/follow-up

- **Propósito:** obtener el seguimiento del flujo de un contrato.
- **Permisos:** `contracts.view`.
- **Parámetros:** `id`. **Cuerpo:** ninguno.
- **Respuesta:** Seguimiento de contrato; `instance` es `null` si no hay flujo.
- **Efecto secundario:** si el contrato tiene plantilla y versión vinculadas pero no tiene instancia, esta lectura crea la instancia.
- **Errores:** E-CTR; 400 `INVALID_FLOW` al crear la instancia.

##### GET /api/v1/contract-flow-stages/:stageId

- **Propósito:** obtener una etapa para renderizar su formulario dinámico.
- **Permisos:** `contracts.view` en la empresa del contrato o proceso.
- **Parámetros:** `stageId`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de etapa + `events` (últimos 30 Eventos), `canEdit`, `canComplete`, `pendingRequirements: {blocking: string[], summary}`, `deadline`, `submitAction` (`REVIEW` o `COMPLETE`) y `lockReason`. `canEdit` y `canComplete` dependen solo del estado de la etapa, no de los permisos del usuario ni de los requisitos pendientes.
- **Errores:** E-ETA.

##### PATCH /api/v1/contract-flow-stages/:stageId/execution

- **Propósito:** guardar respuestas y checklist.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`.
- **Cuerpo:** `StageExecutionDto`, con `answers` y/o `checklist`. Las claves enviadas se fusionan con las existentes. El DTO solo valida que sean objetos. Las respuestas nulas o vacías omiten la validación; las claves desconocidas de `answers` y todas las de `checklist` se almacenan sin rechazarse. La validación por tipo de pregunta se aplica principalmente a valores de texto.
- **Respuesta:** Detalle de etapa.
- **Errores:** E-ETA; E-LCK; 400 `INVALID_FORM`.

##### POST /api/v1/contract-flow-stages/:stageId/observations

- **Propósito:** agregar una observación de texto.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`.
- **Cuerpo:** `StageObservationDto`: `text`, 1–4000 caracteres, no vacío tras recortarlo.
- **Respuesta:** Detalle de etapa. El servicio no comprueba el estado de la etapa, por lo que también admite observaciones en etapas completadas.
- **Errores:** E-ETA; 400 `INVALID_OBSERVATION`.

##### POST /api/v1/contract-flow-stages/:stageId/approvals/request

- **Propósito:** enviar la etapa a revisión.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de etapa en `UNDER_REVIEW`. Conserva las aprobaciones ya concedidas. En modo `EMAIL` solo registra un evento; el correo no se envía.
- **Errores:** E-ETA; E-LCK; 400 `INVALID_APPROVAL` (sin aprobadores); 400 `ADVANCE_BLOCKED`.

##### POST /api/v1/contract-flow-stages/:stageId/approvals/:approvalId/decision

- **Propósito:** aprobar o rechazar una aprobación.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`, `approvalId`.
- **Cuerpo:** `ApprovalDecisionDto`: `decision` (`APPROVED`, `REJECTED`) obligatorio; `comment` opcional, máximo 2000, también opcional al rechazar.
- **Respuesta:** Detalle de etapa. Se puede decidir sobre aprobaciones `PENDING`, `REQUESTED` o `REJECTED`. El servicio no comprueba el estado general de la etapa antes de registrar la decisión.
- **Errores:** E-ETA; 404 `NOT_FOUND`, «La solicitud de aprobación no existe.»; 400 `APPROVAL_BLOCKED`; 400 `APPROVAL_LOCKED` (ya aprobada).

##### POST /api/v1/contract-flow-stages/:stageId/complete

- **Propósito:** completar la etapa y avanzar a la siguiente.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`. **Cuerpo:** ninguno.
- **Respuesta:** `{stage: Detalle de etapa, nextStageId: string | null, followUp: Seguimiento de contrato | null, expediente: Expediente | null}`.
- **Errores:** E-ETA; E-LCK; 400 `ADVANCE_BLOCKED`.

##### POST /api/v1/contract-flow-stages/:stageId/submit

- **Propósito:** acción unificada: solicitar revisión si quedan aprobaciones pendientes, o completar la etapa.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`. **Cuerpo:** ninguno.
- **Respuesta:** si `action="REVIEW"`: `{action, stage, nextStageId: null, expediente}`; si `action="COMPLETE"`: `{action, stage, nextStageId, followUp, expediente}`.
- **Errores:** los mismos que solicitar aprobación y completar etapa.

##### PATCH /api/v1/contract-flow-stages/:stageId/people

- **Propósito:** reemplazar las personas asignadas a la etapa.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`.
- **Cuerpo:** `StagePeopleDto`: `people`, arreglo obligatorio de `{id, name, area?, role?}`. Se descartan elementos sin `id` o sin `name`; `role` predeterminado `PARTICIPANT`. No hay validación anidada ni comprobación de que los identificadores correspondan a empleados de la empresa. Un arreglo vacío elimina todas las asignaciones.
- **Respuesta:** Detalle de etapa.
- **Errores:** E-ETA; E-LCK.

##### POST /api/v1/contract-flow-stages/:stageId/files

- **Propósito:** subir un documento o imagen para un requisito de la etapa.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`; consulta **obligatoria** `blockId` (bloque `FILE_UPLOAD` de `blocks`) y `requirementId` (`id` del documento dentro de `configuration.documents`). Usar los identificadores devueltos por el detalle de la etapa.
- **Cuerpo:** `multipart/form-data`, un archivo; el frontend usa `file`. Máximo 10 MB, no vacío. Formatos reconocidos: PDF, DOCX, XLSX, ZIP, DOC, XLS, JPG, JPEG y PNG, limitados además por `allowedExtensions`.
- **Respuesta:** Detalle de etapa. `maxFiles` predeterminado 1: en ese caso el nuevo archivo reemplaza lógicamente al anterior. Si `maxFiles` > 1 y se alcanzó el límite, se rechaza.
- **Errores:** 400 `INVALID_FILE`; E-ETA; E-LCK; 404 `NOT_FOUND` (requisito inexistente); 400 `FILE_LIMIT`.

##### GET /api/v1/contract-flow-stages/:stageId/files/:fileId

- **Propósito:** descargar un archivo de la etapa.
- **Permisos:** `contracts.view`.
- **Parámetros:** `stageId`, `fileId`. **Cuerpo:** ninguno.
- **Respuesta:** binario como adjunto. También permite descargar archivos reemplazados que no hayan sido eliminados.
- **Errores:** E-ETA; 404 `NOT_FOUND`, «El archivo no existe.».

##### DELETE /api/v1/contract-flow-stages/:stageId/files/:fileId

- **Propósito:** marcar el archivo como eliminado y borrarlo del disco.
- **Permisos:** `contracts.manage`.
- **Parámetros:** `stageId`, `fileId`. **Cuerpo:** ninguno.
- **Respuesta:** Detalle de etapa.
- **Errores:** E-ETA; E-LCK; 404 `NOT_FOUND`, «El archivo no existe.».


### Funcionalidades transversales para la aplicación móvil

#### Carga y descarga de archivos

**Existe:**

- Tres endpoints de carga: `POST /api/v1/customers/:id/housing`, `POST /api/v1/commercial-contracts/:id/files` y `POST /api/v1/contract-flow-stages/:stageId/files`.
- Cada controlador lee únicamente el primer archivo mediante `request.file()`. El nombre del campo multipart no se comprueba; el frontend web usa `file`. Enviar un archivo por solicitud, con su nombre de archivo y extensión correctos y el `Content-Type` de la parte adecuado.
- Límite global de multipart: 10 MB por archivo y 3 archivos. Límites de negocio: 5 MB para la foto de vivienda; 10 MB y 3 archivos por contrato; 10 MB por archivo de etapa, con cantidad definida por `maxFiles`.
- Almacenamiento en el sistema de archivos del servidor, en directorios `customer-files` y `contract-files`. Las descargas requieren sesión; no se generan URL públicas ni firmadas.
- Exportaciones: clientes y registros de servicios en XLSX, DOCX y PDF; contratos en CSV.
- Los errores propios de la biblioteca multipart (por ejemplo, superar 10 MB o no enviar multipart) no son `HttpException` de NestJS. Según el filtro global, esos errores se convierten en 500 `INTERNAL_ERROR`. Conviene validar tamaño y tipo en Flutter antes de subir.

**Pendiente:** carga múltiple en una sola solicitud, cargas reanudables o por fragmentos, URL de descarga temporales, miniaturas, adjuntos para proveedores y adjuntos o comprobantes para registros de servicios de la empresa.

#### Fotos

**Existe:** una única foto de vivienda por cliente, en JPEG, PNG o WebP. El indicador `hasHousingImage` informa si existe. Las etapas contractuales aceptan JPG, JPEG y PNG cuando el requisito documental permite esas extensiones. En Flutter, descargar las imágenes como bytes con la cookie de sesión.

**Pendiente:** galería de varias fotos por cliente, fotos de servicios o equipos instalados, compresión o redimensionamiento en el servidor, eliminación de metadatos EXIF y soporte de WebP en etapas contractuales. Los adjuntos directos de contratos no aceptan imágenes. Al reemplazar la foto de vivienda, el código escribe un archivo nuevo y no elimina del disco el anterior.

#### Evidencias

**Existe:** evidencia documental y textual en etapas contractuales: archivos por requisito, checklist, formularios, observaciones, aprobaciones y eventos con autor y fecha. También existen historiales de cambios de servicios de clientes y de proveedores, y registros de auditoría.

**Pendiente:** un recurso específico de evidencias de campo, firma manuscrita o electrónica, captura con sello de ubicación, verificación de integridad mediante hash expuesto y adjuntos asociados a observaciones. El modo de aprobación `EMAIL` registra la solicitud, pero el propio evento indica que el envío real está pendiente.

#### Códigos QR y códigos de barras

**Existe:** `GET /api/v1/customers/lookups/equipment` permite buscar por coincidencia parcial del código de barras del producto mediante `q`. El campo `serialNumber` de esa respuesta devuelve `product.barcode`. Flutter puede usar el texto leído por la cámara como valor de `q`, teniendo en cuenta el máximo de 20 resultados.

**Pendiente:** generación, lectura o resolución de códigos QR, búsqueda exacta por QR, identificación de clientes, contratos o series individuales mediante códigos, y búsqueda de equipos por el número de serie asignado.

#### Geolocalización

**Existe:** el cliente almacena `latitude` y `longitude`, además de direcciones, referencias, zona, distrito, provincia y departamento. Se guardan al crear o editar el cliente y pueden exportarse en la columna `coordinates`. Proveedores, servicios de proveedor y alquileres de nodos solo tienen direcciones de texto.

**Limitación verificada:** la base de datos guarda las coordenadas del cliente con seis decimales (`Decimal(9,6)`), pero todas las respuestas de cliente las devuelven con **dos decimales**. Si Flutter reenvía esos valores al editar, se pierde la precisión original. Una diferencia de 0,01 grados equivale aproximadamente a 1 km.

**Pendiente:** coordenadas en servicios, proveedores o etapas; historial de ubicaciones; precisión GPS; fecha de captura; búsqueda por cercanía; geocodificación y configuración de mapas dentro de estos módulos. Estos módulos no devuelven ninguna clave de mapas.

#### Trabajo sin conexión y sincronización

**Existe:** paginación en los listados principales, marcas `createdAt` y `updatedAt` en varias entidades, borradores de procesos contractuales almacenados en el servidor y fusión por claves al guardar respuestas y checklist de una etapa. El frontend web utiliza borradores de formularios, que pertenecen a otro módulo.

**Pendiente:** endpoints de sincronización, descarga incremental por fecha o cursor, listado de eliminaciones para actualizar una caché local, identificadores generados por el cliente, claves de idempotencia, control de concurrencia optimista (versión, ETag o `If-Match`) y resolución de conflictos. Reintentar una creación puede duplicar registros o devolver un error de duplicado. La mayoría de los PATCH reemplazan datos, y las escrituras sobre `executionJson` leen y reescriben el JSON completo sin control de versión, por lo que prevalece la última escritura. Las consultas de DNI/RUC y la creación de registros con proveedor externo requieren conexión con el servicio externo.

#### Transiciones de estado comerciales

| Entidad | Estados | Transiciones disponibles |
|---|---|---|
| Cliente | `isActive=true` / `false`; eliminación lógica con `deletedAt` | Activar o desactivar mediante edición o acción masiva. `DELETE` elimina lógicamente. `SUSPENDED` no está implementado. No hay endpoint para restaurar un cliente eliminado. |
| Servicio de cliente | `recordedStatus` libre; `activatedOn`, `deactivatedOn` | Edición directa. Eliminación física mediante `removedServiceIds` si no tiene vínculos. |
| Equipo asignado | `ASSIGNED`, `RELEASED` | Reemplazo de asignaciones o eliminación del servicio. |
| Proveedor | `ACTIVE`, `INACTIVE`, `EVALUATION`, `BLOCKED` | Cualquier valor mediante creación o edición. No hay endpoint de eliminación. |
| Servicio de proveedor | Texto libre; predeterminado `Activado` | Edición directa; se registra el cambio de estado. |
| Registro de servicio de empresa | `PENDING`, `PAID`, derivado de `paymentDate` | Establecer o borrar `paymentDate`; eliminación lógica independiente. |

### Matriz comercial y contractual

| Capacidad | Módulo | Estado actual | Pendiente para móvil |
|---|---|---|---|
| Autenticación móvil | Ambos | Cookie de sesión, CSRF y comprobación de origen | Autenticación específica para clientes móviles o soporte Bearer en estos endpoints |
| Precisión de coordenadas | Comercial | Se almacenan 6 decimales y se devuelven 2 | Devolver la precisión completa y evitar sobrescrituras con datos redondeados |
| Geolocalización de campo | Ambos | Solo coordenadas del cliente | Ubicación de servicios, equipos y evidencias; historial y cercanía |
| Fotos de clientes | Comercial | Una foto de vivienda | Galería, miniaturas y limpieza del archivo reemplazado |
| Evidencias de instalación | Comercial | No existe un endpoint específico | Fotos, firma del cliente y evidencias por servicio |
| Adjuntos de proveedores y pagos | Comercial | No existen | Carga de documentos de proveedor y comprobantes de pago |
| QR y códigos de barras | Comercial | Búsqueda parcial por código de barras de producto | Generación y resolución de QR; búsqueda por serie |
| Sincronización sin conexión | Ambos | No existe | Sincronización incremental, idempotencia y resolución de conflictos |
| Actualizaciones parciales | Ambos | La mayoría de PATCH reemplazan el registro | Semántica parcial uniforme |
| Estado suspendido del cliente | Comercial | Aparece en filtros, pero no está implementado | Definir y persistir `SUSPENDED` |
| Catálogo de planes | Comercial | El catálogo devuelve tipos de servicio y unidades, sin planes | Obtener los planes desde otro módulo o exponerlos aquí |
| Gestión de contactos y alquileres | Comercial | Solo creación; los contactos de cliente también se eliminan | Edición de contactos; edición y eliminación de contactos de proveedor, cuentas bancarias y alquileres |
| Consulta individual de servicios | Comercial | Solo historial por `GET /services/:id/changes` | Endpoint de detalle de un servicio de cliente |
| Borradores de procesos | Contractual | Se pueden crear con `asDraft=true` | Editar, iniciar o eliminar un borrador |
| Formalización de procesos | Contractual | Devuelve `READY_TO_FORMALIZE` y `canFormalize` | Convertir el proceso en contrato |
| Edición y cancelación de procesos | Contractual | No existen endpoints | Editar, cancelar o eliminar procesos |
| Eliminación de contratos | Contractual | No existe endpoint | Eliminar o archivar contratos |
| Cambio de flujo de un contrato | Contractual | Actualiza solo la referencia | Migrar o recrear la instancia existente |
| Lectura de plantillas sin efectos | Contractual | El detalle crea un borrador si es necesario | Consultar una versión publicada sin crear borradores |
| Archivado de plantillas en uso | Contractual | El mensaje de error sugiere archivar | Endpoint para archivar una plantilla en uso |
| Aprobaciones por persona asignada | Contractual | Decide cualquier usuario con `contracts.manage` | Restringir la decisión al aprobador designado |
| Aprobaciones y notificaciones por correo | Contractual | Solo se registra el evento | Envío real de correo y notificaciones push |
| Firma de contratos | Contractual | Adjuntar documentos existentes | Firma electrónica o manuscrita desde el móvil |
| Errores de carga multipart | Ambos | Los errores de la biblioteca terminan como error interno | Respuestas 4xx específicas para tamaño o tipo de contenido |

### Finanzas y personal: integración con Flutter

Esta sección describe los **64 endpoints** definidos en `backend/src/modules/finance` y `backend/src/modules/personnel`: 34 en `FinanceController`, 16 en `EmployeeController` y 14 en `PayrollController`. Ambos módulos están registrados en `AppModule`. Los servicios consultan directamente `PrismaService`; estos módulos no tienen una capa de repositorio propia. El contenido se verificó leyendo el código fuente.

#### Convenciones comunes de la API

- **Prefijo.** El prefijo global se construye con `API_PREFIX` y `API_VERSION`. En la configuración del proyecto y en `backend/.env.example` equivalen a `/api/v1`. Otro entorno puede configurar un prefijo distinto.
- **Autenticación.** Todos los endpoints requieren la cookie de sesión `hisp_session`, obtenida mediante `POST /api/v1/auth/login` y `POST /api/v1/auth/verification` del módulo de identidad. `SessionGuard` solo lee esa cookie; la cabecera `Authorization: Bearer` no autentica estas rutas. Flutter nativo necesita conservar y reenviar cookies. La cookie de sesión es `httpOnly`, `SameSite=lax` y, en producción, `secure`.
- **CSRF y origen.** Todo método distinto de GET, HEAD y OPTIONS, incluidas las consultas POST y las exportaciones, exige `Origin` permitido (o `Referer` si falta `Origin`) y la cabecera `x-csrf-token` con el valor de la cookie `hisp_csrf`. Un cliente Flutter nativo debe enviar explícitamente un `Origin` incluido en la lista de orígenes CORS.
- **Otras cabeceras.** `Content-Type: application/json` para cuerpos JSON y `multipart/form-data` para cargas. `X-Request-Id` es opcional: se reutiliza si es un UUID válido; en caso contrario el servidor genera uno y lo devuelve en la misma cabecera. La IP y el `User-Agent` se guardan en auditoría. Ninguno de estos controladores lee una cabecera de idempotencia: `idempotencyKey` viaja dentro del JSON.
- **Parámetros de ruta.** Todos los `:id`, `:attachmentId` y `:fileId` usan `ParseUUIDPipe`; un valor que no sea UUID devuelve 400 `BAD_REQUEST`.
- **Validación.** `ValidationPipe` global usa `whitelist`, `forbidNonWhitelisted`, `transform` y `enableImplicitConversion: false`. Las propiedades desconocidas producen 400 `BAD_REQUEST`. Los campos marcados `@IsOptional()` también omiten la validación si se envía `null`; por eso conviene omitir los opcionales salvo que el servicio admita explícitamente `null`. Los parámetros de consulta no pasan por DTO; cada servicio aplica los controles indicados en su endpoint.
- **Códigos de éxito.** No hay `@HttpCode` en estos controladores. Se aplican los valores predeterminados de NestJS: 201 para POST y 200 para GET, PATCH y DELETE. Las descargas escriben directamente en la respuesta.
- **Respuestas.** El JSON se devuelve sin envoltorio. Los importes presentados por los servicios suelen ser cadenas con dos decimales; en Dart conviene usar un tipo decimal o convertir a céntimos. Un `Decimal` de Prisma que no pasa por un presentador se serializa como cadena sin ceros finales obligatorios. Las fechas `Date` se serializan como ISO 8601; las fechas de calendario presentadas usan `YYYY-MM-DD`. El límite del cuerpo HTTP general es 1 048 576 bytes.
- **Errores.** Formato: `{ "error": { "code": "...", "message": "...", "correlationId": "..." } }`.
- **Errores comunes.** 401 `UNAUTHENTICATED` (sin sesión, sesión inválida o expirada); 403 `CSRF_REJECTED`; 403 `FORBIDDEN`; 400 `BAD_REQUEST` por validación; 404 `NOT_FOUND`; 409 `CONFLICT` por unicidad o clave foránea de Prisma (P2002/P2003); 500 `INTERNAL_ERROR`. Existe un límite global de solicitudes configurable; al superarlo, el filtro traduce el 429 a `TOO_MANY_REQUESTS`. Los errores específicos se indican en cada endpoint con el formato `HTTP CÓDIGO`.
- **Fechas de finanzas.** El servicio construye `new Date("<valor>T00:00:00.000Z")`. Enviar siempre `YYYY-MM-DD`. El DTO limita la longitud, pero no valida el calendario; un valor vacío se trata como ausente y un valor inválido puede terminar en error interno.

#### Permisos y alcance multiempresa

- `@RequirePermission(...)` con varios permisos funciona como **OR**: basta uno. El guard evalúa el permiso sobre la **empresa activa** de la sesión (`actor.activeCompanyId`). La empresa activa se cambia con `POST /api/v1/auth/company`.
- Los permisos provienen de asignaciones de rol en la empresa correspondiente, del administrador general global y de `direct_grant` global.
- Las cuentas con `scopedAccess` están limitadas a sus membresías. Para ellas, el guard también revisa `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds` en parámetros de ruta, consulta y cuerpo, y exige acceso y permiso en esa empresa.
- **Finanzas:** `assert` exige acceso a la empresa y el permiso correspondiente en ella. Si falta, devuelve 403 `FORBIDDEN`. En recursos consultados por ID, un recurso inexistente o de una empresa sin permiso devuelve 404. Con `companyId` explícito, los listados filtran esa empresa. Sin él, el administrador general ve todas las empresas y los demás usuarios ven todas sus membresías.
- **Personal y planillas:** el administrador general no limitado omite las comprobaciones internas del servicio, aunque sigue pasando por el guard. El servicio de empleados permite leer con `staff.view` o `employees.manage`, pero el decorador de lectura exige `staff.view` en la empresa activa. Gestionar empleados requiere `employees.manage`. En planillas, leer requiere `employees.compensation.view` o `employees.compensation.manage`; escribir requiere `employees.compensation.manage`.
- **Listados sin `companyId`:** en finanzas, personal y planillas, el filtro abarca todas las empresas del usuario (o todas, si es administrador general). El servicio comprueba el permiso de la empresa activa o indicada y no vuelve a filtrar cada empresa del conjunto por ese permiso. Para una app móvil, enviar siempre `companyId` mantiene la pantalla dentro de una sola empresa.
- Las escrituras principales registran auditoría en `AuditLog` con usuario, empresa, IP, agente de usuario y correlación.

#### Estructuras de datos de finanzas

Notación: `String?` admite `null`. Los campos siguientes son las columnas escalares del esquema Prisma; las relaciones solo aparecen cuando el endpoint las incluye.

**DocumentSeries** (tabla `document_series`): `id: String`, `companyId: String`, `documentType: String`, `series: String`, `nextNumber: Int`, `padding: Int`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime`.

**BillingConcept** (tabla `billing_concepts`): `id: String`, `companyId: String`, `code: String`, `name: String`, `description: String?`, `conceptKind: String`, `currency: String`, `unitPrice: Decimal`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime`.

**BillingDocument** (tabla `billing_documents`): `id: String`, `companyId: String`, `customerId: String`, `serviceId: String?`, `documentType: String`, `series: String`, `number: Int`, `fullNumber: String`, `status: String`, `deliveryStatus: String`, `deliveryNote: String?`, `deliveredOn: DateTime?`, `currency: String`, `subtotal: Decimal`, `taxAmount: Decimal`, `taxExempt: Decimal`, `taxUnaffected: Decimal`, `total: Decimal`, `exchangeRate: Decimal?`, `exchangeRateDate: DateTime?`, `subtotalPen: Decimal?`, `taxAmountPen: Decimal?`, `totalPen: Decimal?`, `statusReason: String?`, `statusChangedByUserId: String?`, `statusChangedAt: DateTime?`, `periodLabel: String?`, `issuedOn: DateTime?`, `dueOn: DateTime?`, `previousDebt: Decimal?`, `observations: String?`, `operationType: String?`, `paymentForm: String?`, `paymentMethod: String?`, `paymentTerm: String?`, `paymentReference: String?`, `partyDocumentType: String?`, `partyDocumentNumber: String?`, `partyName: String?`, `partyEmail: String?`, `partyPhone: String?`, `partyAddress: String?`, `isTaxDocument: Boolean`, `taxDisclaimer: String?`, `electronicEnabled: Boolean`, `electronicProvider: String?`, `electronicExternalId: String?`, `electronicStatus: String?`, `electronicPayload: Json?`, `idempotencyKey: String?`, `createdByUserId: String`, `createdAt: DateTime`, `updatedAt: DateTime`.

**BillingDocumentLine** (tabla `billing_document_lines`): `id: String`, `documentId: String`, `conceptId: String?`, `code: String`, `description: String`, `unitCode: String?`, `quantity: Decimal`, `unitPrice: Decimal`, `taxAffectation: String?`, `taxAmount: Decimal`, `amount: Decimal`, `sortOrder: Int`.

**ReceivedBillingDocument** (tabla `received_billing_documents`): `id: String`, `companyId: String`, `supplierId: String`, `documentType: String`, `series: String`, `number: String`, `fullNumber: String`, `status: String`, `currency: String`, `subtotal: Decimal`, `taxAmount: Decimal`, `taxExempt: Decimal`, `taxUnaffected: Decimal`, `total: Decimal`, `receivedOn: DateTime`, `issuedOn: DateTime?`, `dueOn: DateTime?`, `conceptSummary: String?`, `observations: String?`, `operationType: String?`, `paymentForm: String?`, `paymentMethod: String?`, `paymentTerm: String?`, `paymentReference: String?`, `partyDocumentType: String?`, `partyDocumentNumber: String?`, `partyName: String?`, `partyEmail: String?`, `partyPhone: String?`, `partyAddress: String?`, `createdByUserId: String`, `createdAt: DateTime`, `updatedAt: DateTime`.

**ReceivedBillingDocumentLine** (tabla `received_billing_document_lines`): `id: String`, `documentId: String`, `description: String`, `unitCode: String?`, `quantity: Decimal`, `unitPrice: Decimal`, `taxAffectation: String?`, `taxAmount: Decimal`, `amount: Decimal`, `sortOrder: Int`.

**CollectionObligation** (tabla `collection_obligations`): `id: String`, `companyId: String`, `customerId: String`, `serviceId: String?`, `documentId: String?`, `periodLabel: String?`, `conceptKind: String`, `currency: String`, `originalAmount: Decimal`, `appliedAmount: Decimal`, `balanceAmount: Decimal`, `status: String`, `issuedOn: DateTime?`, `dueOn: DateTime?`, `createdAt: DateTime`, `updatedAt: DateTime`.

**CollectionPayment** (tabla `collection_payments`): `id: String`, `companyId: String`, `customerId: String?`, `obligationId: String`, `paidOn: DateTime`, `paidAt: DateTime?`, `amount: Decimal`, `amountReceived: Decimal?`, `currency: String`, `method: String`, `receivingAccountId: String?`, `applicationKind: String`, `payerName: String?`, `observations: String?`, `evidenceStorageKey: String?`, `evidenceFileName: String?`, `evidenceMimeType: String?`, `evidenceSizeBytes: Int?`, `evidenceUploadedAt: DateTime?`, `status: String`, `idempotencyKey: String?`, `registeredByUserId: String`, `createdAt: DateTime`, `updatedAt: DateTime`.

**CollectionPaymentCharge** (tabla `collection_payment_charges`): `id: String`, `paymentId: String`, `companyId: String`, `chargeType: String`, `description: String`, `amount: Decimal`, `createdAt: DateTime`.

**CashHandover** (tabla `cash_handovers`): `id: String`, `companyId: String`, `handedOverOn: DateTime`, `currency: String`, `amount: Decimal`, `handedByLabel: String`, `approvedByLabel: String?`, `status: String`, `observations: String?`, `createdByUserId: String`, `createdAt: DateTime`, `updatedAt: DateTime`.

**Documento presentado.** `BillingDocument` más `companyName` (razón social o `null`). `subtotal`, `taxAmount`, `taxExempt`, `taxUnaffected`, `total`, `previousDebt`, `subtotalPen`, `taxAmountPen` y `totalPen` son cadenas con dos decimales (los opcionales pueden ser `null`); `exchangeRate` tiene seis decimales. `exchangeRateDate`, `issuedOn`, `dueOn` y `deliveredOn` son `YYYY-MM-DD` o `null`. Las líneas convierten `quantity`, `unitPrice`, `taxAmount` y `amount` a cadenas de dos decimales. Cada `attachments[]` contiene únicamente `id`, `originalName`, `extension`, `mimeType`, `sizeBytes`, `version` y `uploadedAt`. `obligation` es la obligación presentada o `null`.

**Obligación presentada.** `CollectionObligation` con `originalAmount`, `appliedAmount` y `balanceAmount` como cadenas de dos decimales, y `issuedOn` y `dueOn` como fechas de calendario. Si incluye `payments`, cada pago se presenta como sigue.

**Pago presentado.** `CollectionPayment` con `amount` y `amountReceived` como cadenas de dos decimales (`amountReceived` usa `amount` si es nulo), `paidOn` como `YYYY-MM-DD` y `paidAt` como ISO. Incluye los campos de metadatos de evidencia, entre ellos `evidenceStorageKey`, que es una ruta relativa interna. `charges` solo aparece cuando la consulta lo incluye; su `amount` es una cadena de dos decimales.

**Comprobante recibido presentado.** `ReceivedBillingDocument` más `companyName`; `subtotal`, `taxAmount`, `taxExempt`, `taxUnaffected` y `total` son cadenas de dos decimales; `receivedOn`, `issuedOn` y `dueOn` son fechas de calendario; las líneas se formatean igual que las de documentos emitidos.

**Customer** (tabla `customers`): `id: String`, `companyId: String`, `customerType: String`, `code: String`, `displayName: String`, `documentType: String`, `documentNumber: String`, `email: String`, `phone: String?`, `billingAddress: String?`, `installationAddress: String?`, `zone: String?`, `district: String?`, `province: String?`, `department: String?`, `latitude: Decimal?`, `longitude: Decimal?`, `housingImagePath: String?`, `housingImageFileName: String?`, `housingImageMimeType: String?`, `housingImageSizeBytes: BigInt?`, `housingImageUpdatedAt: DateTime?`, `notes: String?`, `customerKind: String`, `givenNames: String?`, `paternalSurname: String?`, `maternalSurname: String?`, `birthDate: DateTime?`, `sex: String?`, `tradeName: String?`, `sunatCondition: String?`, `sunatStatus: String?`, `legalRepresentativeName: String?`, `legalRepresentativeDocument: String?`, `alternatePhone: String?`, `billingReference: String?`, `installationReference: String?`, `isActive: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?`.

**CustomerService** (tabla `customer_services`): `id: String`, `companyId: String`, `customerId: String`, `name: String`, `serviceType: String?`, `technology: String?`, `capacity: String?`, `capacityUnit: String?`, `planName: String?`, `nodeName: String?`, `distributionBox: String?`, `agreement: String?`, `currency: String?`, `installationPrice: Decimal?`, `rentPrice: Decimal?`, `contractDocumentType: String?`, `contractNumber: String?`, `contractDate: DateTime?`, `serviceOrderReference: String?`, `serviceOrderDate: DateTime?`, `validFrom: DateTime?`, `validUntil: DateTime?`, `activatedOn: DateTime?`, `deactivatedOn: DateTime?`, `recordedStatus: String?`, `installationBusinessDays: Int?`, `equipmentDeliveryMode: String?`, `equipmentDescription: String?`, `equipmentIp: String?`, `equipmentSecretCipher: String?`, `technicianName: String?`, `technicianEmployeeId: String?`, `nodeId: String?`, `iptvEnabled: Boolean`, `iptvNote: String?`, `equipmentPickupStatus: String?`, `validityAmount: Int?`, `validityUnit: String?`, `validUntilManual: Boolean`, `openEndedValidity: Boolean`, `requiresEquipment: Boolean`, `remittanceReference: String?`, `recordReference: String?`, `observations: String?`, `planId: String?`, `createdAt: DateTime`, `updatedAt: DateTime`.

**Supplier** (tabla `suppliers`): `id: String`, `companyId: String`, `code: String`, `legalName: String`, `tradeName: String?`, `taxId: String?`, `personType: String?`, `countryCode: String?`, `email: String?`, `phone: String?`, `address: String?`, `contactName: String?`, `notes: String?`, `status: String`, `isActive: Boolean`, `billingFrequency: String?`, `dueDay: Int?`, `invoiceEmail: String?`, `paymentReference: String?`, `supportHours: String?`, `supportProcedure: String?`, `createdByUserId: String?`, `updatedByUserId: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?`.

El detalle de un documento devuelve el cliente y el servicio completos, y el detalle de un comprobante recibido devuelve el proveedor completo. El modelo de servicio incluye `equipmentSecretCipher`, que se devuelve si existe; la app no debe persistir ni registrar ese campo. El cliente tiene `housingImageSizeBytes` de tipo `BigInt`; JSON no serializa `BigInt` de forma nativa, por lo que un valor no nulo puede impedir la serialización del detalle.

#### Finanzas: comprobantes emitidos

##### GET /api/v1/billing/issued

- **Propósito:** listar comprobantes de tipo `SALES_RECEIPT` y `COMMERCIAL_INVOICE`.
- **Permiso:** `billing.view`, repetido en el servicio para la empresa indicada.
- **Query:** `companyId` opcional; `q` opcional, búsqueda parcial sin distinguir mayúsculas en número completo, nombre y documento de la contraparte, y nombre y documento del cliente; `status` opcional, coincidencia exacta con `status`; `period` opcional, `THIS_MONTH` o `PREVIOUS_MONTH` sobre `issuedOn` en UTC (otros valores se ignoran); `page` opcional, mínimo 1, predeterminado 1; `pageSize` opcional, entre 1 y 50, predeterminado 10. Los valores no numéricos de paginación usan el predeterminado; no se redondean los decimales.
- **Cuerpo:** ninguno.
- **Respuesta:** `{ items, total, page, pageSize }`, orden `createdAt` descendente. Cada documento incluye `company { legalName }`, `customer { id, displayName, code, documentType, documentNumber }`, `lines` ordenadas por `sortOrder`, hasta un adjunto vigente y `obligation`.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/billing/issued

- **Propósito:** registrar un comprobante emitido interno, definitivo o como borrador.
- **Permiso:** `billing.manage` en el guard y en el servicio para `companyId`.
- **Parámetros:** ninguno.
- **Cuerpo (`SaveIssuedBoletaDto`):**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `customerId` | `string` | Obligatorio | UUID |
| `documentType` | `string` | Opcional | valores: `SALES_RECEIPT`, `COMMERCIAL_INVOICE` |
| `series` | `string` | Opcional | máx. 20 caracteres |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `exchangeRate` | `string` | Opcional | máx. 16 caracteres |
| `exchangeRateDate` | `string` | Opcional | máx. 10 caracteres |
| `internalStatus` | `string` | Opcional | valores: `DRAFT`, `PENDING_COMPLETE`, `PENDING_ATTACHMENT`, `COMPLETE`, `OBSERVED`, `ANNULLED` |
| `statusReason` | `string` | Opcional | máx. 500 caracteres |
| `issuedOn` | `string` | Opcional | máx. 10 caracteres |
| `dueOn` | `string` | Opcional | máx. 10 caracteres |
| `operationType` | `string` | Opcional | máx. 40 caracteres |
| `paymentForm` | `string` | Opcional | valores: `CONTADO`, `CREDITO` |
| `paymentMethod` | `string` | Opcional | máx. 40 caracteres |
| `paymentTerm` | `string` | Opcional | máx. 80 caracteres |
| `paymentReference` | `string` | Opcional | máx. 120 caracteres |
| `partyDocumentType` | `string` | Opcional | máx. 20 caracteres |
| `partyDocumentNumber` | `string` | Opcional | máx. 30 caracteres |
| `partyName` | `string` | Opcional | máx. 200 caracteres |
| `partyEmail` | `string` | Opcional | máx. 254 caracteres |
| `partyPhone` | `string` | Opcional | máx. 30 caracteres |
| `partyAddress` | `string` | Opcional | máx. 500 caracteres |
| `observations` | `string` | Opcional | máx. 4000 caracteres |
| `asDraft` | `boolean` | Opcional | — |
| `idempotencyKey` | `string` | Opcional | UUID |
| `lines` | `BoletaLineDto[]` | Obligatorio | mín. 1 elementos; máx. 50 elementos; valida objetos anidados |

Cada elemento de `lines` (`BoletaLineDto`):

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `conceptId` | `string` | Opcional | UUID |
| `code` | `string` | Opcional | máx. 40 caracteres |
| `description` | `string` | Obligatorio | longitud 1–240 |
| `unitCode` | `string` | Opcional | máx. 40 caracteres |
| `quantity` | `string` | Obligatorio | longitud 1–16 |
| `unitPrice` | `string` | Obligatorio | longitud 1–16 |
| `taxAffectation` | `string` | Opcional | valores: `GRAVADO`, `EXONERADO`, `INAFECTO` |

- **Reglas:** el cliente debe pertenecer a la empresa y no estar eliminado. Tipo predeterminado: `SALES_RECEIPT`. Serie predeterminada: `B001`, o `F001` para `COMMERCIAL_INVOICE`; se normaliza a mayúsculas y se crea automáticamente con relleno de 8 dígitos si no existe. Incluso los borradores consumen un correlativo.
- `quantity` y `unitPrice` son cadenas decimales no negativas con hasta dos decimales; la validación admite una coma decimal. `quantity` debe ser mayor que cero. Enviar punto decimal: tras validar, el servicio construye los `Decimal` con el texto original. `unitCode` es obligatorio si no es borrador; en borrador usa `Unidad`. `code` vacío se reemplaza por `ITEM1`, `ITEM2`, etc. `conceptId` se guarda directamente; el servicio no comprueba que el concepto pertenezca a la empresa, y el modelo Prisma `BillingDocumentLine` no declara una relación para ese campo.
- `taxAffectation` predeterminado: `GRAVADO`. El precio unitario se considera sin IGV; cada línea gravada agrega IGV de 18 %, redondeado a dos decimales. `EXONERADO` e `INAFECTO` no agregan impuesto.
- En `USD` y fuera de borrador, `exchangeRate` es obligatorio: número mayor que cero con hasta seis decimales. En borrador, un tipo de cambio inválido se ignora. `exchangeRateDate` usa `issuedOn` si falta. Se calculan `subtotalPen`, `taxAmountPen` y `totalPen`. En `PEN` esos campos quedan nulos.
- `issuedOn` usa la fecha actual si falta. `operationType` predeterminado: `VENTA_INTERNA`; `paymentForm`: `CONTADO`. Los datos `party*` vacíos se completan con los del cliente. `partyEmail` solo valida longitud.
- **Estado inicial:** con `asDraft: true`, `DRAFT` si se envió `issuedOn` y `PENDING_COMPLETE` si no. Sin borrador, `PENDING_ATTACHMENT` con `issuedOn` y `PENDING_COMPLETE` sin él. `internalStatus` `DRAFT`, `PENDING_COMPLETE` o `ANNULLED` prevalece; `OBSERVED` exige `statusReason`; `PENDING_ATTACHMENT` conserva el cálculo automático; `COMPLETE` se rechaza.
- Se crea una obligación `PENDING` de tipo `OTHER` salvo que `asDraft` sea `true` o el estado sea `ANNULLED`. El documento se marca como no tributario y con emisión electrónica deshabilitada.
- **Idempotencia:** si `companyId` + `idempotencyKey` ya existe, devuelve el documento existente sin comparar el contenido.
- **Respuesta:** documento detallado, igual que `GET /api/v1/billing/issued/:id`.
- **Errores:** 400 `INVALID_DOCUMENT`; 403 `FORBIDDEN`; 404 `NOT_FOUND` (cliente, o documento si el usuario no tiene `billing.view` al leer el resultado); 409 `INVALID_SERIES` (serie inactiva); 409 `CONFLICT`.

##### GET /api/v1/billing/issued/:id

- **Propósito:** obtener el detalle de un documento.
- **Permiso:** `billing.view` en la empresa del documento.
- **Ruta:** `id`, UUID del documento. **Cuerpo:** ninguno.
- **Respuesta:** documento presentado con `company { legalName }`, `customer` completo, `service` completo o `null`, `lines`, `attachments` vigentes ordenados por `uploadedAt` descendente y `obligation` con sus `payments` ordenados por `paidOn` descendente.
- **Nota:** usa el mismo servicio que `GET /api/v1/billing/documents/:id` y no restringe el tipo de documento.
- **Errores:** 404 `NOT_FOUND`.

##### PATCH /api/v1/billing/issued/:id/status

- **Propósito:** cambiar el estado interno de un comprobante `SALES_RECEIPT` o `COMMERCIAL_INVOICE`.
- **Permiso:** `billing.manage`.
- **Ruta:** `id`, UUID.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `status` | `string` | Obligatorio | valores: `DRAFT`, `PENDING_COMPLETE`, `PENDING_ATTACHMENT`, `COMPLETE`, `OBSERVED`, `ANNULLED` |
| `reason` | `string` | Opcional | máx. 500 caracteres |

- **Reglas:** `COMPLETE` exige un adjunto vigente. `OBSERVED` exige `reason` no vacío. No hay una matriz que limite el estado de origen, incluido `ANNULLED`. Omitir `reason` borra el motivo anterior. Se registran usuario y fecha del cambio. Este cambio no modifica la obligación de cobro asociada.
- **Respuesta:** detalle del documento.
- **Errores:** 400 `INVALID_DOCUMENT`; 404 `NOT_FOUND`.

##### POST /api/v1/billing/issued/:id/attachments

- **Propósito:** subir o reemplazar el documento final del comprobante.
- **Permiso:** `billing.manage`.
- **Ruta:** `id`, UUID de un `SALES_RECEIPT` o `COMMERCIAL_INVOICE`.
- **Cuerpo:** `multipart/form-data` con un archivo. Se aceptan PDF, DOC y DOCX de hasta 10 MB, con nombre de hasta 180 caracteres. Se comprueban extensión, firma inicial y tipo MIME declarado; también se acepta `application/octet-stream`, y para DOCX `application/zip`.
- **Reglas:** el adjunto vigente anterior queda como no vigente con `replacedAt`; el nuevo usa la versión anterior más uno, o 1 si no había uno vigente. El comprobante pasa a `COMPLETE`, salvo que esté en `DRAFT` u `OBSERVED`. Un comprobante `ANNULLED` no admite adjuntos. Si falla la transacción, se elimina el archivo nuevo.
- **Respuesta:** detalle del documento.
- **Errores:** 400 `INVALID_FILE`; 404 `NOT_FOUND`; 409 `INVALID_DOCUMENT`; errores de transporte multipart descritos más abajo.

##### GET /api/v1/billing/issued/:id/attachments/:attachmentId

- **Propósito:** descargar un adjunto.
- **Permiso:** `billing.view`.
- **Ruta:** `id` y `attachmentId`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** bytes del archivo con su `Content-Type`, `Content-Disposition: attachment; filename="..."`, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`. También permite descargar adjuntos anteriores o retirados si se conoce su ID.
- **Errores:** 404 `NOT_FOUND`; 400 `INVALID_FILE` si la ruta almacenada sale del directorio permitido; 500 si el archivo físico no existe.

##### DELETE /api/v1/billing/issued/:id/attachments/:attachmentId

- **Propósito:** retirar lógicamente el adjunto vigente.
- **Permiso:** `billing.manage`.
- **Ruta:** `id` y `attachmentId`, UUID. **Cuerpo:** ninguno.
- **Reglas:** marca `isCurrent: false` y `replacedAt`; conserva el archivo físico. Si el comprobante está `COMPLETE` o `REGISTERED`, pasa a `PENDING_ATTACHMENT`.
- **Respuesta:** detalle del documento.
- **Errores:** 404 `NOT_FOUND`.

#### Finanzas: comprobantes recibidos

##### GET /api/v1/billing/received

- **Propósito:** listar comprobantes de proveedores.
- **Permiso:** `billing.view`.
- **Query:** `companyId`, `q`, `status`, `period`, `page`, `pageSize`, con la misma paginación y periodos que los emitidos. `period` filtra por `receivedOn`. `q` busca en número completo, nombre y documento de la contraparte, resumen del concepto, razón social y RUC del proveedor.
- **Cuerpo:** ninguno.
- **Respuesta:** `{ items, total, page, pageSize }`, `createdAt` descendente. Cada comprobante recibido incluye `company { legalName }`, `supplier { id, legalName, tradeName, taxId, code }` y `lines`.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/billing/received

- **Propósito:** registrar un comprobante recibido de un proveedor.
- **Permiso:** `billing.manage`.
- **Parámetros:** ninguno.
- **Cuerpo (`SaveReceivedBoletaDto`):**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `supplierId` | `string` | Obligatorio | UUID |
| `series` | `string` | Obligatorio | longitud 1–20 |
| `number` | `string` | Obligatorio | longitud 1–20 |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `receivedOn` | `string` | Obligatorio | máx. 10 caracteres |
| `issuedOn` | `string` | Opcional | máx. 10 caracteres |
| `dueOn` | `string` | Opcional | máx. 10 caracteres |
| `operationType` | `string` | Opcional | máx. 40 caracteres |
| `paymentForm` | `string` | Opcional | valores: `CONTADO`, `CREDITO` |
| `paymentMethod` | `string` | Opcional | máx. 40 caracteres |
| `paymentTerm` | `string` | Opcional | máx. 80 caracteres |
| `paymentReference` | `string` | Opcional | máx. 120 caracteres |
| `partyDocumentType` | `string` | Opcional | máx. 20 caracteres |
| `partyDocumentNumber` | `string` | Opcional | máx. 30 caracteres |
| `partyName` | `string` | Opcional | máx. 200 caracteres |
| `partyEmail` | `string` | Opcional | máx. 254 caracteres |
| `partyPhone` | `string` | Opcional | máx. 30 caracteres |
| `partyAddress` | `string` | Opcional | máx. 500 caracteres |
| `observations` | `string` | Opcional | máx. 4000 caracteres |
| `asDraft` | `boolean` | Opcional | — |
| `lines` | `BoletaLineDto[]` | Obligatorio | mín. 1 elementos; máx. 50 elementos; valida objetos anidados |

`lines` usa `BoletaLineDto`, descrito arriba. En este flujo se ignoran `conceptId` y `code`; `unitCode` predeterminado es `NIU`.

- **Reglas:** el proveedor debe ser de la misma empresa y no estar eliminado. La serie se guarda en mayúsculas; serie y número no pueden quedar vacíos tras recortar espacios. La combinación empresa, proveedor, `SALES_RECEIPT`, serie y número es única. Cantidades e impuestos siguen las mismas reglas que los emitidos. Estado inicial `DRAFT` con `asDraft: true`; de lo contrario `REGISTERED`. Si `receivedOn` está vacío, se usa la fecha actual. Los datos de la contraparte se completan desde el proveedor. No crea obligación de cobro ni cuenta por pagar. No admite `idempotencyKey`.
- **Respuesta:** comprobante recibido presentado con empresa, proveedor resumido y líneas.
- **Errores:** 400 `INVALID_DOCUMENT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_DOCUMENT`; 409 `CONFLICT`.

##### GET /api/v1/billing/received/:id

- **Propósito:** consultar un comprobante recibido.
- **Permiso:** `billing.view`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** comprobante recibido presentado con `company { legalName }`, `supplier` completo y `lines`.
- **Errores:** 404 `NOT_FOUND`.

#### Finanzas: configuración y documentos internos

##### GET /api/v1/billing/series

- **Propósito:** listar series documentales, incluidas las inactivas.
- **Permiso:** `billing.view`.
- **Query:** `companyId` opcional. **Cuerpo:** ninguno.
- **Respuesta:** arreglo de `DocumentSeries`, ordenado por `documentType` y `series`.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/billing/series

- **Propósito:** crear o actualizar una serie por la clave empresa, tipo y serie.
- **Permiso:** `billing.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `documentType` | `string` | Obligatorio | valores: `INTERNAL_RECEIPT`, `COMMERCIAL_INVOICE`, `ELECTRONIC_INVOICE`, `SALES_RECEIPT` |
| `series` | `string` | Obligatorio | longitud 1–20 |
| `nextNumber` | `number` | Opcional | se convierte a Number; mín. 1; entero |
| `padding` | `number` | Opcional | se convierte a Number; mín. 1; máx. 12; entero |
| `isActive` | `boolean` | Opcional | — |

- **Reglas:** la serie se recorta y pasa a mayúsculas. Al crear: `nextNumber` 1, `padding` 6 e `isActive` true. Al actualizar solo cambian los campos enviados. El servicio no impide reducir `nextNumber`.
- **Respuesta:** `DocumentSeries`.
- **Errores:** 400 `INVALID_SERIES` o `BAD_REQUEST`; 403 `FORBIDDEN`; 409 `CONFLICT`.

##### GET /api/v1/billing/concepts

- **Propósito:** listar conceptos de facturación, incluidos los inactivos.
- **Permiso:** `billing.view`.
- **Query:** `companyId` opcional. **Cuerpo:** ninguno.
- **Respuesta:** arreglo de `BillingConcept` ordenado por `code`, con `unitPrice` como cadena de dos decimales. No incluye el historial de precios.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/billing/concepts

- **Propósito:** crear un concepto y su precio inicial.
- **Permiso:** `billing.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `code` | `string` | Obligatorio | longitud 1–40 |
| `name` | `string` | Obligatorio | longitud 1–160 |
| `description` | `string` | Opcional | máx. 2000 caracteres |
| `conceptKind` | `string` | Obligatorio | valores: `RENT`, `INSTALLATION`, `EQUIPMENT`, `OTHER` |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `unitPrice` | `string` | Obligatorio | longitud 1–16 |
| `isActive` | `boolean` | Opcional | — |

- **Reglas:** `unitPrice` admite cero o más, con hasta dos decimales; enviar punto decimal. `code` es único por empresa. `isActive` predeterminado: true. En la misma transacción crea un registro en `billing_concept_prices`.
- **Respuesta:** concepto con `unitPrice` formateado.
- **Errores:** 400 `INVALID_CONCEPT`; 403 `FORBIDDEN`; 409 `CONFLICT`.

##### GET /api/v1/billing/documents

- **Propósito:** listar documentos de facturación de cualquier tipo.
- **Permiso:** `billing.view`.
- **Query:** `companyId`, `documentType`, `status`, `customerId`, todos opcionales y de coincidencia exacta. **Cuerpo:** ninguno.
- **Respuesta:** arreglo de hasta 500 documentos presentados, `createdAt` descendente, con `customer { id, displayName, code, customerType }`, `lines` y `obligation`. Sin paginación.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/billing/documents/:id

- **Propósito:** obtener el detalle de cualquier documento de facturación.
- **Permiso:** `billing.view`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta y errores:** iguales a `GET /api/v1/billing/issued/:id`.

##### POST /api/v1/billing/documents

- **Propósito:** emitir un recibo interno o una factura comercial interna y su obligación de cobro.
- **Permiso:** `billing.manage`.
- **Parámetros:** ninguno.
- **Cuerpo (`IssueDocumentDto`):**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `customerId` | `string` | Obligatorio | UUID |
| `serviceId` | `string` | Opcional | UUID |
| `documentType` | `string` | Obligatorio | valores: `INTERNAL_RECEIPT`, `COMMERCIAL_INVOICE` |
| `series` | `string` | Opcional | máx. 20 caracteres |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `periodLabel` | `string` | Opcional | máx. 40 caracteres |
| `issuedOn` | `string` | Opcional | máx. 10 caracteres |
| `dueOn` | `string` | Opcional | máx. 10 caracteres |
| `previousDebt` | `string` | Opcional | máx. 16 caracteres |
| `observations` | `string` | Opcional | máx. 4000 caracteres |
| `deliveryNote` | `string` | Opcional | máx. 2000 caracteres |
| `idempotencyKey` | `string` | Opcional | UUID |
| `lines` | `DocumentLineDto[]` | Obligatorio | mín. 1 elementos; máx. 50 elementos; valida objetos anidados |

Cada elemento de `lines`:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `conceptId` | `string` | Opcional | UUID |
| `code` | `string` | Obligatorio | longitud 1–40 |
| `description` | `string` | Obligatorio | longitud 1–240 |
| `quantity` | `string` | Obligatorio | longitud 1–16 |
| `unitPrice` | `string` | Obligatorio | longitud 1–16 |

- **Reglas:** `INTERNAL_RECEIPT` solo para clientes `DOMESTIC`; `COMMERCIAL_INVOICE` solo para `CORPORATE`. El cliente debe pertenecer a la empresa y no estar eliminado. `serviceId`, si se envía, debe pertenecer a ese cliente y empresa. Cantidad y precio admiten cero o más con hasta dos decimales; enviar punto decimal. No calcula IGV: `taxAmount` es cero. Serie predeterminada `RI` o `INV`; si no existe se crea con relleno de 6.
- Estado inicial `ISSUED`, entrega `PENDING`, `isTaxDocument: false`, `electronicEnabled: false`, `electronicStatus: DISABLED`, con una leyenda que indica que el documento no es válido para efectos tributarios. La obligación queda `PENDING`; es `RENT` si el código de la primera línea empieza por `RENT`, y `OTHER` en caso contrario. `previousDebt` se guarda sin la validación monetaria del servicio.
- **Idempotencia:** devuelve el documento existente para la misma empresa y clave, con líneas, obligación y cliente resumido, sin comparar el contenido. Las claves se comparten con `POST /api/v1/billing/issued`.
- **Respuesta:** documento presentado con líneas, cliente y obligación.
- **Errores:** 400 `INVALID_DOCUMENT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `INVALID_SERIES`; 409 `CONFLICT`. El servicio contiene 409 `ELECTRONIC_DISABLED` para `ELECTRONIC_INVOICE`, pero el DTO rechaza antes ese tipo con 400.

##### PATCH /api/v1/billing/documents/:id/delivery

- **Propósito:** registrar manualmente el estado de entrega de un documento.
- **Permiso:** `billing.manage`.
- **Ruta:** `id`, UUID.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `deliveryStatus` | `string` | Obligatorio | valores: `PENDING`, `SENT`, `NOT_APPLICABLE` |
| `deliveredOn` | `string` | Opcional | máx. 10 caracteres |
| `deliveryNote` | `string` | Opcional | máx. 2000 caracteres |

- **Reglas:** permite cualquier cambio entre `PENDING`, `SENT` y `NOT_APPLICABLE`. Los campos opcionales omitidos se guardan como `null`. No envía correo ni mensaje y no guarda firma, foto o ubicación de entrega.
- **Respuesta:** documento presentado con líneas, `customer { id, displayName, code }` y obligación.
- **Errores:** 404 `NOT_FOUND`; 400 `BAD_REQUEST`.

##### GET /api/v1/billing/electronic-status

- **Propósito:** informar si la emisión electrónica está habilitada.
- **Permiso:** `billing.view` en la empresa activa; sin comprobación adicional en el servicio.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** `{ blocked: true, reason: string }`. El valor es fijo.
- **Errores:** solo los comunes.

#### Finanzas: cobranza

##### GET /api/v1/collections/periods

- **Propósito:** resumir las obligaciones agrupadas por periodo.
- **Permiso:** `collections.view`.
- **Query:** `companyId` obligatorio. **Cuerpo:** ninguno.
- **Reglas:** el periodo es `periodLabel` si tiene formato `YYYY-MM`; si no, el mes UTC de `issuedOn`; si tampoco existe, la etiqueta o `sin-periodo`.
- **Respuesta:** arreglo descendente por periodo con `period`, `label`, `year`, `obligationCount`, `pendingCount`, `paidCount`, `pendingAmount`, `collectedAmount`, `paidRate`, `currency`. Los importes excluyen obligaciones `VOIDED`. `paidCount` cuenta obligaciones con algún importe aplicado. `paidRate` es el porcentaje de obligaciones no anuladas con saldo cero. Si hay varias monedas, los importes se suman juntos y `currency` toma la primera moneda encontrada.
- **Errores:** 400 `INVALID_QUERY`; 403 `FORBIDDEN`.

##### GET /api/v1/collections/period-preview

- **Propósito:** previsualizar la generación mensual de obligaciones.
- **Permiso:** `collections.view`.
- **Query:** `companyId` obligatorio; `period` opcional `YYYY-MM` (un valor inválido se trata como `null`); `scope` opcional, `all` o cualquier otro valor como `active`; `tariff` opcional, `last` o cualquier otro valor como `current`; `suspended` opcional, `include` o cualquier otro valor como `exclude`. **Cuerpo:** ninguno.
- **Selección de servicios:** excluye clientes eliminados. `active` toma clientes activos y servicios sin `deactivatedOn`; `all` toma todos los servicios de clientes no eliminados. Siempre excluye estados `desactivado`, `baja`, `anulado`, `gratis` e `inactive`. Los estados que contienen `suspend` se excluyen salvo con `include`. `current` usa la renta del servicio o la del plan; `last` usa el importe de la última obligación del servicio y, si no hay, la tarifa actual. La moneda sale del servicio, del plan, de la última obligación o es `PEN`.
- **Respuesta:** `{ period, included, skippedWithoutTariff, duplicates, amount, currency }`. `included` cuenta candidatos con tarifa y sin obligación existente para el mismo cliente y servicio en el periodo. Los importes de cero también se omiten.
- **Errores:** 400 `INVALID_QUERY`; 403 `FORBIDDEN`.

##### GET /api/v1/collections/period-detail

- **Propósito:** consultar el detalle de cobranza de un periodo.
- **Permiso:** `collections.view`.
- **Query:** `companyId` y `period`, ambos obligatorios. **Cuerpo:** ninguno.
- **Respuesta:** `{ period, label, currency, mixedCurrency, metrics, zones, rows }`.
  - `metrics`: `paidClients` (clientes con algún importe aplicado), `pendingClients`, `collected`, `pending`, `expected`, `included`, `paidRate`, `collectionRate`. Los importes excluyen `VOIDED`.
  - `currency`: la única moneda presente, o `PEN` si hay varias o ninguna. Con `mixedCurrency: true`, las métricas suman monedas distintas sin conversión.
  - `zones`: zonas distintas de los clientes, ordenadas.
  - `rows[]`: `id`, `customerId`, `client`, `code`, `documentType`, `documentNumber`, `plan`, `zone`, `serviceName`, `currency`, `originalAmount`, `appliedAmount`, `balanceAmount`, `status`, `paymentDate`, `method`. Sin paginación.
  - Un periodo sin datos devuelve métricas en cero y listas vacías.
- **Errores:** 400 `INVALID_QUERY`; 403 `FORBIDDEN`.

##### POST /api/v1/collections/periods

- **Propósito:** generar las obligaciones mensuales de renta.
- **Permiso:** `collections.manage`; la respuesta final vuelve a exigir `collections.view` mediante la consulta de detalle.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `period` | `string` | Obligatorio | longitud exacta 7 |
| `dueOn` | `string` | Obligatorio | máx. 10 caracteres |
| `scope` | `string` | Obligatorio | valores: `active`, `all` |
| `tariff` | `string` | Obligatorio | valores: `current`, `last` |
| `suspended` | `string` | Obligatorio | valores: `exclude`, `include` |
| `observations` | `string` | Opcional | máx. 2000 caracteres |

- **Reglas:** `period` debe cumplir `YYYY-MM`; el servicio no comprueba que el mes esté entre 01 y 12. `dueOn` es obligatorio. Aplica la misma selección que la previsualización. Rechaza el periodo si la empresa ya tiene cualquier obligación agrupada en ese mes. Crea en una transacción obligaciones `RENT` en estado `PENDING`, con `issuedOn` igual al día UTC actual. `observations` solo se guarda en auditoría.
- **Respuesta:** detalle del periodo.
- **Errores:** 400 `INVALID_PERIOD`; 403 `FORBIDDEN` (si falta `collections.view`, puede ocurrir después de haber creado las obligaciones); 409 `PERIOD_EXISTS`; 409 `INVALID_PERIOD` si no hay servicios con tarifa.

##### GET /api/v1/collections/customers

- **Propósito:** buscar clientes para cobranza.
- **Permiso:** `collections.view`.
- **Query:** `companyId` obligatorio; `q` opcional, busca en código, nombre, documento, correo, teléfono y nombre comercial. **Cuerpo:** ninguno.
- **Respuesta:** hasta 20 objetos `{ id, code, displayName, documentType, documentNumber }`, ordenados por `displayName`, excluyendo clientes eliminados.
- **Errores:** 400 `INVALID_QUERY`; 403 `FORBIDDEN`.

##### GET /api/v1/collections/customers/:id/payment-context

- **Propósito:** preparar el registro de un cobro.
- **Permiso:** `collections.view` en la empresa del cliente.
- **Ruta:** `id`, UUID del cliente. **Query:** `companyId` opcional; si se envía, debe coincidir con la empresa del cliente. **Cuerpo:** ninguno.
- **Respuesta:**
  - `customer`: `id`, `companyId`, `displayName`, `documentType`, `documentNumber`, `code`, `initials`, `zone`.
  - `service`: `planName`, `zone`, `nodeName`, `serviceName`, `serviceType`, `status`, `equipment` (arreglo de textos). Se elige el servicio de la primera obligación que tenga uno o, en su defecto, el primer servicio no desactivado. Si no hay servicio, los campos son `null` y `equipment` es `[]`.
  - `pending`: arreglo `{ currency, amount, obligationCount }`.
  - `pendingCount`: número de obligaciones.
  - `obligations[]`: `id`, `periodLabel`, `conceptKind`, `currency`, `originalAmount`, `appliedAmount`, `balanceAmount`, `status`, `dueOn`, `documentNumber`. Solo `PENDING` y `PARTIAL` con saldo positivo, ordenadas por vencimiento y creación.
- **Errores:** 404 `NOT_FOUND`.

##### GET /api/v1/collections/customers/:id/account

- **Propósito:** consultar la cuenta e historial del cliente.
- **Permiso:** `collections.view`.
- **Ruta y query:** iguales al contexto de pago. **Cuerpo:** ninguno.
- **Respuesta:** todo el contexto de pago más:
  - `address`: dirección de instalación o, si es nula, de facturación.
  - `location`: enlace `https://www.google.com/maps?q=<latitud>,<longitud>` o `null`.
  - `totalDue` y `totalPaid`: cadenas que suman obligaciones no anuladas, sin separar monedas.
  - `lastPayment`: `{ paidOn, method, observations }` o `null`.
  - `history[]`: `id`, `period`, `periodLabel`, `currency`, `originalAmount`, `appliedAmount`, `balanceAmount`, `status`, `paymentDate`, `method`; incluye todas las obligaciones del cliente.
- **Errores:** 404 `NOT_FOUND`.

##### GET /api/v1/collections/payment-options

- **Propósito:** obtener medios de pago, cuentas receptoras y tipos de cargo adicional.
- **Permiso:** `collections.view`.
- **Query:** `companyId` obligatorio. **Cuerpo:** ninguno.
- **Efecto:** si la empresa no tiene cuentas o tipos de cargo, crea los catálogos iniciales. Cuentas: `CASH_BOX` (efectivo), `BANK` (transferencia, depósito, tarjeta), `YAPE`, `PLIN` y `OTHER` (todos los medios). Cargos: `INSTALLATION`, `MATERIALS`, `EQUIPMENT`, `TECH_VISIT`, `REPLACEMENT`, `ACCESSORIES`, `OTHER`.
- **Respuesta:** `methods[] { code, label }`; `accounts[] { id, code, name, accountKind, acceptedMethods, requiresAccount }` solo activas; `chargeTypes[] { id, code, name }` solo activos; `registeredBy { id, fullName }` del usuario actual. Los medios son `CASH`, `TRANSFER`, `DEPOSIT`, `YAPE`, `PLIN`, `CARD`, `OTHER`.
- **Errores:** 400 `INVALID_QUERY`; 403 `FORBIDDEN`.

##### GET /api/v1/collections/obligations

- **Propósito:** listar obligaciones de cobro.
- **Permiso:** `collections.view`.
- **Query:** `companyId`, `customerId`, `status`, opcionales y exactos. **Cuerpo:** ninguno.
- **Respuesta:** hasta 500 obligaciones presentadas, `createdAt` descendente, con `customer { id, displayName, code }`, `document { id, fullNumber, documentType }` o `null`, y `payments`.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/collections/payments

- **Propósito:** registrar un cobro sobre una obligación.
- **Permiso:** `collections.manage` en la empresa de la obligación.
- **Parámetros:** ninguno. La empresa se deduce de la obligación.
- **Cuerpo (`CollectionPaymentDto`):**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `obligationId` | `string` | Obligatorio | UUID |
| `customerId` | `string` | Opcional | UUID |
| `paidOn` | `string` | Obligatorio | máx. 40 caracteres |
| `paidAt` | `string` | Opcional | máx. 40 caracteres |
| `amount` | `string` | Opcional | longitud 1–16 |
| `amountReceived` | `string` | Opcional | longitud 1–16 |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `method` | `string` | Obligatorio | valores: `CASH`, `TRANSFER`, `DEPOSIT`, `YAPE`, `PLIN`, `CARD`, `OTHER` |
| `receivingAccountId` | `string` | Opcional | UUID |
| `applicationKind` | `string` | Opcional | valores: `PAYMENT`, `DETRACTION`, `RENT_RECORD` |
| `payerName` | `string` | Opcional | máx. 150 caracteres |
| `observations` | `string` | Opcional | máx. 2000 caracteres |
| `expectedBalance` | `string` | Opcional | longitud 1–16 |
| `idempotencyKey` | `string` | Opcional | UUID |
| `additionalCharges` | `CollectionPaymentChargeDto[]` | Opcional | máx. 40 elementos; valida objetos anidados |

Cada elemento de `additionalCharges`:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `chargeType` | `string` | Obligatorio | longitud 1–40 |
| `description` | `string` | Obligatorio | longitud 1–200 |
| `amount` | `string` | Obligatorio | longitud 1–16 |

- **Reglas:**
  - `customerId`, si se envía, debe coincidir con el cliente de la obligación. `currency` debe ser la misma moneda.
  - Se usa `amountReceived` y, si falta, `amount`; al menos uno es necesario. Debe ser mayor que cero con hasta dos decimales. Aquí se normaliza la coma a punto antes de guardar.
  - `paidAt` tiene prioridad sobre `paidOn`, aunque `paidOn` sigue siendo obligatorio. Una fecha `YYYY-MM-DD` guarda las 12:00 UTC. Otros valores se interpretan como fecha y hora; el día se deriva en UTC. Enviar ISO 8601 con zona horaria.
  - `receivingAccountId` es obligatorio si existe alguna cuenta activa que acepte el medio. La cuenta elegida debe estar activa, ser de la misma empresa y aceptar el medio. El campo `requiresAccount` del catálogo no interviene en esta decisión.
  - Los cargos adicionales usan el `code` de un tipo activo, normalizado a mayúsculas, con descripción e importe positivos.
  - `applicationKind` predeterminado: `PAYMENT`, que reduce el saldo. `DETRACTION` y `RENT_RECORD` guardan el registro sin cambiar la obligación.
  - Se permiten pagos parciales. Si un `PAYMENT` supera el saldo, el excedente debe ser exactamente igual a la suma de cargos adicionales; se aplica solo el saldo. Si el monto no supera el saldo, los cargos adicionales se guardan igualmente sin exigir esa igualdad.
  - La transacción bloquea la fila de la obligación. Si se envía `expectedBalance`, debe coincidir con el saldo actual.
  - El pago queda `CONFIRMED`. La obligación pasa a `PAID` si el saldo es cero o menor, a `PARTIAL` si hay algo aplicado, o permanece `PENDING`.
- **Idempotencia:** la clave se busca por empresa **después** de comprobar que la obligación admite pagos. Si el primer intento dejó la obligación `PAID`, el reintento devuelve 409 `INVALID_PAYMENT`. Si la obligación sigue abierta y existe la clave, devuelve el pago anterior con sus cargos y la obligación con pagos, cliente y documento. No compara el contenido del reintento ni comprueba que la clave corresponda a la misma obligación. Dos solicitudes simultáneas con la misma clave pueden terminar en 409 `CONFLICT`.
- **Respuesta:** `{ payment, obligation }`. En un pago nuevo, la obligación devuelta no incluye relaciones.
- **Errores:** 400 `INVALID_PAYMENT`; 404 `NOT_FOUND`; 409 `INVALID_PAYMENT` (obligación pagada, anulada o sin saldo, cliente distinto, excedente incorrecto); 409 `CURRENCY_MISMATCH`; 409 `STALE_BALANCE`; 409 `CONFLICT`.

##### POST /api/v1/collections/payments/:id/evidence

- **Propósito:** adjuntar el voucher o constancia de un pago.
- **Permiso:** `collections.manage`.
- **Ruta:** `id`, UUID del pago.
- **Cuerpo:** `multipart/form-data` con un archivo PDF, JPG, JPEG o PNG, máximo 10 MB y nombre de hasta 180 caracteres. Se validan extensión, firma y MIME; se admite `application/octet-stream`.
- **Reglas:** solo pagos `CONFIRMED`. Cada pago tiene una sola evidencia. Al reemplazarla se elimina primero el archivo anterior; si luego falla la actualización, el nuevo archivo también se elimina y la evidencia anterior puede perderse.
- **Respuesta:** pago presentado con `charges`.
- **Errores:** 400 `INVALID_FILE`; 404 `NOT_FOUND`; 409 `INVALID_PAYMENT`.

##### GET /api/v1/collections/payments/:id/evidence

- **Propósito:** descargar la evidencia del pago.
- **Permiso:** `collections.view`.
- **Ruta:** `id`, UUID del pago. **Cuerpo:** ninguno.
- **Respuesta:** bytes con `Content-Type` almacenado, `Content-Disposition: attachment`, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
- **Errores:** 404 `NOT_FOUND` si no existe el pago o no tiene evidencia; 400 `INVALID_FILE`; 500 si falta el archivo físico.

##### GET /api/v1/collections/handovers

- **Propósito:** listar entregas de efectivo.
- **Permiso:** `collections.view`.
- **Query:** `companyId` opcional. **Cuerpo:** ninguno.
- **Respuesta:** arreglo de `CashHandover`, ordenado por `handedOverOn` descendente, con `amount` de dos decimales y `handedOverOn` como `YYYY-MM-DD`. Sin límite ni paginación.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/collections/handovers

- **Propósito:** registrar una entrega de efectivo.
- **Permiso:** `collections.manage`.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `handedOverOn` | `string` | Obligatorio | máx. 10 caracteres |
| `currency` | `string` | Obligatorio | valores: `PEN`, `USD` |
| `amount` | `string` | Obligatorio | longitud 1–16 |
| `handedByLabel` | `string` | Obligatorio | longitud 1–150 |
| `approvedByLabel` | `string` | Opcional | máx. 150 caracteres |
| `status` | `string` | Opcional | valores: `PENDING`, `APPROVED`, `REJECTED` |
| `observations` | `string` | Opcional | máx. 2000 caracteres |

- **Reglas:** el importe admite cero o más con hasta dos decimales; enviar punto decimal. Estado inicial `PENDING` si se omite. El mismo permiso permite crear directamente en `APPROVED` o `REJECTED`. `handedByLabel` y `approvedByLabel` son textos libres. Si `handedOverOn` está vacío, usa la fecha actual. No vincula la entrega con pagos ni con un empleado.
- **Respuesta:** entrega creada con el mismo formato del listado.
- **Errores:** 400 `INVALID_HANDOVER`; 403 `FORBIDDEN`; 409 `CONFLICT`.

##### GET /api/v1/collections/summary

- **Propósito:** obtener totales de facturación y cobranza por moneda.
- **Permiso:** `collections.view`. Sin `companyId`, un usuario que no sea administrador general necesita ese permiso en al menos una de sus empresas.
- **Query:** `companyId` opcional. **Cuerpo:** ninguno.
- **Respuesta:** `{ billedByCurrency, pendingByCurrency, collectedByCurrency, note }`. Los tres primeros son objetos `{ "PEN": "0.00", "USD": "0.00" }` con solo las monedas presentes. `billedByCurrency` suma documentos `ISSUED`; `pendingByCurrency` suma saldos de obligaciones no anuladas; `collectedByCurrency` suma pagos de tipo `PAYMENT`.
- **Errores:** 403 `FORBIDDEN`.

#### Personal: empleados

**Respuesta de empleado.** Los endpoints de lectura y escritura de empleados devuelven: `id`, `companyId`, `companyName`, `userId`, `documentType`, `documentNumber`, `firstName`, `paternalSurname`, `maternalSurname`, `lastName`, `birthDate`, `sex`, `personalEmail`, `personalPhone`, `corporateEmail`, `corporatePhone`, `address`, `addressSecondary`, `locationDepartment`, `locationProvince`, `locationDistrict`, `taxId`, `jobTitle`, `department`, `areaId`, `areaName`, `employmentStartDate`, `employmentType`, `workModality`, `workStartTime`, `workEndTime`, `nightShift`, `salaryAmount`, `salaryCurrency`, `schedule`, `employmentStatus`, `notes`, `hasPhoto`, `files`, `createdAt`.

- `birthDate` y `employmentStartDate`: `YYYY-MM-DD` o `null`. `workStartTime` y `workEndTime`: `HH:mm` o `null`.
- `schedule`: `null` o `{ days: [{ weekday, working, lunchStart, lunchEnd, shifts: [{ shiftNumber, start, end }] }] }`, tomado del horario activo más reciente.
- `files[]`: `{ id, originalName, mimeType, sizeBytes, createdAt }`, solo archivos no eliminados.
- `salaryAmount` y `salaryCurrency` son `null` si el usuario no tiene `employees.compensation.view` ni `employees.compensation.manage` en la empresa del empleado. Esta comprobación depende de los permisos asignados.
- La respuesta no incluye `markerColor` ni rutas de almacenamiento. Los datos se guardan en la tabla `employees`.

**Cuerpo de empleado (`EmployeeDto`)**, usado en creación y actualización:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `userId` | `string` | Opcional | UUID |
| `documentType` | `'DNI' \| 'CE'` | Obligatorio | valores: `DNI`, `CE` |
| `documentNumber` | `string` | Obligatorio | longitud 1–30 |
| `firstName` | `string` | Obligatorio | longitud 1–100 |
| `paternalSurname` | `string` | Obligatorio | máx. 80 caracteres |
| `maternalSurname` | `string` | Obligatorio | máx. 80 caracteres |
| `birthDate` | `string` | Opcional | fecha ISO 8601 |
| `sex` | `'M' \| 'F'` | Opcional | valores: `M`, `F` |
| `personalEmail` | `string` | Opcional | máx. 254 caracteres; correo válido |
| `corporateEmail` | `string` | Opcional | máx. 254 caracteres; correo válido |
| `personalPhone` | `string` | Opcional | máx. 30 caracteres |
| `corporatePhone` | `string` | Opcional | máx. 30 caracteres |
| `address` | `string` | Opcional | máx. 500 caracteres |
| `addressSecondary` | `string` | Opcional | máx. 500 caracteres |
| `locationDepartment` | `string` | Opcional | máx. 80 caracteres |
| `locationProvince` | `string` | Opcional | máx. 80 caracteres |
| `locationDistrict` | `string` | Opcional | máx. 80 caracteres |
| `taxId` | `string` | Opcional | patrón `/^\d{11}$/` |
| `jobTitle` | `string` | Obligatorio | longitud 1–120 |
| `department` | `string` | Opcional | máx. 120 caracteres |
| `areaId` | `string \| null` | Opcional | UUID |
| `employmentStartDate` | `string` | Opcional | fecha ISO 8601 |
| `employmentType` | `string` | Opcional | máx. 40 caracteres |
| `workModality` | `string` | Opcional | máx. 40 caracteres |
| `workStartTime` | `string` | Opcional | patrón `/^([01]\d\|2[0-3]):[0-5]\d$/` |
| `workEndTime` | `string` | Opcional | patrón `/^([01]\d\|2[0-3]):[0-5]\d$/` |
| `nightShift` | `boolean` | Opcional | — |
| `salaryAmount` | `string` | Opcional | patrón `/^\d+(\.\d{1,2})?$/` |
| `salaryCurrency` | `'PEN' \| 'USD'` | Opcional | valores: `PEN`, `USD` |
| `employmentStatus` | `'ACTIVE' \| 'INACTIVE' \| 'SUSPENDED' \| 'TERMINATED'` | Obligatorio | valores: `ACTIVE`, `INACTIVE`, `SUSPENDED`, `TERMINATED` |
| `notes` | `string` | Opcional | máx. 1000 caracteres |
| `schedule` | `ScheduleDto` | Opcional | valida objetos anidados |

`schedule` contiene `days`, arreglo obligatorio de días:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `weekday` | `number` | Obligatorio | mín. 1; máx. 7; entero |
| `working` | `boolean` | Obligatorio | — |
| `lunchStart` | `string` | Opcional | `HH:mm` 24 h |
| `lunchEnd` | `string` | Opcional | `HH:mm` 24 h |
| `shifts` | `ShiftDto[]` | Obligatorio | valida objetos anidados |

Cada turno:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `shiftNumber` | `1 \| 2` | Obligatorio | valores: `1`, `2` |
| `start` | `string` | Obligatorio | `HH:mm` 24 h |
| `end` | `string` | Obligatorio | `HH:mm` 24 h |

**Validaciones adicionales del servicio:**
- DNI: 8 dígitos. CE: 9 a 12 caracteres alfanuméricos tras recortar y convertir a mayúsculas. El documento es único por empresa y tipo.
- Nombres y apellidos admiten letras, espacios, apóstrofo, punto y guion. Se requiere al menos un apellido.
- `birthDate`: `YYYY-MM-DD`, no futura. Teléfonos: exactamente 9 dígitos si se informan. Correos se guardan en minúsculas.
- `workStartTime` y `workEndTime` se envían juntos o ninguno. Sin turno nocturno, la salida debe ser posterior a la entrada; con `nightShift: true` pueden cruzar la medianoche, pero no ser iguales.
- `salaryAmount` y `salaryCurrency` se envían juntos; el salario admite cero o más con hasta dos decimales.
- `schedule.days`, si se envía, debe tener los siete días, del 1 (lunes) al 7 (domingo), sin repetir. Día de descanso: sin turnos. Día laborable: uno o dos turnos que no se superpongan, cada uno con salida posterior a la entrada dentro del mismo día. El almuerzo requiere inicio y fin y no debe cruzarse con los turnos.
- `areaId` debe ser un área activa de la empresa. `userId` debe corresponder a un usuario existente con membresía activa en la empresa (el administrador general puede vincular cualquier usuario existente) y no estar vinculado a otro empleado.

##### GET /api/v1/employees

- **Propósito:** listar empleados no eliminados.
- **Permiso:** `staff.view` en el guard; el servicio comprueba `staff.view` o `employees.manage` en `companyId` o, si falta, en la empresa activa.
- **Query:** `companyId`, `q`, `status`, `areaId`, `page`, `pageSize`, todos opcionales. **Cuerpo:** ninguno.
- **Sin `page`:** devuelve un arreglo de hasta 200 empleados ordenado por `lastName` y `firstName`. Ignora `q`, `status`, `areaId` y `pageSize`.
- **Con `page`:** activa el modo paginado. `page` mínimo 1; `pageSize` entre 1 y 50, predeterminado 10. `q` busca en nombres, apellidos, documento, correos, cargo, empresa y área. `status`: `ACTIVE`, `INACTIVE`, `SUSPENDED`, `TERMINATED`; otros valores se ignoran. `areaId`: UUID del área o `none` para empleados sin área.
- **Respuesta paginada:** `{ items, total, page, pageSize, summary, chips, areas, areaSummary }`.
  - `summary`: `{ registered, active, inactive, companies }`, calculado sobre todas las empresas visibles, incluso si se indicó `companyId`.
  - `chips`: `{ all, active, inactive, suspended, terminated }`, con búsqueda y área, sin filtro de estado.
  - `areas[]`: hasta 200 áreas activas `{ id, name, companyId }`.
  - `areaSummary[]`: `{ areaId, name, companyId, total, active }`, incluidas áreas históricas y el grupo `Sin área`.
- **Errores:** 403 `FORBIDDEN`.

##### POST /api/v1/employees/bulk

- **Propósito:** activar o inactivar varios empleados.
- **Permiso:** `employees.manage` en el guard y en la empresa de cada empleado.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `ids` | `string[]` | Obligatorio | máx. 50 elementos; cada elemento UUID v4 |
| `employmentStatus` | `'ACTIVE' \| 'INACTIVE'` | Obligatorio | valores: `ACTIVE`, `INACTIVE` |

- **Reglas:** procesa cada ID por separado, sin transacción global. Admite un arreglo vacío. No restringe el estado anterior.
- **Respuesta:** `{ updated: string[], failed: [{ id, message }] }`, con éxito HTTP aunque algunos o todos fallen.
- **Errores:** 400 `BAD_REQUEST`; 403 `FORBIDDEN` del guard. Los errores individuales aparecen en `failed`.

##### POST /api/v1/employees/lookup/dni

- **Propósito:** consultar datos de una persona en el proveedor externo Factiliza para autocompletar el formulario.
- **Permiso:** `employees.manage`; el servicio lo exige en la empresa activa, salvo para el administrador general.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `documentNumber` | `string` | Obligatorio | patrón `/^\d{8}$/` |

- **Respuesta:** objeto normalizado con `source: "dni"`, `documentNumber`, `firstName`, `paternalSurname`, `maternalSurname`, `fullName`, `birthDate`, `sex`, `address`, `locationDepartment`, `locationProvince`, `locationDistrict`, `ubigeo`, `taxId`, `legalName`, `tradeName`, `taxpayerType`, `taxStatus`, `taxpayerCondition`, `retentionAgent`, `perceptionAgent`, `fuelPerceptionAgent`, `goodTaxpayer`. Salvo `source` y `documentNumber`, los campos son cadenas o `null`. En DNI, los campos desde `ubigeo` son `null`.
- **Reglas:** no crea un empleado. Registra auditoría con el documento enmascarado. Las consultas simultáneas del mismo documento comparten una sola petición. El servidor reintenta una vez ante timeout o indisponibilidad si queda tiempo.
- **Errores:** 400 `INVALID_DOCUMENT` o `BAD_REQUEST`; 403 `FORBIDDEN`; 404 `LOOKUP_NOT_FOUND`; 503 `LOOKUP_UNAVAILABLE`, `LOOKUP_LIMIT` o `LOOKUP_UNAUTHORIZED`; 504 `LOOKUP_TIMEOUT`.

##### POST /api/v1/employees/lookup/ruc

- **Propósito:** consultar un RUC en Factiliza.
- **Permiso:** igual que la consulta de DNI.
- **Parámetros:** ninguno.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `taxId` | `string` | Obligatorio | patrón `/^\d{11}$/` |

- **Respuesta:** misma estructura, con `source: "ruc"`. Completa `fullName`, `address`, ubicación, `ubigeo`, `taxId`, `legalName`, `tradeName` y los datos tributarios; los datos personales específicos del DNI quedan en `null`.
- **Errores:** iguales a la consulta de DNI.

##### GET /api/v1/employees/areas

- **Propósito:** listar áreas activas de una empresa.
- **Permiso:** `staff.view`; el servicio comprueba la empresa indicada.
- **Query:** `companyId`, obligatorio para usuarios que no sean administradores generales. Enviar siempre. **Cuerpo:** ninguno.
- **Respuesta:** arreglo `{ id, companyId, name, code }`, ordenado por nombre y creación, eliminando nombres duplicados sin distinguir mayúsculas.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/employees/:id

- **Propósito:** obtener la ficha de un empleado.
- **Permiso:** `staff.view`; servicio: `staff.view` o `employees.manage` en la empresa del empleado.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** empleado presentado.
- **Errores:** 404 `NOT_FOUND` si no existe o fue eliminado; 403 `FORBIDDEN`.

##### POST /api/v1/employees

- **Propósito:** crear un empleado y, opcionalmente, su horario semanal.
- **Permiso:** `employees.manage` en `companyId`. El salario solo se guarda si además tiene `employees.compensation.manage`; de lo contrario se ignora sin error.
- **Parámetros:** ninguno.
- **Cuerpo:** `EmployeeDto`.
- **Reglas:** asigna un color de marcador de una paleta de diez colores, prefiriendo uno no usado en la empresa. El empleado y el horario se guardan en operaciones separadas: si el horario es inválido, el empleado ya creado permanece.
- **Respuesta:** empleado presentado.
- **Errores:** 400 `INVALID_EMPLOYEE`, `INVALID_DOCUMENT`, `INVALID_AREA`, `INVALID_SCHEDULE`, `INVALID_SALARY`; 403 `FORBIDDEN`; 404 `NOT_FOUND` (usuario a vincular); 409 `DUPLICATE_EMPLOYEE`.

##### PATCH /api/v1/employees/:id

- **Propósito:** actualizar la ficha de un empleado.
- **Permiso:** `employees.manage` en la empresa actual y en la empresa enviada.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `EmployeeDto` completo; aunque es PATCH, exige todos los campos obligatorios del DTO.
- **Reglas:** funciona como reemplazo de la ficha. Omitir datos opcionales como fechas, sexo, correos, teléfonos, direcciones, ubicación, tipo de empleo, modalidad, horario general o notas los borra. Se conservan al omitirlos: `userId`, `taxId`, `department` y el horario semanal. `areaId` omitido se conserva solo si la empresa no cambia; `null` lo quita. Con permiso de remuneraciones, omitir el salario lo borra; sin ese permiso, el salario existente se conserva.
- Permite trasladar al empleado a otra empresa. Cada horario enviado marca los anteriores como `REPLACED` y crea uno `ACTIVE`, en una transacción separada de la actualización del empleado. Los cambios salariales se auditan.
- **Respuesta:** empleado presentado.
- **Errores:** 400 `INVALID_EMPLOYEE`, `INVALID_DOCUMENT`, `INVALID_AREA`, `INVALID_SCHEDULE`, `INVALID_SALARY`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_EMPLOYEE`.

##### DELETE /api/v1/employees/:id

- **Propósito:** eliminar lógicamente un empleado.
- **Permiso:** `employees.manage`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Reglas:** establece `deletedAt`; conserva `employmentStatus`, archivos y vínculo con el usuario. No hay endpoint para restaurarlo.
- **Respuesta:** `{ status: "deactivated" }`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/employees/:id/photo

- **Propósito:** subir o reemplazar la foto de perfil.
- **Permiso:** `employees.manage`.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `multipart/form-data` con una imagen JPEG, PNG o WebP de hasta 5 MB. El MIME declarado debe coincidir exactamente con la firma detectada: `image/jpeg`, `image/png` o `image/webp`.
- **Reglas:** guarda el archivo nuevo, actualiza el empleado y después elimina la foto anterior. El nombre se limpia y se limita a 120 caracteres.
- **Respuesta:** empleado presentado, obtenido con `get`, que requiere permiso de lectura de personal.
- **Errores:** 400 `INVALID_PHOTO`; 403 `FORBIDDEN` (puede ocurrir después de guardar si falta permiso de lectura); 404 `NOT_FOUND`.

##### DELETE /api/v1/employees/:id/photo

- **Propósito:** eliminar la foto de perfil.
- **Permiso:** `employees.manage`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** `{ status: "removed" }`, también si no había foto.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 400 `INVALID_PHOTO`.

##### GET /api/v1/employees/:id/photo

- **Propósito:** leer la foto de perfil.
- **Permiso:** `staff.view`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** bytes con el `Content-Type` de la imagen, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`. Sin `Content-Disposition`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 400 `INVALID_PHOTO`; 500 si falta el archivo físico.

##### GET /api/v1/employees/:id/files

- **Propósito:** listar los adjuntos del expediente del empleado.
- **Permiso:** `staff.view`.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** arreglo `{ id, originalName, mimeType, sizeBytes, createdAt }`, orden de creación ascendente.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/employees/:id/files

- **Propósito:** agregar un archivo al expediente.
- **Permiso:** `employees.manage`.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `multipart/form-data` con un archivo no vacío de hasta 10 MB. Formatos: PDF, DOCX, XLSX, ZIP, DOC, XLS, JPG, JPEG, PNG y WebP. Se valida por extensión y firma; el MIME declarado no se exige.
- **Reglas:** máximo 5 archivos activos por empleado. El conteo y la inserción no están bloqueados entre sí.
- **Respuesta:** lista actualizada completa de archivos.
- **Errores:** 400 `FILE_LIMIT` o `INVALID_FILE`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### DELETE /api/v1/employees/:id/files/:fileId

- **Propósito:** eliminar un archivo del expediente.
- **Permiso:** `employees.manage`.
- **Ruta:** `id` y `fileId`, UUID. **Cuerpo:** ninguno.
- **Reglas:** marca el registro con `deletedAt` y elimina el archivo físico.
- **Respuesta:** `{ status: "removed" }`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 400 `INVALID_PHOTO` si la ruta almacenada no es válida.

##### GET /api/v1/employees/:id/files/:fileId

- **Propósito:** descargar un archivo del expediente.
- **Permiso:** `staff.view`.
- **Ruta:** `id` y `fileId`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** bytes con `Content-Type`, `Content-Disposition: attachment`, `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 400 `INVALID_PHOTO`; 500 si falta el archivo físico.

#### Personal: planillas y caja chica

En esta subsección, **lectura de planillas** significa `@RequirePermission('employees.compensation.view', 'employees.compensation.manage')`, y **gestión de planillas** significa `@RequirePermission('employees.compensation.manage')`. El servicio repite la comprobación en la empresa correspondiente.

**Liquidación resumida:** `id`, `code`, `employeeId`, `employeeName`, `documentType`, `documentNumber`, `companyId`, `companyName`, `jobTitle`, `areaName`, `periodType`, `periodHalf`, `periodYear`, `periodMonth`, `currency`, `totalEarnings`, `totalDeductions`, `netAmount`, `paymentDate`, `paidOn`, `status`. Los importes son cadenas de dos decimales.

**Liquidación detallada:** la resumida más `periodStart`, `periodEnd`, `periodLabel`, `admissionDate`, `workSchedule`, `dailyRate`, `hourlyRate`, `observations`, `complementary`, `justification`, `paidAt`, `earnings` y `deductions`. Cada concepto de `earnings` o `deductions` contiene `id`, `description`, `quantity`, `unit`, `unitAmount`, `lineAmount` y `base` (texto descriptivo). `quantity`, `unitAmount`, `dailyRate` y `hourlyRate` se devuelven como `null` cuando su valor es cero o nulo. La nota de pago se guarda, pero no se incluye en esta respuesta.

**Filtros de liquidaciones**, todos opcionales:
- `companyId`: empresa; si falta, el permiso se comprueba en la empresa activa y los datos abarcan todas las empresas visibles.
- `periodYear`: entero mayor que 2000. El año 2000 se puede guardar, pero no se aplica como filtro.
- `periodMonth`: 1 a 12.
- `periodType`: `MONTHLY`, `BIWEEKLY`, `DAILY`, `HOURLY`, `SPECIAL`.
- `status`: `DRAFT`, `PENDING`, `PAID`, `VOID`. Sin un estado válido se excluyen las anuladas.
- `q`: búsqueda en nombre, documento, cargo o empresa guardados en la liquidación.
- Los filtros con valores no reconocidos se ignoran.

**Cuerpo de liquidación (`PayrollSettlementDto`)**, para crear y actualizar:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `employeeId` | `string` | Obligatorio | UUID |
| `periodType` | `'MONTHLY' \| 'BIWEEKLY' \| 'DAILY' \| 'HOURLY' \| 'SPECIAL'` | Obligatorio | valores: `MONTHLY`, `BIWEEKLY`, `DAILY`, `HOURLY`, `SPECIAL` |
| `periodYear` | `number` | Obligatorio | se convierte a Number; mín. 2000; máx. 2100; entero |
| `periodMonth` | `number` | Obligatorio | se convierte a Number; mín. 1; máx. 12; entero |
| `periodHalf` | `'FIRST' \| 'SECOND'` | Opcional | valores: `FIRST`, `SECOND` |
| `admissionDate` | `string` | Opcional | fecha ISO 8601 |
| `paymentDate` | `string` | Opcional | fecha ISO 8601 |
| `currency` | `'PEN' \| 'USD'` | Obligatorio | valores: `PEN`, `USD` |
| `workSchedule` | `string` | Opcional | máx. 300 caracteres |
| `dailyRate` | `string` | Opcional | máx. 20 caracteres |
| `hourlyRate` | `string` | Opcional | máx. 20 caracteres |
| `observations` | `string` | Opcional | máx. 2000 caracteres |
| `complementary` | `boolean` | Opcional | — |
| `justification` | `string` | Opcional | máx. 500 caracteres |
| `concepts` | `PayrollConceptDto[]` | Obligatorio | máx. 80 elementos; valida objetos anidados |
| `status` | `'DRAFT' \| 'PENDING'` | Opcional | valores: `DRAFT`, `PENDING` |

Cada elemento de `concepts`:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `conceptType` | `'EARNING' \| 'DEDUCTION'` | Obligatorio | valores: `EARNING`, `DEDUCTION` |
| `description` | `string` | Obligatorio | máx. 200 caracteres |
| `quantity` | `string` | Opcional | máx. 20 caracteres |
| `unit` | `string` | Opcional | máx. 40 caracteres |
| `unitAmount` | `string` | Opcional | máx. 20 caracteres |
| `lineAmount` | `string` | Obligatorio | máx. 20 caracteres |

**Reglas de liquidación:**
- El empleado debe pertenecer a la empresa y no estar eliminado. No se exige que esté `ACTIVE`.
- `BIWEEKLY` exige `periodHalf`: `FIRST` (días 1–15) o `SECOND` (día 16 al último). En los demás tipos, `periodHalf` se guarda como `null` y el rango es el mes completo.
- `complementary: true` exige `justification` y permite otra liquidación para el mismo periodo. Sin complementario, solo puede existir una liquidación no anulada por empresa, empleado, año, mes, tipo y quincena.
- Importes, cantidades y tarifas: cadenas no negativas con hasta dos decimales y punto decimal. Si `lineAmount` es vacío, `0` o `0.00`, y existen `quantity` y `unitAmount`, el importe se calcula multiplicándolos. Los conceptos con descripción vacía se descartan después de validarse.
- Neto = haberes − descuentos; no puede ser negativo. `PENDING` exige al menos un haber. Estado predeterminado: `DRAFT`.
- Fechas: el DTO acepta ISO 8601, pero el servicio concatena `T00:00:00.000Z`; enviar `YYYY-MM-DD`.
- Se guardan copias de los datos del empleado y la empresa. Si falta `admissionDate`, usa la fecha de ingreso; si falta `workSchedule`, usa el horario general del empleado. `dailyRate` y `hourlyRate` son informativos.

##### GET /api/v1/payroll/settlements

- **Propósito:** listar liquidaciones.
- **Permiso:** lectura de planillas.
- **Query:** filtros de liquidaciones, más `page` (mínimo 1, predeterminado 1) y `pageSize` (5, 10 o 20; cualquier otro valor usa 10). **Cuerpo:** ninguno.
- **Respuesta:** `{ items, total, page, pageSize, chips }`. `items` son liquidaciones resumidas, ordenadas por nombre del empleado y creación descendente. `chips`: `{ all, pending, paid, draft }`, calculado sin el filtro de estado y excluyendo anuladas.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/payroll/indicators

- **Propósito:** calcular indicadores de planillas.
- **Permiso:** lectura de planillas.
- **Query:** filtros de liquidaciones; `status` se ignora y siempre se excluyen las anuladas. **Cuerpo:** ninguno.
- **Respuesta:** `{ people, settlements, currencies }`. `people` es el número de empleados distintos. `currencies[]`: `{ currency, earnings, deductions, net, paid, pending, draft }`; los tres importes son cadenas y `paid`, `pending` y `draft` son cantidades de liquidaciones.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/payroll/employees

- **Propósito:** buscar empleados para preparar una liquidación.
- **Permiso:** lectura de planillas.
- **Query:** `companyId` y `q`, opcionales. `q` busca en nombres, apellidos, documento y cargo. **Cuerpo:** ninguno.
- **Respuesta:** hasta 20 objetos `{ id, companyId, companyName, fullName, documentType, documentNumber, jobTitle, areaName, employmentStartDate, salaryAmount, salaryCurrency, schedule }`. El salario se oculta según los permisos de cada empresa. `schedule` es texto con el horario general o `null`.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/payroll/settlements/:id

- **Propósito:** consultar una liquidación.
- **Permiso:** lectura de planillas.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** liquidación detallada.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/payroll/settlements

- **Propósito:** crear una liquidación.
- **Permiso:** gestión de planillas en `companyId`.
- **Parámetros:** ninguno.
- **Cuerpo:** `PayrollSettlementDto`.
- **Reglas:** genera el código `LIQ-<año>-<correlativo de 4 dígitos>` a partir del número de liquidaciones de la empresa y el año.
- **Respuesta:** liquidación detallada.
- **Errores:** 400 `INVALID_PERIOD`, `INVALID_SETTLEMENT`, `INVALID_AMOUNT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `DUPLICATE_SETTLEMENT` o `CONFLICT`.

##### PATCH /api/v1/payroll/settlements/:id

- **Propósito:** reemplazar el contenido de una liquidación editable.
- **Permiso:** gestión de planillas.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `PayrollSettlementDto` completo.
- **Reglas:** solo `DRAFT` y `PENDING`. No permite cambiar empresa ni empleado. Reemplaza todos los conceptos en una transacción y recalcula totales. Omitir `status` devuelve la liquidación a `DRAFT`.
- **Respuesta:** liquidación detallada.
- **Errores:** 400 `INVALID_PERIOD`, `INVALID_SETTLEMENT`, `INVALID_AMOUNT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `SETTLEMENT_LOCKED`, `DUPLICATE_SETTLEMENT`.

##### POST /api/v1/payroll/settlements/:id/pay

- **Propósito:** marcar una liquidación como pagada.
- **Permiso:** gestión de planillas.
- **Ruta:** `id`, UUID.
- **Cuerpo:**

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `paidOn` | `string` | Opcional | fecha ISO 8601 |
| `note` | `string` | Opcional | máx. 500 caracteres |

- **Reglas:** solo desde `PENDING` hacia `PAID`. `paidOn` predeterminado: día actual en `America/Lima`; enviar `YYYY-MM-DD`. Guarda `paidAt`, usuario y nota. Es un registro interno; no ejecuta una transferencia bancaria. La comprobación y la actualización no usan bloqueo.
- **Respuesta:** liquidación detallada.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `INVALID_STATUS`.

##### POST /api/v1/payroll/settlements/:id/void

- **Propósito:** anular una liquidación.
- **Permiso:** gestión de planillas.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Reglas:** cualquier estado distinto de `VOID`, incluido `PAID`, pasa a `VOID` y guarda `voidedAt`. No recibe motivo ni revierte movimientos externos.
- **Respuesta:** liquidación detallada.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`; 409 `INVALID_STATUS`.

##### GET /api/v1/payroll/settlements/:id/pdf

- **Propósito:** generar el PDF de la liquidación.
- **Permiso:** lectura de planillas.
- **Ruta:** `id`, UUID. **Cuerpo:** ninguno.
- **Respuesta:** PDF A4 `application/pdf`, descargado como `<code>.pdf`, con `Cache-Control: private, no-store`. Incluye datos del trabajador, periodo, haberes, descuentos, neto, observaciones y espacios impresos para firmas. Disponible en cualquier estado.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/payroll/personnel-export

- **Propósito:** exportar el directorio de personal a Excel.
- **Permiso:** cualquiera de `staff.view`, `employees.manage`, `employees.compensation.view`, `employees.compensation.manage`, en la empresa activa.
- **Parámetros y cuerpo:** ninguno. Requiere las cabeceras CSRF y de origen por ser POST.
- **Alcance:** todos los empleados no eliminados de las empresas visibles, sin filtro por empresa.
- **Respuesta:** XLSX `directorio_personal_<YYYY-MM-DD>.xlsx`, con tipo `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. Columnas: Nombre, Documento, Empresa, Área, Cargo, Vínculo, Modalidad, Estado, Correo, Teléfono, Fecha de ingreso, Dirección, Dirección 2. No incluye salarios.
- **Errores:** 403 `FORBIDDEN`.

##### GET /api/v1/payroll/cash-box/defaults

- **Propósito:** obtener valores sugeridos para un requerimiento de caja chica.
- **Permiso:** lectura de planillas.
- **Query:** `companyId` obligatorio. **Cuerpo:** ninguno.
- **Respuesta:** `{ requestNumber, administrativeUnit, fundResponsible }`. Reutiliza unidad y responsable del último requerimiento y sugiere el siguiente número del año con formato `<nn>-<año>`.
- **Errores:** 400 `INVALID_COMPANY`; 403 `FORBIDDEN`.

**Cuerpo de caja chica (`CashBoxRequestDto`)**, para previsualizar y crear:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `companyId` | `string` | Obligatorio | UUID |
| `requestNumber` | `string` | Opcional | máx. 40 caracteres |
| `administrativeUnit` | `string` | Obligatorio | máx. 200 caracteres |
| `fundResponsible` | `string` | Obligatorio | máx. 200 caracteres |
| `requestDate` | `string` | Obligatorio | fecha ISO 8601 |
| `periodLabel` | `string` | Obligatorio | máx. 80 caracteres |
| `requestDescription` | `string` | Obligatorio | máx. 300 caracteres |
| `items` | `CashBoxItemDto[]` | Obligatorio | máx. 200 elementos; valida objetos anidados |

Cada elemento de `items`:

| Campo | Tipo | Uso | Validación DTO |
|---|---|---|---|
| `settlementId` | `string` | Opcional | UUID |
| `expenseType` | `string` | Obligatorio | máx. 120 caracteres |
| `periodLabel` | `string` | Obligatorio | máx. 80 caracteres |
| `detail` | `string` | Obligatorio | máx. 300 caracteres |
| `documentNumber` | `string` | Opcional | máx. 40 caracteres |
| `amount` | `string` | Obligatorio | máx. 20 caracteres |

El servicio exige al menos un ítem. Los importes admiten cero o más con hasta dos decimales. Las liquidaciones vinculadas deben pertenecer a la misma empresa y tener una sola moneda entre ellas; no se comprueba su estado ni que el importe coincida con la liquidación. La moneda resultante es la de esas liquidaciones o `PEN`. Si falta `requestNumber`, se genera uno; se guarda en mayúsculas. El DTO no exige que los textos obligatorios tengan contenido después de recortar espacios.

**Respuesta de previsualización:** `{ companyName, requestNumber, administrativeUnit, fundResponsible, requestDate, periodLabel, requestDescription, totalAmount, currency, items }`. Cada ítem: `{ settlementId, expenseType, periodLabel, detail, documentNumber, amount }`.

##### POST /api/v1/payroll/cash-box/preview

- **Propósito:** validar y calcular un requerimiento sin guardarlo.
- **Permiso:** lectura de planillas.
- **Parámetros:** ninguno. Requiere CSRF y origen por ser POST.
- **Cuerpo:** `CashBoxRequestDto`.
- **Respuesta:** previsualización.
- **Errores:** 400 `INVALID_CASHBOX`, `INVALID_AMOUNT`; 403 `FORBIDDEN`; 404 `NOT_FOUND`.

##### POST /api/v1/payroll/cash-box

- **Propósito:** guardar un requerimiento de caja chica.
- **Permiso:** gestión de planillas.
- **Parámetros:** ninguno.
- **Cuerpo:** `CashBoxRequestDto`. Enviar `requestDate` como `YYYY-MM-DD`.
- **Reglas:** guarda el requerimiento y sus ítems con estado predeterminado `ISSUED`. El número es único por empresa. No cambia el estado de las liquidaciones vinculadas.
- **Respuesta:** `{ id, ...previsualización }`. Conservar `id` para descargar el Excel.
- **Errores:** los de la previsualización, más 409 `CONFLICT` por número duplicado.

##### GET /api/v1/payroll/cash-box/:id/xlsx

- **Propósito:** descargar un requerimiento de caja chica en Excel.
- **Permiso:** lectura de planillas.
- **Ruta:** `id`, UUID del requerimiento. **Cuerpo:** ninguno.
- **Respuesta:** XLSX `requerimiento_caja_chica_<número>.xlsx`, con `Content-Disposition: attachment` y `Cache-Control: private, no-store`. Incluye el logotipo de la empresa si está disponible; si no puede leerlo, genera el archivo sin logotipo.
- **Errores:** 403 `FORBIDDEN`; 404 `NOT_FOUND`.

#### Resumen de estados y transiciones

| Entidad | Estados y comportamiento implementado |
|---|---|
| Documento interno | Se crea como `ISSUED`. No hay endpoint en estos módulos para anularlo o editar su contenido. |
| Comprobante emitido | Inicial: `DRAFT`, `PENDING_COMPLETE`, `PENDING_ATTACHMENT`, `OBSERVED` o `ANNULLED`. El cambio manual permite cualquiera de esos estados y `COMPLETE`, con las validaciones de adjunto y motivo. Subir un adjunto lleva a `COMPLETE`, salvo `DRAFT` y `OBSERVED`; `ANNULLED` rechaza adjuntos. Retirar el adjunto de `COMPLETE` o `REGISTERED` lleva a `PENDING_ATTACHMENT`. |
| Comprobante recibido | Inicial `DRAFT` o `REGISTERED`. No hay edición ni cambio posterior. |
| Entrega de documento | `PENDING`, `SENT`, `NOT_APPLICABLE`, intercambiables manualmente. |
| Obligación | `PENDING` → `PARTIAL` → `PAID`, o directamente `PENDING` → `PAID`. El código reconoce `VOIDED` al leer y al bloquear pagos, pero estos módulos no exponen una operación para anular obligaciones. |
| Pago | Se crea `CONFIRMED`. No hay reversión, anulación ni reembolso. |
| Entrega de efectivo | Se crea como `PENDING`, `APPROVED` o `REJECTED`. No hay transición posterior. |
| Empleado | `ACTIVE`, `INACTIVE`, `SUSPENDED`, `TERMINATED`, sin restricciones entre ellos. El cambio masivo solo asigna `ACTIVE` o `INACTIVE`. DELETE establece `deletedAt`. |
| Horario semanal | `ACTIVE` → `REPLACED` al guardar un horario nuevo. |
| Liquidación | `DRAFT` ↔ `PENDING` mediante actualización; `PENDING` → `PAID`; `DRAFT`, `PENDING` o `PAID` → `VOID`. `PAID` y `VOID` no se editan. |
| Caja chica | Se crea con el valor predeterminado `ISSUED`. No hay otros cambios expuestos. |

#### Funciones transversales para la aplicación móvil

##### Carga de archivos

- **Existe:** cuatro cargas `multipart/form-data`: adjunto de comprobante emitido, evidencia de pago, foto de empleado y archivo del expediente. Cada controlador llama a `request.file()` y procesa **el primer archivo** de la solicitud. El nombre del campo multipart es libre; el frontend web usa `file`, y `photo` para la foto de perfil. En Flutter, enviar un solo archivo por solicitud con `MultipartFile`, indicando nombre de archivo con extensión y tipo MIME.
- El límite global de multipart es 10 MB por archivo y 3 archivos por solicitud. Los archivos se almacenan en el sistema de archivos del servidor: finanzas en el directorio configurado como `companyFilesDir` y personal en `employeeFilesDir`.
- Si falta el archivo, el controlador devuelve 400 `INVALID_FILE` o `INVALID_PHOTO`. La biblioteca multipart define errores propios para solicitudes que no son multipart y archivos que exceden el límite global. Esos errores no son `AppError`, `HttpException` ni errores conocidos de Prisma, por lo que el filtro global los clasifica como 500 `INTERNAL_ERROR` cuando llegan a él.
- Todas las descargas requieren la cookie de sesión y envían `Cache-Control: private, no-store`. En Flutter, descargar los bytes con el mismo cliente autenticado y mostrarlos con `Image.memory` o guardarlos temporalmente.
- **Pendiente:** carga múltiple en una solicitud, carga reanudable o por partes, URL firmadas, compresión o miniaturas, análisis antivirus, adjuntos para comprobantes recibidos, entregas de efectivo, liquidaciones y caja chica.

##### Fotos

- **Existe:** foto de perfil del empleado (JPEG, PNG, WebP, hasta 5 MB), imágenes como archivos del expediente y fotos JPEG o PNG como evidencia de pago. La ficha indica `hasPhoto`.
- **Pendiente:** imágenes como documento final de un comprobante emitido, que solo acepta PDF o Word; formato HEIC/HEIF habitual en iOS, que debe convertirse en el dispositivo; captura verificada desde cámara, marcas de agua y lectura de metadatos EXIF.

##### Evidencias

- **Existe:** una evidencia opcional por pago confirmado, cargada en una segunda solicitud después de registrar el pago. El comprobante emitido tiene un documento final vigente con versiones anteriores conservadas. El expediente del empleado admite hasta cinco archivos.
- **Pendiente:** eliminar la evidencia de un pago sin reemplazarla, varias evidencias por pago, firma digital o manuscrita del cliente o trabajador, y constancia de entrega de documentos con evidencia. El PDF de liquidación solo imprime espacios para firmas.

##### Códigos QR

- **Existe:** ninguno de los dos módulos genera, lee ni valida códigos QR o de barras.
- **Pendiente:** QR de comprobantes, cobros con Yape o Plin mediante QR, identificación de clientes o empleados por QR y verificación de documentos escaneados.

##### Geolocalización

- **Existe:** `GET /api/v1/collections/customers/:id/account` devuelve la dirección del cliente y un enlace de Google Maps construido con la latitud y longitud almacenadas. El contexto de pago y los periodos devuelven zonas como texto. El empleado tiene dirección, departamento, provincia y distrito. Al crear un empleado se le asigna `markerColor`, pero las respuestas de este módulo no lo devuelven.
- **Pendiente:** capturar la ubicación del dispositivo al cobrar, subir evidencia o entregar documentos; coordenadas separadas en la respuesta de cobranza; rutas de cobranza, geocercas y seguimiento de personal dentro de estos módulos. El esquema contiene `TechnicianLocationReport`, relacionado con empleados, que se utiliza desde otros módulos fuera de este alcance.

##### Asistencia

- **Existe:** configuración del horario general, turno nocturno y horario semanal con hasta dos turnos por día y almuerzo. Las liquidaciones aceptan conceptos manuales de haberes y descuentos.
- **Pendiente:** marcación de entrada y salida, control de tardanzas, ausencias, vacaciones, licencias, horas extra y cálculo automático de planillas a partir de asistencia.

##### Trabajo sin conexión y sincronización

- **Existe:** `idempotencyKey` opcional de tipo UUID en la creación de comprobantes emitidos, documentos internos y pagos. `expectedBalance` permite detectar que el saldo cambió antes de aplicar un pago. Los comprobantes y las liquidaciones admiten borradores guardados en el servidor. Fuera de estos módulos, identidad ofrece `/api/v1/form-drafts/:formKey` para borradores privados de formularios.
- **Limitaciones:** la idempotencia no compara el contenido; el reintento de un pago que saldó la obligación devuelve 409; las cargas de archivos no tienen clave de idempotencia. No hay control de versiones para editar empleados o liquidaciones.
- **Pendiente:** descarga inicial para uso offline, sincronización incremental por cursor o fecha, envío por lotes, resolución de conflictos, registro de dispositivos y notificaciones de cambios. Una cola local en Flutter tendría que implementar por su cuenta el almacenamiento, los reintentos y la verificación posterior de cada operación.

##### Autoservicio del trabajador

- **Existe:** el empleado puede vincularse a un usuario mediante `userId`.
- **Pendiente:** endpoints para que el trabajador consulte su propia ficha, horario o liquidaciones sin permisos administrativos de personal. Todos los endpoints de estos módulos requieren permisos de gestión o consulta administrativa.

#### Matriz de finanzas y personal

| Capacidad | Estado actual | Pendiente para móvil |
|---|---|---|
| Registro de cobros en campo | Implementado: búsqueda de clientes, contexto de pago, cobro parcial o total y evidencia | Cobro distribuido entre varias obligaciones, reversión y ubicación del cobro |
| Reintento seguro de cobros | Parcial: `idempotencyKey` y `expectedBalance` | Respuesta idempotente cuando el pago original ya saldó la deuda; comparación del contenido repetido |
| Sincronización offline | No implementada | API de sincronización incremental, lotes y resolución de conflictos |
| Emisión electrónica | Bloqueada; estado fijo `blocked: true` | Integración y habilitación con proveedor |
| Documento final de comprobante emitido | PDF, DOC y DOCX | Adjuntar fotografías tomadas con el teléfono |
| Comprobantes recibidos | Registro y consulta | Edición, cambio de estado, adjuntos e idempotencia |
| Edición de comprobantes emitidos | Solo cambio de estado, entrega y adjuntos | Edición del contenido de borradores |
| Anulación de comprobantes y deuda | El cambio de estado no modifica la obligación | Anulación coordinada de documento y obligación |
| Entrega de documentos | Registro manual de estado | Envío automático, firma o evidencia de recepción |
| Entregas de efectivo | Creación y listado | Flujo de aprobación posterior, vínculo con cobros y cobrador, idempotencia |
| Códigos QR | No implementados | Generación y lectura de QR para cobros, clientes o empleados |
| Geolocalización de cobranza | Solo enlace de lectura a la ubicación del cliente | Captura de coordenadas y rutas |
| Autoservicio del empleado | No implementado | Consulta de ficha, horario y boletas propias |
| Asistencia | Solo horarios configurados | Marcaciones, incidencias e integración con planillas |
| Actualización parcial de empleados | PATCH exige la ficha completa | Actualización parcial real y guardado atómico del empleado con su horario |
| Liquidaciones y caja chica | Creación, consulta, pago o anulación según entidad, PDF y XLSX | Idempotencia, comprobantes de pago, firma del trabajador, listado y detalle JSON de requerimientos de caja chica |
| Carga de archivos | Un archivo por solicitud, hasta 10 MB (5 MB en foto de perfil) | Cargas reanudables, múltiples e idempotentes; soporte HEIC |
| Paginación | Disponible en comprobantes, empleados y liquidaciones | Paginación unificada para documentos, obligaciones, periodos, historiales y entregas de efectivo |

### Actividad, notificaciones, recordatorios y plataforma para la integración móvil

Documentación verificada directamente sobre el código fuente del árbol de trabajo actual, incluidos los cambios locales sin confirmar. Las rutas de archivos son relativas a la raíz del repositorio. Esta sección describe primero el comportamiento implementado y, más adelante, los requisitos documentados para la aplicación móvil.

Inventario del alcance:

| Área | Endpoints | Archivos principales |
| --- | ---: | --- |
| Actividades | 15 | `backend/src/modules/activities/` |
| Notificaciones de usuario | 5 | `backend/src/modules/notifications/` |
| Recordatorios a clientes y sesiones de WhatsApp | 14 | `backend/src/modules/reminders/` |
| Reportes | 0 | `backend/src/modules/reports/` existe y está vacío |
| Salud | 2 | `backend/src/platform/health/` |
| Mensajería, colas, caché y worker | 0 | Procesos internos, sin API HTTP |

Total: 36 endpoints. Los servicios de estos módulos consultan Prisma directamente; no tienen repositorios intermedios.

#### Convenciones comunes de la API

**Prefijo y formato.** El prefijo se construye con `API_PREFIX` y `API_VERSION` (`backend/src/bootstrap/configure-app.ts`); `backend/.env.example` usa `api` y `v1`, de ahí `/api/v1`. Las respuestas exitosas devuelven directamente el objeto o arreglo del servicio, sin envoltorio global. Por defecto de NestJS, los POST responden 201 y el resto 200, incluido DELETE; ninguno de estos controladores cambia ese comportamiento. Los instantes `DateTime` se serializan como ISO 8601.

**Autenticación y cabeceras.** `SessionGuard` es global (`backend/src/modules/identity/presentation/session.guard.ts`).

| Cabecera | Uso |
| --- | --- |
| `Cookie: hisp_session=...` | Obligatoria en todos los endpoints protegidos. La sesión se obtiene tras `POST /api/v1/auth/login` y `POST /api/v1/auth/verification`, que también emite la cookie `hisp_csrf`. Ambas cookies usan `SameSite=Lax` y, en producción, `Secure`; la de sesión es `HttpOnly`. |
| `x-csrf-token` | Obligatoria en POST, PUT, PATCH y DELETE protegidos. Su valor es el de la cookie `hisp_csrf`. |
| `Origin` o `Referer` | Obligatorio en las mismas mutaciones. Se usa `Origin` y, si falta, el origen de `Referer`. Debe pertenecer a los orígenes CORS configurados; fuera de producción, `localhost` y `127.0.0.1` con igual protocolo y puerto son equivalentes. |
| `Content-Type: application/json` | Para cuerpos JSON. |
| `X-Request-Id` | Opcional. Si es un UUID válido se reutiliza; en otro caso se genera uno. La respuesta lo devuelve en `x-request-id`. No actúa como clave de idempotencia. |
| `User-Agent` | Opcional. Se normaliza y se guarda en la auditoría de actividades y recordatorios. |

CORS permite `Content-Type`, `Authorization`, `X-Request-Id` y `X-CSRF-Token`, pero `SessionGuard` solo autentica mediante la cookie `hisp_session`. No existe autenticación Bearer implementada en ese guard. Flutter debe conservar y reenviar las cookies y enviar un `Origin` permitido en las mutaciones. Esto incluye los POST de solo consulta, como las vistas previas y el conteo de destinatarios.

**Validación.** `ValidationPipe` usa `whitelist`, `forbidNonWhitelisted` y `transform`, sin conversión implícita. Una propiedad no declarada en un DTO produce 400. Los campos con `@IsOptional()` aceptan omisión y también `null` en la validación del DTO; enviar `null` a un campo que la base exige puede terminar en error interno. Los parámetros de consulta de estos controladores se leen como cadenas individuales, sin DTO, por lo que solo se validan donde el servicio lo indica. Los identificadores de ruta usan `ParseUUIDPipe`. El cuerpo JSON admite hasta 1 048 576 bytes.

**Errores.** Formato: `{ "error": { "code": "...", "message": "...", "correlationId": "..." } }`.

| HTTP | Código | Causa común |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | DTO inválido, propiedad desconocida o UUID de ruta inválido. |
| 401 | `UNAUTHENTICATED` | Falta la cookie, o la sesión es inválida, expirada o revocada. |
| 403 | `CSRF_REJECTED` | Origen o token CSRF inválido. |
| 403 | `FORBIDDEN` | Permiso insuficiente o empresa no autorizada. |
| 404 | `NOT_FOUND` | Registro inexistente o fuera del alcance, según el endpoint. |
| 409 | `CONFLICT` | Prisma P2002 (unicidad) o P2003 (clave foránea). |
| 429 | `TOO_MANY_REQUESTS` | Límite de solicitudes HTTP. `RATE_LIMIT_MAX` y `RATE_LIMIT_WINDOW_SECONDS` lo configuran; el archivo de ejemplo usa 100 por 60 segundos. Las rutas que empiezan por `/api/v1/health` están exentas. |
| 500 | `INTERNAL_ERROR` | Error no controlado, por ejemplo una fecha imposible o un `companyId` de consulta que no es UUID. |

**Permisos y multiempresa.** `backend/src/modules/identity/domain/authorization.ts`:

- El guard evalúa `@RequirePermission(...)` sobre la empresa activa de la sesión (`actor.activeCompanyId`). Si hay varios permisos, basta con tener uno. La empresa activa se cambia con `POST /api/v1/auth/company`.
- Los permisos provienen de roles y concesiones directas de la empresa, del administrador general global y de concesiones directas globales.
- El administrador general global sin `scopedAccess` accede a todas las empresas, aunque sigue necesitando que sus concesiones incluyan el permiso.
- Una cuenta con `scopedAccess` solo tiene permisos en empresas donde es miembro. Para estas cuentas, el guard revisa además `companyId`, `company_id`, `defaultCompanyId`, `activeCompanyId` y `companyIds` en ruta, consulta y cuerpo (primer nivel), y exige acceso y permiso en cada empresa indicada.
- Los permisos `mobile.*` no sustituyen los permisos de actividades, notificaciones ni recordatorios, y estos controladores no comprueban el enrolamiento del dispositivo.

En lo sucesivo, «sin cuerpo» significa que el endpoint no lee un cuerpo de solicitud. Salvo salud, todos los endpoints requieren las cabeceras comunes descritas arriba.

#### Actividades

Fuente: `backend/src/modules/activities/activities.controller.ts`, `activities.dto.ts`, `activities.service.ts` y `activities.dispatcher.ts`. Tablas: `activities`, `activity_recipients`, `activity_segments`, `activity_channels`, `activity_reminders` y `activity_notification_deliveries`.

##### Reglas de acceso y alcance

- Las lecturas requieren `@RequirePermission('notifications.view')`. Crear, editar, cambiar estado y eliminar requieren `@RequirePermission('notifications.manage')`.
- Cuando se indica una empresa concreta, el servicio exige pertenencia a esa empresa (o ser administrador general) y el mismo permiso en ella. Si falla: 403 `FORBIDDEN`, «No tiene acceso al centro de actividad de esta empresa.».
- Sin `companyId`, las consultas abarcan todas las empresas para el administrador general y, para los demás, todas las empresas de sus membresías. No se limitan automáticamente a la empresa activa ni comprueban el permiso por cada empresa de esa lista.
- Salvo la bandeja personal, las actividades no se filtran por creador, destinatario o técnico asignado.
- Las actividades con `deletedAt` quedan excluidas de las consultas.

##### Estructuras de respuesta

**Actividad resumida** (`presentCalendar`), usada por listado y calendario:

| Campo | Tipo y significado |
| --- | --- |
| `id` | UUID. En ocurrencias repetidas del calendario: `<uuid>::<YYYY-MM-DD>`. |
| `date`, `time` | `YYYY-MM-DD` y `HH:mm` en UTC−5. `time` es `""` si es de todo el día. |
| `title` | string. |
| `category` | `manual`, `internal`, `payment`, `contract` o `service`. |
| `entity` | Nombres de los destinatarios cargados, unidos por coma; si no hay, `sourceRecordLabel` o «Sin destinatario». |
| `company` | Nombre comercial o razón social. |
| `owner` | Etiqueta del área responsable o «Sin área». |
| `status` | Estado visual: `pending`, `progress`, `done`, `overdue`. `DONE` y `CANCELLED` se muestran como `done`. Una actividad `PENDING` o `IN_PROGRESS` se muestra `overdue` si pasó su inicio, o el fin del día si dura todo el día. |
| `source` | Etiqueta del módulo de origen o «Programación manual». |
| `desc` | Descripción o «Sin descripción adicional». |
| `priority` | `LOW`, `NORMAL`, `HIGH`, `URGENT`. |
| `recipients` | Arreglo de nombres. En listado y calendario se cargan como máximo los 20 primeros destinatarios. |
| `channels` | Arreglo con `Sistema` y/o `Correo electrónico`, solo canales habilitados. |
| `lead` | Minutos de anticipación distintos, tomados de todos los recordatorios cargados. |
| `allDay` | boolean. |
| `auto` | `false` para actividades almacenadas; `true` para eventos automáticos del calendario. |
| `sourceModule`, `sourceRecordId` | Módulo y UUID del registro vinculado, o `null`. |

**Actividad detallada** (`presentDetail`): todos los campos anteriores, con todos los destinatarios, más:

- `companyId`, `timezone`, `recurrenceRule`, `recurrenceUntil` (fecha o `null`), `responsibleAreaId`, `audienceType`, `recipientMode`, `segmentResolution`, `sourceScope`.
- `sourceFilters`, `recipientFilters`: objetos que conservan solo valores de tipo string.
- `emailSubject`, `dbStatus` (estado real almacenado), `createdAt`, `updatedAt`.
- `recipientsDetail[]`: registro completo de destinatario: `id`, `activityId`, `recipientType`, `recipientId`, `displayName`, `email`, `roleLabel`, `areaLabel`, `deliveryStatus`, `readAt`, `createdAt`.
- `reminders[]`: registros completos `id`, `activityId`, `leadMinutes`, `scheduledAt`, `status`, `createdAt`, ordenados por `leadMinutes`.
- `segments[]`: registros completos `id`, `activityId`, `targetType`, `module`, `scopeType`, `filtersJson`.
- `deliveries[]`: hasta 100 entregas ordenadas por `scheduledAt`, con la estructura completa indicada en el endpoint de entregas, sin relaciones incluidas.

Para Flutter, usar `dbStatus` al editar, porque el `status` visual agrupa y recalcula estados. La respuesta resumida no incluye `companyId`.

**Destinatario de búsqueda o segmento:** `{ recipientType, recipientId, displayName, email, roleLabel, areaLabel }`. `recipientId` es el ID de empleado, cliente o proveedor; para `STAFF` no es el ID de usuario. En proveedores, `areaLabel` es `null` en la búsqueda y se omite en los segmentos.

##### Filtros de segmentos

Los filtros son objetos sin esquema interno validado. El valor `all` desactiva el filtro correspondiente, salvo que se indique otra cosa.

| Audiencia o módulo | Filtros reconocidos |
| --- | --- |
| Destinatarios `STAFF` | `status` (estado laboral en mayúsculas; por defecto `ACTIVE`), `area` (nombre exacto del área o departamento), `role` (coincidencia parcial en el cargo). |
| Destinatarios `CUSTOMER` | `district` (igualdad sin distinguir mayúsculas), `type` (tipo de cliente, parcial), `service` y `plan` (deben cumplirse en un mismo servicio). `service` traduce `Activo`, `Suspendido` y `Pendiente de instalación` a `ACTIVE`, `SUSPENDED` y `PENDING`. |
| Destinatarios `SUPPLIER` | `status` (`Activo` se convierte en `ACTIVE`; otros valores se usan tal cual), `service` (tipo de servicio del proveedor, parcial). |
| Destinatarios `EXTERNAL` o `MODULE` | Sin resultados. |
| Módulo `clients` | `q` (nombre, código, documento), `district`, `type`. |
| Módulo `contracts` | `q` (número o contraparte), `status`. |
| Módulo `suppliers` | `q` (razón social, nombre comercial, código), `status`. Cualquier `status` distinto de vacío o `all` filtra por `ACTIVE`. |
| Módulo `workorders` | `q` (título, código), `status`. |
| Módulo `nodes` | `q` (nombre, código), `district`, `type`, `status`. Tipos: `Principal`→`PRIMARY`, `Distribución`→`DISTRIBUTION`, `Acceso`→`ACCESS`. Estados: `Operativo`→`ACTIVE`, `Alerta`→`WARNING`, `Fuera de servicio`→`INACTIVE`. |
| Módulo `billing` | `status`, convertido a mayúsculas. Ignora `q`. |

##### Programación y recurrencia

- Las fechas y horas se interpretan siempre en UTC−5. El cliente debe enviar `YYYY-MM-DD` y `HH:mm`; el DTO solo limita la longitud y no comprueba el formato. Una fecha inválida puede producir 500.
- `timezone` se almacena (por defecto `America/Lima`) y no modifica el cálculo, que usa UTC−5. No forma parte de los campos editables.
- Recurrencias: `NONE`, `DAILY` (1 día), `WEEKLY` (7), `BIWEEKLY` (14), `MONTHLY`, `YEARLY` y `CUSTOM`. `CUSTOM` se calcula igual que semanal.
- La expansión llega hasta `recurrenceUntil` inclusive o, si no existe, hasta 366 días después del inicio, con un máximo de 400 iteraciones.
- Anticipaciones: con hora, `0`, `10`, `30`, `60` y `1440` minutos; todo el día, `0` y `1440`. Otros enteros no negativos se descartan silenciosamente; se eliminan duplicados y se ordenan.
- Se crea un recordatorio por ocurrencia y anticipación, y una entrega por cada combinación de recordatorio, destinatario y canal. Se omiten los envíos anteriores a más de 60 segundos respecto del momento actual. Un arreglo `leadMinutes` vacío crea la actividad sin recordatorios.
- Cada entrega recibe una `idempotencyKey` única: SHA-256 de actividad, destinatario, canal, anticipación y fecha programada.

##### Endpoints de consulta de actividades

###### GET /api/v1/activities

- **Propósito:** listar actividades almacenadas.
- **Permisos:** `notifications.view`.
- **Query:** `companyId` opcional; `status` opcional, igualdad exacta con el estado almacenado (`PENDING`, `IN_PROGRESS`, `DONE`, `CANCELLED`, `OVERDUE`), sin validación de enum; `q` opcional, búsqueda sin distinguir mayúsculas en título, descripción y etiqueta del registro vinculado.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo de actividades resumidas, ordenado por `startAt` descendente, máximo 200. No hay paginación.
- **Errores:** 403 si la empresa indicada no está autorizada.

###### GET /api/v1/activities/areas

- **Propósito:** listar áreas activas de una empresa.
- **Permisos:** `notifications.view`.
- **Query:** `companyId`, obligatorio en la práctica; si falta, el servicio responde 403.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo `{ id, companyId, name, code }`, ordenado por `name`.
- **Errores:** 403 `FORBIDDEN`.

###### GET /api/v1/activities/inbox

- **Propósito:** bandeja personal de avisos de actividades por el canal del sistema.
- **Permisos:** `notifications.view`.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** `{ unread, items[] }`. Cada elemento: `id` (ID de la entrega), `activityId`, `title`, `description`, `startAt`, `allDay`, `sentAt`, `readAt`.
- **Reglas:** solo entregas `SYSTEM` en estado `SENT` de actividades no eliminadas dentro del alcance del usuario. El destinatario debe ser `STAFF` y coincidir con algún empleado vinculado al usuario o con el correo del usuario. Devuelve las 40 más recientes por `sentAt`. `unread` cuenta únicamente entre esas 40.
- **Errores:** solo los comunes.

###### PATCH /api/v1/activities/inbox/:deliveryId/read

- **Propósito:** marcar como leído un aviso de actividad.
- **Permisos:** `notifications.view` en la empresa de la actividad, y ser el destinatario.
- **Ruta:** `deliveryId`, UUID de la entrega.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ "id": "<deliveryId>", "read": true }`.
- **Reglas:** actualiza `activity_recipients.readAt` con la hora actual, incluso si ya estaba leído. Por ello, todas las entregas del mismo destinatario quedan leídas. La comprobación de propiedad por empleado usa solo el primer empleado vinculado al usuario; también acepta cualquier destinatario cuyo correo coincida con el del usuario.
- **Errores:** 400 UUID inválido; 404 `NOT_FOUND` si no existe, no es `SYSTEM`, no tiene destinatario o la actividad fue eliminada; 403 por empresa o porque el usuario no es el destinatario.

###### GET /api/v1/activities/summary

- **Propósito:** indicadores del centro de actividad.
- **Permisos:** `notifications.view`.
- **Query:** `companyId` opcional.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ today, pending, overdue, doneMonth }`, todos numéricos.
  - `today`: actividades de hoy, en UTC−5, que no están canceladas.
  - `pending`: `PENDING` o `IN_PROGRESS`.
  - `overdue`: `OVERDUE`, o `PENDING`/`IN_PROGRESS` iniciadas antes del día actual.
  - `doneMonth`: `DONE` actualizadas durante el mes actual, calculado con la zona horaria del proceso del servidor.
- **Errores:** 403 por empresa.

###### GET /api/v1/activities/calendar

- **Propósito:** calendario con actividades almacenadas, ocurrencias recurrentes y vencimientos automáticos.
- **Permisos:** `notifications.view`.
- **Query:**
  - `from`, `to`: obligatorios, `YYYY-MM-DD`, rango inclusivo. Se usan los primeros 10 caracteres.
  - `companyId`: opcional.
  - `category`: opcional; `all`, `manual`, `internal`, `payment`, `contract`, `service`, o su equivalente en mayúsculas.
  - `q`: opcional; busca en título, entidad y responsable.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo de actividades resumidas ordenado por fecha y hora. Excluye actividades canceladas.
- **Reglas:** carga hasta 2000 actividades almacenadas y expande las recurrentes. La primera ocurrencia conserva el UUID; las siguientes usan `<uuid>::<YYYY-MM-DD>`. El cliente debe extraer el UUID antes de llamar al detalle o a una modificación.
- **Eventos automáticos** (`auto: true`, sin canales ni anticipaciones):

| ID | Categoría | Origen | Límite |
| --- | --- | --- | ---: |
| `auto-service-<id>` | `service` | Fin de vigencia de servicios de clientes | 500 |
| `auto-contract-<id>` | `contract` | Vencimiento de contratos comerciales | 500 |
| `auto-node-<id>` | `payment` | Fin de acuerdo de nodos de red | 300 |
| `auto-billing-<id>` | `payment` | Obligaciones de cobranza no pagadas | 300 |
| `auto-task-<id>` | `internal` | Fecha límite de tareas que no están `COMPLETED` ni `CANCELLED` | 300 |

  Estos eventos solo exigen `notifications.view`; el servicio no comprueba permisos adicionales de los módulos de origen. No deben abrirse con `GET /api/v1/activities/:id`; para navegar se usan `sourceModule` y `sourceRecordId`.
- **Errores:** 400 `VALIDATION` si falta `from` o `to`; 403 por empresa; posible 500 con fechas inválidas. No hay límite explícito para la amplitud del rango.

###### GET /api/v1/activities/search-recipients

- **Propósito:** buscar destinatarios individuales.
- **Permisos:** `notifications.view`.
- **Query:** `companyId` obligatorio; `type`: `STAFF`, `CUSTOMER` o `SUPPLIER`; `q` opcional, requiere al menos 2 caracteres tras recortar espacios; `page` opcional, mínimo 1; `pageSize` opcional, por defecto 20, entre 1 y 50.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ items, total, page, pageSize }`, con destinatarios de búsqueda.
- **Reglas:** `STAFF` busca empleados activos por nombres, apellidos, correos, cargo, documento y área. `CUSTOMER` busca por nombre, código, correo y documento. `SUPPLIER` busca por razón social, nombre comercial, código y RUC. Con menos de 2 caracteres devuelve una lista vacía con `page: 1` y `pageSize: 20`. Otro tipo, incluido `EXTERNAL`, devuelve una lista vacía.
- **Errores:** 403 por empresa o `companyId` ausente; posible 500 si la paginación no es un entero válido.

###### POST /api/v1/activities/preview-segment

- **Propósito:** contar y mostrar una muestra de destinatarios o registros vinculados. No guarda datos.
- **Permisos:** `notifications.view`. Requiere CSRF y origen por ser POST.
- **Cuerpo:**

| Campo | Tipo | Obligatorio | Validación |
| --- | --- | --- | --- |
| `companyId` | UUID | Sí | UUID. |
| `kind` | string | Sí | `recipients` o `module`. |
| `targetType` | string | Sí | `STAFF`, `CUSTOMER`, `SUPPLIER`, `EXTERNAL`, `MODULE`. |
| `module` | string | Condicional | `clients`, `contracts`, `suppliers`, `workorders`, `nodes`, `billing`. Obligatorio si `kind` es `module`. |
| `filters` | objeto | Sí | Objeto; claves según la tabla de filtros. |

- **Respuesta:** `{ count, sample }`, con hasta 8 elementos de muestra. Según `kind`, la muestra contiene destinatarios o registros `{ id, label, meta }`.
- **Errores:** 400 `BAD_REQUEST`; 400 `VALIDATION` si falta el módulo; 403 por empresa; posible 500 si un filtro no es string.

###### GET /api/v1/activities/modules/:module/records

- **Propósito:** buscar registros de otro módulo para vincularlos a una actividad.
- **Permisos:** `notifications.view`. No exige el permiso de lectura del módulo consultado.
- **Ruta:** `module`: `clients`, `contracts`, `suppliers`, `workorders`, `nodes`, `billing`. Un módulo desconocido devuelve una lista vacía.
- **Query:** `companyId` obligatorio; `q` opcional; `page` opcional (1); `pageSize` opcional (20, entre 1 y 50).
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ items: [{ id, label, meta }], total, page, pageSize }`. `meta` es el código o número del registro; en cobranza, el período o el estado.
- **Errores:** 403 por empresa; posible 500 con paginación inválida.

###### GET /api/v1/activities/:id/deliveries

- **Propósito:** consultar todas las entregas de notificación de una actividad.
- **Permisos:** `notifications.view` en la empresa de la actividad.
- **Ruta:** `id`, UUID.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo sin paginación, ordenado por `scheduledAt`. Cada entrega: `id`, `activityId`, `recipientId`, `reminderId`, `channel`, `scheduledAt`, `sentAt`, `status`, `attempts`, `errorMessage`, `idempotencyKey`, `createdAt`, más los objetos completos `recipient` y `reminder`, o `null`.
- **Errores:** 400 UUID inválido; 404 `NOT_FOUND`; 403 `FORBIDDEN`.

###### GET /api/v1/activities/:id

- **Propósito:** obtener el detalle de una actividad.
- **Permisos:** `notifications.view`.
- **Ruta:** `id`, UUID original de la actividad.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** actividad detallada.
- **Errores:** 400 UUID inválido, incluidos los identificadores compuestos del calendario; 404 `NOT_FOUND` si no existe, fue eliminada o está fuera del alcance; 403 si falta el permiso en esa empresa.

##### Endpoints de escritura de actividades

###### POST /api/v1/activities

- **Propósito:** crear una actividad y programar sus avisos.
- **Permisos:** `notifications.manage` en `companyId`. La respuesta final vuelve a leer el detalle y exige `notifications.view`; si falta este último, la actividad queda creada y la solicitud responde 403.
- **Cuerpo:**

| Campo | Tipo | Obligatorio | Validación y comportamiento |
| --- | --- | --- | --- |
| `companyId` | UUID | Sí | UUID. |
| `title` | string | Sí | 1–200 caracteres; no puede quedar vacío al recortar espacios. |
| `description` | string | No | Máximo 4000. |
| `category` | string | Sí | `MANUAL`, `INTERNAL`, `PAYMENT`, `CONTRACT`, `SERVICE`. |
| `priority` | string | Sí | `LOW`, `NORMAL`, `HIGH`, `URGENT`. |
| `startDate` | string | Sí | Exactamente 10 caracteres; usar `YYYY-MM-DD`. |
| `startTime` | string | Condicional | Máximo 5 caracteres; usar `HH:mm`. Obligatoria si `allDay` es `false`. |
| `allDay` | boolean | Sí | Booleano estricto. |
| `timezone` | string | No | Máximo 64; por defecto `America/Lima`. |
| `recurrenceRule` | string | Sí | `NONE`, `DAILY`, `WEEKLY`, `BIWEEKLY`, `MONTHLY`, `YEARLY`, `CUSTOM`. |
| `recurrenceUntil` | string | No | Máximo 10; usar `YYYY-MM-DD`. |
| `responsibleAreaId` | UUID | No | Si no corresponde a un área activa de la empresa, se guarda `null` sin error. |
| `responsibleAreaLabel` | string | No | Máximo 120. El nombre del área válida tiene prioridad. |
| `audienceType` | string | Sí | `STAFF`, `CUSTOMER`, `SUPPLIER`, `EXTERNAL`. |
| `recipientMode` | string | Sí | `INDIVIDUAL` o `GROUP`. |
| `segmentResolution` | string | No | `FIXED` o `DYNAMIC`; por defecto `FIXED`. |
| `recipients` | arreglo de objetos | Sí | Máximo 500. Debe enviarse aunque sea `[]` en modo `GROUP`. |
| `recipientFilters` | objeto | No | Filtros de destinatarios. En `GROUP` debe haber al menos un valor distinto de vacío y de `all`. |
| `channels` | string[] | Sí | Cada elemento `SYSTEM` o `EMAIL`; al menos uno. Se eliminan duplicados. |
| `emailSubject` | string | No | Máximo 250. Con `EMAIL`, por defecto `Recordatorio: <title>`. |
| `leadMinutes` | int[] | Sí | Enteros ≥ 0; solo se conservan los valores admitidos. |
| `sourceModule` | string | No | `clients`, `contracts`, `suppliers`, `workorders`, `nodes`, `billing` o `""`. |
| `sourceScope` | string | Sí | `NONE`, `SINGLE`, `FILTERED`, `ALL`. Sin `sourceModule` se fuerza `NONE`. |
| `sourceRecordId` | UUID | Condicional | UUID. Solo se guarda con `SINGLE`. |
| `sourceRecordLabel` | string | Condicional | Máximo 200. Solo se guarda con `SINGLE`. |
| `sourceFilters` | objeto | Condicional | Obligatorio con algún filtro efectivo si hay módulo y `sourceScope` es `FILTERED`. |
| `status` | string | No | `PENDING`, `IN_PROGRESS`, `DONE`, `CANCELLED`, `OVERDUE`; por defecto `PENDING`. |

Cada elemento de `recipients`:

| Campo | Tipo | Obligatorio | Validación |
| --- | --- | --- | --- |
| `recipientType` | string | Sí | `STAFF`, `CUSTOMER`, `SUPPLIER`, `EXTERNAL`. |
| `recipientId` | UUID | No | Para personal, ID del empleado. |
| `displayName` | string | Sí | 1–200 caracteres. |
| `email` | string | No | Máximo 254. Solo se valida como string, sin comprobación de formato de correo. |
| `roleLabel` | string | No | Máximo 120. |
| `areaLabel` | string | No | Máximo 120. |

- **Reglas:**
  - `INDIVIDUAL` exige al menos un destinatario.
  - `GROUP` resuelve el segmento con un máximo de 500 destinatarios y falla si no hay coincidencias. Con `FIXED` reemplaza `recipients` por el resultado. Con `DYNAMIC` conserva los destinatarios enviados por el cliente. No existe un proceso posterior que vuelva a resolver segmentos dinámicos.
  - El servicio no verifica que cada destinatario individual ni el registro de origen pertenezcan a la empresa.
  - Crea en una transacción la actividad, destinatarios, segmentos, canales, recordatorios, entregas y auditoría `ACTIVITY_CREATED`. `sourceType` queda en `MANUAL`.
  - No admite clave de idempotencia del cliente: repetir la solicitud crea otra actividad.
- **Respuesta:** 201 con la actividad detallada.
- **Errores:** 400 `BAD_REQUEST`; 400 `VALIDATION` por título vacío, hora faltante, falta de canales, falta de destinatarios, segmento vacío o vínculo incompleto; 403; 409 por conflicto de datos.

###### PATCH /api/v1/activities/:id

- **Propósito:** editar una actividad y reprogramar sus avisos.
- **Permisos:** `notifications.manage` en la empresa de la actividad; la lectura de respuesta exige `notifications.view`.
- **Ruta:** `id`, UUID.
- **Cuerpo:** todos los campos son opcionales y conservan las validaciones de creación. Se admiten: `title`, `description`, `category`, `priority`, `startDate`, `startTime`, `allDay`, `recurrenceRule`, `recurrenceUntil`, `responsibleAreaId`, `responsibleAreaLabel`, `audienceType`, `recipientMode`, `segmentResolution`, `recipients`, `recipientFilters`, `channels`, `emailSubject`, `leadMinutes`, `sourceModule`, `sourceScope`, `sourceRecordId`, `sourceRecordLabel`, `sourceFilters`, `status`.
- **Campos anulables declarados:** `startTime`, `recurrenceUntil`, `responsibleAreaId`, `responsibleAreaLabel`, `emailSubject`, `sourceModule`, `sourceRecordId`, `sourceRecordLabel`. `description: null` también borra la descripción.
- **Campos no editables:** `companyId` y `timezone`; enviarlos produce 400.
- **Reglas:**
  - Cualquier edición, incluso solo del título, cancela los recordatorios y entregas `SCHEDULED` y genera un nuevo plan.
  - La clave de idempotencia de una entrega nueva puede coincidir con la de una entrega anterior cancelada o enviada si se mantienen destinatario, canal, anticipación y hora. Como la anterior no se elimina, la transacción puede fallar con 409 `CONFLICT`.
  - Si se envía `recipients`, reemplaza toda la lista, incluso con `[]`. Las entregas anteriores quedan con `recipientId` nulo.
  - Si se envía `channels`, reemplaza los canales con `configurationJson` vacío. Una lista vacía no se rechaza en la edición.
  - Cambiar filtros o modo de grupo no vuelve a resolver el segmento ni actualiza los registros de `activity_segments`.
  - La edición no repite las validaciones de negocio de creación ni comprueba que un nuevo `responsibleAreaId` pertenezca a la empresa.
  - Registra auditoría `ACTIVITY_UPDATED`.
- **Respuesta:** actividad detallada.
- **Errores:** 400 `BAD_REQUEST`; 403; 404 `NOT_FOUND`; 409 `CONFLICT`.

###### PATCH /api/v1/activities/:id/status

- **Propósito:** cambiar el estado de una actividad.
- **Permisos:** `notifications.manage`; respuesta con `notifications.view`.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `status`, string obligatorio: `PENDING`, `IN_PROGRESS`, `DONE`, `CANCELLED`, `OVERDUE`.
- **Reglas:** permite cualquier transición entre esos estados. Registra auditoría `ACTIVITY_STATUS`. No cancela inmediatamente las entregas: si la actividad queda `CANCELLED`, el despachador las cancela cuando llega su hora. Una actividad `DONE` sigue enviando sus avisos pendientes.
- **Respuesta:** actividad detallada.
- **Errores:** 400; 403; 404 `NOT_FOUND`.

###### DELETE /api/v1/activities/:id

- **Propósito:** eliminar lógicamente una actividad.
- **Permisos:** `notifications.manage` en la empresa de la actividad.
- **Ruta:** `id`, UUID.
- **Cuerpo:** sin cuerpo.
- **Reglas:** en una transacción establece `deletedAt`, cambia el estado a `CANCELLED`, cancela recordatorios y entregas `SCHEDULED` y registra `ACTIVITY_CANCELLED`.
- **Respuesta:** 200 `{ "id": "<id>", "cancelled": true }`.
- **Errores:** 400; 403; 404 `NOT_FOUND`.

#### Notificaciones de usuario

Fuente: `backend/src/modules/notifications/`. Tabla `user_notifications`. Es una bandeja independiente de `GET /api/v1/activities/inbox`; marcar una no modifica la otra.

Todos los endpoints requieren únicamente una sesión válida, sin `@RequirePermission`. Cada usuario solo accede a notificaciones donde `recipientUserId` es su propio ID. El administrador general ve todas las suyas; los demás ven las de sus empresas y las que tienen `companyId` nulo. No hay filtro por `companyId` en la API.

**Objeto notificación:**

| Campo | Tipo |
| --- | --- |
| `id`, `title`, `message` | string |
| `category` | `payment`, `billing`, `work_order`, `customer`, `supplier`, `contract`, `warehouse`, `support`, `security`, `system` |
| `eventType`, `sourceModule` | string |
| `priority` | `normal`, `high` o `urgent` |
| `isRead` | boolean |
| `createdAt` | string ISO 8601 |
| `entity` | `{ type, id }` o `null` |
| `relatedPath` | Ruta web o `null` si el usuario no puede abrirla |

La respuesta no incluye `companyId` ni `readAt`, aunque existen en la tabla.

**Generación.** Al iniciar el proceso API y cada 8 segundos, `NotificationsService` revisa los 250 registros de auditoría más recientes de los últimos 7 días cuyas acciones estén en el catálogo. Crea una notificación por destinatario: usuarios activos con el permiso del evento en la empresa o global, recalculando las excepciones de permisos, más el usuario que originó la acción. El índice único `(source_audit_id, recipient_user_id)` evita duplicados. Si se acumulan más de 250 eventos relevantes entre ciclos, los más antiguos pueden quedar sin procesar.

| Acción de auditoría | `eventType` | Categoría | Permiso de destinatarios | Entidad | Ruta web |
| --- | --- | --- | --- | --- | --- |
| `collections.payment_registered` | `payment.registered` | `payment` | `collections.view` | `payment` | `/modulos/cobranza` |
| `billing.document_issued` | `billing.issued` | `billing` | `billing.view` | `billing_document` | `/modulos/facturacion` |
| `tasks.registered` | `task.assigned` | `work_order` | `work_orders.view` | `work_task` | `/modulos/ordenes/tareas` |
| `tasks.created` | `task.assigned` | `work_order` | `work_orders.view` | `work_task` | `/modulos/ordenes/tareas` |
| `tasks.status_changed` | `task.status` | `work_order` | `work_orders.view` | `work_task` | `/modulos/ordenes/tareas` |
| `work_orders.created` | `work_order.created` | `work_order` | `work_orders.view` | `work_order` | `/modulos/ordenes` |
| `customers.created` | `customer.created` | `customer` | `customers.view` | `customer` | `/clientes` |
| `suppliers.created` | `supplier.created` | `supplier` | `suppliers.view` | `supplier` | `/proveedores` |
| `suppliers.updated` | `supplier.updated` | `supplier` | `suppliers.view` | `supplier` | `/proveedores` |
| `contracts.created` | `contract.created` | `contract` | `contracts.view` | `contract` | `/modulos/contratos` |
| `contracts.follow_up.approval_requested` | `contract.approval` | `contract` | `contracts.view` | `contract` | `/modulos/contratos` |
| `warehouse.movement_confirmed` | `warehouse.movement` | `warehouse` | `warehouse.view` | `inventory_movement` | `/almacen` |
| `warehouse.product_created` | `warehouse.product` | `warehouse` | `warehouse.view` | `product` | `/almacen` |
| `network_nodes.created` | `node.created` | `support` | `network_nodes.view` | `network_node` | `/infraestructura/nodos` |
| `network_nodes.status_changed` | `node.status` | `support` | `network_nodes.view` | `network_node` | `/infraestructura/nodos` |
| `auth.login.failed` | `security.login_failed` | `security` | `audit.view` | `user` | sin ruta |
| `ACTIVITY_CREATED` | `activity.created` | `system` | `notifications.view` | `activity` | `/actividad` |

La aprobación de contrato, el cambio de estado de nodo y el acceso rechazado tienen prioridad `high`; el resto, `normal`. Flutter debe traducir `entity.type` y `entity.id` a sus propias pantallas, porque `relatedPath` apunta a rutas web genéricas.

###### GET /api/v1/notifications

- **Propósito:** listar notificaciones del usuario con filtros.
- **Permisos:** sesión válida.
- **Query:**
  - `page`: opcional, por defecto 1, mínimo 1.
  - `limit`: opcional, por defecto 20; se ajusta al rango 10–50.
  - `status`: opcional; `unread` o `read`. Otros valores no filtran.
  - `category`: opcional; igualdad exacta.
  - `from`, `to`: opcionales; fechas convertidas con `new Date()`, límites inclusivos sobre `createdAt`. Una fecha sin hora se interpreta como medianoche UTC; para cubrir un día completo conviene enviar instantes ISO con zona.
  - Si `page` o `limit` no son numéricos, se usa el valor por defecto.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ items, page, limit, total, unreadCount, recentDays }`. Orden: `createdAt` descendente e `id` descendente. `total` aplica los filtros; `unreadCount` es el total de no leídas sin filtros. `recentDays` es la cantidad de días desde la notificación más antigua del usuario, mínimo 1 si existe alguna, o 0 si no hay.
- **Errores:** comunes; posible 500 si `from` o `to` son inválidos o si `page`/`limit` son fraccionarios.

###### GET /api/v1/notifications/unread-count

- **Propósito:** contador para insignias.
- **Permisos:** sesión válida.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** `{ "unreadCount": <number> }`.
- **Errores:** comunes.

###### GET /api/v1/notifications/recent

- **Propósito:** obtener las cinco notificaciones más recientes.
- **Permisos:** sesión válida.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** `{ items: [notificación] }`.
- **Errores:** comunes.

###### PATCH /api/v1/notifications/read-all

- **Propósito:** marcar como leídas todas las notificaciones del usuario dentro de su alcance.
- **Permisos:** sesión válida.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** `{ "updated": <number>, "unreadCount": 0 }`.
- **Errores:** comunes.

###### PATCH /api/v1/notifications/:id/read

- **Propósito:** marcar una notificación como leída.
- **Permisos:** sesión válida y ser el destinatario.
- **Ruta:** `id`, UUID.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** objeto notificación. Si ya estaba leída, la devuelve sin cambios y conserva el `readAt` original.
- **Errores:** 400 UUID inválido; 404 `NOT_FOUND` si no existe, pertenece a otro usuario o está fuera del alcance.

No hay endpoints para eliminar notificaciones, marcarlas como no leídas ni configurar preferencias.

#### Recordatorios a clientes por WhatsApp

Fuente: `backend/src/modules/reminders/`. Tablas: `customer_reminder_rules`, `customer_reminder_moments`, `customer_reminder_recipients`, `customer_reminder_dispatches` y `whatsapp_sessions`.

##### Permisos y alcance

- **Lectura (R):** `@RequirePermission('reminders.view', 'customers.view')`.
- **Gestión (G):** `@RequirePermission('reminders.manage', 'customers.manage')`.
- El servicio repite la comprobación en la empresa solicitada o en la empresa del registro, y exige acceso a esa empresa.
- En consultas sin `companyId`, exige el permiso de lectura en la empresa activa, salvo para el administrador general. Después devuelve datos de todas las empresas del usuario, o de todas si es administrador general.
- Errores comunes del módulo: 403 `FORBIDDEN`; 404 `NOT_FOUND` («El recordatorio no existe.») para un ID inexistente o eliminado.

##### Estructuras de respuesta

**Resumen de regla:** `id`, `name`, `description`, `eventName`, `status` (`ACTIVE` o `PAUSED`), `sendSummary`, `recipientSummary`, `senderLabel`, `senderStatus`.

**Detalle de regla:** el resumen más `companyId`, `eventCode`, `whatsappSessionId`, `recipientMode`, `audienceType`, `audienceFilters`, `messageBody`, `moments[]` (`id`, `sequence`, `amount`, `unit`, `direction`), `customerIds[]` y `selectedCustomers[]` (`id`, `displayName`, `code`). `selectedCustomers` solo se llena en modo `MANUAL`.

**Catálogo de eventos:**

| Código | Evento | Variables admitidas |
| --- | --- | --- |
| `RECEIPT_DUE` | Próximo vencimiento de recibo | `nombre_cliente`, `codigo_cliente`, `monto`, `fecha_vencimiento`, `servicio` |
| `RECEIPT_OVERDUE` | Recibo vencido | Las mismas que `RECEIPT_DUE` |
| `INSTALLATION_SCHEDULED` | Instalación programada | `nombre_cliente`, `codigo_cliente`, `fecha_evento`, `servicio` |
| `MAINTENANCE_SCHEDULED` | Mantenimiento programado | Las mismas que `INSTALLATION_SCHEDULED` |
| `CONTRACT_EXPIRY` | Vencimiento de contrato o vigencia del servicio | `nombre_cliente`, `codigo_cliente`, `fecha_vencimiento`, `servicio` |

Las variables se escriben como `{{nombre_cliente}}`.

**Objeto `audienceFilters`**, todos sus campos opcionales:

| Campo | Tipo | Validación y efecto |
| --- | --- | --- |
| `status` | string | `ACTIVE`, `ALL`, `DEBT`, `SUSPENDED`. Si se omite, se consideran clientes activos. `DEBT`: obligaciones con saldo y estado distinto de `PAID`, `CANCELLED`, `VOID`. `SUSPENDED`: servicio `SUSPENDED` o `SUSPENDIDO`. |
| `service` | string | `ALL`, `INTERNET`, `IPTV`, `INTERNET_IPTV`; considera servicios no desactivados. |
| `companyId` | UUID | UUID. |
| `district` | string | Máximo 80; igualdad exacta. |

##### Endpoints de consulta

###### GET /api/v1/reminders/metrics

- **Propósito:** indicadores de recordatorios.
- **Permisos:** R.
- **Query:** `companyId` opcional. **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ configured, active, sentToday, pending }`. `configured` y `active` excluyen reglas eliminadas; `sentToday` cuenta envíos `SENT` del día en Lima; `pending` cuenta envíos `PENDING` o `QUEUED`.
- **Errores:** 403.

###### GET /api/v1/reminders/events

- **Propósito:** obtener el catálogo de eventos y variables.
- **Permisos:** R, solo en el guard.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** arreglo `{ code, name, dateLabel, variables[] }`.
- **Errores:** comunes.

###### GET /api/v1/reminders/lookups

- **Propósito:** obtener opciones para configurar audiencias.
- **Permisos:** R.
- **Query:** `companyId` opcional. **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ districts: string[], services: [{ code, name }], companies: [{ id, legalName }] }`. `services` siempre incluye `ALL` y agrega `INTERNET`, `IPTV` o `INTERNET_IPTV` según los servicios existentes. `companies` contiene las empresas activas accesibles y no se reduce al `companyId` indicado.
- **Errores:** 403.

###### GET /api/v1/reminders/recipients/search

- **Propósito:** buscar clientes para selección manual.
- **Permisos:** R.
- **Query:** todos opcionales.
  - `q`: busca en código, nombre, documento y teléfono.
  - `customerType`: `DOMESTIC` o `CORPORATE`; otros valores se ignoran.
  - `status`: `ACTIVE` o `INACTIVE`; otros valores se ignoran.
  - `district`: igualdad exacta.
  - `companyId`: empresa.
  - `page`: por defecto 1, mínimo 1.
  - `pageSize`: 25, 50 o 100; cualquier otro valor usa 25.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** `{ items, total, page, pageSize }`. Cada elemento: `id`, `code`, `displayName`, `customerType`, `documentType`, `documentNumber`, `phone`, `district`, `isActive`. Orden por `displayName`. El teléfono se devuelve sin enmascarar.
- **Errores:** 403; posible 500 con una página fraccionaria.

###### POST /api/v1/reminders/recipients/count

- **Propósito:** contar clientes de una audiencia.
- **Permisos:** R.
- **Cuerpo:** `companyId` UUID opcional; `audienceType` obligatorio, `ALL`, `DOMESTIC` o `CORPORATE`; `audienceFilters` objeto opcional.
- **Reglas:** `audienceFilters.companyId` prevalece sobre `companyId` y se verifica su acceso.
- **Respuesta:** 201 `{ "count": <number> }`.
- **Errores:** 400; 403.

###### GET /api/v1/reminders

- **Propósito:** listar reglas de recordatorio.
- **Permisos:** R.
- **Query:** `q` opcional, busca en nombre, descripción, código de evento, mensaje y nombre del evento; `status` opcional, `ACTIVE` o `PAUSED`, otros valores se ignoran; `companyId` opcional.
- **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo de resúmenes de reglas no eliminadas, ordenado por `updatedAt` descendente, sin paginación.
- **Errores:** 403.

###### POST /api/v1/reminders/preview

- **Propósito:** previsualizar un mensaje con datos de demostración. No envía mensajes.
- **Permisos:** R.
- **Cuerpo:**

| Campo | Tipo | Obligatorio | Validación |
| --- | --- | --- | --- |
| `eventCode` | string | Sí | Uno de los cinco códigos del catálogo. |
| `messageBody` | string | Sí | Máximo 2000; variables válidas para el evento. |
| `recipientMode` | string | No | `GROUP` o `MANUAL`. |
| `audienceType` | string | No | `ALL`, `DOMESTIC`, `CORPORATE`. |
| `audienceFilters` | objeto | No | Ver `audienceFilters`. |
| `customerIds` | UUID[] | No | Máximo 2000. |
| `companyId` | UUID | No | UUID. |

- **Respuesta:** 201 `{ demo: true, demoLabel, message, recipientCount, variables }`. En `MANUAL`, `recipientCount` es la longitud de `customerIds`, sin verificar los clientes; si no, cuenta la audiencia cuando se indica `audienceType`; en otro caso es 0.
- **Errores:** 400 `BAD_REQUEST`; 400 `INVALID_VARIABLES`; 403.

###### GET /api/v1/reminders/:id

- **Propósito:** obtener una regla.
- **Permisos:** R en la empresa de la regla.
- **Ruta:** `id`, UUID. **Cuerpo:** sin cuerpo.
- **Respuesta:** detalle de regla.
- **Errores:** 400; 403; 404.

###### GET /api/v1/whatsapp/sessions

- **Propósito:** listar remitentes de WhatsApp registrados.
- **Permisos:** R.
- **Query:** `companyId` opcional. **Cuerpo:** sin cuerpo.
- **Respuesta:** arreglo `{ id, companyId, label, sessionName, phoneMasked, status, selectable, lastError }`, ordenado por estado y etiqueta. `selectable` es `true` solo si `status` es `CONNECTED`; `lastError` solo se devuelve si `status` es `ERROR`.
- **Errores:** 403.
- No hay endpoints para crear, vincular mediante QR o desconectar sesiones de WhatsApp.

##### Endpoints de escritura

**Cuerpo `ReminderDto`**, usado para crear y actualizar:

| Campo | Tipo | Obligatorio | Validación |
| --- | --- | --- | --- |
| `companyId` | UUID | No | UUID. Al crear, si falta se usa la empresa activa. Al actualizar no cambia la empresa. |
| `name` | string | Sí | Máximo 120; no vacío tras recortar. |
| `description` | string | No | Máximo 240. |
| `eventCode` | string | Sí | Código del catálogo. |
| `whatsappSessionId` | UUID | Sí | Sesión de la misma empresa con estado `CONNECTED`. |
| `recipientMode` | string | Sí | `GROUP` o `MANUAL`. |
| `audienceType` | string | Condicional | `ALL`, `DOMESTIC`, `CORPORATE`. Obligatorio en `GROUP`. |
| `audienceFilters` | objeto | No | Ver arriba. En `GROUP`, si se omite se guarda `{ status: "ACTIVE", service: "ALL" }`. |
| `customerIds` | UUID[] | Condicional | Máximo 2000. En `MANUAL`, al menos un cliente de la empresa, no eliminado. Se eliminan duplicados. En `GROUP` no se guardan. |
| `moments` | arreglo | Sí | Entre 1 y 20 momentos, sin duplicados exactos. |
| `moments[].amount` | int | Sí | Se convierte con `Number`; entero de 0 a 3650. Debe ser 0 con `SAME` y al menos 1 con `BEFORE` o `AFTER`. |
| `moments[].unit` | string | Sí | `DAY`, `WEEK`, `MONTH`. |
| `moments[].direction` | string | Sí | `BEFORE`, `AFTER`, `SAME`. |
| `messageBody` | string | Sí | Máximo 2000; no vacío tras recortar; solo variables del evento. |

Errores de validación de este cuerpo, todos 400: `INVALID_NAME`, `INVALID_EVENT`, `INVALID_SEQUENCE`, `INVALID_MESSAGE`, `INVALID_VARIABLES`, `INVALID_SENDER` (sesión inexistente o de otra empresa), `SENDER_UNAVAILABLE` (sesión no conectada), `INVALID_AUDIENCE`, `INVALID_RECIPIENTS`.

###### POST /api/v1/reminders

- **Propósito:** crear una regla activa.
- **Permisos:** G en la empresa resuelta.
- **Cuerpo:** `ReminderDto`.
- **Reglas:** crea la regla con estado `ACTIVE`, sus momentos y destinatarios en una transacción; después registra `reminders.created`.
- **Respuesta:** 201 con el detalle de la regla.
- **Errores:** validaciones anteriores; 400 `COMPANY_REQUIRED` si no hay empresa; 403. Si el creador puede gestionar pero no consultar, la regla queda creada y la respuesta es 403.

###### PATCH /api/v1/reminders/:id

- **Propósito:** reemplazar la configuración de una regla.
- **Permisos:** G en la empresa de la regla.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `ReminderDto` completo. Aunque el método es PATCH, exige todos los campos obligatorios de creación.
- **Reglas:** conserva la empresa y el estado. Los opcionales omitidos se restablecen a sus valores por defecto. Cancela envíos `PENDING` y `QUEUED` con motivo `RULE_UPDATED` y recrea momentos y destinatarios. Auditoría: `reminders.updated`.
- **Respuesta:** detalle de regla.
- **Errores:** validaciones anteriores; 403; 404.

###### PATCH /api/v1/reminders/:id/status

- **Propósito:** activar o pausar una regla.
- **Permisos:** G.
- **Ruta:** `id`, UUID.
- **Cuerpo:** `status`, string obligatorio: `ACTIVE` o `PAUSED`.
- **Reglas:** al pausar cancela envíos `PENDING` y `QUEUED` con `RULE_PAUSED`. Al reactivar no restaura los envíos cancelados ni vuelve a comprobar la sesión de WhatsApp. Auditoría: `reminders.paused` o `reminders.activated`.
- **Respuesta:** detalle de regla.
- **Errores:** 400; 403; 404.

###### DELETE /api/v1/reminders/:id

- **Propósito:** eliminar lógicamente una regla.
- **Permisos:** G.
- **Ruta:** `id`, UUID. **Cuerpo:** sin cuerpo.
- **Reglas:** establece `deletedAt` y estado `PAUSED`; cancela envíos pendientes con `RULE_DELETED`. Las dos escrituras no están en una misma transacción. Auditoría: `reminders.deleted`.
- **Respuesta:** 200 `{ "ok": true }`.
- **Errores:** 400; 403; 404.

###### POST /api/v1/reminders/:id/duplicate

- **Propósito:** copiar una regla.
- **Permisos:** G.
- **Ruta:** `id`, UUID. **Cuerpo:** sin cuerpo.
- **Reglas:** crea la copia en la misma empresa, con estado `PAUSED` y nombre `<nombre> (copia)`, recortado a 120 caracteres. Copia momentos y destinatarios sin revalidar la sesión de WhatsApp. Auditoría: `reminders.duplicated`.
- **Respuesta:** 201 con el detalle de la copia.
- **Errores:** 400; 403; 404.

No existe un endpoint para consultar el historial de `customer_reminder_dispatches`.

#### Reportes

`backend/src/modules/reports/` existe, pero no contiene archivos, y `AppModule` no registra un módulo de reportes. Por tanto, **no hay endpoints de reportes en ese módulo**; su implementación está pendiente.

Otros módulos exponen consultas agregadas o exportaciones que podrían reutilizarse. No forman parte del módulo vacío y aquí solo se indexan:

- `GET /api/v1/dashboard/summary`, `GET /api/v1/dashboard/executive`: `backend/src/modules/identity/presentation/identity.controller.ts`.
- `GET /api/v1/work-orders/dashboard`, `GET /api/v1/work-orders/dashboard/trend`, `GET /api/v1/work-performance`: `backend/src/modules/operations/operations.controller.ts`.
- `GET /api/v1/collections/summary`: `backend/src/modules/finance/finance.controller.ts`.
- `GET /api/v1/warehouse/summary`, `GET /api/v1/warehouse/movements/indicators`: `backend/src/modules/warehouse/warehouse.controller.ts`.
- `GET /api/v1/activities/summary` y `GET /api/v1/reminders/metrics`, documentados arriba.

#### Salud, mensajería, colas, caché y procesos en segundo plano

##### Salud

###### GET /api/v1/health/live

- **Propósito:** comprobar que el proceso HTTP está activo.
- **Permisos:** público (`@Public()`).
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** 200 `{ "status": "ok" }`.
- **Errores específicos:** ninguno.

###### GET /api/v1/health/ready

- **Propósito:** comprobar PostgreSQL y Redis; útil para que la app verifique disponibilidad antes de sincronizar.
- **Permisos:** público.
- **Parámetros y cuerpo:** ninguno.
- **Respuesta:** 200 `{ "status": "ok", "checks": { "database": "up", "redis": "up" } }`. PostgreSQL se comprueba con `SELECT 1` y Redis con `PING`.
- **Errores:** 503 con el mismo formato directo, por ejemplo `{ "status": "unavailable", "checks": { "database": "up", "redis": "down" } }`. Cada dependencia puede ser `up` o `down`.

##### Mensajería y colas

- `backend/src/platform/messaging/` implementa un patrón outbox sobre la tabla `outbox_events`.
- `OutboxPollingService` solo inicia su temporizador si `OUTBOX_PUBLISHER_ENABLED` es verdadero. Usa `OUTBOX_POLL_INTERVAL_MS`, `OUTBOX_BATCH_SIZE` (1–100) y `OUTBOX_MAX_ATTEMPTS` (1–50). En `backend/.env.example`: deshabilitado, 5000 ms, 20 eventos y 10 intentos.
- Cada ciclo selecciona eventos no publicados con intentos restantes, ordenados por `occurred_at`, mediante `FOR UPDATE SKIP LOCKED`, e incrementa `attempt_count`. El bloqueo termina con la transacción de selección, antes de publicar. No hay control que impida solapar ciclos del mismo proceso.
- Publica en la cola BullMQ `integration-events` un trabajo `integration-event` con `{ id, type, version, aggregateType, aggregateId, occurredAt, payload }`. Usa el ID del evento como `jobId`, 5 intentos, retroceso exponencial inicial de 2000 ms, y conserva 1000 trabajos completados y 5000 fallidos.
- Si publica correctamente marca `publishedAt`; si falla guarda `lastError` de hasta 500 caracteres.
- En `backend/src` no se encontró código que inserte eventos nuevos en `outbox_events`, ni consumidores BullMQ (`WorkerHost`, `@Processor` o `new Worker`). La publicación y el consumo de extremo a extremo están pendientes.
- Estos eventos son internos del servidor y no se entregan a dispositivos móviles.

##### Caché

- `CacheModule` es global. `RedisService` expone `ping()` e `incrementWindow(key, windowSeconds)`.
- El único uso adicional de Redis en el código es `backend/src/modules/identity/infrastructure/login-throttle.ts`: cuenta fallos de inicio de sesión por cuenta e IP durante 15 minutos y añade una demora de hasta 2 segundos.
- Redis también respalda BullMQ. La conexión es diferida, con tiempo de conexión de 5 segundos y `enableOfflineQueue: false`; esto se refiere a comandos de Redis, no a la app móvil.
- No hay caché de respuestas HTTP, ni endpoints de caché, ni cabeceras de sincronización basadas en caché.

##### Procesos y worker

| Proceso | Dónde se ejecuta | Frecuencia | Función |
| --- | --- | --- | --- |
| `ActivitiesDispatcher` | API y worker | Al iniciar y cada 20 s | Entrega avisos de actividades. |
| `NotificationsService` | Solo API | Al iniciar y cada 8 s | Genera notificaciones desde auditoría. |
| `RemindersDispatcher` | Solo API | Al iniciar y cada 30 s | Programa y procesa recordatorios de WhatsApp. |
| `OutboxPollingService` | Solo worker | Configurable | Publica outbox en BullMQ. |

`backend/src/worker.ts` crea un contexto NestJS sin servidor HTTP, escribe el archivo temporal `hisp-worker-ready` y habilita el cierre ordenado. Se inicia con `npm run start:worker` o `npm run start:worker:dev`. `WorkersModule` importa `MessagingModule` y `ActivitiesModule`.

**Despacho de actividades.** Toma hasta 40 entregas `SCHEDULED` vencidas. Reclama cada una cambiándola de `SCHEDULED` a `SENDING`, lo que evita que API y worker procesen simultáneamente la misma entrega. Si la actividad fue eliminada o cancelada, marca `CANCELLED`. `EMAIL` envía por SMTP; `SYSTEM` solo persiste el aviso. Después marca `SENT`. Ante un error reintenta hasta 3 intentos en total, esperando 1 y luego 2 minutos; al tercer fallo queda `FAILED`. No recupera entregas que queden en `SENDING` si el proceso se detiene.

**Despacho de recordatorios.**

1. Revisa hasta 50 reglas activas, sin ordenamiento definido.
2. Carga eventos entre 40 días antes y 40 días después de hoy: obligaciones de cobranza, órdenes de instalación o mantenimiento, contratos de servicio y vigencias de servicios.
3. Resuelve destinatarios en cada ciclo: clientes activos, no eliminados, de la empresa de la regla y con teléfono normalizable.
4. Programa cada envío a las 09:00 de Lima. Si la hora pasó hace más de 60 segundos, crea el envío como `SKIPPED` con `PAST_DATE`. Usa una clave de idempotencia única por regla, momento, cliente, origen y fecha.
5. Pasa los `PENDING` vencidos a `QUEUED` y procesa hasta 20.
6. Cancela si la regla está inactiva; omite clientes inactivos (`CUSTOMER_INACTIVE`) o teléfonos inválidos (`INVALID_PHONE`).
7. Reintenta hasta 5 intentos, con esperas de 30 s, 60 s, 120 s y 240 s. La reclamación incrementa intentos, pero mantiene `QUEUED`, por lo que no excluye a otro proceso concurrente.

`WhatsAppSender` es una implementación provisional: siempre devuelve fallo reintentable indicando que el cliente Baileys aún no está vinculado. **El envío real de WhatsApp está pendiente.**

#### Tiempo real, notificaciones push y sincronización

Búsqueda realizada en todo `backend/src`, además de `backend/package.json` y `backend/prisma/schema.prisma`.

| Capacidad | Estado implementado |
| --- | --- |
| Push FCM / APNs | **Pendiente.** No hay dependencia de Firebase, registro de tokens push ni canal `PUSH`. Los canales de actividades son `SYSTEM` y `EMAIL`. El enrolamiento de dispositivos no recibe tokens de notificación. |
| WebSockets | **Pendiente.** No hay gateways ni dependencias de WebSocket o Socket.IO. |
| Server-Sent Events | **Pendiente.** No hay `@Sse`, `text/event-stream` ni flujos de eventos. |
| Sincronización offline móvil | **Pendiente.** Existe el permiso `mobile.sync.execute`, pero ningún endpoint de sincronización, descarga incremental, cursor de cambios o resolución de conflictos. |
| Actualizaciones en tiempo real | **Pendiente.** El backend procesa temporizadores internos. La web consulta periódicamente: `frontend/src/features/notifications/NotificationBell.tsx` actualiza el contador cada 20 segundos mientras la página está visible, y también al volver a ser visible. |

Para Flutter, el mecanismo disponible es el sondeo HTTP, por ejemplo de `GET /api/v1/notifications/unread-count`, `GET /api/v1/notifications` y `GET /api/v1/activities/inbox`. Cada solicitud autenticada actualiza la actividad de la sesión.

#### Índice transversal de funciones relevantes para móvil

Índice de todo `backend/src`. Salvo que se indique lo contrario, estos endpoints usan los permisos generales de la plataforma web.

##### QR y códigos de barras

| Endpoint o función | Comportamiento | Archivo |
| --- | --- | --- |
| `POST /api/v1/warehouse/products` | Acepta `barcode` opcional, string de hasta 100 caracteres. Es único por empresa. | `backend/src/modules/warehouse/warehouse.dto.ts`, `warehouse.service.ts` |
| `GET /api/v1/warehouse/products`, `GET /api/v1/warehouse/products/search` | Buscan productos por código de barras. La segunda devuelve `qrCode` derivado de `product.barcode` y admite permisos móviles de inventario. | `backend/src/modules/warehouse/warehouse.controller.ts`, `warehouse.service.ts`, `warehouse-movements.service.ts` |
| `POST /api/v1/warehouse/movements/out` | Cada artículo admite `serialNumber` y `qrCode` opcionales, hasta 80 caracteres. Los productos serializados exigen serie o código de barras. | `backend/src/modules/warehouse/warehouse-movements.dto.ts`, `warehouse-movements.service.ts` |
| `POST /api/v1/warehouse/movements/in/returns` | Verifica la serie devuelta contra la salida original; si difiere, 409 `SERIAL_MISMATCH`. | `backend/src/modules/warehouse/warehouse-movements.service.ts` |
| `GET /api/v1/warehouse/movements/documents` y listados de movimientos | Permiten localizar movimientos por los códigos de sus artículos. | `backend/src/modules/warehouse/warehouse-movements.service.ts` |
| `GET /api/v1/customers/lookups/equipment` | Busca equipos también por código de barras. | `backend/src/modules/commercial/commercial.service.ts` |

No hay endpoints que generen o decodifiquen imágenes QR. El escaneo tendría que hacerlo el dispositivo. El informe general del proyecto indica que la identificación de equipos y materiales se basa en códigos de barras y no en QR.

##### Geolocalización

| Endpoint o función | Comportamiento | Archivo |
| --- | --- | --- |
| `POST /api/v1/maps/geocode` | Recibe `address`, string de 3 a 500 caracteres. Devuelve coordenadas y dirección mediante Google Maps, con `ambiguous` y `candidates`. | `backend/src/modules/infrastructure/infrastructure.controller.ts`, `infrastructure.dto.ts`, `backend/src/shared/maps/google-maps-client.ts` |
| `POST /api/v1/maps/reverse-geocode` | Recibe `latitude` numérica (−90 a 90) y `longitude` numérica (−180 a 180). | Mismos archivos |
| `POST /api/v1/customers`, edición de clientes | `latitude` y `longitude` opcionales como string de hasta 20 caracteres. Deben enviarse juntas y dentro de rango. | `backend/src/modules/commercial/commercial.dto.ts`, `customer-rules.ts`, `commercial.service.ts` |
| `POST /api/v1/work-orders` y consultas de órdenes | Guarda y devuelve coordenadas de la orden; el DTO las recibe como string de hasta 20 caracteres. | `backend/src/modules/operations/operations.dto.ts`, `operations.service.ts` |
| `POST /api/v1/network-nodes`, `PATCH /api/v1/network-nodes/:id` y consultas | Coordenadas numéricas de nodos, con rango validado. | `backend/src/modules/infrastructure/infrastructure.dto.ts`, `infrastructure.service.ts` |
| `GET /api/v1/technical-follow-up`, `GET /api/v1/technical-follow-up/technicians/:employeeId`, `GET /api/v1/technical-follow-up/tasks/:taskId` | Leen la última ubicación del técnico. La marcan como desactualizada después de 60 minutos. | `backend/src/modules/operations/technical-follow-up.service.ts` |
| `GET /api/v1/dashboard/executive` | Incluye puntos de clientes geolocalizados y conteos. | `backend/src/modules/identity/application/executive-dashboard.service.ts` |
| `GET /api/v1/collections/customers/:id/account` | Devuelve `location` como enlace a Google Maps o `null`. | `backend/src/modules/finance/finance.service.ts` |
| Exportación de clientes | Incluye datos de coordenadas. | `backend/src/modules/commercial/customer-export.ts` |

Los dos endpoints de mapas requieren uno de estos permisos: `network_nodes.view`, `network_nodes.manage`, `customers.view`, `customers.manage`, `tasks.view`, `tasks.manage`. Existe la tabla de `TechnicianLocationReport`, pero no se encontró ningún endpoint que registre ubicaciones del técnico.

##### Offline y sincronización

| Endpoint o función | Comportamiento | Archivo |
| --- | --- | --- |
| `GET`, `PUT`, `DELETE /api/v1/form-drafts/:formKey` | Borradores privados por usuario, almacenados en el servidor. `formKey`: 3–40 caracteres `a-z`, `0-9` o guion. `PUT` recibe `step` entero de 0 a 10 y `payload` objeto, máximo 80 000 caracteres serializados. Devuelve `{ formKey, step, payload, status, updatedAt }`; `DELETE` devuelve `{ status: "cleared" }`. No controla conflictos entre versiones. | `backend/src/modules/identity/presentation/identity.controller.ts`, `backend/src/modules/identity/application/form-draft.service.ts` |
| Permiso `mobile.sync.execute` | Se puede asignar desde la administración móvil; no protege ningún endpoint de sincronización. | `backend/src/modules/identity/domain/access-catalog.ts`, `backend/src/modules/identity/application/mobile-access.service.ts` |
| Redis `enableOfflineQueue` | Opción interna del cliente Redis; no relacionada con trabajo móvil sin conexión. | `backend/src/platform/cache/redis-options.ts` |

En el frontend web, `frontend/src/features/drafts/form-drafts.ts` guarda borradores de formularios en IndexedDB durante 7 días. Es solo almacenamiento local de borradores.

##### Idempotencia

No hay una cabecera global de idempotencia ni un interceptor general. Las claves del cliente se envían dentro del cuerpo JSON.

| Endpoint | Campo | Comportamiento al repetir | Archivo |
| --- | --- | --- | --- |
| `POST /api/v1/billing/documents` | `idempotencyKey`, UUID opcional | Devuelve el documento existente de la misma empresa. | `backend/src/modules/finance/finance.dto.ts`, `finance.service.ts` |
| `POST /api/v1/billing/issued` | `idempotencyKey`, UUID opcional | Devuelve el comprobante existente. | Mismos archivos |
| `POST /api/v1/collections/payments` | `idempotencyKey`, UUID opcional | Reutiliza el pago existente. | Mismos archivos |
| `POST /api/v1/warehouse/movements` | `idempotencyKey`, UUID opcional | Devuelve el movimiento con `idempotent: true`; si es nuevo, `idempotent: false`. | `backend/src/modules/warehouse/warehouse.dto.ts`, `warehouse.service.ts` |
| `POST /api/v1/warehouse/movements/out` | `idempotencyKey`, string opcional de hasta 80 | Devuelve el movimiento existente. | `backend/src/modules/warehouse/warehouse-movements.dto.ts`, `warehouse-movements.service.ts` |
| `POST /api/v1/warehouse/movements/in/returns` | `idempotencyKey`, string opcional de hasta 80 | Devuelve la devolución existente. | Mismos archivos |
| Interno: entregas de actividades | `idempotencyKey` única generada por el servidor | Identifica cada entrega programada. | `backend/src/modules/activities/activities.service.ts` |
| Interno: recordatorios | `idempotencyKey` única generada por el servidor | Evita duplicar envíos programados. | `backend/src/modules/reminders/reminders.dispatcher.ts` |
| Interno: notificaciones y outbox | Índice único de auditoría y destinatario; `jobId` de BullMQ | Evita duplicados internos. | `backend/src/modules/notifications/notifications.service.ts`, `backend/src/platform/messaging/` |
| `POST /api/v1/mobile/devices/enroll` | `installId` | Si el mismo dispositivo ya está activo, devuelve el registro existente. | `backend/src/modules/identity/application/mobile-access.service.ts` |

Las búsquedas de idempotencia de finanzas y almacén devuelven el registro previo sin comparar el contenido de la nueva solicitud. Una colisión concurrente contra el índice único puede terminar en 409 `CONFLICT`.

##### Carga de archivos

Configuración global: `multipart/form-data`, máximo 10 MB por archivo y 3 archivos por solicitud (`backend/src/bootstrap/configure-app.ts`). Cada controlador implementado lee un solo archivo con `request.file()`.

| Endpoint | Contenido y límite | Permiso | Archivo del controlador |
| --- | --- | --- | --- |
| `POST /api/v1/account/photo` | JPEG, PNG o WebP, 5 MB | Sesión válida | `backend/src/modules/identity/presentation/mobile-access.controller.ts` |
| `POST /api/v1/companies/:companyId/logo` | JPEG, PNG o WebP, 5 MB | `companies.manage` | `backend/src/modules/identity/presentation/identity.controller.ts` |
| `POST /api/v1/companies/:companyId/certificate` | Certificado PFX, P12, PEM, CER o CRT, 1 MB | `companies.manage` | Mismo archivo |
| `POST /api/v1/customers/:id/housing` | Imagen de vivienda JPEG, PNG o WebP, 5 MB | `customers.manage` | `backend/src/modules/commercial/commercial.controller.ts` |
| `POST /api/v1/commercial-contracts/:id/files` | PDF, Word o Excel, 10 MB | `contracts.manage` | `backend/src/modules/contractual/contractual.controller.ts` |
| `POST /api/v1/contract-flow-stages/:stageId/files` | Archivo de etapa, 10 MB; query obligatoria `blockId` y `requirementId` | `contracts.manage` | Mismo archivo |
| `POST /api/v1/billing/issued/:id/attachments` | PDF o Word, 10 MB | `billing.manage` | `backend/src/modules/finance/finance.controller.ts` |
| `POST /api/v1/collections/payments/:id/evidence` | Comprobante de pago PDF, JPG o PNG, 10 MB | `collections.manage` | Mismo archivo |
| `POST /api/v1/network-nodes/:id/photo` | Foto principal del nodo, 8 MB | `network_nodes.manage` | `backend/src/modules/infrastructure/infrastructure.controller.ts` |
| `POST /api/v1/network-nodes/:id/media` | Imagen adicional del nodo, 8 MB | `network_nodes.manage` | Mismo archivo |
| `POST /api/v1/employees/:id/photo` | Foto JPEG, PNG o WebP, 5 MB | `employees.manage` | `backend/src/modules/personnel/employee.controller.ts` |
| `POST /api/v1/employees/:id/files` | PDF, imagen, Word, Excel o ZIP, 10 MB | `employees.manage` | Mismo archivo |
| `POST /api/v1/warehouse/products/:id/image` | Imagen JPEG, PNG o WebP, 5 MB | `warehouse.manage` | `backend/src/modules/warehouse/warehouse.controller.ts` |

Las evidencias de tareas solo pueden descargarse con `GET /api/v1/tasks/:taskId/evidences/:evidenceId/download` (`work_orders.view`). `POST /api/v1/tasks` permite definir requisitos de evidencia por etapa, pero no se encontró un endpoint para subir esas evidencias (`backend/src/modules/operations/operations.controller.ts`, `work-tasks.service.ts`, `technical-follow-up.service.ts`).

Las operaciones masivas `POST /api/v1/customers/bulk`, `POST /api/v1/employees/bulk` y `POST /api/v1/users/bulk` reciben JSON, no archivos. Actividades, notificaciones y recordatorios no tienen adjuntos.

#### Aplicación móvil: requisitos documentados e implementación

##### Requisitos documentados

- **Producto separado.** `Documentación/Proyecto/Informe Fase 1 del proyecto/HISP_Informe_General_Proyecto_Web_Fase_1.md` describe H-ISP App como una aplicación Flutter para técnicos, con roadmap propio, que comparte backend y base de datos con la web. Excluye de la fase web el desarrollo Flutter, la base local, el modo offline, la sincronización, la captura de evidencias y la firma manuscrita.
- **Operaciones técnicas.** El mismo informe y `Documentación/P01-Análisis/Requerimientos/HISP_Requerimientos_Funcionales_Web.md` asignan al móvil la ejecución de instalaciones, mantenimientos y retiros, con fotografías, mediciones, equipos, actas y firma manuscrita. La web consulta esos registros (RF-WEB-115 y requisitos cercanos). También prevé monitorear al personal técnico en tiempo real durante su horario laboral (RN-WEB-029).
- **Inventario.** RF-WEB-124 contempla un permiso específico para registrar productos desde el móvil. `Documentación/P02-Diseño/Base de datos/almacen/Informe_Modulo_Almacen_Corporacion_ISONET.md` propone un inventario compartido, movimientos asociados a tareas y técnicos, operaciones offline y una clave de idempotencia por operación móvil. Los nombres de permisos propuestos en ese informe difieren de los implementados.
- **Pruebas.** `Documentación/P03-Pruebas/Pruebas/HISP_Plan_Maestro_de_Pruebas_V1.md`, sección 9, incluye acceso y dispositivos, consulta de servicios y planes, lectura de códigos de barras, instalaciones, mantenimientos, retiros, mediciones, evidencias, actas y firmas. Para offline prevé descarga previa, registro sin conexión, persistencia al reabrir, reintentos, estado de sincronización, errores parciales y conflictos. La regla de precedencia de conflictos sigue sin definirse.
- **Seguridad.** `Documentación/P03-Pruebas/Medidas de Seguridad/HISP_Plan_Integral_de_Seguridad_V1.md`, sección 15, pide almacenamiento seguro, cifrado local, expiración de datos descargados, revalidación de permisos al sincronizar, idempotencia, vinculación y revocación de dispositivos, y protección de evidencias y firmas. Indica que la MAC no debe usarse como autenticador fuerte.
- **Datos de sincronización.** `Documentación/P02-Diseño/Base de datos/HISP_Diseno_Preliminar_Base_de_Datos_V1.md`, sección 5.11, propuso tablas `mobile_sync_batches`, `mobile_sync_operations` y de conflictos. No existen en `backend/prisma/schema.prisma`.
- **Estado histórico.** `Documentación/Roadmap/Fase 1/HISP_Sprint2_Pendientes_y_QA.md` anotó como pendiente la app móvil completa: GPS en vivo, firma y sincronización.
- **Prototipo.** `Documentación/P02-Diseño/Mockups/Prototipo_App_Movil_H_ISP_actualizado.html` representa la pantalla web de administración de accesos móviles, no las pantallas de la aplicación Flutter.

Los documentos principales de la web indican que las historias del técnico pertenecen a una especificación móvil aparte; esa especificación no aparece entre los archivos de `Documentación`. Tampoco se encontró un requisito que asigne expresamente a la app móvil los módulos de actividades, recordatorios de WhatsApp o reportes.

##### Implementación relacionada con móvil en frontend y backend

- `frontend/src/features/administration/mobile-access-page.tsx` es la página `/usuarios-moviles`, protegida por `users.mobile.view` en `frontend/src/app/router/AppRouter.tsx` y visible desde `frontend/src/features/shell/navigation.ts`. Permite buscar técnicos existentes, registrar su acceso por empresa, cambiar el estado entre `PENDING`, `AUTHORIZED` y `SUSPENDED`, asignar permisos y guardar una MAC de referencia opcional. Muestra el dispositivo enrolado. La página no ofrece un botón para restablecer dispositivos, aunque el backend tiene ese endpoint.
- `frontend/src/features/administration/user-access.ts` contempla la suspensión del acceso móvil al modificar usuarios.
- `frontend/src/features/warehouse/warehouse-movements-page.tsx` muestra y filtra movimientos con origen `MOBILE`.
- `frontend/src/features/operations/technical-follow-up-page.tsx` muestra ubicaciones y evidencias atribuidas a la aplicación móvil. `frontend/src/features/operations/work-orders-page.tsx` advierte que la captura móvil de GPS, evidencias y actas queda pendiente de validación.

Backend implementado en `backend/src/modules/identity/presentation/mobile-access.controller.ts` y `backend/src/modules/identity/application/mobile-access.service.ts`:

| Endpoint | Función y acceso |
| --- | --- |
| `GET /api/v1/mobile/accesses`, `GET /api/v1/mobile/accesses/employees`, `GET /api/v1/mobile/accesses/:id` | Administración: listar accesos, buscar empleados y ver detalle. `users.mobile.view`. |
| `POST /api/v1/mobile/accesses`, `PATCH /api/v1/mobile/accesses/:id` | Crear o modificar acceso. `users.mobile.view` y comprobaciones de empresa en el servicio. El empleado debe tener usuario y pertenecer a la empresa. |
| `GET /api/v1/mobile/devices` | Listar dispositivos. `users.mobile.view`. |
| `POST /api/v1/mobile/devices/enroll` | Sesión válida y `mobile.access` en la empresa activa. Cuerpo: `installId` (string, 8–80 caracteres tras recortar; máximo 80 en DTO), `platform` (string, máximo 20), `model` (opcional, máximo 80), `appVersion` (opcional, máximo 40). Devuelve `id`, `installId`, `platform`, `model`, `appVersion`, `status`, `enrolledAt`, `revokedAt`. |
| `POST /api/v1/mobile/devices/:id/reset` | `mobile.devices.reset`. Revoca el dispositivo y todas las sesiones del usuario. |
| `GET /api/v1/account/profile` | Perfil del usuario autenticado, empresas, roles y permisos. Solo incluye dispositivos si el usuario administra accesos móviles. Devuelve `accessType: "Plataforma web"`. |

El límite de dispositivos es 1 por defecto; `platform_settings` puede cambiarlo con `mobile.max_devices` entre 1 y 5. Otro dispositivo produce 409 `DEVICE_BOUND`. Si existe un acceso móvil y no está `AUTHORIZED`, el enrolamiento responde 403. Si no existe registro de acceso, basta con tener `mobile.access`. La MAC de referencia no se verifica durante el enrolamiento. `SessionGuard` no comprueba en cada solicitud que el dispositivo siga enrolado ni que el acceso móvil esté autorizado.

##### Módulos previstos para la app móvil y estado real

| Módulo previsto | Evidencia | Estado del backend |
| --- | --- | --- |
| Identidad, perfil y dispositivos | Permisos `mobile.access`, `mobile.profile.read`; página de administración | Implementados inicio de sesión por cookies, perfil y enrolamiento. `GET /api/v1/account/profile` no exige `mobile.profile.read`. |
| Tareas | `mobile.tasks.read`, `mobile.tasks.update` | Existen `GET /api/v1/tasks` y `PATCH /api/v1/tasks/:id/status`, con `work_orders.view` y `work_orders.manage`. No aceptan los permisos móviles como alternativa. |
| Instalaciones, mantenimientos y retiros | `mobile.installations.read`, `mobile.installations.register`; documentación | Existen órdenes de trabajo con `work_orders.view` y `work_orders.manage`. Las actas y firmas se leen junto con la orden; no se encontró endpoint para registrarlas. |
| Inventario | `mobile.inventory.*`; documento de almacén | Integración móvil explícita en `backend/src/modules/warehouse/warehouse.controller.ts`: búsqueda de productos y personal, consulta de movimientos, salidas y devoluciones. Las salidas y devoluciones móviles se registran con origen `MOBILE`. Crear productos sigue requiriendo `warehouse.manage`. |
| Evidencias y ubicación | `mobile.evidence.capture`; documentación | Solo lectura desde el backend. Pendientes la subida de evidencias de tareas y el envío de GPS. |
| Sincronización | `mobile.sync.execute`; documentación | Pendiente, salvo idempotencia parcial en finanzas y almacén. |
| Notificaciones | No hay asignación móvil explícita en los documentos revisados | API de notificaciones disponible para cualquier usuario autenticado; puede reutilizarse mediante sondeo. |
| Actividades, recordatorios y reportes | No hay asignación móvil explícita | Actividades y recordatorios requieren permisos generales; reportes no tiene implementación propia. |

#### Matriz de actividad, notificaciones y funciones transversales

| Capacidad | Estado | Detalle para la integración móvil |
| --- | --- | --- |
| API móvil de actividades | Pendiente | Los endpoints actuales exigen `notifications.view` o `notifications.manage`; no hay permisos móviles equivalentes ni filtro por actividades asignadas al técnico. |
| Paginación de actividades y recordatorios | Pendiente | El listado de actividades devuelve como máximo 200; la bandeja de actividades, 40; el listado de recordatorios no pagina. |
| Segmentos dinámicos de actividades | Incompleto | `DYNAMIC` se almacena, pero los destinatarios no se recalculan automáticamente. |
| Edición de actividades | Incompleto | Reprogramar puede causar 409 por claves de idempotencia repetidas; los segmentos almacenados no se actualizan. |
| Zonas horarias y recurrencia personalizada | Incompleto | Se usa siempre UTC−5; `CUSTOM` equivale a semanal. |
| Control de concurrencia en actividades y recordatorios | Pendiente | No hay versión, ETag ni detección de ediciones simultáneas. |
| Push FCM / APNs | Pendiente | Falta registrar tokens de dispositivo y enviar notificaciones push. |
| WebSockets, SSE y tiempo real | Pendiente | Solo hay sondeo HTTP. |
| Preferencias, borrado y marcado como no leído de notificaciones | Pendiente | La API solo permite listar, contar y marcar como leído. |
| Bandeja unificada | Pendiente | Las notificaciones de usuario y los avisos de actividades son independientes. |
| Envío real de WhatsApp | Pendiente | `WhatsAppSender` siempre devuelve un error reintentable; tampoco hay API para vincular sesiones. |
| Historial de envíos de recordatorios | Pendiente | Los envíos se guardan en base de datos, pero no se exponen por HTTP. |
| Módulo de reportes | Pendiente | El directorio está vacío. |
| Outbox y consumidores de cola | Incompleto | Existe el publicador, pero no se encontraron productores de eventos ni consumidores. |
| Caché de datos de API | Pendiente | Redis se usa para salud, contadores de inicio de sesión y BullMQ. |
| Autenticación específica para móvil | Pendiente | La autenticación disponible usa cookies, CSRF y cabecera Origin. |
| Control continuo de acceso móvil | Incompleto | El estado del acceso y del dispositivo se comprueba al enrolar; el guard general no lo revisa en cada solicitud. |
| Tareas e instalaciones con permisos móviles | Pendiente | Los permisos `mobile.tasks.*` y `mobile.installations.*` existen en el catálogo, pero los endpoints de operaciones exigen permisos web. |
| Subida de evidencias de tareas | Pendiente | Solo existe descarga de evidencias. |
| Actas y firma manuscrita | Pendiente | Hay lectura de actas existentes; no se encontró API de registro. |
| Envío de ubicación del técnico | Pendiente | Solo existe lectura de ubicaciones almacenadas. |
| Generación o lectura de QR | Pendiente | El backend solo almacena y busca códigos de texto. |
| Sincronización offline | Pendiente | No hay descarga incremental, envío por lotes, registro de operaciones del cliente ni resolución de conflictos. |
| Idempotencia general para escrituras móviles | Incompleto | Disponible solo en operaciones concretas de finanzas y almacén, y como campo opcional. |

## 8. Índice completo de endpoints

El backend expone **330 endpoints**. La columna de permisos muestra los declarados en el controlador; el detalle de cada módulo incluye las comprobaciones adicionales del servicio. Todas las rutas protegidas usan la cookie de sesión, y las operaciones de escritura requieren además CSRF y Origin.

### modules/activities/activities.controller.ts (15)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/activities` | notifications.view | `backend/src/modules/activities/activities.controller.ts:18` | [Ver](#get-apiv1activities) |
| GET | `/api/v1/activities/areas` | notifications.view | `backend/src/modules/activities/activities.controller.ts:29` | [Ver](#get-apiv1activitiesareas) |
| GET | `/api/v1/activities/inbox` | notifications.view | `backend/src/modules/activities/activities.controller.ts:35` | [Ver](#get-apiv1activitiesinbox) |
| PATCH | `/api/v1/activities/inbox/:deliveryId/read` | notifications.view | `backend/src/modules/activities/activities.controller.ts:41` | [Ver](#patch-apiv1activitiesinboxdeliveryidread) |
| GET | `/api/v1/activities/summary` | notifications.view | `backend/src/modules/activities/activities.controller.ts:47` | [Ver](#get-apiv1activitiessummary) |
| GET | `/api/v1/activities/calendar` | notifications.view | `backend/src/modules/activities/activities.controller.ts:53` | [Ver](#get-apiv1activitiescalendar) |
| GET | `/api/v1/activities/search-recipients` | notifications.view | `backend/src/modules/activities/activities.controller.ts:66` | [Ver](#get-apiv1activitiessearch-recipients) |
| POST | `/api/v1/activities/preview-segment` | notifications.view | `backend/src/modules/activities/activities.controller.ts:85` | [Ver](#post-apiv1activitiespreview-segment) |
| GET | `/api/v1/activities/modules/:module/records` | notifications.view | `backend/src/modules/activities/activities.controller.ts:91` | [Ver](#get-apiv1activitiesmodulesmodulerecords) |
| GET | `/api/v1/activities/:id/deliveries` | notifications.view | `backend/src/modules/activities/activities.controller.ts:109` | [Ver](#get-apiv1activitiesiddeliveries) |
| GET | `/api/v1/activities/:id` | notifications.view | `backend/src/modules/activities/activities.controller.ts:115` | [Ver](#get-apiv1activitiesid) |
| POST | `/api/v1/activities` | notifications.manage | `backend/src/modules/activities/activities.controller.ts:121` | [Ver](#post-apiv1activities) |
| PATCH | `/api/v1/activities/:id/status` | notifications.manage | `backend/src/modules/activities/activities.controller.ts:127` | [Ver](#patch-apiv1activitiesidstatus) |
| PATCH | `/api/v1/activities/:id` | notifications.manage | `backend/src/modules/activities/activities.controller.ts:137` | [Ver](#patch-apiv1activitiesid) |
| DELETE | `/api/v1/activities/:id` | notifications.manage | `backend/src/modules/activities/activities.controller.ts:147` | [Ver](#delete-apiv1activitiesid) |

### modules/commercial/commercial.controller.ts (44)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/customers` | customers.view | `backend/src/modules/commercial/commercial.controller.ts:15` | [Ver](#get-apiv1customers) |
| POST | `/api/v1/customers/bulk` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:30` | [Ver](#post-apiv1customersbulk) |
| POST | `/api/v1/customers` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:36` | [Ver](#post-apiv1customers) |
| POST | `/api/v1/customers/lookup/dni` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:42` | [Ver](#post-apiv1customerslookupdni) |
| POST | `/api/v1/customers/lookup/ruc` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:48` | [Ver](#post-apiv1customerslookupruc) |
| GET | `/api/v1/customers/lookups/nodes` | customers.view o customers.manage o services.view o services.manage | `backend/src/modules/commercial/commercial.controller.ts:54` | [Ver](#get-apiv1customerslookupsnodes) |
| GET | `/api/v1/customers/lookups/technicians` | customers.view o customers.manage o services.view o services.manage | `backend/src/modules/commercial/commercial.controller.ts:60` | [Ver](#get-apiv1customerslookupstechnicians) |
| GET | `/api/v1/customers/lookups/equipment` | customers.manage o services.manage o customers.equipment.view | `backend/src/modules/commercial/commercial.controller.ts:66` | [Ver](#get-apiv1customerslookupsequipment) |
| GET | `/api/v1/customers/lookups/catalogs` | customers.view o customers.manage o services.view o services.manage | `backend/src/modules/commercial/commercial.controller.ts:77` | [Ver](#get-apiv1customerslookupscatalogs) |
| POST | `/api/v1/customers/export` | customers.view | `backend/src/modules/commercial/commercial.controller.ts:83` | [Ver](#post-apiv1customersexport) |
| GET | `/api/v1/customers/:id` | customers.view | `backend/src/modules/commercial/commercial.controller.ts:94` | [Ver](#get-apiv1customersid) |
| PATCH | `/api/v1/customers/:id/edit` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:100` | [Ver](#patch-apiv1customersidedit) |
| PATCH | `/api/v1/customers/:id` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:106` | [Ver](#patch-apiv1customersid) |
| DELETE | `/api/v1/customers/:id` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:112` | [Ver](#delete-apiv1customersid) |
| POST | `/api/v1/customers/:id/contacts` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:118` | [Ver](#post-apiv1customersidcontacts) |
| DELETE | `/api/v1/customers/:id/contacts/:contactId` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:124` | [Ver](#delete-apiv1customersidcontactscontactid) |
| POST | `/api/v1/customers/:id/services` | services.manage | `backend/src/modules/commercial/commercial.controller.ts:130` | [Ver](#post-apiv1customersidservices) |
| PATCH | `/api/v1/services/:id` | services.manage | `backend/src/modules/commercial/commercial.controller.ts:136` | [Ver](#patch-apiv1servicesid) |
| GET | `/api/v1/services/:id/changes` | services.view | `backend/src/modules/commercial/commercial.controller.ts:142` | [Ver](#get-apiv1servicesidchanges) |
| POST | `/api/v1/customers/:id/housing` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:148` | [Ver](#post-apiv1customersidhousing) |
| GET | `/api/v1/customers/:id/housing` | customers.view | `backend/src/modules/commercial/commercial.controller.ts:156` | [Ver](#get-apiv1customersidhousing) |
| DELETE | `/api/v1/customers/:id/housing` | customers.manage | `backend/src/modules/commercial/commercial.controller.ts:163` | [Ver](#delete-apiv1customersidhousing) |
| GET | `/api/v1/suppliers` | suppliers.view | `backend/src/modules/commercial/commercial.controller.ts:169` | [Ver](#get-apiv1suppliers) |
| GET | `/api/v1/provider-services` | suppliers.view | `backend/src/modules/commercial/commercial.controller.ts:194` | [Ver](#get-apiv1provider-services) |
| POST | `/api/v1/suppliers/lookup/ruc` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:208` | [Ver](#post-apiv1supplierslookupruc) |
| POST | `/api/v1/suppliers/register` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:214` | [Ver](#post-apiv1suppliersregister) |
| GET | `/api/v1/company-service-records/summary` | company_service_records.view o services.view | `backend/src/modules/commercial/commercial.controller.ts:220` | [Ver](#get-apiv1company-service-recordssummary) |
| GET | `/api/v1/company-service-records/suppliers` | company_service_records.view o company_service_records.manage o services.view o services.manage | `backend/src/modules/commercial/commercial.controller.ts:226` | [Ver](#get-apiv1company-service-recordssuppliers) |
| POST | `/api/v1/company-service-records/lookup` | company_service_records.manage o services.manage | `backend/src/modules/commercial/commercial.controller.ts:236` | [Ver](#post-apiv1company-service-recordslookup) |
| POST | `/api/v1/company-service-records/export` | company_service_records.view o services.view | `backend/src/modules/commercial/commercial.controller.ts:242` | [Ver](#post-apiv1company-service-recordsexport) |
| GET | `/api/v1/company-service-records` | company_service_records.view o services.view | `backend/src/modules/commercial/commercial.controller.ts:253` | [Ver](#get-apiv1company-service-records) |
| POST | `/api/v1/company-service-records` | company_service_records.manage o services.manage | `backend/src/modules/commercial/commercial.controller.ts:266` | [Ver](#post-apiv1company-service-records) |
| GET | `/api/v1/company-service-records/:id` | company_service_records.view o services.view | `backend/src/modules/commercial/commercial.controller.ts:272` | [Ver](#get-apiv1company-service-recordsid) |
| PATCH | `/api/v1/company-service-records/:id` | company_service_records.manage o services.manage | `backend/src/modules/commercial/commercial.controller.ts:278` | [Ver](#patch-apiv1company-service-recordsid) |
| DELETE | `/api/v1/company-service-records/:id` | company_service_records.manage o services.manage | `backend/src/modules/commercial/commercial.controller.ts:288` | [Ver](#delete-apiv1company-service-recordsid) |
| POST | `/api/v1/suppliers` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:294` | [Ver](#post-apiv1suppliers) |
| GET | `/api/v1/suppliers/:id` | suppliers.view | `backend/src/modules/commercial/commercial.controller.ts:300` | [Ver](#get-apiv1suppliersid) |
| PATCH | `/api/v1/suppliers/:id` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:306` | [Ver](#patch-apiv1suppliersid) |
| POST | `/api/v1/suppliers/:id/contacts` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:312` | [Ver](#post-apiv1suppliersidcontacts) |
| POST | `/api/v1/suppliers/:id/bank-accounts` | suppliers.banking.manage | `backend/src/modules/commercial/commercial.controller.ts:318` | [Ver](#post-apiv1suppliersidbank-accounts) |
| GET | `/api/v1/suppliers/:id/bank-accounts/:accountId` | suppliers.banking.view | `backend/src/modules/commercial/commercial.controller.ts:324` | [Ver](#get-apiv1suppliersidbank-accountsaccountid) |
| POST | `/api/v1/suppliers/:id/services` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:330` | [Ver](#post-apiv1suppliersidservices) |
| PATCH | `/api/v1/supplier-services/:id` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:336` | [Ver](#patch-apiv1supplier-servicesid) |
| POST | `/api/v1/suppliers/:id/rentals` | suppliers.manage | `backend/src/modules/commercial/commercial.controller.ts:342` | [Ver](#post-apiv1suppliersidrentals) |

### modules/contractual/contractual.controller.ts (40)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/commercial-contracts/summary` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:33` | [Ver](#get-apiv1commercial-contractssummary) |
| GET | `/api/v1/commercial-contracts/export` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:39` | [Ver](#get-apiv1commercial-contractsexport) |
| GET | `/api/v1/commercial-contracts` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:56` | [Ver](#get-apiv1commercial-contracts) |
| POST | `/api/v1/commercial-contracts` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:70` | [Ver](#post-apiv1commercial-contracts) |
| GET | `/api/v1/commercial-contracts/:id` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:76` | [Ver](#get-apiv1commercial-contractsid) |
| POST | `/api/v1/commercial-contracts/:id/files` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:82` | [Ver](#post-apiv1commercial-contractsidfiles) |
| GET | `/api/v1/commercial-contracts/:id/files/:fileId` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:98` | [Ver](#get-apiv1commercial-contractsidfilesfileid) |
| DELETE | `/api/v1/commercial-contracts/:id/files/:fileId` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:113` | [Ver](#delete-apiv1commercial-contractsidfilesfileid) |
| GET | `/api/v1/contractual-processes/summary` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:123` | [Ver](#get-apiv1contractual-processessummary) |
| GET | `/api/v1/contractual-processes/counterparties` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:129` | [Ver](#get-apiv1contractual-processescounterparties) |
| GET | `/api/v1/contractual-processes/staff` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:139` | [Ver](#get-apiv1contractual-processesstaff) |
| POST | `/api/v1/contractual-processes/lookup` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:149` | [Ver](#post-apiv1contractual-processeslookup) |
| GET | `/api/v1/contractual-processes/flows` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:155` | [Ver](#get-apiv1contractual-processesflows) |
| GET | `/api/v1/contractual-processes` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:165` | [Ver](#get-apiv1contractual-processes) |
| POST | `/api/v1/contractual-processes` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:179` | [Ver](#post-apiv1contractual-processes) |
| GET | `/api/v1/contractual-processes/:id/expediente` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:185` | [Ver](#get-apiv1contractual-processesidexpediente) |
| GET | `/api/v1/contractual-processes/:id/expediente/historial` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:191` | [Ver](#get-apiv1contractual-processesidexpedientehistorial) |
| GET | `/api/v1/contractual-processes/:id` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:197` | [Ver](#get-apiv1contractual-processesid) |
| PATCH | `/api/v1/commercial-contracts/:id` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:203` | [Ver](#patch-apiv1commercial-contractsid) |
| GET | `/api/v1/flow-templates/search` | contracts.view o flow_templates.view | `backend/src/modules/contractual/contractual.controller.ts:213` | [Ver](#get-apiv1flow-templatessearch) |
| GET | `/api/v1/flow-templates` | contracts.view o flow_templates.view | `backend/src/modules/contractual/contractual.controller.ts:223` | [Ver](#get-apiv1flow-templates) |
| POST | `/api/v1/flow-templates` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:233` | [Ver](#post-apiv1flow-templates) |
| GET | `/api/v1/flow-templates/:id` | contracts.view o flow_templates.view | `backend/src/modules/contractual/contractual.controller.ts:239` | [Ver](#get-apiv1flow-templatesid) |
| PATCH | `/api/v1/flow-templates/:id` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:245` | [Ver](#patch-apiv1flow-templatesid) |
| POST | `/api/v1/flow-templates/:id/duplicate` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:255` | [Ver](#post-apiv1flow-templatesidduplicate) |
| DELETE | `/api/v1/flow-templates/:id` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:261` | [Ver](#delete-apiv1flow-templatesid) |
| POST | `/api/v1/flow-templates/:id/draft` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:267` | [Ver](#post-apiv1flow-templatesiddraft) |
| POST | `/api/v1/flow-templates/:id/publish` | contracts.manage o flow_templates.manage | `backend/src/modules/contractual/contractual.controller.ts:277` | [Ver](#post-apiv1flow-templatesidpublish) |
| GET | `/api/v1/commercial-contracts/:id/follow-up` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:283` | [Ver](#get-apiv1commercial-contractsidfollow-up) |
| GET | `/api/v1/contract-flow-stages/:stageId` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:289` | [Ver](#get-apiv1contract-flow-stagesstageid) |
| PATCH | `/api/v1/contract-flow-stages/:stageId/execution` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:295` | [Ver](#patch-apiv1contract-flow-stagesstageidexecution) |
| POST | `/api/v1/contract-flow-stages/:stageId/observations` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:305` | [Ver](#post-apiv1contract-flow-stagesstageidobservations) |
| POST | `/api/v1/contract-flow-stages/:stageId/approvals/request` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:315` | [Ver](#post-apiv1contract-flow-stagesstageidapprovalsrequest) |
| POST | `/api/v1/contract-flow-stages/:stageId/approvals/:approvalId/decision` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:321` | [Ver](#post-apiv1contract-flow-stagesstageidapprovalsapprovaliddecision) |
| POST | `/api/v1/contract-flow-stages/:stageId/complete` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:332` | [Ver](#post-apiv1contract-flow-stagesstageidcomplete) |
| POST | `/api/v1/contract-flow-stages/:stageId/submit` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:338` | [Ver](#post-apiv1contract-flow-stagesstageidsubmit) |
| PATCH | `/api/v1/contract-flow-stages/:stageId/people` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:344` | [Ver](#patch-apiv1contract-flow-stagesstageidpeople) |
| POST | `/api/v1/contract-flow-stages/:stageId/files` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:354` | [Ver](#post-apiv1contract-flow-stagesstageidfiles) |
| GET | `/api/v1/contract-flow-stages/:stageId/files/:fileId` | contracts.view | `backend/src/modules/contractual/contractual.controller.ts:379` | [Ver](#get-apiv1contract-flow-stagesstageidfilesfileid) |
| DELETE | `/api/v1/contract-flow-stages/:stageId/files/:fileId` | contracts.manage | `backend/src/modules/contractual/contractual.controller.ts:394` | [Ver](#delete-apiv1contract-flow-stagesstageidfilesfileid) |

### modules/finance/finance.controller.ts (34)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/billing/issued` | billing.view | `backend/src/modules/finance/finance.controller.ts:26` | [Ver](#get-apiv1billingissued) |
| POST | `/api/v1/billing/issued` | billing.manage | `backend/src/modules/finance/finance.controller.ts:40` | [Ver](#post-apiv1billingissued) |
| GET | `/api/v1/billing/issued/:id` | billing.view | `backend/src/modules/finance/finance.controller.ts:46` | [Ver](#get-apiv1billingissuedid) |
| PATCH | `/api/v1/billing/issued/:id/status` | billing.manage | `backend/src/modules/finance/finance.controller.ts:52` | [Ver](#patch-apiv1billingissuedidstatus) |
| POST | `/api/v1/billing/issued/:id/attachments` | billing.manage | `backend/src/modules/finance/finance.controller.ts:58` | [Ver](#post-apiv1billingissuedidattachments) |
| GET | `/api/v1/billing/issued/:id/attachments/:attachmentId` | billing.view | `backend/src/modules/finance/finance.controller.ts:66` | [Ver](#get-apiv1billingissuedidattachmentsattachmentid) |
| DELETE | `/api/v1/billing/issued/:id/attachments/:attachmentId` | billing.manage | `backend/src/modules/finance/finance.controller.ts:82` | [Ver](#delete-apiv1billingissuedidattachmentsattachmentid) |
| GET | `/api/v1/billing/received` | billing.view | `backend/src/modules/finance/finance.controller.ts:92` | [Ver](#get-apiv1billingreceived) |
| POST | `/api/v1/billing/received` | billing.manage | `backend/src/modules/finance/finance.controller.ts:106` | [Ver](#post-apiv1billingreceived) |
| GET | `/api/v1/billing/received/:id` | billing.view | `backend/src/modules/finance/finance.controller.ts:112` | [Ver](#get-apiv1billingreceivedid) |
| GET | `/api/v1/billing/series` | billing.view | `backend/src/modules/finance/finance.controller.ts:118` | [Ver](#get-apiv1billingseries) |
| POST | `/api/v1/billing/series` | billing.manage | `backend/src/modules/finance/finance.controller.ts:124` | [Ver](#post-apiv1billingseries) |
| GET | `/api/v1/billing/concepts` | billing.view | `backend/src/modules/finance/finance.controller.ts:130` | [Ver](#get-apiv1billingconcepts) |
| POST | `/api/v1/billing/concepts` | billing.manage | `backend/src/modules/finance/finance.controller.ts:136` | [Ver](#post-apiv1billingconcepts) |
| GET | `/api/v1/billing/documents` | billing.view | `backend/src/modules/finance/finance.controller.ts:142` | [Ver](#get-apiv1billingdocuments) |
| GET | `/api/v1/billing/documents/:id` | billing.view | `backend/src/modules/finance/finance.controller.ts:154` | [Ver](#get-apiv1billingdocumentsid) |
| POST | `/api/v1/billing/documents` | billing.manage | `backend/src/modules/finance/finance.controller.ts:160` | [Ver](#post-apiv1billingdocuments) |
| PATCH | `/api/v1/billing/documents/:id/delivery` | billing.manage | `backend/src/modules/finance/finance.controller.ts:166` | [Ver](#patch-apiv1billingdocumentsiddelivery) |
| GET | `/api/v1/billing/electronic-status` | billing.view | `backend/src/modules/finance/finance.controller.ts:172` | [Ver](#get-apiv1billingelectronic-status) |
| GET | `/api/v1/collections/periods` | collections.view | `backend/src/modules/finance/finance.controller.ts:178` | [Ver](#get-apiv1collectionsperiods) |
| GET | `/api/v1/collections/period-preview` | collections.view | `backend/src/modules/finance/finance.controller.ts:184` | [Ver](#get-apiv1collectionsperiod-preview) |
| GET | `/api/v1/collections/period-detail` | collections.view | `backend/src/modules/finance/finance.controller.ts:197` | [Ver](#get-apiv1collectionsperiod-detail) |
| POST | `/api/v1/collections/periods` | collections.manage | `backend/src/modules/finance/finance.controller.ts:207` | [Ver](#post-apiv1collectionsperiods) |
| GET | `/api/v1/collections/customers/:id/account` | collections.view | `backend/src/modules/finance/finance.controller.ts:213` | [Ver](#get-apiv1collectionscustomersidaccount) |
| GET | `/api/v1/collections/customers` | collections.view | `backend/src/modules/finance/finance.controller.ts:223` | [Ver](#get-apiv1collectionscustomers) |
| GET | `/api/v1/collections/customers/:id/payment-context` | collections.view | `backend/src/modules/finance/finance.controller.ts:233` | [Ver](#get-apiv1collectionscustomersidpayment-context) |
| GET | `/api/v1/collections/payment-options` | collections.view | `backend/src/modules/finance/finance.controller.ts:243` | [Ver](#get-apiv1collectionspayment-options) |
| GET | `/api/v1/collections/obligations` | collections.view | `backend/src/modules/finance/finance.controller.ts:249` | [Ver](#get-apiv1collectionsobligations) |
| POST | `/api/v1/collections/payments` | collections.manage | `backend/src/modules/finance/finance.controller.ts:260` | [Ver](#post-apiv1collectionspayments) |
| POST | `/api/v1/collections/payments/:id/evidence` | collections.manage | `backend/src/modules/finance/finance.controller.ts:266` | [Ver](#post-apiv1collectionspaymentsidevidence) |
| GET | `/api/v1/collections/payments/:id/evidence` | collections.view | `backend/src/modules/finance/finance.controller.ts:274` | [Ver](#get-apiv1collectionspaymentsidevidence) |
| GET | `/api/v1/collections/handovers` | collections.view | `backend/src/modules/finance/finance.controller.ts:289` | [Ver](#get-apiv1collectionshandovers) |
| POST | `/api/v1/collections/handovers` | collections.manage | `backend/src/modules/finance/finance.controller.ts:295` | [Ver](#post-apiv1collectionshandovers) |
| GET | `/api/v1/collections/summary` | collections.view | `backend/src/modules/finance/finance.controller.ts:301` | [Ver](#get-apiv1collectionssummary) |

### modules/identity/presentation/identity.controller.ts (41)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| POST | `/api/v1/auth/invitations/accept` | Público | `backend/src/modules/identity/presentation/identity.controller.ts:42` | [Ver](#1-post-apiv1authinvitationsaccept) |
| POST | `/api/v1/auth/login` | Público | `backend/src/modules/identity/presentation/identity.controller.ts:48` | [Ver](#2-post-apiv1authlogin) |
| POST | `/api/v1/auth/verification/resend` | Público | `backend/src/modules/identity/presentation/identity.controller.ts:54` | [Ver](#3-post-apiv1authverificationresend) |
| POST | `/api/v1/auth/verification` | Público | `backend/src/modules/identity/presentation/identity.controller.ts:60` | [Ver](#4-post-apiv1authverification) |
| POST | `/api/v1/auth/logout` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:72` | [Ver](#5-post-apiv1authlogout) |
| GET | `/api/v1/auth/session` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:79` | [Ver](#6-get-apiv1authsession) |
| GET | `/api/v1/form-drafts/:formKey` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:84` | [Ver](#7-get-apiv1form-draftsformkey) |
| PUT | `/api/v1/form-drafts/:formKey` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:89` | [Ver](#8-put-apiv1form-draftsformkey) |
| DELETE | `/api/v1/form-drafts/:formKey` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:94` | [Ver](#9-delete-apiv1form-draftsformkey) |
| POST | `/api/v1/auth/company` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/identity.controller.ts:99` | [Ver](#10-post-apiv1authcompany) |
| GET | `/api/v1/companies` | companies.view | `backend/src/modules/identity/presentation/identity.controller.ts:107` | [Ver](#11-get-apiv1companies) |
| GET | `/api/v1/companies/:companyId` | companies.view | `backend/src/modules/identity/presentation/identity.controller.ts:120` | [Ver](#12-get-apiv1companiescompanyid) |
| POST | `/api/v1/companies/lookup/ruc` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:126` | [Ver](#13-post-apiv1companieslookupruc) |
| POST | `/api/v1/companies` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:132` | [Ver](#14-post-apiv1companies) |
| DELETE | `/api/v1/companies/:companyId` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:138` | [Ver](#15-delete-apiv1companiescompanyid) |
| POST | `/api/v1/companies/:companyId/logo` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:144` | [Ver](#16-post-apiv1companiescompanyidlogo) |
| GET | `/api/v1/companies/:companyId/logo` | companies.view | `backend/src/modules/identity/presentation/identity.controller.ts:161` | [Ver](#17-get-apiv1companiescompanyidlogo) |
| DELETE | `/api/v1/companies/:companyId/logo` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:175` | [Ver](#18-delete-apiv1companiescompanyidlogo) |
| POST | `/api/v1/companies/:companyId/certificate` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:181` | [Ver](#19-post-apiv1companiescompanyidcertificate) |
| PATCH | `/api/v1/companies/:companyId/tax-credentials` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:197` | [Ver](#20-patch-apiv1companiescompanyidtax-credentials) |
| PATCH | `/api/v1/companies/:companyId` | companies.manage | `backend/src/modules/identity/presentation/identity.controller.ts:207` | [Ver](#21-patch-apiv1companiescompanyid) |
| GET | `/api/v1/users` | users.view | `backend/src/modules/identity/presentation/identity.controller.ts:217` | [Ver](#22-get-apiv1users) |
| GET | `/api/v1/users/email-available` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:232` | [Ver](#23-get-apiv1usersemail-available) |
| GET | `/api/v1/users/registration-options` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:238` | [Ver](#24-get-apiv1usersregistration-options) |
| GET | `/api/v1/users/:userId` | users.view | `backend/src/modules/identity/presentation/identity.controller.ts:244` | [Ver](#25-get-apiv1usersuserid) |
| POST | `/api/v1/users/bulk` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:250` | [Ver](#26-post-apiv1usersbulk) |
| POST | `/api/v1/users` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:256` | [Ver](#27-post-apiv1users) |
| PATCH | `/api/v1/users/:userId` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:262` | [Ver](#28-patch-apiv1usersuserid) |
| POST | `/api/v1/users/:userId/access` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:272` | [Ver](#29-post-apiv1usersuseridaccess) |
| POST | `/api/v1/users/:userId/invitation` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:283` | [Ver](#30-post-apiv1usersuseridinvitation) |
| POST | `/api/v1/users/:userId/password` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:289` | [Ver](#31-post-apiv1usersuseridpassword) |
| POST | `/api/v1/users/role-assignments/:assignmentId/revoke` | users.manage | `backend/src/modules/identity/presentation/identity.controller.ts:299` | [Ver](#32-post-apiv1usersrole-assignmentsassignmentidrevoke) |
| GET | `/api/v1/access/roles` | access.view | `backend/src/modules/identity/presentation/identity.controller.ts:308` | [Ver](#33-get-apiv1accessroles) |
| GET | `/api/v1/audit` | audit.view | `backend/src/modules/identity/presentation/identity.controller.ts:314` | [Ver](#34-get-apiv1audit) |
| GET | `/api/v1/audit/export` | audit.view | `backend/src/modules/identity/presentation/identity.controller.ts:330` | [Ver](#35-get-apiv1auditexport) |
| GET | `/api/v1/audit/:eventId` | audit.view | `backend/src/modules/identity/presentation/identity.controller.ts:349` | [Ver](#36-get-apiv1auditeventid) |
| GET | `/api/v1/staff` | staff.view | `backend/src/modules/identity/presentation/identity.controller.ts:355` | [Ver](#37-get-apiv1staff) |
| GET | `/api/v1/settings/session` | settings.view | `backend/src/modules/identity/presentation/identity.controller.ts:361` | [Ver](#38-get-apiv1settingssession) |
| PATCH | `/api/v1/settings/session` | settings.manage | `backend/src/modules/identity/presentation/identity.controller.ts:367` | [Ver](#39-patch-apiv1settingssession) |
| GET | `/api/v1/dashboard/summary` | dashboard.view | `backend/src/modules/identity/presentation/identity.controller.ts:373` | [Ver](#40-get-apiv1dashboardsummary) |
| GET | `/api/v1/dashboard/executive` | dashboard.view | `backend/src/modules/identity/presentation/identity.controller.ts:379` | [Ver](#41-get-apiv1dashboardexecutive) |

### modules/identity/presentation/mobile-access.controller.ts (14)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/account/profile` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:87` | [Ver](#42-get-apiv1accountprofile) |
| POST | `/api/v1/account/photo` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:92` | [Ver](#43-post-apiv1accountphoto) |
| GET | `/api/v1/account/photo` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:100` | [Ver](#44-get-apiv1accountphoto) |
| GET | `/api/v1/users/:userId/grants` | users.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:109` | [Ver](#45-get-apiv1usersuseridgrants) |
| POST | `/api/v1/users/:userId/grants` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:115` | [Ver](#46-post-apiv1usersuseridgrants) |
| DELETE | `/api/v1/users/:userId/grants/:grantId` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:120` | [Ver](#47-delete-apiv1usersuseridgrantsgrantid) |
| GET | `/api/v1/mobile/accesses` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:125` | [Ver](#48-get-apiv1mobileaccesses) |
| GET | `/api/v1/mobile/accesses/employees` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:138` | [Ver](#49-get-apiv1mobileaccessesemployees) |
| GET | `/api/v1/mobile/accesses/:id` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:148` | [Ver](#50-get-apiv1mobileaccessesid) |
| POST | `/api/v1/mobile/accesses` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:154` | [Ver](#51-post-apiv1mobileaccesses) |
| PATCH | `/api/v1/mobile/accesses/:id` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:160` | [Ver](#52-patch-apiv1mobileaccessesid) |
| GET | `/api/v1/mobile/devices` | users.mobile.view | `backend/src/modules/identity/presentation/mobile-access.controller.ts:170` | [Ver](#53-get-apiv1mobiledevices) |
| POST | `/api/v1/mobile/devices/enroll` | Sesión; validación del servicio | `backend/src/modules/identity/presentation/mobile-access.controller.ts:176` | [Ver](#54-post-apiv1mobiledevicesenroll) |
| POST | `/api/v1/mobile/devices/:id/reset` | mobile.devices.reset | `backend/src/modules/identity/presentation/mobile-access.controller.ts:181` | [Ver](#55-post-apiv1mobiledevicesidreset) |

### modules/identity/presentation/user-access.controller.ts (3)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/users/:userId/profile` | users.view | `backend/src/modules/identity/presentation/user-access.controller.ts:90` | [Ver](#56-get-apiv1usersuseridprofile) |
| GET | `/api/v1/users/:userId/edit` | users.manage | `backend/src/modules/identity/presentation/user-access.controller.ts:96` | [Ver](#57-get-apiv1usersuseridedit) |
| PUT | `/api/v1/users/:userId/edit` | users.manage | `backend/src/modules/identity/presentation/user-access.controller.ts:102` | [Ver](#58-put-apiv1usersuseridedit) |

### modules/infrastructure/infrastructure.controller.ts (14)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| POST | `/api/v1/maps/geocode` | network_nodes.view o network_nodes.manage o customers.view o customers.manage o tasks.view o tasks.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:21` | [Ver](#post-apiv1mapsgeocode) |
| POST | `/api/v1/maps/reverse-geocode` | network_nodes.view o network_nodes.manage o customers.view o customers.manage o tasks.view o tasks.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:34` | [Ver](#post-apiv1mapsreverse-geocode) |
| GET | `/api/v1/network-nodes/summary` | network_nodes.view | `backend/src/modules/infrastructure/infrastructure.controller.ts:47` | [Ver](#get-apiv1network-nodessummary) |
| GET | `/api/v1/network-nodes` | network_nodes.view | `backend/src/modules/infrastructure/infrastructure.controller.ts:53` | [Ver](#get-apiv1network-nodes) |
| GET | `/api/v1/network-nodes/:id` | network_nodes.view | `backend/src/modules/infrastructure/infrastructure.controller.ts:78` | [Ver](#get-apiv1network-nodesid) |
| POST | `/api/v1/network-nodes` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:84` | [Ver](#post-apiv1network-nodes) |
| PATCH | `/api/v1/network-nodes/:id` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:90` | [Ver](#patch-apiv1network-nodesid) |
| PATCH | `/api/v1/network-nodes/:id/status` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:100` | [Ver](#patch-apiv1network-nodesidstatus) |
| DELETE | `/api/v1/network-nodes/:id` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:110` | [Ver](#delete-apiv1network-nodesid) |
| POST | `/api/v1/network-nodes/:id/photo` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:116` | [Ver](#post-apiv1network-nodesidphoto) |
| GET | `/api/v1/network-nodes/:id/photo` | network_nodes.view | `backend/src/modules/infrastructure/infrastructure.controller.ts:132` | [Ver](#get-apiv1network-nodesidphoto) |
| POST | `/api/v1/network-nodes/:id/media` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:146` | [Ver](#post-apiv1network-nodesidmedia) |
| GET | `/api/v1/network-nodes/:id/media/:mediaId` | network_nodes.view | `backend/src/modules/infrastructure/infrastructure.controller.ts:162` | [Ver](#get-apiv1network-nodesidmediamediaid) |
| DELETE | `/api/v1/network-nodes/:id/media/:mediaId` | network_nodes.manage | `backend/src/modules/infrastructure/infrastructure.controller.ts:177` | [Ver](#delete-apiv1network-nodesidmediamediaid) |

### modules/notifications/notifications.controller.ts (5)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/notifications` | Sesión; validación del servicio | `backend/src/modules/notifications/notifications.controller.ts:10` | [Ver](#get-apiv1notifications) |
| GET | `/api/v1/notifications/unread-count` | Sesión; validación del servicio | `backend/src/modules/notifications/notifications.controller.ts:30` | [Ver](#get-apiv1notificationsunread-count) |
| GET | `/api/v1/notifications/recent` | Sesión; validación del servicio | `backend/src/modules/notifications/notifications.controller.ts:35` | [Ver](#get-apiv1notificationsrecent) |
| PATCH | `/api/v1/notifications/read-all` | Sesión; validación del servicio | `backend/src/modules/notifications/notifications.controller.ts:40` | [Ver](#patch-apiv1notificationsread-all) |
| PATCH | `/api/v1/notifications/:id/read` | Sesión; validación del servicio | `backend/src/modules/notifications/notifications.controller.ts:45` | [Ver](#patch-apiv1notificationsidread) |

### modules/operations/operations.controller.ts (41)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/catalog/services/summary` | services.view | `backend/src/modules/operations/operations.controller.ts:34` | [Ver](#get-apiv1catalogservicessummary) |
| GET | `/api/v1/catalog/services/available-for-contract` | customers.view o customers.manage o services.view o services.manage | `backend/src/modules/operations/operations.controller.ts:40` | [Ver](#get-apiv1catalogservicesavailable-for-contract) |
| GET | `/api/v1/catalog/services` | services.view | `backend/src/modules/operations/operations.controller.ts:50` | [Ver](#get-apiv1catalogservices) |
| GET | `/api/v1/catalog/services/:id` | services.view | `backend/src/modules/operations/operations.controller.ts:61` | [Ver](#get-apiv1catalogservicesid) |
| POST | `/api/v1/catalog/services` | services.manage | `backend/src/modules/operations/operations.controller.ts:67` | [Ver](#post-apiv1catalogservices) |
| PATCH | `/api/v1/catalog/services/:id` | services.manage | `backend/src/modules/operations/operations.controller.ts:73` | [Ver](#patch-apiv1catalogservicesid) |
| PATCH | `/api/v1/catalog/services/:id/activate` | services.manage | `backend/src/modules/operations/operations.controller.ts:79` | [Ver](#patch-apiv1catalogservicesidactivate) |
| PATCH | `/api/v1/catalog/services/:id/deactivate` | services.manage | `backend/src/modules/operations/operations.controller.ts:85` | [Ver](#patch-apiv1catalogservicesiddeactivate) |
| DELETE | `/api/v1/catalog/services/:id` | services.manage | `backend/src/modules/operations/operations.controller.ts:91` | [Ver](#delete-apiv1catalogservicesid) |
| GET | `/api/v1/service-types` | services.view | `backend/src/modules/operations/operations.controller.ts:97` | [Ver](#get-apiv1service-types) |
| POST | `/api/v1/service-types` | services.manage | `backend/src/modules/operations/operations.controller.ts:103` | [Ver](#post-apiv1service-types) |
| PATCH | `/api/v1/service-types/:id` | services.manage | `backend/src/modules/operations/operations.controller.ts:109` | [Ver](#patch-apiv1service-typesid) |
| GET | `/api/v1/service-plans` | services.view | `backend/src/modules/operations/operations.controller.ts:115` | [Ver](#get-apiv1service-plans) |
| POST | `/api/v1/service-plans` | services.manage | `backend/src/modules/operations/operations.controller.ts:121` | [Ver](#post-apiv1service-plans) |
| PATCH | `/api/v1/service-plans/:id` | services.manage | `backend/src/modules/operations/operations.controller.ts:127` | [Ver](#patch-apiv1service-plansid) |
| GET | `/api/v1/agreements` | services.view | `backend/src/modules/operations/operations.controller.ts:133` | [Ver](#get-apiv1agreements) |
| POST | `/api/v1/agreements` | services.manage | `backend/src/modules/operations/operations.controller.ts:139` | [Ver](#post-apiv1agreements) |
| GET | `/api/v1/contracts` | contracts.view | `backend/src/modules/operations/operations.controller.ts:145` | [Ver](#get-apiv1contracts) |
| GET | `/api/v1/contracts/:id` | contracts.view | `backend/src/modules/operations/operations.controller.ts:157` | [Ver](#get-apiv1contractsid) |
| POST | `/api/v1/contracts` | contracts.manage | `backend/src/modules/operations/operations.controller.ts:163` | [Ver](#post-apiv1contracts) |
| PATCH | `/api/v1/contracts/:id` | contracts.manage | `backend/src/modules/operations/operations.controller.ts:169` | [Ver](#patch-apiv1contractsid) |
| POST | `/api/v1/contracts/:id/stages` | contracts.manage | `backend/src/modules/operations/operations.controller.ts:175` | [Ver](#post-apiv1contractsidstages) |
| GET | `/api/v1/work-orders` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:181` | [Ver](#get-apiv1work-orders) |
| GET | `/api/v1/work-orders/dashboard` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:192` | [Ver](#get-apiv1work-ordersdashboard) |
| GET | `/api/v1/work-orders/dashboard/trend` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:202` | [Ver](#get-apiv1work-ordersdashboardtrend) |
| GET | `/api/v1/work-orders/:id` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:212` | [Ver](#get-apiv1work-ordersid) |
| POST | `/api/v1/work-orders` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:218` | [Ver](#post-apiv1work-orders) |
| POST | `/api/v1/work-orders/:id/tasks` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:224` | [Ver](#post-apiv1work-ordersidtasks) |
| GET | `/api/v1/tasks` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:230` | [Ver](#get-apiv1tasks) |
| GET | `/api/v1/tasks/search` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:255` | [Ver](#get-apiv1taskssearch) |
| GET | `/api/v1/tasks/:id/summary` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:266` | [Ver](#get-apiv1tasksidsummary) |
| POST | `/api/v1/tasks` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:272` | [Ver](#post-apiv1tasks) |
| DELETE | `/api/v1/tasks/:id` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:278` | [Ver](#delete-apiv1tasksid) |
| PATCH | `/api/v1/tasks/:id/status` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:284` | [Ver](#patch-apiv1tasksidstatus) |
| GET | `/api/v1/technical-follow-up` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:290` | [Ver](#get-apiv1technical-follow-up) |
| GET | `/api/v1/technical-follow-up/technicians/:employeeId` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:301` | [Ver](#get-apiv1technical-follow-uptechniciansemployeeid) |
| GET | `/api/v1/technical-follow-up/tasks/:taskId` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:311` | [Ver](#get-apiv1technical-follow-uptaskstaskid) |
| POST | `/api/v1/tasks/:id/approve` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:321` | [Ver](#post-apiv1tasksidapprove) |
| POST | `/api/v1/tasks/:id/return` | work_orders.manage | `backend/src/modules/operations/operations.controller.ts:327` | [Ver](#post-apiv1tasksidreturn) |
| GET | `/api/v1/tasks/:taskId/evidences/:evidenceId/download` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:333` | [Ver](#get-apiv1taskstaskidevidencesevidenceiddownload) |
| GET | `/api/v1/work-performance` | work_orders.view | `backend/src/modules/operations/operations.controller.ts:351` | [Ver](#get-apiv1work-performance) |

### modules/personnel/employee.controller.ts (16)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/employees` | staff.view | `backend/src/modules/personnel/employee.controller.ts:15` | [Ver](#get-apiv1employees) |
| POST | `/api/v1/employees/bulk` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:29` | [Ver](#post-apiv1employeesbulk) |
| POST | `/api/v1/employees/lookup/dni` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:35` | [Ver](#post-apiv1employeeslookupdni) |
| POST | `/api/v1/employees/lookup/ruc` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:41` | [Ver](#post-apiv1employeeslookupruc) |
| GET | `/api/v1/employees/areas` | staff.view | `backend/src/modules/personnel/employee.controller.ts:47` | [Ver](#get-apiv1employeesareas) |
| GET | `/api/v1/employees/:id` | staff.view | `backend/src/modules/personnel/employee.controller.ts:53` | [Ver](#get-apiv1employeesid) |
| POST | `/api/v1/employees` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:59` | [Ver](#post-apiv1employees) |
| PATCH | `/api/v1/employees/:id` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:65` | [Ver](#patch-apiv1employeesid) |
| DELETE | `/api/v1/employees/:id` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:71` | [Ver](#delete-apiv1employeesid) |
| POST | `/api/v1/employees/:id/photo` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:77` | [Ver](#post-apiv1employeesidphoto) |
| DELETE | `/api/v1/employees/:id/photo` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:93` | [Ver](#delete-apiv1employeesidphoto) |
| GET | `/api/v1/employees/:id/photo` | staff.view | `backend/src/modules/personnel/employee.controller.ts:99` | [Ver](#get-apiv1employeesidphoto) |
| GET | `/api/v1/employees/:id/files` | staff.view | `backend/src/modules/personnel/employee.controller.ts:113` | [Ver](#get-apiv1employeesidfiles) |
| POST | `/api/v1/employees/:id/files` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:119` | [Ver](#post-apiv1employeesidfiles) |
| DELETE | `/api/v1/employees/:id/files/:fileId` | employees.manage | `backend/src/modules/personnel/employee.controller.ts:135` | [Ver](#delete-apiv1employeesidfilesfileid) |
| GET | `/api/v1/employees/:id/files/:fileId` | staff.view | `backend/src/modules/personnel/employee.controller.ts:145` | [Ver](#get-apiv1employeesidfilesfileid) |

### modules/personnel/payroll.controller.ts (14)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/payroll/settlements` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:14` | [Ver](#get-apiv1payrollsettlements) |
| GET | `/api/v1/payroll/indicators` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:20` | [Ver](#get-apiv1payrollindicators) |
| GET | `/api/v1/payroll/employees` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:26` | [Ver](#get-apiv1payrollemployees) |
| GET | `/api/v1/payroll/settlements/:id` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:36` | [Ver](#get-apiv1payrollsettlementsid) |
| POST | `/api/v1/payroll/settlements` | employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:42` | [Ver](#post-apiv1payrollsettlements) |
| PATCH | `/api/v1/payroll/settlements/:id` | employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:48` | [Ver](#patch-apiv1payrollsettlementsid) |
| POST | `/api/v1/payroll/settlements/:id/pay` | employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:54` | [Ver](#post-apiv1payrollsettlementsidpay) |
| POST | `/api/v1/payroll/settlements/:id/void` | employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:60` | [Ver](#post-apiv1payrollsettlementsidvoid) |
| GET | `/api/v1/payroll/settlements/:id/pdf` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:66` | [Ver](#get-apiv1payrollsettlementsidpdf) |
| POST | `/api/v1/payroll/personnel-export` | staff.view o employees.manage o employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:73` | [Ver](#post-apiv1payrollpersonnel-export) |
| GET | `/api/v1/payroll/cash-box/defaults` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:80` | [Ver](#get-apiv1payrollcash-boxdefaults) |
| POST | `/api/v1/payroll/cash-box/preview` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:86` | [Ver](#post-apiv1payrollcash-boxpreview) |
| POST | `/api/v1/payroll/cash-box` | employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:92` | [Ver](#post-apiv1payrollcash-box) |
| GET | `/api/v1/payroll/cash-box/:id/xlsx` | employees.compensation.view o employees.compensation.manage | `backend/src/modules/personnel/payroll.controller.ts:98` | [Ver](#get-apiv1payrollcash-boxidxlsx) |

### modules/reminders/reminders.controller.ts (14)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/reminders/metrics` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:13` | [Ver](#get-apiv1remindersmetrics) |
| GET | `/api/v1/reminders/events` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:19` | [Ver](#get-apiv1remindersevents) |
| GET | `/api/v1/reminders/lookups` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:25` | [Ver](#get-apiv1reminderslookups) |
| GET | `/api/v1/reminders/recipients/search` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:31` | [Ver](#get-apiv1remindersrecipientssearch) |
| POST | `/api/v1/reminders/recipients/count` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:46` | [Ver](#post-apiv1remindersrecipientscount) |
| GET | `/api/v1/reminders` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:52` | [Ver](#get-apiv1reminders) |
| POST | `/api/v1/reminders` | reminders.manage o customers.manage | `backend/src/modules/reminders/reminders.controller.ts:63` | [Ver](#post-apiv1reminders) |
| POST | `/api/v1/reminders/preview` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:69` | [Ver](#post-apiv1reminderspreview) |
| GET | `/api/v1/reminders/:id` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:75` | [Ver](#get-apiv1remindersid) |
| PATCH | `/api/v1/reminders/:id` | reminders.manage o customers.manage | `backend/src/modules/reminders/reminders.controller.ts:81` | [Ver](#patch-apiv1remindersid) |
| PATCH | `/api/v1/reminders/:id/status` | reminders.manage o customers.manage | `backend/src/modules/reminders/reminders.controller.ts:87` | [Ver](#patch-apiv1remindersidstatus) |
| DELETE | `/api/v1/reminders/:id` | reminders.manage o customers.manage | `backend/src/modules/reminders/reminders.controller.ts:93` | [Ver](#delete-apiv1remindersid) |
| POST | `/api/v1/reminders/:id/duplicate` | reminders.manage o customers.manage | `backend/src/modules/reminders/reminders.controller.ts:99` | [Ver](#post-apiv1remindersidduplicate) |
| GET | `/api/v1/whatsapp/sessions` | reminders.view o customers.view | `backend/src/modules/reminders/reminders.controller.ts:105` | [Ver](#get-apiv1whatsappsessions) |

### modules/warehouse/warehouse.controller.ts (33)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/warehouse/summary` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:20` | [Ver](#get-apiv1warehousesummary) |
| GET | `/api/v1/warehouse/stock` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:26` | [Ver](#get-apiv1warehousestock) |
| GET | `/api/v1/warehouse/categories` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:32` | [Ver](#get-apiv1warehousecategories) |
| POST | `/api/v1/warehouse/categories` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:38` | [Ver](#post-apiv1warehousecategories) |
| GET | `/api/v1/warehouse/brands` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:44` | [Ver](#get-apiv1warehousebrands) |
| POST | `/api/v1/warehouse/brands` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:50` | [Ver](#post-apiv1warehousebrands) |
| GET | `/api/v1/warehouse/units` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:56` | [Ver](#get-apiv1warehouseunits) |
| POST | `/api/v1/warehouse/units` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:62` | [Ver](#post-apiv1warehouseunits) |
| GET | `/api/v1/warehouse/sites` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:68` | [Ver](#get-apiv1warehousesites) |
| POST | `/api/v1/warehouse/sites` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:74` | [Ver](#post-apiv1warehousesites) |
| GET | `/api/v1/warehouse/products` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:80` | [Ver](#get-apiv1warehouseproducts) |
| GET | `/api/v1/warehouse/products/search` | warehouse.view o warehouse.manage o mobile.inventory.read o mobile.inventory.exit | `backend/src/modules/warehouse/warehouse.controller.ts:86` | [Ver](#get-apiv1warehouseproductssearch) |
| GET | `/api/v1/warehouse/staff` | warehouse.view o warehouse.manage o mobile.inventory.read o mobile.inventory.exit | `backend/src/modules/warehouse/warehouse.controller.ts:92` | [Ver](#get-apiv1warehousestaff) |
| GET | `/api/v1/warehouse/products/export` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:98` | [Ver](#get-apiv1warehouseproductsexport) |
| POST | `/api/v1/warehouse/products/:id/image` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:108` | [Ver](#post-apiv1warehouseproductsidimage) |
| DELETE | `/api/v1/warehouse/products/:id/image` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:116` | [Ver](#delete-apiv1warehouseproductsidimage) |
| GET | `/api/v1/warehouse/products/:id/image` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:122` | [Ver](#get-apiv1warehouseproductsidimage) |
| POST | `/api/v1/warehouse/products` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:132` | [Ver](#post-apiv1warehouseproducts) |
| DELETE | `/api/v1/warehouse/products/:id` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:138` | [Ver](#delete-apiv1warehouseproductsid) |
| GET | `/api/v1/warehouse/movements` | warehouse.view | `backend/src/modules/warehouse/warehouse.controller.ts:144` | [Ver](#get-apiv1warehousemovements) |
| GET | `/api/v1/warehouse/movements/indicators` | warehouse.view o warehouse.manage o mobile.inventory.read | `backend/src/modules/warehouse/warehouse.controller.ts:150` | [Ver](#get-apiv1warehousemovementsindicators) |
| GET | `/api/v1/warehouse/movements/registrars` | warehouse.view o warehouse.manage o mobile.inventory.read | `backend/src/modules/warehouse/warehouse.controller.ts:156` | [Ver](#get-apiv1warehousemovementsregistrars) |
| GET | `/api/v1/warehouse/movements/documents` | warehouse.view o warehouse.manage o mobile.inventory.read | `backend/src/modules/warehouse/warehouse.controller.ts:162` | [Ver](#get-apiv1warehousemovementsdocuments) |
| GET | `/api/v1/warehouse/movements/documents/:id` | warehouse.view o warehouse.manage o mobile.inventory.read | `backend/src/modules/warehouse/warehouse.controller.ts:168` | [Ver](#get-apiv1warehousemovementsdocumentsid) |
| GET | `/api/v1/warehouse/movements/out/pending-returns` | warehouse.view o warehouse.manage o mobile.inventory.read o mobile.inventory.entry | `backend/src/modules/warehouse/warehouse.controller.ts:174` | [Ver](#get-apiv1warehousemovementsoutpending-returns) |
| GET | `/api/v1/warehouse/movements/out/:id/returnable-items` | warehouse.view o warehouse.manage o mobile.inventory.read o mobile.inventory.entry | `backend/src/modules/warehouse/warehouse.controller.ts:180` | [Ver](#get-apiv1warehousemovementsoutidreturnable-items) |
| POST | `/api/v1/warehouse/movements/out` | warehouse.manage o mobile.inventory.exit | `backend/src/modules/warehouse/warehouse.controller.ts:186` | [Ver](#post-apiv1warehousemovementsout) |
| POST | `/api/v1/warehouse/movements/in/returns` | warehouse.manage o mobile.inventory.entry | `backend/src/modules/warehouse/warehouse.controller.ts:194` | [Ver](#post-apiv1warehousemovementsinreturns) |
| POST | `/api/v1/warehouse/movements/documents/:id/confirm` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:202` | [Ver](#post-apiv1warehousemovementsdocumentsidconfirm) |
| POST | `/api/v1/warehouse/movements/documents/:id/void` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:208` | [Ver](#post-apiv1warehousemovementsdocumentsidvoid) |
| POST | `/api/v1/warehouse/movements` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:214` | [Ver](#post-apiv1warehousemovements) |
| POST | `/api/v1/warehouse/movements/:id/confirm` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:225` | [Ver](#post-apiv1warehousemovementsidconfirm) |
| POST | `/api/v1/warehouse/movements/:id/void` | warehouse.manage | `backend/src/modules/warehouse/warehouse.controller.ts:231` | [Ver](#post-apiv1warehousemovementsidvoid) |

### platform/health/health.controller.ts (2)

| Método | Ruta | Acceso declarado | Fuente | Detalle |
|---|---|---|---|---|
| GET | `/api/v1/health/live` | Público | `backend/src/platform/health/health.controller.ts:14` | [Ver](#get-apiv1healthlive) |
| GET | `/api/v1/health/ready` | Público | `backend/src/platform/health/health.controller.ts:21` | [Ver](#get-apiv1healthready) |


## 9. Puesta en marcha local y conexión desde la red local

### 9.1. Levantar el entorno existente

Requisitos: Node.js 24, npm y Docker Desktop iniciado. Los comandos siguientes son para PowerShell.

1. Abrir Docker Desktop y entrar en la raíz del proyecto:

```powershell
cd 'd:\COTAS PERU S.A.C\Software\H-CRM ISP\H-ISP Enterprise'
```

2. Conservar los archivos `.env` y `backend/.env` existentes. Solo en una instalación nueva se copian desde sus ejemplos:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
```

Completar las credenciales de forma coherente entre ambos archivos. No sobrescribir los archivos de un entorno que ya funciona.

3. Iniciar únicamente PostgreSQL y Redis:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
```

Esperar hasta que ambos aparezcan como `healthy`.

4. Preparar el backend:

```powershell
cd backend
npm ci
node --env-file=.env node_modules/prisma/build/index.js migrate status
node --env-file=.env node_modules/prisma/build/index.js migrate deploy
npm run prisma:generate
npm run start:dev
```

`migrate deploy` aplica solo las migraciones pendientes. Si el puerto 3000 ya está ocupado por otra instancia de la API, detener esa instancia antes de iniciar una nueva.

5. Alternativa compilada, que es la utilizada actualmente:

```powershell
cd backend
npm run build
node --env-file=.env --enable-source-maps dist/main
```

6. Worker opcional, en otra terminal dentro de `backend`:

```powershell
node --env-file=.env --enable-source-maps dist/worker.js
```

7. Frontend web opcional, en otra terminal:

```powershell
cd frontend
npm ci
npm run dev
```

8. Comprobar la API:

```powershell
curl.exe -i http://127.0.0.1:3000/api/v1/health/live
curl.exe -i http://127.0.0.1:3000/api/v1/health/ready
```

Respuestas observadas:

```json
{"status":"ok"}
```

```json
{"status":"ok","checks":{"database":"up","redis":"up"}}
```

La semilla `npm run prisma:seed` está destinada a inicializar un entorno nuevo. Reemplaza los permisos de los roles definidos en el catálogo. `node scripts/sync-access-catalog.mjs` también reemplaza los permisos de esos roles. No ejecutar ninguno de los dos como paso rutinario sobre la base existente.

Para detener la infraestructura conservando los datos:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml stop postgres redis
```

No usar `docker compose down -v`, porque elimina los volúmenes.

### 9.2. Consultar PostgreSQL desde el equipo anfitrión

```powershell
docker exec -it h-ispenterprise-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Dentro de `psql`: `\dt` lista tablas, `\d users` describe una tabla y `\q` sale. Para respaldar la base:

```powershell
docker exec h-ispenterprise-postgres-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/hisp-backup.dump'
docker cp h-ispenterprise-postgres-1:/tmp/hisp-backup.dump ./hisp-backup.dump
```

Estas operaciones son exclusivas del equipo de backend.

### 9.3. Aceptar conexiones de otros dispositivos

`backend/src/main.ts` ya inicia la API con:

```typescript
await app.listen(env.port, '0.0.0.0');
```

Por tanto, no hace falta cambiar la dirección de escucha. Comprobarlo con:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3000 | Select-Object LocalAddress,LocalPort,OwningProcess
```

Mantener PostgreSQL y Redis publicados únicamente en `127.0.0.1`.

### 9.4. Identificar la IP del equipo

```powershell
ipconfig
Get-NetIPConfiguration | Where-Object { $_.NetAdapter.Status -eq 'Up' } |
  Select-Object InterfaceAlias,@{n='IPv4';e={$_.IPv4Address.IPAddress -join ', '}},@{n='Gateway';e={$_.IPv4DefaultGateway.NextHop -join ', '}}
Get-NetConnectionProfile
```

En la fecha de este informe:

| Interfaz | IPv4 | Uso |
|---|---|---|
| Wi-Fi | `192.168.1.37` | Red local principal observada; perfil de red **Pública** |
| Ethernet | `10.10.0.113` | Otra red conectada |
| VirtualBox | `192.168.56.1` | Adaptador virtual; no usar para el teléfono |
| WSL / Hyper-V | `172.18.192.1` | Adaptador virtual; no usar para el teléfono |

Estas direcciones pueden cambiar por DHCP. Se recomienda reservar la IP del equipo en el router. Elegir la interfaz que esté en la misma red que el teléfono.

### 9.5. URL base según el dispositivo

| Cliente | URL base |
|---|---|
| Pruebas en el mismo PC | `http://127.0.0.1:3000/api/v1` |
| Emulador estándar de Android | `http://10.0.2.2:3000/api/v1` |
| Teléfono físico en la misma Wi-Fi | `http://192.168.1.37:3000/api/v1` |
| Teléfono físico por USB con `adb reverse` | `http://127.0.0.1:3000/api/v1` |
| Simulador de iOS | `http://localhost:3000/api/v1` |
| Despliegue Compose a través de Nginx | `http://<IP_LAN>:8080/api/v1`, sujeto a HTTPS porque producción usa cookies `Secure` |
| Producción | `https://<dominio-api>/api/v1` |

En el emulador Android, `localhost` y `127.0.0.1` representan el propio dispositivo virtual. `10.0.2.2` representa el PC anfitrión.

Para usar USB:

```powershell
adb devices
adb reverse tcp:3000 tcp:3000
adb reverse --list
```

### 9.6. CORS y encabezado Origin

El backend exige `Origin` o `Referer` en todas las solicitudes autenticadas que modifican datos. Los clientes nativos de Flutter normalmente no envían `Origin`, por lo que Flutter debe agregarlo explícitamente.

Opciones:

1. **Usar un origen ya permitido.** Flutter envía `Origin: http://localhost:5173`. No requiere cambiar el backend. Es válido para un cliente nativo, que controla sus encabezados.
2. **Registrar un origen para la red local.** Agregar a `backend/.env`:

```dotenv
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.37:3000
```

Reiniciar la API y enviar `Origin: http://192.168.1.37:3000`. Esta opción, o el registro del origen de Flutter Web, es necesaria si se prueba Flutter en un navegador.

Conservar como **primer** elemento de `CORS_ORIGINS` la URL de la aplicación web, porque los enlaces de invitación enviados por correo se construyen con ese primer origen.

El origen debe coincidir exactamente: esquema, host y puerto, sin barra final. En desarrollo solo existe equivalencia entre `localhost` y `127.0.0.1` cuando comparten protocolo y puerto. No se permite `CORS_ORIGINS=*`.

CORS afecta principalmente a navegadores. La comprobación de `Origin` del backend afecta a cualquier cliente autenticado, incluido Flutter nativo.

### 9.7. Firewall de Windows

Durante la revisión, Windows Firewall estaba activo en los perfiles Dominio, Privado y Público. Existían reglas de entrada habilitadas para `Node.js JavaScript Runtime` y `Docker Desktop Backend` en el perfil Público. La API respondió desde el propio PC mediante `http://192.168.1.37:3000`; no se realizó una prueba desde un teléfono.

Si el teléfono no conecta, abrir PowerShell **como administrador** y crear una regla limitada a la subred local:

```powershell
New-NetFirewallRule -DisplayName "H-ISP API desarrollo TCP 3000" `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 `
  -RemoteAddress LocalSubnet -Profile Private,Domain
```

Si la red Wi-Fi es de confianza, cambiar su perfil a Privado:

```powershell
Get-NetConnectionProfile
Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Private
```

Revisar reglas existentes:

```powershell
Get-NetFirewallRule -DisplayName "*Node.js*","*H-ISP*" |
  Select-Object DisplayName,Enabled,Direction,Action,Profile
```

Una regla de bloqueo tiene prioridad sobre una de permiso. Revisar también firewalls de antivirus. Retirar la regla al terminar:

```powershell
Remove-NetFirewallRule -DisplayName "H-ISP API desarrollo TCP 3000"
```

No abrir los puertos 5432 ni 6380.

### 9.8. Diagnóstico de conectividad

| Síntoma | Causa probable | Acción |
|---|---|---|
| Conexión rechazada | API detenida, puerto incorrecto o URL `localhost` en el emulador | Revisar `Get-NetTCPConnection` y usar la URL de la tabla anterior |
| Tiempo de espera agotado | Firewall, redes distintas, VPN o aislamiento entre clientes Wi-Fi | Abrir `http://<IP>:3000/api/v1/health/live` en el navegador del teléfono; revisar firewall |
| `health/live` funciona y `health/ready` devuelve 503 | PostgreSQL o Redis no disponibles | Revisar contenedores y `DATABASE_URL` / `REDIS_URL` |
| Android no permite HTTP | Tráfico sin cifrar bloqueado | Habilitar HTTP solo en la variante de depuración |
| 401 `UNAUTHENTICATED` | No se envió `hisp_session`, la cookie venció o la sesión fue revocada | Guardar y reenviar cookies; volver a iniciar sesión |
| 403 «La solicitud no superó la verificación de origen.» | Falta `Origin` o no está permitido | Enviar un `Origin` incluido en `CORS_ORIGINS` |
| 403 de CSRF | Falta `X-CSRF-Token` o no corresponde a la sesión | Enviar el valor de la cookie `hisp_csrf` |
| 403 `FORBIDDEN` | Falta el permiso o la empresa no está asignada | Consultar `/auth/session` y cambiar de empresa si corresponde |
| 400 por campo adicional | El JSON contiene propiedades que el DTO no declara | Enviar únicamente los campos documentados |
| 413 o error al subir archivos | Archivo mayor que el límite | Respetar el límite específico del endpoint |
| 503 `VERIFICATION_DELIVERY_FAILED` | Falló el envío SMTP | Revisar la configuración SMTP del backend |
| La sesión funciona en desarrollo y falla en producción | Cookie `Secure` enviada por HTTP | Publicar la API mediante HTTPS |
| El usuario pierde la sesión aunque siga activo | La cookie se emite con un `Max-Age` inicial y las solicitudes posteriores no la renuevan | Volver a autenticar; considerar una mejora del backend que renueve la cookie |

## 10. Ejemplos de peticiones

Los ejemplos usan PowerShell y Node.js 24, que ya es requisito del proyecto. El script guarda las cookies únicamente en memoria. Las consultas de salud, la respuesta sin sesión, la validación de un inicio de sesión vacío y la solicitud CORS previa se comprobaron contra la API local. El inicio de sesión completo requiere las credenciales de una cuenta y el código enviado a su correo.

Guardar como `hisp-api-test.mjs` y ejecutar `node hisp-api-test.mjs`. El script solicita los datos de forma interactiva y realiza únicamente lecturas después de autenticar, además del cierre de sesión.

```javascript
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const base = process.env.HISP_API_URL || 'http://127.0.0.1:3000/api/v1';
const origin = process.env.HISP_ORIGIN || 'http://localhost:5173';
const cookies = new Map();
const rl = readline.createInterface({ input, output });

async function call(method, route, body) {
  const headers = { Accept: 'application/json', 'X-Request-Id': crypto.randomUUID() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookies.size) {
    headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.Origin = origin;
    if (cookies.has('hisp_csrf')) headers['X-CSRF-Token'] = cookies.get('hisp_csrf');
  }
  const response = await fetch(base + route, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const item of response.headers.getSetCookie()) {
    const pair = item.split(';')[0];
    const index = pair.indexOf('=');
    const name = pair.slice(0, index);
    const value = pair.slice(index + 1);
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, data };
}

try {
  console.log(await call('GET', '/health/ready'));
  const email = await rl.question('Correo: ');
  const password = process.env.HISP_PASSWORD || await rl.question('Contraseña: ');
  const login = await call('POST', '/auth/login', { email, password });
  if (login.status !== 201) throw new Error(JSON.stringify(login));

  const code = await rl.question('Código de 6 dígitos recibido por correo: ');
  const verified = await call('POST', '/auth/verification', {
    challengeId: login.data.challengeId,
    code: code.trim(),
  });
  if (verified.status !== 201) throw new Error(JSON.stringify(verified));

  const session = await call('GET', '/auth/session');
  console.log(JSON.stringify(session, null, 2));

  const companyId = process.env.HISP_COMPANY_ID;
  if (companyId) {
    console.log(await call('POST', '/auth/company', { companyId }));
  }

  for (const route of [
    '/account/profile',
    '/tasks',
    '/work-orders',
    '/customers',
    '/warehouse/products',
    '/network-nodes',
    '/notifications',
  ]) {
    const result = await call('GET', route);
    console.log('\nGET', route, 'HTTP', result.status);
    console.log(JSON.stringify(result.data, null, 2)?.slice(0, 2000));
  }
} finally {
  if (cookies.has('hisp_session')) console.log(await call('POST', '/auth/logout'));
  rl.close();
}
```

Un 403 en alguna de las consultas indica que la cuenta de prueba no tiene el permiso de ese módulo. Para definir la URL y la contraseña antes de ejecutar:

```powershell
$env:HISP_API_URL = 'http://192.168.1.37:3000/api/v1'
$env:HISP_ORIGIN = 'http://localhost:5173'
node .\hisp-api-test.mjs
```

### 10.1. Equivalentes con curl

Guardar los cuerpos en archivos JSON evita problemas de comillas en PowerShell.

`login.json`:

```json
{ "email": "<correo>", "password": "<contraseña>" }
```

```powershell
curl.exe -i -X POST http://127.0.0.1:3000/api/v1/auth/login `
  -H "Content-Type: application/json" --data-binary "@login.json"
```

`verification.json`:

```json
{ "challengeId": "<challengeId>", "code": "<código de 6 dígitos>" }
```

```powershell
curl.exe -i -c hisp-cookies.txt -X POST http://127.0.0.1:3000/api/v1/auth/verification `
  -H "Content-Type: application/json" --data-binary "@verification.json"

curl.exe -s -b hisp-cookies.txt http://127.0.0.1:3000/api/v1/auth/session
curl.exe -s -b hisp-cookies.txt http://127.0.0.1:3000/api/v1/account/profile
curl.exe -s -b hisp-cookies.txt http://127.0.0.1:3000/api/v1/tasks
```

Extraer el token CSRF del archivo de cookies:

```powershell
$csrf = ((Get-Content .\hisp-cookies.txt | Where-Object { $_ -match 'hisp_csrf' }) -split "`t")[-1]
```

`company.json`:

```json
{ "companyId": "<uuid de una empresa de la sesión>" }
```

`device.json`:

```json
{
  "installId": "<identificador estable de instalación, 8 a 80 caracteres>",
  "platform": "android",
  "model": "<modelo>",
  "appVersion": "1.0.0"
}
```

```powershell
curl.exe -s -b hisp-cookies.txt -X POST http://127.0.0.1:3000/api/v1/auth/company `
  -H "Origin: http://localhost:5173" -H "X-CSRF-Token: $csrf" `
  -H "Content-Type: application/json" --data-binary "@company.json"

curl.exe -s -b hisp-cookies.txt -X POST http://127.0.0.1:3000/api/v1/mobile/devices/enroll `
  -H "Origin: http://localhost:5173" -H "X-CSRF-Token: $csrf" `
  -H "Content-Type: application/json" --data-binary "@device.json"

curl.exe -s -b hisp-cookies.txt -X POST http://127.0.0.1:3000/api/v1/account/photo `
  -H "Origin: http://localhost:5173" -H "X-CSRF-Token: $csrf" `
  -F "file=@C:\ruta\foto.jpg;type=image/jpeg"

curl.exe -s -b hisp-cookies.txt -o perfil.jpg http://127.0.0.1:3000/api/v1/account/photo

curl.exe -s -b hisp-cookies.txt -X POST http://127.0.0.1:3000/api/v1/auth/logout `
  -H "Origin: http://localhost:5173" -H "X-CSRF-Token: $csrf"

Remove-Item .\hisp-cookies.txt, .\login.json, .\verification.json -ErrorAction SilentlyContinue
```

El registro del dispositivo vincula la cuenta a esa instalación. Usar un identificador estable para no consumir otro cupo de dispositivos. Los archivos de cookies contienen credenciales de sesión y deben eliminarse después de la prueba.

## 11. Configuración recomendada para Flutter

Esta sección es una **recomendación de implementación del cliente**. No existe todavía un proyecto Flutter dentro de este repositorio. Los paquetes sugeridos deben agregarse con `flutter pub add`, que selecciona versiones compatibles con el SDK instalado.

### 11.1. Dependencias y estructura

```powershell
flutter pub add dio flutter_secure_storage drift drift_flutter sqlite3_flutter_libs path_provider connectivity_plus uuid image_picker geolocator mobile_scanner
```

`mobile_scanner` solo permite leer códigos en el dispositivo; su utilidad depende de que exista un endpoint o un campo del backend con el que relacionar el contenido leído.

```text
lib/
├── main.dart
├── core/
│   ├── config/app_config.dart
│   ├── network/api_client.dart
│   ├── network/api_error.dart
│   ├── storage/session_storage.dart
│   └── database/local_database.dart
├── features/
│   ├── auth/
│   │   ├── data/auth_api.dart
│   │   ├── domain/session.dart
│   │   └── presentation/
│   ├── devices/
│   ├── tasks/
│   ├── work_orders/
│   ├── customers/
│   ├── inventory/
│   ├── network_nodes/
│   ├── notifications/
│   └── sync/
└── shared/
```

Cada módulo debe separar el servicio HTTP, los modelos y el repositorio. El repositorio decide si lee de la red o de la caché local.

### 11.2. Configuración por entorno

```dart
class AppConfig {
  static const apiBaseUrl = String.fromEnvironment(
    'HISP_API_URL',
    defaultValue: 'http://10.0.2.2:3000/api/v1',
  );
  static const origin = String.fromEnvironment(
    'HISP_ORIGIN',
    defaultValue: 'http://localhost:5173',
  );
}
```

```powershell
# Emulador Android
flutter run --dart-define=HISP_API_URL=http://10.0.2.2:3000/api/v1 --dart-define=HISP_ORIGIN=http://localhost:5173

# Dispositivo físico
flutter run --dart-define=HISP_API_URL=http://192.168.1.37:3000/api/v1 --dart-define=HISP_ORIGIN=http://localhost:5173

# Producción
flutter build apk --release --dart-define=HISP_API_URL=https://<dominio-api>/api/v1 --dart-define=HISP_ORIGIN=https://<dominio-web>
```

Los valores `--dart-define` quedan incorporados en la aplicación; no deben contener secretos del backend.

Android, en `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.CAMERA" />
```

Solo para depuración, en `android/app/src/debug/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:usesCleartextTraffic="true" />
</manifest>
```

iOS, en `ios/Runner/Info.plist`, agregar las descripciones de uso de cámara y ubicación:

```xml
<key>NSCameraUsageDescription</key>
<string>H-ISP usa la cámara para registrar fotografías y evidencias.</string>
<key>NSPhotoLibraryUsageDescription</key>
<string>H-ISP permite adjuntar fotografías existentes.</string>
<key>NSLocationWhenInUseUsageDescription</key>
<string>H-ISP registra la ubicación durante el trabajo técnico.</string>
```

Para HTTP en desarrollo con iOS puede configurarse una excepción local de App Transport Security. Mantener HTTPS obligatorio en producción.

### 11.3. Gestión segura de la sesión

Guardar `hisp_session` y `hisp_csrf` con `flutter_secure_storage` (Android Keystore y iOS Keychain). No guardar contraseñas ni códigos de verificación. No registrar encabezados `Cookie`, `Set-Cookie` ni `X-CSRF-Token`.

El backend no emite JWT, access tokens ni refresh tokens. Ante un 401, la aplicación debe detener la sincronización, conservar las operaciones pendientes asociadas al mismo usuario y solicitar un nuevo inicio de sesión en dos pasos.

```dart
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SessionStorage {
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Future<String?> get session => _storage.read(key: 'hisp_session');
  Future<String?> get csrf => _storage.read(key: 'hisp_csrf');

  Future<void> capture(List<String>? setCookies) async {
    if (setCookies == null) return;
    for (final header in setCookies) {
      final pair = header.split(';').first;
      final index = pair.indexOf('=');
      if (index <= 0) continue;
      final name = pair.substring(0, index).trim();
      final value = pair.substring(index + 1).trim();
      if (name != 'hisp_session' && name != 'hisp_csrf') continue;
      if (value.isEmpty) {
        await _storage.delete(key: name);
      } else {
        await _storage.write(key: name, value: value);
      }
    }
  }

  Future<void> clear() async {
    await _storage.delete(key: 'hisp_session');
    await _storage.delete(key: 'hisp_csrf');
  }
}
```

### 11.4. Cliente API y errores

```dart
import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

import '../config/app_config.dart';
import '../storage/session_storage.dart';

class ApiError implements Exception {
  final int? status;
  final String code;
  final String message;
  final String? correlationId;
  final bool network;

  ApiError({
    this.status,
    required this.code,
    required this.message,
    this.correlationId,
    this.network = false,
  });

  @override
  String toString() => '$code: $message';
}

class ApiClient {
  final SessionStorage storage;
  final void Function() onUnauthenticated;
  final Dio dio;

  ApiClient(this.storage, {required this.onUnauthenticated})
      : dio = Dio(BaseOptions(
          baseUrl: AppConfig.apiBaseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 60),
          sendTimeout: const Duration(seconds: 60),
          followRedirects: false,
          validateStatus: (_) => true,
        ));

  Future<dynamic> request(
    String method,
    String path, {
    Object? data,
    Map<String, dynamic>? query,
    bool binary = false,
  }) async {
    final headers = <String, dynamic>{
      'Accept': binary ? '*/*' : 'application/json',
      'X-Request-Id': const Uuid().v4(),
    };
    final session = await storage.session;
    final csrf = await storage.csrf;
    final cookies = <String>[
      if (session != null) 'hisp_session=$session',
      if (csrf != null) 'hisp_csrf=$csrf',
    ];
    if (cookies.isNotEmpty) headers['Cookie'] = cookies.join('; ');

    final verb = method.toUpperCase();
    if (!const ['GET', 'HEAD', 'OPTIONS'].contains(verb)) {
      headers['Origin'] = AppConfig.origin;
      if (csrf != null) headers['X-CSRF-Token'] = csrf;
    }

    late Response<dynamic> response;
    try {
      response = await dio.request<dynamic>(
        path,
        data: data,
        queryParameters: query,
        options: Options(
          method: verb,
          headers: headers,
          responseType: binary ? ResponseType.bytes : ResponseType.json,
        ),
      );
    } on DioException catch (e) {
      throw ApiError(
        code: 'NETWORK_ERROR',
        message: 'No se pudo conectar con el servidor.',
        network: e.response == null,
      );
    }

    await storage.capture(response.headers['set-cookie']);
    final status = response.statusCode ?? 0;
    if (status >= 200 && status < 300) return response.data;

    dynamic body = response.data;
    if (body is List<int>) {
      try {
        body = jsonDecode(utf8.decode(body));
      } catch (_) {
        body = null;
      }
    }
    final error = body is Map && body['error'] is Map
        ? Map<String, dynamic>.from(body['error'] as Map)
        : <String, dynamic>{};

    if (status == 401 && session != null) {
      await storage.clear();
      onUnauthenticated();
    }
    throw ApiError(
      status: status,
      code: error['code']?.toString() ?? 'HTTP_$status',
      message: error['message']?.toString() ?? 'Error del servidor ($status).',
      correlationId: error['correlationId']?.toString(),
    );
  }
}
```

Agregar al inicio de ese archivo:

```dart
import 'dart:convert';
```

Usar rutas relativas sin barra inicial o con barra inicial de forma consistente. En Dio, si `baseUrl` es `http://host:3000/api/v1`, una ruta `/tasks` se concatena conservando el prefijo. No incluir una barra inicial duplicada.

### 11.5. Servicio de autenticación y modelos

```dart
class CompanyModel {
  final String companyId;
  final String legalName;
  final String? tradeName;
  final bool isDefault;

  CompanyModel({
    required this.companyId,
    required this.legalName,
    required this.tradeName,
    required this.isDefault,
  });

  factory CompanyModel.fromJson(Map<String, dynamic> json) => CompanyModel(
        companyId: json['companyId'] as String,
        legalName: json['legalName'] as String,
        tradeName: json['tradeName'] as String?,
        isDefault: json['isDefault'] as bool? ?? false,
      );
}

class SessionModel {
  final String userId;
  final String email;
  final String firstName;
  final String lastName;
  final String? activeCompanyId;
  final List<CompanyModel> companies;
  final Set<String> permissions;
  final String sessionPolicy;
  final int sessionTimeoutMs;

  SessionModel.fromJson(Map<String, dynamic> json)
      : userId = (json['user'] as Map)['id'] as String,
        email = (json['user'] as Map)['email'] as String,
        firstName = (json['user'] as Map)['firstName'] as String,
        lastName = (json['user'] as Map)['lastName'] as String,
        activeCompanyId = json['activeCompanyId'] as String?,
        companies = (json['companies'] as List)
            .map((e) => CompanyModel.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList(),
        permissions = (json['permissions'] as List).cast<String>().toSet(),
        sessionPolicy = json['sessionPolicy'] as String,
        sessionTimeoutMs = (json['sessionTimeoutMs'] as num).toInt();

  bool can(String permission) => permissions.contains(permission);
}

class AuthApi {
  final ApiClient api;
  AuthApi(this.api);

  Future<String> login(String email, String password) async {
    final data = await api.request('POST', '/auth/login',
        data: {'email': email, 'password': password});
    return data['challengeId'] as String;
  }

  Future<void> resend(String challengeId) async {
    await api.request('POST', '/auth/verification/resend',
        data: {'challengeId': challengeId});
  }

  Future<SessionModel> verify(String challengeId, String code) async {
    final data = await api.request('POST', '/auth/verification',
        data: {'challengeId': challengeId, 'code': code});
    return SessionModel.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<SessionModel> session() async {
    final data = await api.request('GET', '/auth/session');
    return SessionModel.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<SessionModel> selectCompany(String companyId) async {
    final data = await api.request('POST', '/auth/company',
        data: {'companyId': companyId});
    return SessionModel.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> logout() async {
    try {
      await api.request('POST', '/auth/logout');
    } finally {
      await api.storage.clear();
    }
  }
}
```

Flujo recomendado al iniciar la aplicación:

1. Recuperar las cookies del almacenamiento seguro.
2. Llamar a `GET /auth/session`. Si no hay cookies o responde 401, mostrar el inicio de sesión.
3. Comprobar que `permissions` contiene `mobile.access`. Si el usuario tiene varias empresas, seleccionar primero la empresa autorizada para móvil.
4. Generar un UUID de instalación la primera vez y conservarlo en almacenamiento seguro. Enviar `POST /mobile/devices/enroll` con ese identificador.
5. Cargar `GET /account/profile` y los módulos permitidos.

Si el cierre de sesión ocurre sin conexión, borrar las credenciales locales no revoca la sesión en el servidor; esta seguirá vigente hasta que expire. Informar al usuario y limpiar la caché visible.

### 11.6. Carga de archivos

```dart
Future<dynamic> uploadProfilePhoto(ApiClient api, String filePath) async {
  final form = FormData.fromMap({
    'file': await MultipartFile.fromFile(filePath),
  });
  return api.request('POST', '/account/photo', data: form);
}
```

Dio establece automáticamente `multipart/form-data` con su boundary. Comprimir las fotografías antes de enviarlas, por ejemplo con `image_picker`, respetando el formato aceptado por cada endpoint. Las imágenes protegidas deben descargarse con el mismo cliente autenticado; una URL directa sin cookies devuelve 401.

### 11.7. Conversión de datos

| Dato de la API | Tipo Dart recomendado |
|---|---|
| UUID | `String` |
| Fecha y hora ISO 8601 | `DateTime.parse(value).toUtc()`; mostrar en hora local de Perú (UTC−5) |
| Fecha sin hora `YYYY-MM-DD` | Conservar como `String` para evitar cambios de día |
| Decimal monetario | `String` o una biblioteca decimal; evitar cálculos monetarios con `double` |
| Número JSON | Leer como `num` y convertir con `toInt()` o `toDouble()` |
| Campo opcional o nulo | Tipo nullable |
| Estado | Conservar el `String` original y contemplar valores desconocidos |

### 11.8. Tratamiento de errores

| Resultado | Comportamiento recomendado |
|---|---|
| Sin conexión o tiempo agotado | Mostrar caché disponible. Reintentar lecturas con espera progresiva. Para escrituras, comprobar el estado en el servidor antes de repetir, porque la solicitud pudo haberse procesado |
| 400 | Mostrar `error.message` y marcar la operación local como requiere corrección |
| 401 | Pausar la cola y volver a autenticar |
| 403 `CSRF_REJECTED` | Revisar `Origin` y CSRF; no tratarlo como falta de permisos funcionales |
| 403 `FORBIDDEN` | Actualizar la sesión y ocultar la acción; retirar datos locales a los que ya no se tenga acceso |
| 404 | Actualizar o eliminar el registro de la caché |
| 409 | Descargar la versión actual del servidor y pedir al usuario que resuelva el conflicto |
| 429 | Esperar antes de reintentar |
| 5xx | Reintentar lecturas; aplicar la misma precaución a escrituras |

Guardar `correlationId` en los diagnósticos para localizar la solicitud en los registros del backend.

### 11.9. Almacenamiento local

Crear una base SQLite local con Drift, exclusivamente como caché y cola del dispositivo. No sustituye a PostgreSQL.

```sql
CREATE TABLE cache_entries (
  user_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  record_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (user_id, company_id, resource, record_id)
);

CREATE TABLE pending_operations (
  local_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  payload TEXT,
  attachment_path TEXT,
  depends_on TEXT,
  base_updated_at TEXT,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL
);
```

Estas tablas son una propuesta para Flutter; no existen en el backend. Guardar fotografías pendientes en el directorio privado de la aplicación y almacenar solo su ruta en SQLite. Separar siempre los datos por usuario y empresa. Al cambiar de empresa, mostrar únicamente la caché de la nueva empresa.

### 11.10. Sincronización offline

El backend actual no ofrece un protocolo general de sincronización. La siguiente estrategia es una propuesta para el cliente y para trabajo futuro del backend.

1. **Descarga inicial:** con conexión, descargar las tareas, órdenes, clientes e inventario que el usuario puede consultar y guardar la fecha de descarga.
2. **Trabajo sin conexión:** permitir consultar esa caché y registrar localmente avances, comentarios, ubicaciones y fotografías, según los endpoints existentes de cada módulo.
3. **Cola:** procesar las operaciones en orden de creación, respetando dependencias. Enviar primero la operación principal y después sus archivos cuando el archivo dependa del identificador creado.
4. **Empresa correcta:** antes de enviar una operación, comprobar que la sesión esté en la misma empresa registrada en la cola. Serializar los cambios de empresa y la sincronización, porque la empresa activa pertenece a la sesión completa.
5. **Reautenticación:** si la sesión expiró, pausar la cola. Enviar los pendientes solo después de que el mismo usuario vuelva a iniciar sesión.
6. **Conflictos:** antes de aplicar un cambio, consultar el registro actual. Si cambió desde la descarga, detener esa operación y solicitar revisión.
7. **Operaciones sensibles:** mantener en línea los cobros, la facturación, las confirmaciones y anulaciones de inventario y los cambios administrativos, salvo que el backend incorpore idempotencia.
8. **Límites:** respetar el límite de solicitudes y evitar consultas periódicas innecesarias, porque cada solicitud autenticada actualiza la actividad de la sesión.

Algunas operaciones de almacén y finanzas ya aceptan un campo `idempotencyKey`; su uso se detalla en cada módulo. Cuando exista, generar una clave por operación local, guardarla en la cola y reutilizar la misma en todos los reintentos. `X-Request-Id` solo sirve para correlacionar registros y no evita operaciones duplicadas.

Para ofrecer sincronización completa, el backend necesitaría extender la idempotencia al resto de las escrituras y agregar descarga incremental de cambios, registro de eliminaciones y resolución de conflictos.

## 12. Matriz de integración móvil

**Existente:** el endpoint está implementado y puede consumirse con los permisos indicados. **Incompleto:** existe una parte de la función, pero falta soporte para completar el flujo móvil. **Pendiente:** no existe un endpoint para esa función. Los 330 endpoints registrados en el índice de la sección 8 existen; esta matriz resume su preparación para la aplicación móvil. Los detalles por módulo están en las subsecciones de matriz de las secciones 6 y 7.

### 12.1. Funciones disponibles

| Función | Endpoints | Estado |
|---|---|---|
| Disponibilidad del servicio | `GET /health/live`, `GET /health/ready` | Existente |
| Inicio de sesión en dos pasos | `POST /auth/login`, `POST /auth/verification`, `POST /auth/verification/resend` | Existente |
| Consulta de sesión y cierre | `GET /auth/session`, `POST /auth/logout` | Existente |
| Activación por invitación | `POST /auth/invitations/accept` | Existente |
| Cambio de empresa | `POST /auth/company` | Existente |
| Perfil y fotografía de la cuenta | `GET /account/profile`, `GET/POST /account/photo` | Existente |
| Registro y administración de dispositivos | `POST /mobile/devices/enroll`, `GET /mobile/devices`, `POST /mobile/devices/:id/reset`, `/mobile/accesses` | Existente, con las limitaciones de control móvil descritas abajo |
| Clientes y ubicación del cliente | `GET /customers`, `GET /customers/:id`, `GET/POST /customers/:id/housing` | Existente |
| Servicios y contratos | `GET /contracts`, `GET /commercial-contracts`, `GET /contractual-processes` | Existente |
| Consulta de órdenes y tareas | `GET /work-orders`, `GET /work-orders/:id`, `GET /tasks`, `GET /tasks/:id/summary` | Existente, con limitaciones para técnicos |
| Inventario móvil | `GET /warehouse/products/search`, `POST /warehouse/movements/out`, `POST /warehouse/movements/in/returns` | Existente; los documentos móviles quedan en borrador hasta su confirmación |
| Nodos de red y fotografías | `/network-nodes`, `/network-nodes/:id/photo`, `/network-nodes/:id/media` | Existente |
| Geocodificación | `POST /maps/geocode`, `POST /maps/reverse-geocode` | Existente |
| Cobranza y evidencia de pago | `GET /collections/customers`, `GET /collections/customers/:id/payment-context`, `POST /collections/payments`, `POST /collections/payments/:id/evidence` | Existente |
| Notificaciones internas | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read` | Existente |
| Actividades y recordatorios | `/activities`, `/reminders` | Existente |
| Borradores de formularios | `GET/PUT/DELETE /form-drafts/:formKey` | Existente; no constituyen sincronización offline |

Las rutas de esta matriz omiten el prefijo común `/api/v1`.

### 12.2. Funciones incompletas

| Función | Estado | Lo que existe | Lo que falta |
|---|---|---|---|
| Tareas del técnico | Incompleto | Consulta y `PATCH /tasks/:id/status` con `work_orders.manage` | Filtro por técnico asignado y aplicación de `mobile.tasks.read` y `mobile.tasks.update` |
| Evidencias de tareas | Incompleto | `GET /tasks/:taskId/evidences/:evidenceId/download` y requisitos al registrar tareas | Carga de fotografías y evidencias desde la aplicación |
| Instalaciones | Incompleto | Permisos `mobile.installations.*` y servicios comerciales | Endpoints específicos para registrar o verificar instalaciones con esos permisos |
| QR y códigos de barras | Incompleto | Campos `qrCode` y `barcode` en almacén y búsqueda textual | Generación de QR y resolución exacta de un código escaneado |
| Control de acceso móvil | Incompleto | Registro de acceso móvil y enrolamiento de dispositivos | Aplicación del estado móvil y del dispositivo en todas las solicitudes |
| Renovación de sesión | Incompleto | La actividad extiende la sesión en el servidor en modo de inactividad | Reemisión de cookies y endpoint de renovación |
| Reintentos de escritura | Incompleto | `idempotencyKey` en determinadas operaciones de almacén y finanzas | Idempotencia general para las demás escrituras |
| Coordenadas de clientes | Incompleto | Almacenamiento y consulta de coordenadas | Devolver la precisión completa almacenada |
| Conformidad y firmas | Incompleto | Lectura de actas en el detalle de órdenes y adjuntos de contratos | Registro de conformidad y firma desde el móvil |

### 12.3. Funciones pendientes

| Función | Estado | Observación |
|---|---|---|
| Sincronización offline | Pendiente | Existe el permiso `mobile.sync.execute`, pero no hay endpoints de sincronización, descarga incremental ni resolución de conflictos |
| Envío de ubicación GPS del técnico | Pendiente | `technician_location_reports` existe y el seguimiento técnico lee ubicaciones; no hay endpoint para registrar nuevas ubicaciones |
| Completar listas de verificación y comentar tareas | Pendiente | Solo consulta |
| Asistencia o marcación de entrada y salida | Pendiente | Solo existen horarios de trabajo |
| Edición o cierre de órdenes de trabajo | Pendiente | Las órdenes pueden crearse y consultarse |
| Notificaciones push | Pendiente | No hay registro de tokens FCM/APNs |
| Autenticación Bearer, JWT o refresh token | Pendiente | La autenticación actual usa cookies |
| Recuperación de contraseña por el propio usuario | Pendiente | Solo restablecimiento administrativo |
| Autoservicio del empleado | Pendiente | `GET /account/profile` devuelve datos básicos; no hay consulta propia completa de horarios y pagos |
| Reportes | Retirado | El módulo fue eliminado por la migración `20261225173000_remove_reports_module` |

### 12.4. Prioridad recomendada antes de publicar la aplicación

1. Implementar la carga de evidencias, el registro de ubicación y la actualización de listas de verificación de tareas.
2. Aplicar los permisos móviles de tareas, instalaciones y evidencias, y limitar al técnico a sus asignaciones.
3. Vincular las sesiones móviles al dispositivo enrolado y al estado del acceso móvil.
4. Definir el contrato de sincronización offline y ampliar la idempotencia.
5. Publicar la API mediante HTTPS y persistir los archivos subidos si se despliega con Docker.

## 13. Anexo: catálogo de errores del backend

Errores `AppError` declarados en el código fuente. Cuando un mensaje se construye dinámicamente se muestra la expresión entre marcadores. Un mismo código puede tener varios mensajes; se muestran hasta tres ejemplos.

| HTTP | Código | Mensaje | Módulo |
|---|---|---|---|
| 400 | `ACCOUNT_REQUIRED` | El trabajador debe tener una cuenta de usuario vinculada para autorizar el acceso móvil. | identity |
| 400 | `ADVANCE_BLOCKED` | 'No se puede enviar la etapa a revisión: ${pending.blocking.join(' ')}'<br>'No se puede completar la etapa: ${pending.blocking.join(' ')}' | contractual |
| 400 | `APPROVAL_BLOCKED` | Esta aprobación permanece bloqueada hasta completar la dependencia anterior. | contractual |
| 400 | `APPROVAL_LOCKED` | Esta aprobación ya fue resuelta. | contractual |
| 400 | `COMPANY_REQUIRED` | Seleccione al menos una empresa asignada.<br>Seleccione la empresa activa. | identity, reminders |
| 400 | `DEFAULT_COMPANY_REQUIRED` | Seleccione la empresa predeterminada. | identity |
| 400 | `DUPLICATE_COMPANY` | La lista de empresas contiene elementos duplicados. | identity |
| 400 | `DUPLICATE_PERMISSION` | La lista de permisos contiene elementos duplicados. | identity |
| 400 | `DUPLICATE_PLAN` | 'El tipo o plan «${name}» está repetido en este servicio.' | operations |
| 400 | `FILE_LIMIT` | 'Este requisito admite como máximo ${maxFiles} archivo${maxFiles === 1 ? '' : 's'}.'<br>Cada registro admite como máximo 5 archivos adjuntos. | contractual, personnel |
| 400 | `FLOW_VALIDATION` | 'La plantilla no supera la validación: ${errors.join(' ')}' | contractual |
| 400 | `INVALID_ACCOUNT` | Verifique el número de cuenta.<br>cciMessage | commercial |
| 400 | `INVALID_AMOUNT` | El monto es obligatorio.<br>error<br>No se aceptan importes negativos. | commercial, personnel |
| 400 | `INVALID_APPROVAL` | No hay aprobadores configurados en la etapa. | contractual |
| 400 | `INVALID_AREA` | El área no pertenece a la empresa seleccionada. | personnel |
| 400 | `INVALID_AUDIENCE` | Defina el grupo de clientes. | reminders |
| 400 | `INVALID_CASHBOX` | Incluya al menos un gasto en el requerimiento.<br>El requerimiento no puede mezclar liquidaciones en PEN y USD. | personnel |
| 400 | `INVALID_CATEGORY` | Seleccione una categoría válida.<br>Una categoría no puede ser su propia categoría superior.<br>La categoría superior forma un ciclo. | operations, warehouse |
| 400 | `INVALID_CERTIFICATE` | El certificado debe ser PFX, P12, PEM, CER o CRT de hasta 1 MB.<br>Seleccione el certificado digital. | identity |
| 400 | `INVALID_COMPANY` | Seleccione la empresa responsable.<br>La empresa no coincide con la ficha del trabajador.<br>No se puede cambiar la empresa del acceso móvil. | commercial, identity, operations, personnel |
| 400 | `INVALID_CONCEPT` | currencyIssue<br>priceIssue | finance |
| 400 | `INVALID_CONDITION` | Indique la condición de los productos recibidos. | warehouse |
| 400 | `INVALID_CONTRACT` | El número de contrato es obligatorio.<br>La fecha de registro es obligatoria.<br>La fecha de vencimiento no puede ser anterior al inicio de vigencia. | contractual, operations |
| 400 | `INVALID_COORDINATES` | Latitud y longitud deben informarse juntas o quedar pendientes. | infrastructure |
| 400 | `INVALID_CREDENTIAL_MODE` | La modalidad de credenciales no es válida. | identity |
| 400 | `INVALID_CREDENTIALS` | La modalidad de invitación no admite una contraseña inicial.<br>Las credenciales no corresponden a la modalidad seleccionada. | identity |
| 400 | `INVALID_CURRENCY` | La moneda debe ser PEN o USD. | commercial |
| 400 | `INVALID_CUSTOMER` | identity<br>El teléfono principal debe tener 9 dígitos.<br>Indique los nombres y el apellido paterno. | commercial, infrastructure |
| 400 | `INVALID_DATE` | issue<br>Fecha inválida. | commercial, contractual |
| 400 | `INVALID_DATES` | La fecha de término no puede ser anterior al inicio del acuerdo. | infrastructure |
| 400 | `INVALID_DEFAULT_COMPANY` | La empresa predeterminada debe pertenecer a las empresas asignadas.<br>La empresa de contexto no coincide con la empresa predeterminada. | identity |
| 400 | `INVALID_DEVICE` | El identificador de instalación no es válido. | identity |
| 400 | `INVALID_DOCUMENT` | El RUC debe contener exactamente 11 dígitos.<br>kind === 'dni' ? 'El DNI debe contener exactamente 8 dígitos.' : 'El RUC debe contener exactamente 11 dígitos.'<br>issue | commercial, contractual, finance, personnel |
| 400 | `INVALID_DRAFT` | El borrador es demasiado grande para guardarse.<br>La clave del borrador no es válida. | identity |
| 400 | `INVALID_EMAIL` | El correo no es válido.<br>Ingrese un correo electrónico válido. | identity |
| 400 | `INVALID_EMPLOYEE` | Indique al menos un apellido.<br>message | personnel |
| 400 | `INVALID_EQUIPMENT` | El mismo número de serie no puede asignarse dos veces.<br>Uno de los equipos no existe o no pertenece a la empresa.<br>'Indique el número de serie de ${product.name}.' | commercial |
| 400 | `INVALID_EVENT` | Seleccione un evento válido. | reminders |
| 400 | `INVALID_EXPORT` | Seleccione al menos una columna para exportar. | commercial |
| 400 | `INVALID_FILE` | Seleccione un archivo PDF, Word o Excel.<br>Indique el requisito documental.<br>Seleccione un archivo. | contractual, finance, identity, infrastructure, operations, personnel, warehouse |
| 400 | `INVALID_FIRST_NAME` | Ingrese los nombres, con un máximo de 100 caracteres. | identity |
| 400 | `INVALID_FLOW` | El nombre del flujo es obligatorio.<br>La plantilla no tiene versiones.<br>No se pudo leer la versión origen. | contractual |
| 400 | `INVALID_FORM` | errors.join(' ') | contractual |
| 400 | `INVALID_GEOCODE` | Ingresa una dirección para geocodificar.<br>La latitud debe estar entre -90 y 90.<br>La longitud debe estar entre -180 y 180. | shared/maps |
| 400 | `INVALID_HANDOVER` | amountIssue | finance |
| 400 | `INVALID_INVITATION` | La invitación no es válida o ya venció. | identity |
| 400 | `INVALID_ITEM` | El producto no corresponde a la salida original.<br>La devolución no está vinculada a un ítem de salida. | warehouse |
| 400 | `INVALID_LAST_NAME` | Ingrese los apellidos, con un máximo de 150 caracteres. | identity |
| 400 | `INVALID_LOGO` | El logo debe ser JPEG, PNG o WebP de hasta 5 MB.<br>Seleccione un logo. | identity |
| 400 | `INVALID_MAC` | La MAC de referencia no es válida. | identity |
| 400 | `INVALID_MESSAGE` | Redacte el mensaje de WhatsApp. | reminders |
| 400 | `INVALID_MOVEMENT` | Indique al menos un responsable para esta salida.<br>error | warehouse |
| 400 | `INVALID_NAME` | Indique el nombre del servicio.<br>Ingrese el nombre del recordatorio. | operations, reminders |
| 400 | `INVALID_NETWORK` | message | commercial |
| 400 | `INVALID_OBSERVATION` | La observación es obligatoria. | contractual |
| 400 | `INVALID_PASSWORD` | Ingrese y confirme la contraseña inicial.<br>PASSWORD_POLICY_MESSAGE | identity |
| 400 | `INVALID_PAYMENT` | receivedIssue<br>El medio de pago no está habilitado.<br>La fecha y hora de pago no es válida. | finance |
| 400 | `INVALID_PERIOD` | Selecciona el mes y año del periodo.<br>Define la fecha límite de pago.<br>Indique si la quincena corresponde del 1 al 15 o del 16 al último día. | finance, personnel |
| 400 | `INVALID_PHONE` | Ingrese un teléfono válido, de 6 a 30 caracteres. | identity |
| 400 | `INVALID_PHOTO` | Seleccione una imagen.<br>La imagen debe ser JPEG, PNG o WebP de hasta 5 MB.<br>La ruta de la imagen no es válida. | commercial, identity, personnel, warehouse |
| 400 | `INVALID_PLAN` | Indique el nombre de cada tipo o plan.<br>Seleccione el segmento de cada tipo o plan.<br>Seleccione la periodicidad de cobro. | operations |
| 400 | `INVALID_PROCESS` | Debe confirmar que se creará un proceso precontractual, no un contrato formal.<br>Seleccione la empresa responsable.<br>La empresa seleccionada no está activa o no existe. | contractual |
| 400 | `INVALID_PRODUCT` | El stock mínimo debe ser cero o mayor, con hasta dos decimales. | warehouse |
| 400 | `INVALID_PROVIDER` | selection<br>Seleccione un proveedor registrado de la empresa. | commercial |
| 400 | `INVALID_QUANTITY` | La cantidad que ingresa debe ser mayor que cero.<br>Ingrese al menos una cantidad mayor que cero.<br>La cantidad debe ser mayor que cero. | warehouse |
| 400 | `INVALID_QUERY` | Selecciona la empresa.<br>Selecciona el periodo. | finance |
| 400 | `INVALID_RANGE` | La fecha inicial no puede ser posterior a la final. | identity |
| 400 | `INVALID_RECIPIENTS` | Seleccione al menos un cliente.<br>Algunos clientes no pertenecen al ámbito permitido. | reminders |
| 400 | `INVALID_ROLE` | Indique la empresa y el rol.<br>Seleccione el rol base.<br>El rol seleccionado no existe o está inactivo. | identity |
| 400 | `INVALID_SALARY` | Ingresa un monto numérico igual o mayor que cero.<br>Seleccione soles (PEN) o dólares (USD). | personnel |
| 400 | `INVALID_SCHEDULE` | Indique la hora de entrada y la hora de salida, o deje ambas vacías.<br>Use el formato de 24 horas HH:mm, entre 00:00 y 23:59.<br>La hora de salida debe ser posterior a la hora de entrada. | personnel |
| 400 | `INVALID_SENDER` | Seleccione un remitente de WhatsApp de la empresa. | reminders |
| 400 | `INVALID_SEQUENCE` | sequenceIssue | reminders |
| 400 | `INVALID_SERIES` | typeIssue | finance |
| 400 | `INVALID_SERVICE` | El plazo de instalación debe ser un número de días igual o mayor que cero.<br>Indique la descripción del servicio IPTV.<br>issue | commercial |
| 400 | `INVALID_SERVICE_RECORD` | issues[0] | commercial |
| 400 | `INVALID_SETTING` | Selecciona un tiempo de inactividad válido.<br>Selecciona una duración absoluta válida. | identity |
| 400 | `INVALID_SETTLEMENT` | No se puede cambiar el trabajador ni la empresa de una liquidación.<br>Un pago complementario requiere una justificación.<br>Registre al menos un haber para confirmar la liquidación. | personnel |
| 400 | `INVALID_STATUS` | Seleccione el nuevo estado.<br>El estado del acceso no es válido. | commercial, identity |
| 400 | `INVALID_SUPPLIER` | El RUC del proveedor debe tener 11 dígitos. | commercial |
| 400 | `INVALID_TAX_ID` | El RUC debe tener 11 dígitos. | identity |
| 400 | `INVALID_UBIGEO` | El ubigeo debe tener 6 dígitos. | identity |
| 400 | `INVALID_VARIABLES` | variableIssue | reminders |
| 400 | `INVALID_WAREHOUSE` | Seleccione el almacén de origen. | warehouse |
| 400 | `INVALID_WORK_ORDER` | typeIssue | operations |
| 400 | `MANDATORY_PERMISSION` | 'El permiso «${permissionLabel(code)}» es obligatorio.' | identity |
| 400 | `PASSWORD_MISMATCH` | Las contraseñas no coinciden. | identity |
| 400 | `PERMISSION_DEPENDENCY` | 'El permiso «${permissionLabel(permission.code)}» requiere «${permissionLabel(missing)}».'<br>'El permiso «${permissionLabel(code)}» requiere «${permissionLabel(missing)}».' | identity |
| 400 | `PERMISSIONS_REQUIRED` | Envíe la lista de permisos concedidos. | identity |
| 400 | `PLAN_REQUIRED` | Registre al menos un tipo o plan para este servicio. | operations |
| 400 | `REASON_REQUIRED` | Indique el motivo de la baja. | commercial |
| 400 | `SENDER_UNAVAILABLE` | El remitente seleccionado no está conectado y no puede usarse para nuevos envíos. | reminders |
| 400 | `SERIAL_REQUIRED` | Indique la serie o QR del equipo serializado. | warehouse |
| 400 | `STAGE_LOCKED` | La etapa no admite edición en su estado actual.<br>La etapa no admite solicitudes de aprobación.<br>Solo se pueden completar etapas en curso, observadas o en revisión. | contractual |
| 400 | `STATUS_UNAVAILABLE` | El estado suspendido no está definido en el modelo comercial. | commercial |
| 400 | `UNKNOWN_PERMISSION` | El permiso no existe en el catálogo.<br>Uno de los permisos seleccionados no existe o no está disponible. | identity |
| 400 | `VALIDATION` | Debe indicar el rango from/to del calendario.<br>Seleccione al menos un canal de notificación.<br>El segmento no tiene destinatarios coincidentes. | activities, operations |
| 401 | `INVALID_CREDENTIALS` | Credenciales no válidas. | identity |
| 401 | `INVALID_VERIFICATION_CODE` | El código no es válido o ya venció. | identity |
| 401 | `UNAUTHENTICATED` | Debe iniciar sesión.<br>La sesión no es válida. | activities, commercial, contractual, finance, identity, infrastructure, notifications, operations, personnel, reminders, warehouse |
| 403 | `CSRF_REJECTED` | La solicitud no superó la verificación CSRF. Recargue la página e inicie sesión de nuevo.<br>La solicitud no superó la verificación de origen. | identity |
| 403 | `FORBIDDEN` | No puede marcar esta notificación.<br>No tiene acceso al centro de actividad de esta empresa.<br>No tiene permiso para registrar servicios. | activities, commercial, contractual, finance, identity, infrastructure, operations, personnel, reminders, warehouse |
| 404 | `FILE_MISSING` | El archivo original no está disponible en el almacenamiento. | operations |
| 404 | `GEOCODE_NOT_FOUND` | No se encontró la dirección indicada. | shared/maps |
| 404 | `LOOKUP_NOT_FOUND` | No se encontraron datos para el documento ingresado.<br>No se encontraron datos para ese documento. | commercial, personnel |
| 404 | `NOT_FOUND` | No se encontró la notificación.<br>No se encontró la actividad.<br>Uno de los servicios no pertenece a este cliente. | activities, commercial, contractual, finance, identity, infrastructure, notifications, operations, personnel, reminders, warehouse |
| 404 | `SOURCE_NOT_FOUND` | La salida original no está disponible. | warehouse |
| 409 | `ACCESS_CONFLICT` | No se pudo aplicar la configuración de permisos solicitada.<br>'No se pudo aplicar el permiso «${permissionLabel(missing[0]!)}» con las empresas seleccionadas.' | identity |
| 409 | `ACTIVATION_REQUIRED` | La cuenta debe aceptarse desde la invitación enviada por correo. | identity |
| 409 | `BILLING_NOT_READY` | El envío a producción requiere certificado configurado y credenciales SOL. | identity |
| 409 | `CATALOG_ACTIVE` | Desactive el servicio antes de eliminarlo del catálogo. | operations |
| 409 | `CATALOG_IN_USE` | No se puede eliminar el servicio porque existen clientes, contratos u otros registros asociados. Los antecedentes históricos se conservan. | operations |
| 409 | `COMPANY_IN_USE` | La empresa tiene registros relacionados. Puede desactivarla para conservar la integridad. | identity |
| 409 | `COMPANY_MISMATCH` | El cliente no puede cambiar de empresa.<br>El proveedor no puede cambiar de empresa.<br>El almacén pertenece a otra empresa. | commercial, warehouse |
| 409 | `CONFLICT` | Debe permanecer al menos un administrador general. | identity |
| 409 | `CURRENCY_MISMATCH` | El pago debe usar la misma moneda de la obligación. | finance |
| 409 | `DEVICE_BOUND` | Esta cuenta ya está vinculada a otro dispositivo. Solicite el restablecimiento. | identity |
| 409 | `DUPLICATE_ACCESS` | Este técnico ya tiene un acceso móvil registrado. | identity |
| 409 | `DUPLICATE_COMPANY` | target.includes('tax') ? 'El RUC ya está registrado.' : 'El código o el RUC ya está registrado.'<br>No se pudo asignar un código interno único. | identity |
| 409 | `DUPLICATE_CONTRACT` | Ya existe un contrato con ese número en la empresa. | contractual |
| 409 | `DUPLICATE_DOCUMENT` | Ya existe un comprobante recibido con esa serie y correlativo para el proveedor. | finance |
| 409 | `DUPLICATE_EMPLOYEE` | Esa cuenta ya está vinculada a otro registro de personal.<br>Ya existe un registro con ese documento en la empresa. | personnel |
| 409 | `DUPLICATE_RECORD` | No se pudo asignar un código de cliente.<br>No se pudo asignar un código de proveedor.<br>No se pudo registrar el proveedor. | commercial, infrastructure, warehouse |
| 409 | `DUPLICATE_SERIAL` | No se puede agregar dos veces el mismo ítem serializado. | warehouse |
| 409 | `DUPLICATE_SERVICE` | Ya existe un servicio con ese nombre en la empresa. | operations |
| 409 | `DUPLICATE_SETTLEMENT` | Ya existe una liquidación para este trabajador, empresa y periodo. | personnel |
| 409 | `DUPLICATE_USER` | Ya existe una cuenta con ese correo.<br>Ya existe una cuenta con ese correo o se produjo un registro duplicado. | identity |
| 409 | `ELECTRONIC_DISABLED` | block.reason | finance |
| 409 | `EMPLOYEE_ALREADY_LINKED` | Esta ficha de personal ya tiene una cuenta de acceso. | identity |
| 409 | `EQUIPMENT_UNAVAILABLE` | '${product.name} no está disponible en inventario para asignarlo.'<br>Ese número de serie ya está asignado a otro servicio. | commercial |
| 409 | `FLOW_IN_USE` | La plantilla está vinculada a contratos o procesos. No se puede eliminar; archívela o conserve el histórico. | contractual |
| 409 | `INVALID_DOCUMENT` | El comprobante anulado no admite adjuntos. | finance |
| 409 | `INVALID_MOVEMENT` | La salida original no está disponible para devolución.<br>Solo se confirma un movimiento en borrador.<br>El movimiento no se puede confirmar. | warehouse |
| 409 | `INVALID_PAYMENT` | La obligación no pertenece al cliente seleccionado.<br>La obligación no admite más pagos.<br>El monto recibido supera el saldo. Registra el excedente como conceptos adicionales por el mismo importe. | finance |
| 409 | `INVALID_PERIOD` | No hay servicios con tarifa registrada para generar el periodo. | finance |
| 409 | `INVALID_SERIES` | La serie documental está inactiva. | finance |
| 409 | `INVALID_STATUS` | Solo una liquidación pendiente puede marcarse como pagada.<br>La liquidación ya está anulada. | personnel |
| 409 | `LAST_ADMINISTRATOR` | Debe permanecer al menos un administrador general activo con alcance corporativo.<br>Debe permanecer al menos un administrador activo en la empresa.<br>Debe permanecer al menos un administrador general activo. | identity |
| 409 | `NEGATIVE_STOCK` | Anular este movimiento dejaría existencias negativas.<br>'Stock insuficiente. Disponible actual: ${(total / 100).toFixed(2)}.'<br>La salida supera las existencias disponibles de esa condición. | warehouse |
| 409 | `NO_PENDING_RETURN` | La salida no tiene saldo pendiente de devolución. | warehouse |
| 409 | `PENDING_ASSIGNMENTS` | El usuario tiene tareas, órdenes, procesos o acceso móvil en una empresa que se retirará. Confirme que conoce estas asignaciones pendientes. | identity |
| 409 | `PERIOD_EXISTS` | El periodo ya está registrado. | finance |
| 409 | `PERMISSION_REVOKED` | Este permiso fue retirado de la cuenta durante su registro.<br>Uno de los permisos móviles fue retirado de esta cuenta. | identity |
| 409 | `RETURN_EXCEEDS` | La cantidad devuelta supera la cantidad disponible para devolver. | warehouse |
| 409 | `SERIAL_MISMATCH` | La serie/QR no corresponde al movimiento. | warehouse |
| 409 | `SERVICE_IN_USE` | El servicio tiene contratos, órdenes o facturación asociados y no puede quitarse. Desactívelo desde el estado del servicio. | commercial |
| 409 | `SETTLEMENT_LOCKED` | La liquidación pagada o anulada no se puede modificar. | personnel |
| 409 | `STALE_BALANCE` | El saldo de la obligación cambió. Vuelve a seleccionar la deuda. | finance |
| 409 | `USER_EDIT_CONFLICT` | Otro administrador modificó esta cuenta mientras la editaba. Cancele la edición y vuelva a abrirla para cargar los datos actuales. | identity |
| 413 | `EXPORT_TOO_LARGE` | La exportación supera 5000 eventos. Acote el periodo o los filtros. | identity |
| 422 | `EMPTY_EXPORT` | No existen clientes que coincidan con los filtros seleccionados.<br>No existen servicios que coincidan con los filtros seleccionados. | commercial |
| 500 | `PHOTO_STORE_FAILED` | No se pudo guardar la fotografía. La imagen anterior se conserva. | identity |
| 500 | `PHOTO_UNAVAILABLE` | No se pudo leer la fotografía. | identity |
| 500 | `SESSION_UNAVAILABLE` | No se pudo iniciar la sesión. | identity |
| 502 | `GEOCODE_FAILED` | La respuesta de geocodificación no incluye coordenadas.<br>No se pudo geocodificar la ubicación.<br>No se pudo contactar al servicio de mapas. | shared/maps |
| 503 | `GEOCODE_UNAVAILABLE` | El servicio de mapas no está disponible temporalmente.<br>La geocodificación fue rechazada por el proveedor de mapas. | shared/maps |
| 503 | `INVITATION_DELIVERY_FAILED` | La cuenta quedó pendiente de activación, pero el correo no pudo enviarse. Reenvíe la invitación. | identity |
| 503 | `LOOKUP_LIMIT` | El servicio de consulta no está disponible temporalmente. | personnel |
| 503 | `LOOKUP_UNAUTHORIZED` | El servicio de consulta no está disponible. Puede completar el registro manualmente. | personnel |
| 503 | `LOOKUP_UNAVAILABLE` | La consulta externa no está configurada. Puede completar el registro manualmente.<br>No se pudo consultar el documento. Puede completar el registro manualmente. | personnel |
| 503 | `MAPS_NOT_CONFIGURED` | Geocodificación no disponible. Configure GOOGLE_MAPS_BACKEND_API_KEY (HISP_MAPS_BACKEND). | shared/maps |
| 503 | `SECRET_UNAVAILABLE` | No se puede guardar la clave del equipo porque el cifrado no está configurado. | commercial |
| 503 | `TAX_ENCRYPTION_UNAVAILABLE` | El cifrado de credenciales tributarias no está configurado. El resto del registro puede guardarse. | identity |
| 503 | `VERIFICATION_DELIVERY_FAILED` | No se pudo enviar el código de verificación. Inténtelo nuevamente. | identity |
| 504 | `GEOCODE_TIMEOUT` | La geocodificación excedió el tiempo de espera. | shared/maps |
| 504 | `LOOKUP_TIMEOUT` | La consulta excedió el tiempo de espera del proveedor. Puede reintentar; los datos que ya escribió se conservan. | personnel |
