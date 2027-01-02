-- Servicios iniciales del catálogo comercial. No crea planes ni tarifas.
-- Inserta por empresa activa, omite duplicados por código o nombre y retira Chip - celular del catálogo activo.

DO $$
DECLARE
  actor_id UUID;
BEGIN
  SELECT id INTO actor_id
  FROM users
  WHERE is_active = true
  ORDER BY created_at ASC
  LIMIT 1;

  UPDATE service_types
  SET
    is_active = false,
    updated_at = CURRENT_TIMESTAMP,
    updated_by_user_id = COALESCE(actor_id, updated_by_user_id)
  WHERE deleted_at IS NULL
    AND name ~* 'chip\s*-?\s*celular';

  INSERT INTO service_types (
    id,
    company_id,
    code,
    name,
    description,
    is_active,
    category,
    created_by_user_id,
    updated_by_user_id,
    created_at,
    updated_at
  )
  SELECT
    gen_random_uuid(),
    company.id,
    seed.code,
    seed.name,
    seed.description,
    true,
    seed.category,
    actor_id,
    actor_id,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  FROM companies AS company
  CROSS JOIN (
    VALUES
      ('SRV-INTE-0001', 'Internet', 'Servicio de acceso a Internet para clientes residenciales y corporativos.', 'Conectividad'),
      ('SRV-EMPR-0001', 'Empresarial', 'Servicio de conectividad orientado a clientes empresariales.', 'Conectividad'),
      ('SRV-ISAT-0001', 'Internet satelital', 'Servicio de acceso a Internet mediante enlace satelital.', 'Conectividad'),
      ('SRV-TDAT-0001', 'Transporte de datos', 'Servicio de transporte de datos entre puntos definidos por el cliente.', 'Conectividad'),
      ('SRV-TELE-0001', 'Telefonía', 'Servicio de telefonía asociado a la oferta comercial de la empresa.', 'Telefonía'),
      ('SRV-IPTV-0001', 'IPTV', 'Servicio de televisión sobre protocolo IP.', 'Televisión'),
      ('SRV-OTRO-0001', 'Otro', 'Opción para registrar un servicio personalizado sin crear un ítem nuevo en el catálogo.', 'Otros')
  ) AS seed(code, name, description, category)
  WHERE company.is_active = true
    AND NOT EXISTS (
      SELECT 1
      FROM service_types AS existing
      WHERE existing.company_id = company.id
        AND existing.deleted_at IS NULL
        AND (
          lower(existing.code) = lower(seed.code)
          OR lower(existing.name) = lower(seed.name)
        )
    );
END $$;
