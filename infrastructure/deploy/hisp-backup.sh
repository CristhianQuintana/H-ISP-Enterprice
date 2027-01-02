#!/usr/bin/env bash
set -euo pipefail
set +x

PROJECT_DIR="/opt/h-isp-enterprise"
BACKUP_ROOT="${PROJECT_DIR}/backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_ROOT}/${STAMP}"
KEEP_DAYS=14

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

[ -d "$PROJECT_DIR" ] || fail "No existe ${PROJECT_DIR}."
cd "$PROJECT_DIR"
[ -f .env ] || fail "No existe ${PROJECT_DIR}/.env."

mkdir -p "$TARGET"
chmod 700 "$BACKUP_ROOT" "$TARGET"

docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' \
  > "${TARGET}/hisp.dump"

if [ -d "${PROJECT_DIR}/var" ]; then
  tar -C "$PROJECT_DIR" -czf "${TARGET}/var-files.tgz" var
fi

cp .env "${TARGET}/env.backup"
chmod 600 "${TARGET}/hisp.dump" "${TARGET}/env.backup"
[ -f "${TARGET}/var-files.tgz" ] && chmod 600 "${TARGET}/var-files.tgz"

find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"${KEEP_DAYS}" -exec rm -rf {} +

printf 'Copia de seguridad creada en %s\n' "$TARGET"
