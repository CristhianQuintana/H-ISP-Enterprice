BEGIN;

LOCK TABLE companies, company_areas, employees, activities IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE company_area_companies (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  area_id UUID NOT NULL,
  company_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT company_area_companies_pkey PRIMARY KEY (id),
  CONSTRAINT company_area_companies_area_id_fkey FOREIGN KEY (area_id) REFERENCES company_areas(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT company_area_companies_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX company_area_companies_area_id_company_id_key ON company_area_companies(area_id, company_id);
CREATE INDEX company_area_companies_company_id_idx ON company_area_companies(company_id);

INSERT INTO company_area_companies (area_id, company_id, created_at)
SELECT id, company_id, created_at FROM company_areas;

-- Unificar las áreas equivalentes conservando las asignaciones y el historial.
DO $$
DECLARE
  grp record;
  keeper uuid;
  duplicate record;
BEGIN
  FOR grp IN
    SELECT lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) AS normalized
    FROM company_areas
    GROUP BY 1
    HAVING count(*) > 1
  LOOP
    SELECT ca.id INTO keeper
    FROM company_areas ca
    WHERE lower(regexp_replace(btrim(ca.name), '\s+', ' ', 'g')) = grp.normalized
    ORDER BY ca.is_active DESC, ca.created_at ASC, ca.id ASC
    LIMIT 1;

    FOR duplicate IN
      SELECT ca.*
      FROM company_areas ca
      WHERE lower(regexp_replace(btrim(ca.name), '\s+', ' ', 'g')) = grp.normalized
        AND ca.id <> keeper
    LOOP
      INSERT INTO audit_logs (action, entity_type, entity_id, company_id, old_values, new_values)
      VALUES (
        'company.area.merged',
        'company_area',
        keeper,
        duplicate.company_id,
        to_jsonb(duplicate),
        jsonb_build_object('areaId', keeper)
      );

      UPDATE employees SET area_id = keeper WHERE area_id = duplicate.id;
      UPDATE activities SET responsible_area_id = keeper WHERE responsible_area_id = duplicate.id;

      INSERT INTO company_area_companies (area_id, company_id, created_at)
      SELECT keeper, company_id, created_at
      FROM company_area_companies
      WHERE area_id = duplicate.id
      ON CONFLICT (area_id, company_id) DO NOTHING;

      UPDATE company_areas
      SET description = COALESCE(NULLIF(btrim(description), ''), duplicate.description),
          code = COALESCE(code, duplicate.code)
      WHERE id = keeper;

      DELETE FROM company_area_companies WHERE area_id = duplicate.id;
      DELETE FROM company_areas WHERE id = duplicate.id;
    END LOOP;
  END LOOP;
END $$;

UPDATE company_areas
SET name_key = lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))
WHERE name_key IS DISTINCT FROM lower(regexp_replace(btrim(name), '\s+', ' ', 'g'));

DROP INDEX company_areas_company_name_key;
ALTER TABLE company_areas DROP CONSTRAINT company_areas_company_fkey;
ALTER TABLE company_areas DROP COLUMN company_id;

ALTER TABLE company_areas
  ADD COLUMN responsible_employee_id UUID,
  ADD COLUMN created_by UUID,
  ADD COLUMN updated_by UUID,
  ADD CONSTRAINT company_areas_responsible_employee_id_fkey FOREIGN KEY (responsible_employee_id) REFERENCES employees(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT company_areas_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT company_areas_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE UNIQUE INDEX company_areas_name_key ON company_areas(name_key);
CREATE INDEX company_areas_is_active_idx ON company_areas(is_active);
CREATE INDEX company_areas_responsible_employee_id_idx ON company_areas(responsible_employee_id);

-- Las empresas nuevas se vinculan a las áreas iniciales existentes.
CREATE OR REPLACE FUNCTION initialize_company_areas() RETURNS trigger AS $$
DECLARE
  initial record;
  target uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(261228, 1);
  FOR initial IN
    SELECT * FROM (VALUES ('ADMINISTRATIVA'), ('GERENCIA'), ('NOC')) AS a(name)
  LOOP
    SELECT ca.id INTO target
    FROM company_areas ca
    WHERE ca.name_key = lower(initial.name)
    LIMIT 1;

    IF target IS NULL THEN
      SELECT ca.id INTO target
      FROM company_areas ca
      WHERE ca.code = initial.name
      ORDER BY ca.created_at, ca.id
      LIMIT 1;
    END IF;

    IF target IS NULL THEN
      INSERT INTO company_areas (name, name_key, code, is_active, updated_at)
      VALUES (initial.name, lower(initial.name), initial.name, true, CURRENT_TIMESTAMP)
      RETURNING id INTO target;
    END IF;

    INSERT INTO company_area_companies (area_id, company_id)
    VALUES (target, NEW.id)
    ON CONFLICT (area_id, company_id) DO NOTHING;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Impedir nuevas asignaciones a áreas inactivas o no vinculadas a la empresa.
CREATE OR REPLACE FUNCTION validate_organizational_area_assignment() RETURNS trigger AS $$
DECLARE
  new_area uuid;
  old_area uuid;
  area_active boolean;
BEGIN
  IF TG_TABLE_NAME = 'employees' THEN
    new_area := NEW.area_id;
    IF TG_OP = 'UPDATE' THEN old_area := OLD.area_id; END IF;
  ELSE
    new_area := NEW.responsible_area_id;
    IF TG_OP = 'UPDATE' THEN old_area := OLD.responsible_area_id; END IF;
  END IF;

  IF new_area IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF new_area IS NOT DISTINCT FROM old_area AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT is_active INTO area_active FROM company_areas WHERE id = new_area FOR SHARE;
  IF area_active IS DISTINCT FROM true OR NOT EXISTS (
    SELECT 1 FROM company_area_companies WHERE area_id = new_area AND company_id = NEW.company_id
  ) THEN
    RAISE EXCEPTION 'El área no está activa o no está vinculada a la empresa seleccionada.'
      USING ERRCODE = '23514', CONSTRAINT = 'organizational_area_assignment_check';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER employees_validate_area_assignment
BEFORE INSERT OR UPDATE OF area_id, company_id ON employees
FOR EACH ROW EXECUTE FUNCTION validate_organizational_area_assignment();

CREATE TRIGGER activities_validate_area_assignment
BEFORE INSERT OR UPDATE OF responsible_area_id, company_id ON activities
FOR EACH ROW EXECUTE FUNCTION validate_organizational_area_assignment();

COMMIT;
