-- Carga inicial referencial de planes comerciales. No pisa planes ya registrados ni contrataciones históricas.
-- Omite duplicados por servicio y nombre, y por código de empresa. No crea planes para el servicio Otro.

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
    category = seed.category,
    description = seed.description,
    is_active = true,
    updated_at = CURRENT_TIMESTAMP,
    updated_by_user_id = COALESCE(actor_id, updated_by_user_id)
  FROM (
    VALUES
      ('Internet', 'Conectividad', 'Servicio de acceso a Internet mediante conexión de banda ancha para clientes residenciales y empresariales.'),
      ('Internet satelital', 'Conectividad', 'Servicio de acceso a Internet mediante infraestructura y tecnología satelital.'),
      ('IPTV', 'Televisión', 'Servicio de televisión mediante protocolo IP, con acceso a paquetes de canales y contenido audiovisual.'),
      ('Empresarial', 'Conectividad', 'Servicio de conectividad orientado a clientes empresariales y corporativos.'),
      ('Telefonía', 'Telefonía', 'Servicio de telefonía para clientes residenciales y empresariales.'),
      ('Transporte de datos', 'Conectividad', 'Servicio de transporte de datos entre puntos definidos por el cliente.'),
      ('Otro', 'Otros', 'Permite registrar servicios personalizados que no corresponden a las categorías anteriores.')
  ) AS seed(name, category, description)
  WHERE service_types.deleted_at IS NULL
    AND lower(service_types.name) = lower(seed.name);

  INSERT INTO service_plans (
    id,
    company_id,
    service_type_id,
    code,
    name,
    description,
    segment,
    capacity,
    capacity_unit,
    technology,
    currency,
    installation_price,
    rent_price,
    billing_period,
    is_active,
    created_by_user_id,
    updated_by_user_id,
    created_at,
    updated_at
  )
  SELECT
    gen_random_uuid(),
    service.company_id,
    service.id,
    seed.code,
    seed.plan_name,
    seed.description,
    seed.segment,
    seed.capacity,
    seed.capacity_unit,
    seed.technology,
    'PEN',
    seed.installation_price,
    seed.rent_price,
    'MONTHLY',
    true,
    actor_id,
    actor_id,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  FROM service_types AS service
  INNER JOIN (
    VALUES
      ('Internet', 'PLN-INTE-BAS', 'Básico', 'DOMESTIC', '100', 'Mbps', 'Fibra óptica', 50.00, 39.90, 'Plan Internet Básico de 100 Mbps mediante fibra óptica.'),
      ('Internet', 'PLN-INTE-INT', 'Intermedio', 'DOMESTIC', '200', 'Mbps', 'Fibra óptica', 50.00, 49.90, 'Plan Internet Intermedio de 200 Mbps mediante fibra óptica.'),
      ('Internet', 'PLN-INTE-AVA', 'Avanzado', 'DOMESTIC', '300', 'Mbps', 'Fibra óptica', 0.00, 59.90, 'Plan Internet Avanzado de 300 Mbps mediante fibra óptica.'),
      ('Internet', 'PLN-INTE-PRE', 'Premium', 'DOMESTIC', '500', 'Mbps', 'Fibra óptica', 0.00, 79.90, 'Plan Internet Premium de 500 Mbps mediante fibra óptica.'),
      ('Internet satelital', 'PLN-ISAT-BAS', 'Básico', 'DOMESTIC', '30', 'Mbps', 'Satelital', 150.00, 89.90, 'Plan Internet satelital Básico de 30 Mbps.'),
      ('Internet satelital', 'PLN-ISAT-INT', 'Intermedio', 'DOMESTIC', '50', 'Mbps', 'Satelital', 150.00, 119.90, 'Plan Internet satelital Intermedio de 50 Mbps.'),
      ('Internet satelital', 'PLN-ISAT-AVA', 'Avanzado', 'BOTH', '100', 'Mbps', 'Satelital', 100.00, 159.90, 'Plan Internet satelital Avanzado de 100 Mbps.'),
      ('IPTV', 'PLN-IPTV-BAS', 'Básico', 'DOMESTIC', NULL, NULL, 'IPTV', 20.00, 29.90, 'Paquete inicial de canales.'),
      ('IPTV', 'PLN-IPTV-EST', 'Estándar', 'DOMESTIC', NULL, NULL, 'IPTV', 20.00, 39.90, 'Paquete ampliado de canales.'),
      ('IPTV', 'PLN-IPTV-PRE', 'Premium', 'BOTH', NULL, NULL, 'IPTV', 0.00, 49.90, 'Paquete de canales ampliado y contenido adicional.'),
      ('Empresarial', 'PLN-EMPR-BAS', 'Básico', 'CORPORATE', '100', 'Mbps', 'Fibra óptica', 150.00, 149.90, 'Conectividad empresarial.'),
      ('Empresarial', 'PLN-EMPR-INT', 'Intermedio', 'CORPORATE', '300', 'Mbps', 'Fibra óptica', 100.00, 249.90, 'Mayor capacidad de conexión para operaciones empresariales.'),
      ('Empresarial', 'PLN-EMPR-AVA', 'Avanzado', 'CORPORATE', '500', 'Mbps', 'Fibra óptica', 0.00, 399.90, 'Mayor capacidad para organizaciones con mayores requerimientos.'),
      ('Telefonía', 'PLN-TELE-BAS', 'Básico', 'DOMESTIC', NULL, NULL, 'VoIP', 20.00, 19.90, 'Servicio de telefonía básica.'),
      ('Telefonía', 'PLN-TELE-EST', 'Estándar', 'BOTH', NULL, NULL, 'VoIP', 0.00, 29.90, 'Servicio de telefonía con funcionalidades ampliadas.'),
      ('Telefonía', 'PLN-TELE-PRE', 'Premium', 'CORPORATE', NULL, NULL, 'VoIP', 50.00, 49.90, 'Servicio de telefonía orientado a clientes empresariales.'),
      ('Transporte de datos', 'PLN-TDAT-BAS', 'Básico', 'CORPORATE', '100', 'Mbps', 'Fibra óptica', 200.00, 199.90, 'Transporte de datos de capacidad inicial.'),
      ('Transporte de datos', 'PLN-TDAT-INT', 'Intermedio', 'CORPORATE', '300', 'Mbps', 'Fibra óptica', 250.00, 349.90, 'Mayor capacidad de transmisión.'),
      ('Transporte de datos', 'PLN-TDAT-AVA', 'Avanzado', 'CORPORATE', '500', 'Mbps', 'Fibra óptica', 300.00, 499.90, 'Capacidad superior para operaciones empresariales.')
  ) AS seed(service_name, code, plan_name, segment, capacity, capacity_unit, technology, installation_price, rent_price, description)
    ON lower(service.name) = lower(seed.service_name)
  WHERE service.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM service_plans AS existing
      WHERE existing.service_type_id = service.id
        AND existing.deleted_at IS NULL
        AND lower(existing.name) = lower(seed.plan_name)
    )
    AND NOT EXISTS (
      SELECT 1
      FROM service_plans AS existing_code
      WHERE existing_code.company_id = service.company_id
        AND lower(existing_code.code) = lower(seed.code)
    );
END $$;
