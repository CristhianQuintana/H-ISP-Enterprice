# Despliegue automático en el VPS

El workflow `.github/workflows/deploy.yml` publica H-ISP Enterprise en el servidor cuando el workflow `ci` termina correctamente para un `push` en `main` del repositorio `CristhianQuintana/H-ISP-Enterprice`.

El CI existente no cambia. El despliegue no corre en pull requests ni cuando CI falla.

## Flujo

1. GitHub Actions espera a que `ci` termine.
2. Comprueba rama `main`, evento `push`, repositorio esperado y conclusión `success`.
3. Evita despliegues simultáneos con `concurrency`.
4. Se conecta por SSH con verificación de host.
5. En `/opt/h-isp-enterprise` ejecuta `infrastructure/deploy/vps-deploy.sh`.

El script actualiza el código con `git pull --ff-only origin main`, valida Compose, reconstruye los servicios y deja que el servicio `migrate` ejecute `prisma migrate deploy` una sola vez. Después comprueba healthchecks, PostgreSQL, Redis, la API y el frontend.

No se copian secretos desde GitHub, no se imprime `.env` y no se eliminan volúmenes.

## Secretos de GitHub

Configurarlos en el repositorio, en Settings → Secrets and variables → Actions:

| Secreto | Uso |
| --- | --- |
| `VPS_HOST` | IP o nombre del servidor. |
| `VPS_USER` | Usuario SSH. |
| `VPS_SSH_KEY` | Clave privada OpenSSH del despliegue, sin passphrase. |
| `VPS_KNOWN_HOSTS` | Línea de `known_hosts` del servidor. |

La clave pública correspondiente debe estar en `authorized_keys` de `VPS_USER`. El workflow valida el formato de la clave privada y mantiene `StrictHostKeyChecking=yes`.

La verificación de host permanece activa. El workflow no usa `StrictHostKeyChecking=no`. Si SSH responde `Permission denied (publickey)`, hay que corregir `VPS_SSH_KEY` o `authorized_keys` en el servidor.

## Requisitos del VPS

- Ubuntu 24.04 con Git, Docker Engine y el plugin Compose.
- El usuario SSH puede ejecutar Docker y escribir en `/opt/h-isp-enterprise`.
- El repositorio ya está clonado en `/opt/h-isp-enterprise`, en la rama `main`, y puede hacer `git fetch origin main`.
- Existe `/opt/h-isp-enterprise/.env` con las variables de `.env.example`. Ese archivo no se modifica desde el pipeline.
- El puerto SSH es accesible desde GitHub Actions.
- Nginx publica el frontend en `HTTP_PORT` (8080 si no se define).

## Comprobaciones posteriores

- Contenedores `postgres`, `redis`, `api`, `worker` y `web` activos.
- `migrate` terminado con código 0.
- `GET /api/v1/health/live` y `GET /api/v1/health/ready`.
- Frontend HTTP a través de Nginx, incluido el proxy de `/api/v1/health/ready`.
- `pg_isready` y `redis-cli ping`.

Si alguna comprobación falla, el job termina en `failure` y muestra el estado de los contenedores y los últimos registros, sin volcar variables sensibles.

## Conservación de datos

El despliegue usa `docker compose up -d --build --remove-orphans`. No ejecuta `docker compose down -v` ni borra los volúmenes `postgres-data` y `redis-data`.
