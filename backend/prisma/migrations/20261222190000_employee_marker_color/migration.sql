-- Color persistente del marcador de cada trabajador, compartido por mapa y ficha.

ALTER TABLE "employees" ADD COLUMN "marker_color" VARCHAR(7) NOT NULL DEFAULT '#2877c7';

WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at, id) AS rn
  FROM "employees"
)
UPDATE "employees" AS e
SET "marker_color" = (
  ARRAY[
    '#2877c7',
    '#168f96',
    '#8b63c7',
    '#d99a32',
    '#15966e',
    '#c95d67',
    '#22a6a1',
    '#ba7c4a',
    '#6378c8',
    '#bd659b'
  ]
)[1 + ((r.rn - 1) % 10)]
FROM ranked AS r
WHERE e.id = r.id;
