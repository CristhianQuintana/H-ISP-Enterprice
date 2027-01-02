# Despliegue automático en el VPS

El workflow `.github/workflows/deploy.yml` publica H-ISP Enterprise cuando el workflow `ci` termina correctamente para un `push` en `main` del repositorio `CristhianQuintana/H-ISP-Enterprice`.

El job de despliegue corre en un GitHub Actions Self-Hosted Runner instalado en el propio VPS. Ya no hay conexión SSH desde runners hospedados por GitHub hacia la IP pública.

El CI existente no cambia y sigue en `ubuntu-latest`. El despliegue no corre en pull requests ni cuando CI falla.

## Flujo

1. GitHub Actions espera a que `ci` termine.
2. Comprueba rama `main`, evento `push`, repositorio esperado y conclusión `success`.
3. Evita despliegues simultáneos con `concurrency`.
4. El runner `crm-isn-deploy`, con etiquetas `self-hosted`, `linux`, `x64` y `hisp-production`, toma el job.
5. Se comprueba que el directorio de trabajo sea `/opt/h-isp-enterprise` y que exista `.env`, sin mostrar su contenido.
6. Si `WHATSAPP_SERVICE_TOKEN` no existe o tiene menos de 16 caracteres, el servidor genera uno y lo guarda en `.env`. El valor no se imprime.
7. Se crea una copia de PostgreSQL y de `var` en `/opt/h-isp-enterprise/backups` antes de migrar.
8. Se ejecuta `bash /opt/h-isp-enterprise/infrastructure/deploy/vps-deploy.sh`.

El script vuelve a respaldar, actualiza el código con `git pull --ff-only origin main`, valida Compose, reconstruye los servicios y deja que el servicio `migrate` ejecute `prisma migrate deploy` una sola vez. Después comprueba healthchecks de PostgreSQL, Redis, API, worker, WhatsApp y el frontend.

No se copian secretos desde GitHub, no se imprime `.env` y no se eliminan volúmenes.

## Self-Hosted Runner

El repositorio es público. GitHub recomienda no usar runners propios en repositorios públicos, porque un pull request podría intentar ejecutar código en esa máquina. Por eso:

- El runner se registra solo en este repositorio, no a nivel de organización ni de empresa.
- Solo `deploy.yml` usa `runs-on: [self-hosted, linux, x64, hisp-production]`.
- `ci.yml` permanece en `ubuntu-latest`.
- El job de despliegue solo arranca tras un CI exitoso de un `push` a `main` de este mismo repositorio.
- No se hace checkout de código de pull requests ni de forks.

### Ajustes obligatorios en GitHub

En `CristhianQuintana/H-ISP-Enterprice`:

1. Settings → Actions → General → Approval for running fork pull request workflows from contributors: elegir **Require approval for all external contributors**.
2. Settings → Actions → Runners: crear el runner desde **New self-hosted runner**, sistema Linux y arquitectura x64. No reutilizar ese runner en otro repositorio.
3. No cambiar `ci.yml` para que use el runner de producción.

Un pull request que cambie `ci.yml` y ponga `runs-on: self-hosted` podría intentar usar el VPS. Esos cambios de workflow deben revisarse antes de aprobar o fusionar.

### Instalación en el VPS

Servidor: Ubuntu 24.04. IP privada: `10.10.0.33`. Usuario: `isonet`. Directorio de la aplicación: `/opt/h-isp-enterprise`.

El runner necesita salida HTTPS hacia GitHub. No hace falta abrir SSH desde GitHub hacia la IP pública.

En el VPS, como `isonet`:

```bash
sudo apt-get update
sudo apt-get install -y curl tar
mkdir -p /opt/actions-runner
cd /opt/actions-runner
```

Si `/opt/actions-runner` no es escribible por `isonet`, ajustar el propietario:

```bash
sudo mkdir -p /opt/actions-runner
sudo chown isonet:isonet /opt/actions-runner
```

Descargar e instalar el runner con los comandos que muestra GitHub en Settings → Actions → Runners → New self-hosted runner. Esos comandos incluyen la versión vigente y un token de registro de un solo uso, válido durante una hora. No guardar ese token en el repositorio.

Ejemplo de configuración, sustituyendo el token:

```bash
./config.sh --url https://github.com/CristhianQuintana/H-ISP-Enterprice --token TOKEN_DE_REGISTRO --name crm-isn-deploy --labels linux,x64,hisp-production --unattended
```

Las etiquetas por defecto ya incluyen `self-hosted`, `linux` y `x64`. Hay que añadir `hisp-production`. El `config.sh` debe ejecutarse para este repositorio únicamente. El runner de producción registrado es `crm-isn-deploy`.

Instalar y arrancar el servicio con el usuario `isonet`:

```bash
sudo ./svc.sh install isonet
sudo ./svc.sh start
sudo ./svc.sh status
```

En GitHub, el runner debe quedar en estado Idle.

### Permisos del usuario del runner

`isonet` debe poder:

- Ejecutar Docker y `docker compose`.
- Leer y actualizar `/opt/h-isp-enterprise`.
- Hacer `git fetch origin main` en ese directorio.

Si Docker exige pertenecer al grupo `docker`:

```bash
sudo usermod -aG docker isonet
```

Después hay que reiniciar el servicio del runner para que tome el grupo nuevo.

Comprobar en el VPS:

```bash
docker compose version
git -C /opt/h-isp-enterprise status
test -f /opt/h-isp-enterprise/.env && echo ".env presente"
```

## Requisitos del VPS

- Ubuntu 24.04 con Git, Docker Engine y el plugin Compose.
- Self-Hosted Runner `crm-isn-deploy` registrado solo en este repositorio, en línea y con las etiquetas `self-hosted`, `linux`, `x64` y `hisp-production`.
- El repositorio ya está clonado en `/opt/h-isp-enterprise`, en la rama `main`.
- Existe `/opt/h-isp-enterprise/.env` con las variables de `.env.example`. Ese archivo no se modifica desde el pipeline.
- Nginx publica el frontend en `HTTP_PORT` (8080 si no se define).

Los secretos `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` y `VPS_KNOWN_HOSTS` ya no se usan en el despliegue.

## Comprobaciones posteriores

- Contenedores `postgres`, `redis`, `api`, `worker` y `web` activos.
- `migrate` terminado con código 0.
- `GET /api/v1/health/live` y `GET /api/v1/health/ready`.
- Frontend HTTP a través de Nginx, incluido el proxy de `/api/v1/health/ready`.
- `pg_isready` y `redis-cli ping`.

Si alguna comprobación falla, el job termina en `failure` y muestra el estado de los contenedores y los últimos registros, sin volcar variables sensibles.

Si el job de deploy queda en cola, el runner no está en línea o no tiene las etiquetas esperadas.

## Conservación de datos

El despliegue usa `docker compose up -d --build --remove-orphans`. No ejecuta `docker compose down -v` ni borra los volúmenes `postgres-data` y `redis-data`.
