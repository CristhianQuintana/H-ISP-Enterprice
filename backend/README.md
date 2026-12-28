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

## Personal y consultas externas

El directorio de trabajadores vive en `employees` y no crea cuentas de `users`. La fotografía se guarda en disco (`EMPLOYEE_FILES_DIR`) y la base solo conserva la ruta relativa y los metadatos.

Las consultas de DNI y RUC salen del backend hacia Factiliza. Configure `FACTILIZA_API_BASE_URL`, `FACTILIZA_API_TOKEN` y `FACTILIZA_TIMEOUT_MS` en `.env`. A partir de `FACTILIZA_TIMEOUT_MS`, el backend concede hasta el triple de ese tiempo, con un máximo de 28 segundos, salvo que el valor configurado sea mayor (hasta 30 segundos). Con el valor predeterminado de 10 segundos, la consulta espera hasta 28 segundos y reintenta una vez si el proveedor devuelve antes un error temporal. El token no debe aparecer en el frontend, en variables `VITE_*` ni en los registros.

- `GET /api/v1/employees`
- `GET /api/v1/employees/:id`
- `POST /api/v1/employees`
- `PATCH /api/v1/employees/:id`
- `DELETE /api/v1/employees/:id` (baja lógica)
- `POST /api/v1/employees/lookup/dni`
- `POST /api/v1/employees/lookup/ruc`
- `POST /api/v1/employees/:id/photo`
- `DELETE /api/v1/employees/:id/photo`
- `GET /api/v1/employees/:id/photo`

Consultar el listado exige `staff.view`. Registrar, actualizar, dar de baja, consultar DNI y cambiar la fotografía exigen `employees.manage`. La consulta de RUC de una empresa está en `POST /api/v1/companies/lookup/ruc`.

El sueldo se guarda en `salary_amount` y `salary_currency`. El horario usa `work_start_time` y `work_end_time`; un turno que cruza la medianoche requiere `night_shift`.

Los datos de seguro, los dos contactos de emergencia y la cuenta bancaria se guardan en tablas relacionadas con `employees`; la migración `20261228100000_employee_private_details` es aditiva y no cambia los registros existentes. Seguro y cuenta bancaria son opcionales. Los contactos pueden omitirse, pero si se registra uno, deben completarse ambos espacios (Contacto 1 y Contacto 2). El CCI, cuando se informa, debe tener 20 dígitos.

La API solo incluye estos datos privados al consultar un empleado con `employees.sensitive.view`; modificarlos requiere `employees.sensitive.manage` además del permiso de gestión de empleados. El catálogo de permisos excluye ambos del otorgamiento automático al administrador de empresa. No registrar valores de seguro, contactos o cuentas bancarias en auditoría.

### Áreas de personal y flujos contractuales

- `GET /api/v1/employees/areas?companyId=<uuid>` devuelve las áreas activas de la empresa. El catálogo se administra desde `company_areas`; la API ya no permite crear áreas desde el formulario de personal.
- La migración `20261226150000_personnel_area_catalog` registra una sola vez ADMINISTRATIVA, GERENCIA y NOC, conserva los identificadores y vínculos existentes, y crea un trigger que inicializa esas áreas para cada empresa nueva.
- `employees.area_id` vincula al trabajador con un área de su empresa. En `PATCH /api/v1/employees/:id`, omitir `areaId` conserva el área actual y enviar `null` la retira.
- `GET /api/v1/employees?page=1&areaId=<uuid>` filtra por área; `areaId=none` filtra trabajadores sin área. La respuesta paginada incluye `areaSummary` con el total de trabajadores y trabajadores activos por área.
- Para eliminar el segundo turno, envíe en `schedule.days` únicamente el primer turno de ese día.
- `GET /api/v1/contractual-processes/flows?companyId=<uuid>&q=<texto>` requiere `contracts.manage` en la empresa activa indicada. Devuelve `{ items, draftCount }` con los flujos publicados y no eliminados. Las plantillas de flujo son un catálogo compartido entre empresas. `POST /api/v1/contractual-processes` guarda `flowTemplateId` y `flowTemplateVersionId`.

## Sprint 2: clientes, proveedores y almacén

Los clientes viven en `customers`, con contactos y servicios asociados. El correo es obligatorio. El documento es único por empresa. La clave de un equipo se cifra y solo se devuelve a quien tiene `customers.equipment.view`.

Los proveedores guardan la ficha, los servicios contratados y el alquiler de nodos. Este sprint no registra facturas ni pagos.

El almacén usa categorías, marcas, unidades, almacenes, productos y movimientos. El stock sale de los movimientos `CONFIRMED`. Las unidades iniciales son UND, M, ROL, CJ, PQT y KIT. Los almacenes físicos no se precargan.

- `GET|POST /api/v1/customers`, `GET|PATCH|DELETE /api/v1/customers/:id`
- `POST /api/v1/customers/:id/contacts` y `POST /api/v1/customers/:id/services`
- `PATCH /api/v1/services/:id` y `GET /api/v1/services/:id/changes`
- `GET|POST /api/v1/suppliers`, `GET|PATCH /api/v1/suppliers/:id`
- `POST /api/v1/suppliers/:id/services`, `PATCH /api/v1/supplier-services/:id`, `POST /api/v1/suppliers/:id/rentals`
- `GET /api/v1/warehouse/summary|stock|categories|brands|units|sites|products|movements`
- `POST /api/v1/warehouse/movements`, `POST /api/v1/warehouse/movements/:id/confirm|void`

Las credenciales SOL y la clave del certificado se cifran con `TAX_CREDENTIALS_KEY` y no salen en las respuestas de empresa. El logo y el certificado viven en `COMPANY_FILES_DIR`. El registro general de empresa guarda la ficha devuelta por la consulta RUC, el código interno y el logo. Las credenciales, el certificado, la guía de remisión y el cambio a producción siguen disponibles en la API, fuera de ese formulario. El entorno de facturación nace en pruebas y solo pasa a producción con el permiso `billing.environment.manage`, certificado configurado y credenciales SOL.
