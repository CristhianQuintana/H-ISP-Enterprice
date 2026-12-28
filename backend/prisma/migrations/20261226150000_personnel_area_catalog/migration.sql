-- Catálogo inicial de áreas de personal, sin duplicados por empresa.
DO $$
DECLARE
  target record;
  keeper uuid;
  duplicate record;
BEGIN
  FOR target IN
    SELECT c.id AS company_id, a.name, lower(a.name) AS name_key
    FROM companies c
    CROSS JOIN (
      SELECT DISTINCT unnest(ARRAY['ADMINISTRATIVA', 'GERENCIA', 'NOC']) AS name
    ) a
    WHERE c.is_active = true
       OR EXISTS (SELECT 1 FROM company_areas existing WHERE existing.company_id = c.id)
  LOOP
    SELECT ca.id INTO keeper
    FROM company_areas ca
    WHERE ca.company_id = target.company_id
      AND lower(btrim(ca.name)) = target.name_key
    ORDER BY (ca.name_key = target.name_key) DESC, ca.is_active DESC, ca.created_at ASC, ca.id ASC
    LIMIT 1;

    IF keeper IS NULL THEN
      INSERT INTO company_areas (company_id, name, name_key, code, is_active, updated_at)
      VALUES (target.company_id, target.name, target.name_key, target.name, true, CURRENT_TIMESTAMP)
      ON CONFLICT (company_id, name_key) DO NOTHING;
    ELSE
      FOR duplicate IN
        SELECT ca.id FROM company_areas ca
        WHERE ca.company_id = target.company_id
          AND lower(btrim(ca.name)) = target.name_key
          AND ca.id <> keeper
      LOOP
        UPDATE employees SET area_id = keeper WHERE area_id = duplicate.id;
        UPDATE activities SET responsible_area_id = keeper WHERE responsible_area_id = duplicate.id;
        DELETE FROM company_areas WHERE id = duplicate.id;
      END LOOP;

      UPDATE company_areas
      SET name = target.name,
          name_key = target.name_key,
          code = COALESCE(code, target.name),
          is_active = true,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = keeper;
    END IF;
  END LOOP;
END $$;

UPDATE employees e
SET area_id = ca.id
FROM company_areas ca
WHERE e.area_id IS NULL
  AND e.department IS NOT NULL
  AND ca.company_id = e.company_id
  AND ca.is_active = true
  AND ca.name_key IN ('administrativa', 'gerencia', 'noc')
  AND lower(btrim(e.department)) = ca.name_key;

-- Las empresas nuevas reciben el mismo catálogo inicial de áreas.
CREATE OR REPLACE FUNCTION initialize_company_areas() RETURNS trigger AS $$
BEGIN
  INSERT INTO company_areas (company_id, name, name_key, code, is_active, updated_at)
  SELECT NEW.id, a.name, lower(a.name), a.name, true, CURRENT_TIMESTAMP
  FROM (VALUES ('ADMINISTRATIVA'), ('GERENCIA'), ('NOC')) AS a(name)
  ON CONFLICT (company_id, name_key) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER companies_initialize_areas
AFTER INSERT ON companies
FOR EACH ROW EXECUTE FUNCTION initialize_company_areas();