-- Almacenes operativos y taxonomía inicial de productos.
-- Inserta solo si no existe el mismo código o nombre en la empresa.

INSERT INTO warehouses (id, company_id, code, name, is_active, created_at, updated_at)
SELECT gen_random_uuid(), company.id, seed.code, seed.name, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM companies company
CROSS JOIN (
  VALUES
    ('ALM1', 'Almacén 1'),
    ('ALM2', 'Almacén 2'),
    ('SOTANO', 'Sótano')
) AS seed(code, name)
WHERE NOT EXISTS (
  SELECT 1
  FROM warehouses existing
  WHERE existing.company_id = company.id
    AND (existing.code = seed.code OR lower(existing.name) = lower(seed.name))
);

INSERT INTO product_categories (id, company_id, code, name, parent_id, is_active, created_at, updated_at)
SELECT gen_random_uuid(), company.id, seed.code, seed.name, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM companies company
CROSS JOIN (
  VALUES
    ('EQRED', 'Equipos de red'),
    ('FIBRA', 'Fibra óptica'),
    ('CONECT', 'Conectividad'),
    ('INFRA', 'Infraestructura'),
    ('HERRAM', 'Herramientas'),
    ('ACCES', 'Accesorios'),
    ('ENERG', 'Energía'),
    ('OTROS', 'Otros materiales')
) AS seed(code, name)
WHERE NOT EXISTS (
  SELECT 1
  FROM product_categories existing
  WHERE existing.company_id = company.id
    AND (existing.code = seed.code OR (existing.parent_id IS NULL AND lower(existing.name) = lower(seed.name)))
);

INSERT INTO product_categories (id, company_id, code, name, parent_id, is_active, created_at, updated_at)
SELECT gen_random_uuid(), parent.company_id, seed.code, seed.name, parent.id, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM product_categories parent
JOIN (
  VALUES
    ('EQRED', 'EQRED-ROUTER', 'Router'),
    ('EQRED', 'EQRED-ONU', 'ONU/ONT'),
    ('EQRED', 'EQRED-SWITCH', 'Switch'),
    ('EQRED', 'EQRED-AP', 'Access Point'),
    ('EQRED', 'EQRED-MC', 'Media Converter'),
    ('EQRED', 'EQRED-MODEM', 'Módem'),
    ('FIBRA', 'FIBRA-CABLE', 'Cable de fibra óptica'),
    ('FIBRA', 'FIBRA-PATCH', 'Patch Cord'),
    ('FIBRA', 'FIBRA-PIGTAIL', 'Pigtail'),
    ('FIBRA', 'FIBRA-SPLIT', 'Splitter'),
    ('FIBRA', 'FIBRA-NAP', 'Caja NAP'),
    ('FIBRA', 'FIBRA-ROSETA', 'Roseta óptica'),
    ('FIBRA', 'FIBRA-ADAPT', 'Adaptadores'),
    ('CONECT', 'CONECT-UTP', 'Cable UTP'),
    ('CONECT', 'CONECT-RJ45', 'Conectores RJ45'),
    ('CONECT', 'CONECT-PANEL', 'Patch Panel'),
    ('CONECT', 'CONECT-ACOP', 'Acopladores'),
    ('INFRA', 'INFRA-GAB', 'Gabinete'),
    ('INFRA', 'INFRA-RACK', 'Rack'),
    ('INFRA', 'INFRA-BAND', 'Bandejas'),
    ('INFRA', 'INFRA-CANAL', 'Canaletas'),
    ('INFRA', 'INFRA-HERR', 'Herrajes'),
    ('INFRA', 'INFRA-POSTE', 'Postes y accesorios'),
    ('HERRAM', 'HERRAM-PEL', 'Peladora'),
    ('HERRAM', 'HERRAM-FUS', 'Fusionadora'),
    ('HERRAM', 'HERRAM-CORT', 'Cortadora de fibra'),
    ('HERRAM', 'HERRAM-OTDR', 'OTDR'),
    ('HERRAM', 'HERRAM-PM', 'Power Meter'),
    ('HERRAM', 'HERRAM-MAN', 'Herramientas manuales'),
    ('ACCES', 'ACCES-ADAPT', 'Adaptadores'),
    ('ACCES', 'ACCES-FUENTE', 'Fuentes de alimentación'),
    ('ACCES', 'ACCES-POE', 'Inyectores PoE'),
    ('ACCES', 'ACCES-ORG', 'Organizadores'),
    ('ENERG', 'ENERG-UPS', 'UPS'),
    ('ENERG', 'ENERG-BAT', 'Baterías'),
    ('ENERG', 'ENERG-CARG', 'Cargadores'),
    ('ENERG', 'ENERG-PROT', 'Protectores eléctricos'),
    ('OTROS', 'OTROS-MAT', 'Materiales y suministros diversos')
) AS seed(parent_code, code, name) ON parent.code = seed.parent_code AND parent.parent_id IS NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM product_categories existing
  WHERE existing.company_id = parent.company_id
    AND (existing.code = seed.code OR (existing.parent_id = parent.id AND lower(existing.name) = lower(seed.name)))
);
