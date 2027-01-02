#!/usr/bin/env bash
set -euo pipefail
set +x

PROJECT_DIR="/opt/h-isp-enterprise"
COMPOSE=(docker compose)
HEALTH_TIMEOUT_SECONDS=180
HEALTH_INTERVAL_SECONDS=5

log() {
  printf '%s\n' "$*"
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

dump_diagnostics() {
  log "----- Diagnóstico de contenedores -----"
  "${COMPOSE[@]}" ps -a || true
  log "----- Últimos registros de migrate -----"
  "${COMPOSE[@]}" logs --tail=80 migrate || true
  log "----- Últimos registros de api -----"
  "${COMPOSE[@]}" logs --tail=80 api || true
  log "----- Últimos registros de worker -----"
  "${COMPOSE[@]}" logs --tail=80 worker || true
  log "----- Últimos registros de web -----"
  "${COMPOSE[@]}" logs --tail=40 web || true
  log "----- Últimos registros de whatsapp-service -----"
  "${COMPOSE[@]}" logs --tail=40 whatsapp-service || true
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "No está disponible el comando '$1' en el VPS."
}

container_id() {
  "${COMPOSE[@]}" ps -a -q "$1"
}

container_health() {
  local id="$1"
  docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id"
}

wait_for_migrate() {
  local id status exit_code elapsed=0

  id="$(container_id migrate)"
  [ -n "$id" ] || fail "No existe el contenedor del servicio migrate."

  while true; do
    status="$(docker inspect --format '{{.State.Status}}' "$id")"
    if [ "$status" = "exited" ]; then
      break
    fi
    if [ "$elapsed" -ge "$HEALTH_TIMEOUT_SECONDS" ]; then
      dump_diagnostics
      fail "Las migraciones de Prisma no terminaron a tiempo."
    fi
    sleep "$HEALTH_INTERVAL_SECONDS"
    elapsed=$((elapsed + HEALTH_INTERVAL_SECONDS))
    id="$(container_id migrate)"
    [ -n "$id" ] || fail "El contenedor migrate desapareció durante el despliegue."
  done

  exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$id")"
  if [ "$exit_code" != "0" ]; then
    dump_diagnostics
    fail "Las migraciones de Prisma fallaron con código ${exit_code}. La base de datos no se modificó de forma destructiva."
  fi

  log "Migraciones de Prisma completadas correctamente."
}

wait_for_healthy() {
  local service="$1"
  local id status elapsed=0

  id="$("${COMPOSE[@]}" ps -q "$service")"
  [ -n "$id" ] || fail "El servicio ${service} no está en ejecución."

  while true; do
    status="$(container_health "$id")"
    if [ "$status" = "healthy" ]; then
      log "Servicio ${service}: healthy."
      return 0
    fi
    if [ "$status" = "unhealthy" ] || [ "$status" = "exited" ] || [ "$status" = "dead" ]; then
      dump_diagnostics
      fail "El servicio ${service} quedó en estado ${status}."
    fi
    if [ "$elapsed" -ge "$HEALTH_TIMEOUT_SECONDS" ]; then
      dump_diagnostics
      fail "El servicio ${service} no alcanzó el estado healthy a tiempo. Estado actual: ${status}."
    fi
    sleep "$HEALTH_INTERVAL_SECONDS"
    elapsed=$((elapsed + HEALTH_INTERVAL_SECONDS))
    id="$("${COMPOSE[@]}" ps -q "$service")"
    [ -n "$id" ] || fail "El servicio ${service} se detuvo durante la verificación."
  done
}

http_get() {
  local url="$1"
  "${COMPOSE[@]}" exec -T api node -e '
    const url = process.argv[1];
    fetch(url)
      .then(async (response) => {
        const body = await response.text();
        if (!response.ok) {
          console.error("HTTP " + response.status + " al consultar " + url);
          process.exit(1);
        }
        process.stdout.write(body);
      })
      .catch((error) => {
        console.error("No se pudo consultar " + url + ": " + error.message);
        process.exit(1);
      });
  ' "$url"
}

json_status_ok() {
  local payload="$1"
  printf '%s' "$payload" | "${COMPOSE[@]}" exec -T api node -e '
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { raw += chunk; });
    process.stdin.on("end", () => {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.status !== "ok") {
          console.error("La respuesta de salud no tiene status=ok.");
          process.exit(1);
        }
      } catch {
        console.error("La respuesta de salud no es JSON válido.");
        process.exit(1);
      }
    });
  '
}

log "Iniciando despliegue de H-ISP Enterprise."

require_command git
require_command docker
docker compose version >/dev/null 2>&1 || fail "Docker Compose no está disponible en el VPS."

[ -d "$PROJECT_DIR" ] || fail "No existe el directorio ${PROJECT_DIR}."
cd "$PROJECT_DIR"

[ -f .env ] || fail "No existe el archivo .env en ${PROJECT_DIR}."
[ -s .env ] || fail "El archivo .env existe pero está vacío."
log "Archivo .env presente. Su contenido no se muestra."

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "${PROJECT_DIR} no es un repositorio Git."

current_branch="$(git rev-parse --abbrev-ref HEAD)"
[ "$current_branch" = "main" ] || fail "El repositorio del VPS no está en la rama main."

if [ -n "$(git status --porcelain)" ]; then
  git status --short
  fail "Hay cambios locales que impiden actualizar el repositorio."
fi

log "Actualizando el repositorio desde origin/main."
git fetch origin main
git pull --ff-only origin main

installed_commit="$(git rev-parse HEAD)"
installed_subject="$(git log -1 --pretty=%s)"
log "Commit instalado: ${installed_commit}"
log "Mensaje: ${installed_subject}"

log "Creando copia de seguridad previa a migraciones."
if [ -x "${PROJECT_DIR}/infrastructure/deploy/hisp-backup.sh" ] || [ -f "${PROJECT_DIR}/infrastructure/deploy/hisp-backup.sh" ]; then
  bash "${PROJECT_DIR}/infrastructure/deploy/hisp-backup.sh"
else
  fail "No existe infrastructure/deploy/hisp-backup.sh. El despliegue no continúa sin respaldo."
fi

log "Validando la configuración de Docker Compose."
"${COMPOSE[@]}" config --quiet

log "Construyendo y levantando los servicios."
if ! "${COMPOSE[@]}" up -d --build --remove-orphans; then
  dump_diagnostics
  fail "Falló la construcción o el arranque de los servicios."
fi

log "Comprobando las migraciones de Prisma del servicio migrate."
wait_for_migrate

log "Verificando healthchecks de los servicios."
wait_for_healthy postgres
wait_for_healthy redis
wait_for_healthy api
wait_for_healthy worker
wait_for_healthy whatsapp-service

web_id="$("${COMPOSE[@]}" ps -q web)"
[ -n "$web_id" ] || fail "El servicio web no está en ejecución."
web_status="$(docker inspect --format '{{.State.Status}}' "$web_id")"
[ "$web_status" = "running" ] || fail "El servicio web no está activo. Estado: ${web_status}."
log "Servicio web: running."

log "Comprobando PostgreSQL."
"${COMPOSE[@]}" exec -T postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null \
  || fail "PostgreSQL no respondió a pg_isready."
log "PostgreSQL operativo."

log "Comprobando Redis."
redis_ping="$("${COMPOSE[@]}" exec -T redis redis-cli ping | tr -d '\r')"
[ "$redis_ping" = "PONG" ] || fail "Redis no respondió PONG."
log "Redis operativo."

log "Comprobando la API con los healthchecks reales."
live_body="$(http_get 'http://127.0.0.1:3000/api/v1/health/live')" || {
  dump_diagnostics
  fail "La API no respondió en /api/v1/health/live."
}
json_status_ok "$live_body" || fail "GET /api/v1/health/live no devolvió status=ok."

ready_body="$(http_get 'http://127.0.0.1:3000/api/v1/health/ready')" || {
  dump_diagnostics
  fail "La API no respondió en /api/v1/health/ready."
}
json_status_ok "$ready_body" || fail "GET /api/v1/health/ready no devolvió status=ok."
log "API disponible: /api/v1/health/live y /api/v1/health/ready."

log "Comprobando el frontend por HTTP a través de Nginx."
frontend_body="$(http_get 'http://web:8080/')" || {
  dump_diagnostics
  fail "El frontend no respondió por HTTP."
}
printf '%s' "$frontend_body" | grep -q 'id="root"' || fail "El frontend respondió, pero no devolvió la aplicación."

proxied_ready="$(http_get 'http://web:8080/api/v1/health/ready')" || {
  dump_diagnostics
  fail "Nginx no publicó /api/v1/health/ready."
}
json_status_ok "$proxied_ready" || fail "El healthcheck de la API a través de Nginx no devolvió status=ok."
log "Frontend disponible por HTTP."

published_port="$("${COMPOSE[@]}" port web 8080 | awk -F: '{print $NF}')"
[ -n "$published_port" ] || fail "No se pudo determinar el puerto publicado del frontend."

log "----- Resumen del despliegue -----"
log "Directorio: ${PROJECT_DIR}"
log "Commit: ${installed_commit}"
log "Mensaje: ${installed_subject}"
log "Frontend: puerto ${published_port}"
log "Migraciones: completadas"
log "Servicios:"
"${COMPOSE[@]}" ps
log "Despliegue finalizado correctamente."
