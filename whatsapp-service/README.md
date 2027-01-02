# whatsapp-service

Servicio interno de H-ISP Enterprise para administrar sesiones de WhatsApp. NestJS es el único punto de entrada del CRM. El frontend no se conecta a este proceso.

Baileys no es una API oficial de WhatsApp ni de Meta. Esta evaluación local no autoriza envíos masivos ni garantiza continuidad. El servicio no implementa evasión de límites, rotación de números ni mensajes no solicitados.

## Requisitos

- Node.js 24
- npm
- Docker, para la prueba contenerizada

## Arranque local

```bash
cd whatsapp-service
copy .env.example .env
```

Completar `SERVICE_AUTH_TOKEN` con un secreto local de al menos 16 caracteres. El mismo valor debe existir en `backend/.env` como `WHATSAPP_SERVICE_TOKEN`.

```bash
npm ci
npm run dev
```

El proceso escucha en `127.0.0.1:3010`.

En `backend/.env`:

```dotenv
WHATSAPP_SERVICE_URL=http://127.0.0.1:3010
WHATSAPP_SERVICE_TOKEN=replace-with-local-secret
```

## Docker de desarrollo

Desde la raíz del repositorio, después de completar `.env`:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml build whatsapp-service
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d whatsapp-service
```

El puerto publicado queda limitado a `127.0.0.1:3010`. El Compose de producción no incluye este servicio hasta la aprobación de las pruebas locales.

## API interna

Todas las rutas, salvo health y ready, exigen `Authorization: Bearer <SERVICE_AUTH_TOKEN>`.

| Método | Ruta | Propósito |
| --- | --- | --- |
| GET | `/internal/v1/health` | Proceso activo |
| GET | `/internal/v1/ready` | Servicio listo |
| POST | `/internal/v1/sessions/:id/connect` | Iniciar vinculación o reconexión |
| GET | `/internal/v1/sessions/:id/status` | Estado normalizado y QR temporal |
| POST | `/internal/v1/sessions/:id/disconnect` | Cerrar el socket y conservar credenciales |
| POST | `/internal/v1/sessions/:id/logout` | Revocar credenciales locales |
| POST | `/internal/v1/messages` | Envío individual validado |

El QR no se escribe en logs, no se guarda en PostgreSQL y no se expone sin el token de servicio.

## Vinculación

1. Un administrador inicia la vinculación desde Integraciones.
2. NestJS valida permisos y pide `connect` al servicio.
3. El servicio emite un QR temporal.
4. NestJS entrega el QR al navegador autenticado.
5. WhatsApp confirma el escaneo y pide reiniciar la conexión (`restartRequired` / 515).
6. El servicio reconecta con las credenciales recién guardadas.
7. El QR se retira y la sesión pasa a `CONNECTED` solo cuando Baileys abre la sesión.

## Persistencia

Las credenciales locales viven en `whatsapp-service/storage/<sessionId>/`. Esa carpeta no se versiona. Cada sesión tiene su propio directorio.

## Pruebas

```bash
npm run check
```

## Solución de problemas

- Si NestJS responde que el servicio no está configurado, revisar `WHATSAPP_SERVICE_URL` y `WHATSAPP_SERVICE_TOKEN`.
- Si el servicio no arranca, confirmar que `SERVICE_AUTH_TOKEN` tiene al menos 16 caracteres y coincide con el backend.
- Si no aparece el QR, consultar `/internal/v1/sessions/:id/status` con el token de servicio. El QR no debe buscarse en los logs.
- Si una sesión queda en `ERROR`, revisar el código de cierre y volver a vincular solo cuando las credenciales ya no sean válidas.
- No usar `docker compose down -v` para corregir el servicio: puede borrar volúmenes locales de PostgreSQL o Redis.

## Limitaciones

- Baileys puede dejar de funcionar si WhatsApp cambia el protocolo.
- Un número puede ser restringido o suspendido.
- Cuatro sesiones no multiplican los límites de WhatsApp.
- El éxito de una prueba técnica no autoriza campañas ni cobranza masiva.
