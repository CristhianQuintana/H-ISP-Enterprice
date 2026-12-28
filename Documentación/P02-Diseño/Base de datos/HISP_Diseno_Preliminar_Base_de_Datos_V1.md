# H-ISP --- Diseño preliminar de la base de datos

> **Nota de actualización (26/12/2026):** este documento conserva el diseño preliminar como referencia histórica. La documentación vigente se encuentra en [Evolución de la base de datos V2](HISP_Evolucion_Base_de_Datos_V2.md) y en el [Diccionario de datos V2](HISP_Diccionario_Base_de_Datos_V2.md).

## Versión 1.0 --- Modelo lógico inicial

**Organización:** COTAS PERÚ S.A.C.\
**Plataforma web:** Corporación ISONET\
**Aplicación móvil:** H-ISP App\
**Motor propuesto:** PostgreSQL\
**ORM previsto:** Prisma\
**Estado:** Propuesta inicial sujeta a validación funcional

------------------------------------------------------------------------

## 1. Propósito

Definir una primera estructura de base de datos para H-ISP que permita
implementar los procesos de la Fase 1 y evolucionar conforme se complete
el levantamiento de requisitos.

Esta versión establece:

-   Entidades principales y sus responsabilidades.
-   Campos propuestos, tipos de datos y restricciones iniciales.
-   Relaciones entre entidades.
-   Criterios de aislamiento multiempresa.
-   Reglas de nomenclatura, integridad, seguridad y evolución.
-   Decisiones que deben confirmarse antes de cerrar el modelo físico.

**Este documento no constituye todavía un esquema SQL definitivo ni
autoriza ejecutar migraciones en producción.** Los nombres y campos son
una propuesta técnica basada en los procesos y requerimientos
disponibles.

## 2. Fuentes y alcance considerados

Se tomó como base la documentación de los procesos P01 a P06, la matriz
funcional de Fase 1, los requerimientos funcionales y no funcionales
web, las historias de usuario del técnico móvil y los documentos
técnicos de arquitectura y estándares de desarrollo.

  -----------------------------------------------------------------------
  Código                  Proceso                 Cobertura prevista en
                                                  el modelo
  ----------------------- ----------------------- -----------------------
  P01                     Gestión de clientes     Clientes, direcciones,
                                                  contactos y servicios

  P02                     Gestión comercial y     Planes, convenios,
                          contractual             contratos, condiciones
                                                  y modificaciones

  P03                     Gestión de proveedores  Proveedores, servicios
                                                  contratados,
                                                  obligaciones y pagos

  P04                     Facturación y emisión   Documentos comerciales,
                          de documentos           conceptos y detalle

  P05                     Gestión de cobranza     Obligaciones, pagos,
                                                  aplicaciones,
                                                  detracciones y
                                                  rendiciones

  P06                     Instalaciones y         Intervenciones, actas,
                          conformidad             equipos, mediciones,
                                                  evidencias y firmas

  Transversal             Seguridad y             Usuarios, roles,
                          administración          permisos, empresas y
                                                  auditoría

  Transversal             Operación móvil         Dispositivos, tareas,
                                                  almacenamiento local y
                                                  sincronización
  -----------------------------------------------------------------------

### 2.1 Fuera de alcance confirmado o condicionado

No se modelan como funcionalidades activas de esta versión:

-   Pasarelas de pago e integraciones bancarias.
-   Un repositorio documental general para almacenar contratos y
    archivos contractuales.
-   Flujos de compras, cotizaciones, órdenes de compra o recepción de
    mercadería no respaldados por los procesos revisados.
-   Emisión electrónica definitiva hasta completar pruebas y revisión de
    la integración.
-   QR para identificación de equipos: la decisión documentada es
    utilizar códigos de barras.
-   Flujos de firma digital certificada. La firma prevista en el acta es
    manuscrita sobre la pantalla del dispositivo.

Las fotografías y evidencias de intervenciones sí forman parte del
alcance móvil. Su almacenamiento físico deberá definirse en
infraestructura; la base de datos conservará sus metadatos y
referencias.

------------------------------------------------------------------------

## 3. Principios de diseño

### 3.1 Modelo relacional modular

Se propone PostgreSQL con un único esquema lógico inicial, organizado
por dominios funcionales. La modularidad se implementa mediante límites
de responsabilidad en el backend y convenciones de propiedad de datos,
no creando una base de datos independiente por módulo.

### 3.2 Normalización

-   Evitar repetir información del cliente en cada servicio.
-   Separar cabeceras y detalles de documentos.
-   Separar pagos de obligaciones y de sus aplicaciones.
-   Separar catálogos de los registros transaccionales.
-   Mantener históricos cuando una modificación no deba alterar
    operaciones pasadas.
-   No almacenar listas de valores separados por comas en una columna.

### 3.3 Evolución controlada

La flexibilidad no debe lograrse convirtiendo toda la base de datos en
campos JSON o en un modelo EAV genérico. Se recomienda:

1.  Columnas relacionales para información estable y consultable.
2.  Tablas de detalle para atributos repetibles.
3.  Catálogos configurables para valores variables.
4.  Tablas de historial para cambios relevantes.
5.  `JSONB` únicamente para metadatos complementarios cuyo formato sea
    realmente variable y no constituya el núcleo de una operación
    financiera o de autorización.
6.  Migraciones versionadas para cada cambio estructural.

### 3.4 Multiempresa

Las cuatro empresas se registran en `companies` y comparten la misma
plataforma y base de datos.

No todas las tablas deben tener `company_id` automáticamente. Se
incorpora cuando el dato pertenece a una empresa o cuando su alcance
debe limitarse por empresa. Las tablas globales, como ciertos catálogos
o usuarios, pueden no necesitarlo.

Para las relaciones entre entidades empresariales se deben validar
también las claves compuestas o restricciones que impidan asociar
registros de empresas diferentes.

### 3.5 Convención general

-   Tablas: plural, `snake_case`, en inglés.
-   Columnas: singular conceptual, `snake_case`, en inglés.
-   PK: `id`.
-   FK: `<entidad_singular>_id`.
-   Fechas y horas: `created_at`, `updated_at`, `deleted_at` cuando
    aplique.
-   Usuario creador/modificador: `created_by_user_id`,
    `updated_by_user_id`.
-   Booleanos: prefijo `is_`, `has_` o `can_`.
-   Evitar abreviaturas no universales, nombres genéricos (`data`,
    `value`, `type`) y nombres dependientes de la interfaz.

------------------------------------------------------------------------

## 4. Convenciones de tipos de datos

  -----------------------------------------------------------------------
  Tipo lógico             PostgreSQL              Uso
  ----------------------- ----------------------- -----------------------
  Identificador           `UUID`                  Claves primarias y
                                                  referencias

  Texto corto             `VARCHAR(n)`            Códigos, nombres,
                                                  correos y teléfonos

  Texto variable          `TEXT`                  Descripciones y
                                                  observaciones

  Entero                  `INTEGER` / `BIGINT`    Contadores y cantidades

  Decimal monetario       `NUMERIC(18,2)` o       Importes; nunca `FLOAT`
                          precisión aprobada      

  Decimal técnico         `NUMERIC(p,s)`          Potencia, velocidad y
                                                  mediciones

  Booleano                `BOOLEAN`               Indicadores

  Fecha                   `DATE`                  Fechas sin hora

  Fecha y hora            `TIMESTAMPTZ`           Instantes de eventos

  Datos estructurados     `JSONB`                 Metadatos no centrales
  variables                                       

  Binario                 No recomendado para     Archivos fuera de
                          archivos grandes        PostgreSQL; guardar
                                                  referencia
  -----------------------------------------------------------------------

Los tipos y precisiones finales deben ajustarse a los formatos reales,
reglas tributarias y mediciones técnicas. Los importes financieros no
deben representarse con tipos de punto flotante.

### 4.1 Campos comunes recomendados

En las tablas transaccionales que lo requieran:

  ------------------------------------------------------------------------------
  Campo                  Tipo                       Obligatorio Descripción
  ---------------------- ---------------- --------------------- ----------------
  `id`                   UUID                                Sí Identificador
                                                                único

  `created_at`           TIMESTAMPTZ                         Sí Fecha de
                                                                creación

  `updated_at`           TIMESTAMPTZ                         Sí Última
                                                                actualización

  `created_by_user_id`   UUID                   Según operación Usuario que creó
                                                                el registro

  `updated_by_user_id`   UUID                   Según operación Usuario que
                                                                realizó la
                                                                última
                                                                modificación

  `deleted_at`           TIMESTAMPTZ                         No Eliminación
                                                                lógica, solo
                                                                donde esté
                                                                permitida
  ------------------------------------------------------------------------------

No se debe añadir indiscriminadamente todos estos campos a catálogos,
tablas puente o registros de sincronización. Cada tabla debe tener
únicamente los campos que aporten trazabilidad.

------------------------------------------------------------------------

# 5. Modelo de datos propuesto

## 5.1 Dominio: organización y multiempresa

### Tabla `companies`

Representa cada empresa que opera en la plataforma.

  Campo          Tipo propuesto     Nulo Descripción
  -------------- ---------------- ------ -------------------------------------
  `id`           UUID                 No Identificador de empresa
  `code`         VARCHAR(30)          No Código interno único
  `legal_name`   VARCHAR(200)         No Razón social
  `trade_name`   VARCHAR(200)         Sí Nombre comercial
  `tax_id`       VARCHAR(20)          Sí RUC u otro identificador tributario
  `email`        VARCHAR(254)         Sí Correo institucional
  `phone`        VARCHAR(30)          Sí Teléfono
  `address`      TEXT                 Sí Dirección fiscal o principal
  `is_active`    BOOLEAN              No Estado de habilitación
  `created_at`   TIMESTAMPTZ          No Fecha de registro
  `updated_at`   TIMESTAMPTZ          No Última modificación

**Restricciones:** `code` único; `tax_id` único cuando exista y
corresponda.\
**Relaciones:** una empresa tiene usuarios autorizados,
clientes/servicios propios, contratos, documentos, proveedores
contratados y operaciones financieras.

### Tabla `company_settings`

Configuración operativa específica de cada empresa.

  Campo                  Tipo propuesto     Nulo Descripción
  ---------------------- ---------------- ------ ---------------------------------
  `id`                   UUID                 No Identificador
  `company_id`           UUID                 No Empresa propietaria
  `setting_key`          VARCHAR(100)         No Clave de configuración
  `setting_value`        JSONB                No Valor configurable
  `description`          TEXT                 Sí Descripción de la configuración
  `updated_at`           TIMESTAMPTZ          No Última modificación
  `updated_by_user_id`   UUID                 Sí Usuario modificador

**Restricciones:** único por (`company_id`, `setting_key`). No almacenar
contraseñas ni secretos en `setting_value`.

------------------------------------------------------------------------

## 5.2 Dominio: identidad, usuarios y permisos

### Tabla `users`

Representa a cada persona con acceso al sistema. Un usuario puede tener
acceso a una o varias empresas.

  Campo             Tipo propuesto     Nulo Descripción
  ----------------- ---------------- ------ -----------------------------
  `id`              UUID                 No Identificador
  `first_name`      VARCHAR(100)         No Nombres
  `last_name`       VARCHAR(150)         No Apellidos
  `email`           VARCHAR(254)         No Correo de acceso y contacto
  `phone`           VARCHAR(30)          Sí Teléfono
  `password_hash`   TEXT                 Sí Hash de contraseña local
  `is_active`       BOOLEAN              No Cuenta habilitada
  `last_login_at`   TIMESTAMPTZ          Sí Último acceso
  `created_at`      TIMESTAMPTZ          No Creación
  `updated_at`      TIMESTAMPTZ          No Modificación

**Restricciones:** correo normalizado y único según la política de
identidad que se apruebe. `password_hash` almacena un hash robusto,
nunca contraseña en texto plano. Si existen mecanismos de autenticación
externos, deberán modelarse mediante credenciales o identidades
vinculadas, sin reutilizar la contraseña externa como contraseña local.

### Tabla `user_company_memberships`

Define en qué empresas puede operar cada usuario.

  Campo          Tipo propuesto     Nulo Descripción
  -------------- ---------------- ------ ------------------------
  `id`           UUID                 No Identificador
  `user_id`      UUID                 No Usuario
  `company_id`   UUID                 No Empresa autorizada
  `is_default`   BOOLEAN              No Empresa predeterminada
  `is_active`    BOOLEAN              No Membresía habilitada
  `created_at`   TIMESTAMPTZ          No Fecha de asignación

**Restricciones:** único por (`user_id`, `company_id`).\
**Relaciones:** muchos a muchos entre `users` y `companies`.

### Tabla `roles`

Catálogo de roles del sistema.

  Campo              Tipo propuesto     Nulo Descripción
  ------------------ ---------------- ------ ------------------------------------
  `id`               UUID                 No Identificador
  `code`             VARCHAR(50)          No Código estable del rol
  `name`             VARCHAR(100)         No Nombre visible
  `description`      TEXT                 Sí Alcance del rol
  `is_system_role`   BOOLEAN              No Indica si es un rol base protegido
  `is_active`        BOOLEAN              No Estado

Ejemplos iniciales a validar: administrador general, administrador,
operador, técnico, gerente, subgerente y administradora. Los nombres no
implican que todos tengan permisos predefinidos.

### Tabla `user_role_assignments`

Asigna uno o varios roles a un usuario, opcionalmente dentro del alcance
de una empresa.

  -------------------------------------------------------------------------------
  Campo                   Tipo propuesto                    Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `user_id`               UUID                                No Usuario

  `role_id`               UUID                                No Rol

  `company_id`            UUID                                Sí Empresa a la que
                                                                 se limita el
                                                                 rol; nulo solo
                                                                 para roles
                                                                 globales
                                                                 autorizados

  `assigned_by_user_id`   UUID                                Sí Usuario que
                                                                 asignó

  `assigned_at`           TIMESTAMPTZ                         No Fecha de
                                                                 asignación

  `is_active`             BOOLEAN                             No Estado
  -------------------------------------------------------------------------------

### Tabla `modules`

Catálogo de módulos y submódulos funcionales sobre los que se asignan
permisos.

  Campo                Tipo propuesto     Nulo Descripción
  -------------------- ---------------- ------ ---------------------------------
  `id`                 UUID                 No Identificador
  `parent_module_id`   UUID                 Sí Módulo superior, para jerarquía
  `code`               VARCHAR(80)          No Código estable
  `name`               VARCHAR(120)         No Nombre
  `description`        TEXT                 Sí Descripción
  `is_active`          BOOLEAN              No Estado

### Tabla `permissions`

Catálogo de permisos atómicos.

  --------------------------------------------------------------------------
  Campo            Tipo propuesto                    Nulo Descripción
  ---------------- ---------------- --------------------- ------------------
  `id`             UUID                                No Identificador

  `module_id`      UUID                                No Módulo al que
                                                          pertenece

  `code`           VARCHAR(120)                        No Código único, por
                                                          ejemplo
                                                          `customers.read`

  `name`           VARCHAR(120)                        No Nombre

  `action`         VARCHAR(40)                         No Acción: read,
                                                          create, update,
                                                          delete, export u
                                                          otra aprobada

  `description`    TEXT                                Sí Descripción
  --------------------------------------------------------------------------

### Tabla `role_permissions`

Relaciona roles con permisos.

  Campo             Tipo propuesto     Nulo Descripción
  ----------------- ---------------- ------ -------------------
  `role_id`         UUID                 No Rol
  `permission_id`   UUID                 No Permiso
  `is_granted`      BOOLEAN              No Permiso concedido

**PK sugerida:** (`role_id`, `permission_id`).

### Tabla `user_data_scopes`

Registra restricciones adicionales de alcance de datos para un usuario o
asignación de rol. Su estructura exacta depende de la matriz de permisos
pendiente.

  ------------------------------------------------------------------------
  Campo            Tipo propuesto                    Nulo Descripción
  ---------------- ---------------- --------------------- ----------------
  `id`             UUID                                No Identificador

  `user_id`        UUID                                No Usuario afectado

  `company_id`     UUID                                Sí Empresa
                                                          aplicable

  `module_id`      UUID                                No Módulo

  `scope_type`     VARCHAR(40)                         No Tipo de alcance:
                                                          own, assigned,
                                                          company, all u
                                                          otro aprobado

  `scope_config`   JSONB                               Sí Parámetros
                                                          adicionales de
                                                          alcance

  `created_at`     TIMESTAMPTZ                         No Fecha de
                                                          registro
  ------------------------------------------------------------------------

**Pendiente:** definir si el alcance se asignará al usuario, al rol o a
ambos; también debe definirse la precedencia de permisos. El backend
debe validar permisos por operación y empresa, no solo ocultar opciones
en la interfaz.

### Tabla `user_sessions`

Controla sesiones activas y revocadas.

  -----------------------------------------------------------------------------------
  Campo                  Tipo propuesto                    Nulo Descripción
  ---------------------- ---------------- --------------------- ---------------------
  `id`                   UUID                                No Identificador

  `user_id`              UUID                                No Usuario

  `session_token_hash`   TEXT                                No Hash del
                                                                identificador/token
                                                                de sesión

  `ip_address`           INET                                Sí IP de origen

  `user_agent`           TEXT                                Sí Información del
                                                                cliente

  `last_activity_at`     TIMESTAMPTZ                         No Última actividad

  `expires_at`           TIMESTAMPTZ                         No Expiración

  `revoked_at`           TIMESTAMPTZ                         Sí Revocación

  `created_at`           TIMESTAMPTZ                         No Inicio
  -----------------------------------------------------------------------------------

La política documentada contempla expiración por inactividad de tres
minutos; debe confirmarse si aplica a todas las sesiones, web y móvil, y
cómo interactúa con renovación de tokens.

### Tabla `user_verification_codes`

Códigos temporales de verificación para el acceso.

  Campo             Tipo propuesto     Nulo Descripción
  ----------------- ---------------- ------ ---------------------
  `id`              UUID                 No Identificador
  `user_id`         UUID                 No Usuario
  `code_hash`       TEXT                 No Hash del código
  `purpose`         VARCHAR(40)          No Finalidad
  `expires_at`      TIMESTAMPTZ          No Vencimiento
  `used_at`         TIMESTAMPTZ          Sí Fecha de uso
  `attempt_count`   INTEGER              No Intentos realizados
  `created_at`      TIMESTAMPTZ          No Emisión

------------------------------------------------------------------------

## 5.3 Dominio: clientes

### Tabla `customers`

Entidad principal del cliente. El tipo de cliente se registra como
catálogo para permitir ampliar clasificaciones.

  ----------------------------------------------------------------------------
  Campo                Tipo propuesto                    Nulo Descripción
  -------------------- ---------------- --------------------- ----------------
  `id`                 UUID                                No Identificador

  `customer_type_id`   UUID                                No Tipo: doméstico,
                                                              corporativo u
                                                              otro aprobado

  `document_type`      VARCHAR(20)                         Sí Tipo de
                                                              documento de
                                                              identidad

  `document_number`    VARCHAR(30)                         Sí DNI, RUC u otro

  `first_name`         VARCHAR(150)                        Sí Nombres, si
                                                              persona natural

  `last_name`          VARCHAR(150)                        Sí Apellidos, si
                                                              persona natural

  `legal_name`         VARCHAR(200)                        Sí Razón social

  `trade_name`         VARCHAR(200)                        Sí Nombre comercial

  `email`              VARCHAR(254)                        No Correo
                                                              obligatorio
                                                              según
                                                              requerimiento

  `phone`              VARCHAR(30)                         Sí Teléfono
                                                              principal

  `notes`              TEXT                                Sí Observaciones
                                                              generales

  `is_active`          BOOLEAN                             No Estado del
                                                              registro

  `created_at`         TIMESTAMPTZ                         No Creación

  `updated_at`         TIMESTAMPTZ                         No Modificación
  ----------------------------------------------------------------------------

**Nota de modelado:** no se debe asumir que un cliente es único
globalmente por RUC/DNI si la regla operativa exige registrarlo por
empresa. La separación entre identidad global del cliente y expediente
por empresa debe decidirse. Esta versión propone `customer_accounts`
para representar la relación operativa con cada empresa.

### Tabla `customer_types`

  Campo           Tipo            Nulo Descripción
  --------------- ------------- ------ ---------------
  `id`            UUID              No Identificador
  `code`          VARCHAR(40)       No Código
  `name`          VARCHAR(80)       No Nombre
  `description`   TEXT              Sí Descripción
  `is_active`     BOOLEAN           No Estado

### Tabla `customer_accounts`

Vincula un cliente con la empresa que mantiene su expediente y relación
comercial. Permite que el mismo cliente tenga una relación con más de
una empresa.

  --------------------------------------------------------------------------
  Campo              Tipo                              Nulo Descripción
  ------------------ ---------------- --------------------- ----------------
  `id`               UUID                                No Identificador

  `customer_id`      UUID                                No Cliente

  `company_id`       UUID                                No Empresa
                                                            prestadora

  `customer_code`    VARCHAR(50)                         Sí Código de
                                                            cliente usado
                                                            por la empresa

  `account_status`   VARCHAR(40)                         No Estado de la
                                                            cuenta

  `registered_at`    TIMESTAMPTZ                         No Fecha de
                                                            registro

  `notes`            TEXT                                Sí Observaciones
  --------------------------------------------------------------------------

**Restricción sugerida:** único por (`customer_id`, `company_id`);
`customer_code` único dentro de la empresa cuando exista.

### Tabla `customer_addresses`

Permite almacenar varias direcciones por cliente, diferenciando
facturación, instalación y otras direcciones.

  Campo               Tipo              Nulo Descripción
  ------------------- --------------- ------ ------------------------------
  `id`                UUID                No Identificador
  `customer_id`       UUID                No Cliente
  `address_type`      VARCHAR(30)         No billing, installation u otro
  `address_line`      TEXT                No Dirección textual
  `reference`         TEXT                Sí Referencia
  `district`          VARCHAR(100)        Sí Distrito
  `province`          VARCHAR(100)        Sí Provincia
  `region`            VARCHAR(100)        Sí Departamento/región
  `country_code`      CHAR(2)             No País
  `latitude`          NUMERIC(10,7)       Sí Latitud
  `longitude`         NUMERIC(10,7)       Sí Longitud
  `google_maps_url`   TEXT                Sí Enlace de ubicación
  `is_primary`        BOOLEAN             No Dirección principal
  `created_at`        TIMESTAMPTZ         No Creación

### Tabla `customer_contacts`

Contactos adicionales de una cuenta de cliente.

  Campo            Tipo             Nulo Descripción
  ---------------- -------------- ------ ---------------------
  `id`             UUID               No Identificador
  `customer_id`    UUID               No Cliente
  `contact_name`   VARCHAR(150)       No Nombre del contacto
  `position`       VARCHAR(100)       Sí Cargo o relación
  `email`          VARCHAR(254)       Sí Correo
  `phone`          VARCHAR(30)        Sí Teléfono
  `is_primary`     BOOLEAN            No Contacto principal

------------------------------------------------------------------------

## 5.4 Dominio: servicios, planes y contratación

### Tabla `service_types`

Catálogo de tipos de servicio identificados: Internet, L2L, fibra
oscura, última milla y otros que la empresa valide.

  Campo           Tipo             Nulo Descripción
  --------------- -------------- ------ ---------------
  `id`            UUID               No Identificador
  `code`          VARCHAR(50)        No Código
  `name`          VARCHAR(100)       No Nombre
  `description`   TEXT               Sí Descripción
  `is_active`     BOOLEAN            No Estado

### Tabla `service_plans`

Catálogo de planes comerciales modificables.

  -------------------------------------------------------------------------------
  Campo                   Tipo                              Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `company_id`            UUID                                Sí Empresa
                                                                 propietaria, si
                                                                 el plan es
                                                                 específico

  `code`                  VARCHAR(50)                         No Código

  `name`                  VARCHAR(120)                        No Nombre

  `description`           TEXT                                Sí Descripción

  `download_speed_mbps`   NUMERIC(12,2)                       Sí Velocidad de
                                                                 descarga

  `upload_speed_mbps`     NUMERIC(12,2)                       Sí Velocidad de
                                                                 subida

  `is_active`             BOOLEAN                             No Estado

  `created_at`            TIMESTAMPTZ                         No Creación

  `updated_at`            TIMESTAMPTZ                         No Modificación
  -------------------------------------------------------------------------------

La velocidad y otros atributos técnicos pueden variar según el producto;
no se deben forzar campos que no apliquen a todos los planes.

### Tabla `service_plan_prices`

Histórico de precios y condiciones de un plan.

  Campo                  Tipo              Nulo Descripción
  ---------------------- --------------- ------ -----------------------
  `id`                   UUID                No Identificador
  `service_plan_id`      UUID                No Plan
  `currency_code`        CHAR(3)             No PEN o USD
  `installation_price`   NUMERIC(18,2)       Sí Precio de instalación
  `recurring_price`      NUMERIC(18,2)       No Renta periódica
  `valid_from`           DATE                No Inicio de vigencia
  `valid_to`             DATE                Sí Fin de vigencia
  `created_at`           TIMESTAMPTZ         No Registro

No sobrescribir precios históricos si ya fueron usados en contratos o
facturación.

### Tabla `customer_services`

Representa cada servicio contratado o proporcionado a un cliente. Un
cliente puede tener varios servicios y cada servicio pertenece a una
empresa prestadora.

  Campo                       Tipo             Nulo Descripción
  --------------------------- -------------- ------ --------------------------------
  `id`                        UUID               No Identificador
  `customer_account_id`       UUID               No Cuenta del cliente por empresa
  `company_id`                UUID               No Empresa prestadora
  `service_type_id`           UUID               No Tipo de servicio
  `service_plan_id`           UUID               Sí Plan comercial
  `service_code`              VARCHAR(60)        Sí Código operativo
  `service_name`              VARCHAR(150)       Sí Nombre o descripción
  `capacity_description`      VARCHAR(120)       Sí Capacidad contratada
  `technology`                VARCHAR(80)        Sí Tecnología
  `node_id`                   UUID               Sí Nodo asociado
  `service_status`            VARCHAR(40)        No Estado operativo
  `activated_at`              TIMESTAMPTZ        Sí Activación
  `deactivated_at`            TIMESTAMPTZ        Sí Desactivación
  `installation_address_id`   UUID               Sí Dirección de instalación
  `notes`                     TEXT               Sí Observaciones
  `created_at`                TIMESTAMPTZ        No Creación
  `updated_at`                TIMESTAMPTZ        No Modificación

**Relaciones:** cuenta de cliente, empresa, tipo de servicio, plan,
nodo, dirección, contratos, equipos, documentos y órdenes/intervenciones
técnicas.

### Tabla `nodes`

Registro básico de nodos de infraestructura referenciados por clientes,
servicios y alquileres.

  Campo          Tipo              Nulo Descripción
  -------------- --------------- ------ --------------------------------
  `id`           UUID                No Identificador
  `company_id`   UUID                Sí Empresa responsable, si aplica
  `code`         VARCHAR(60)         No Código del nodo
  `name`         VARCHAR(150)        No Nombre
  `address`      TEXT                Sí Ubicación
  `latitude`     NUMERIC(10,7)       Sí Latitud
  `longitude`    NUMERIC(10,7)       Sí Longitud
  `status`       VARCHAR(40)         No Estado
  `notes`        TEXT                Sí Observaciones

El modelo detallado de infraestructura NOC queda fuera de esta primera
versión; esta tabla cubre únicamente la referencia necesaria en procesos
actuales.

### Tabla `commercial_agreements`

Convenios comerciales y acuerdos, incluidos convenios tratados como
clientes y acuerdos de uso de infraestructura.

  Campo                   Tipo             Nulo Descripción
  ----------------------- -------------- ------ ----------------------------------
  `id`                    UUID               No Identificador
  `company_id`            UUID               No Empresa que registra el convenio
  `customer_account_id`   UUID               Sí Cuenta de cliente asociada
  `code`                  VARCHAR(60)        No Código
  `name`                  VARCHAR(180)       No Nombre
  `agreement_type`        VARCHAR(50)        No Tipo de convenio
  `description`           TEXT               Sí Condiciones generales
  `starts_on`             DATE               Sí Inicio
  `ends_on`               DATE               Sí Fin
  `is_active`             BOOLEAN            No Estado

### Tabla `contracts`

Registra los datos estructurados de contratos con clientes. No almacena
el archivo contractual.

  -------------------------------------------------------------------------------------------------------
  Campo                                   Tipo                              Nulo Descripción
  --------------------------------------- ---------------- --------------------- ------------------------
  `id`                                    UUID                                No Identificador

  `company_id`                            UUID                                No Empresa
                                                                                 contratante/prestadora

  `customer_account_id`                   UUID                                No Cuenta de cliente

  `contract_number`                       VARCHAR(80)                         Sí Número de contrato

  `contracting_modality`                  VARCHAR(40)                         Sí Compra directa,
                                                                                 contratación, licitación
                                                                                 u otra modalidad
                                                                                 validada

  `contract_status`                       VARCHAR(40)                         No Estado

  `signed_at`                             DATE                                Sí Fecha de firma

  `starts_on`                             DATE                                Sí Inicio de vigencia

  `ends_on`                               DATE                                Sí Fin de vigencia

  `installation_deadline_business_days`   INTEGER                             Sí Plazo de instalación en
                                                                                 días hábiles

  `notes`                                 TEXT                                Sí Observaciones

  `created_at`                            TIMESTAMPTZ                         No Creación

  `updated_at`                            TIMESTAMPTZ                         No Modificación
  -------------------------------------------------------------------------------------------------------

Los estados y etapas contractuales deben ser configurables. La secuencia
de etapas puede variar por contrato.

### Tabla `contract_services`

Relaciona contratos con uno o varios servicios.

  Campo                   Tipo            Nulo Descripción
  ----------------------- ------------- ------ -------------
  `contract_id`           UUID              No Contrato
  `customer_service_id`   UUID              No Servicio
  `created_at`            TIMESTAMPTZ       No Asociación

**PK sugerida:** (`contract_id`, `customer_service_id`).

### Tabla `contract_stages`

Catálogo de etapas contractuales configurables por empresa o tipo de
contrato.

  Campo               Tipo             Nulo Descripción
  ------------------- -------------- ------ ---------------------
  `id`                UUID               No Identificador
  `company_id`        UUID               Sí Empresa propietaria
  `code`              VARCHAR(50)        No Código
  `name`              VARCHAR(120)       No Nombre
  `sequence_number`   INTEGER            Sí Orden sugerido
  `is_active`         BOOLEAN            No Estado

### Tabla `contract_stage_history`

Historial de etapas de un contrato.

  Campo                  Tipo            Nulo Descripción
  ---------------------- ------------- ------ ---------------------
  `id`                   UUID              No Identificador
  `contract_id`          UUID              No Contrato
  `contract_stage_id`    UUID              No Etapa
  `entered_at`           TIMESTAMPTZ       No Ingreso a la etapa
  `completed_at`         TIMESTAMPTZ       Sí Finalización
  `notes`                TEXT              Sí Observaciones
  `changed_by_user_id`   UUID              Sí Usuario responsable

### Tabla `contract_modifications`

Historial de modificaciones comerciales y contractuales.

  Campo                   Tipo            Nulo Descripción
  ----------------------- ------------- ------ -------------------------------
  `id`                    UUID              No Identificador
  `contract_id`           UUID              No Contrato
  `modification_type`     VARCHAR(60)       No Tipo de modificación
  `effective_date`        DATE              No Fecha efectiva
  `previous_values`       JSONB             Sí Valores anteriores relevantes
  `new_values`            JSONB             Sí Valores nuevos relevantes
  `description`           TEXT              No Descripción
  `modified_by_user_id`   UUID              Sí Usuario responsable
  `created_at`            TIMESTAMPTZ       No Registro

El uso de JSONB aquí es complementario para conservar diferencias
variables; los valores vigentes que intervienen en cálculos deben
residir en columnas o tablas relacionales.

### Tabla `service_commercial_conditions`

Condiciones económicas vigentes por servicio/contrato.

  Campo                   Tipo              Nulo Descripción
  ----------------------- --------------- ------ -----------------------
  `id`                    UUID                No Identificador
  `customer_service_id`   UUID                No Servicio
  `contract_id`           UUID                Sí Contrato
  `currency_code`         CHAR(3)             No Moneda
  `installation_price`    NUMERIC(18,2)       Sí Precio de instalación
  `recurring_price`       NUMERIC(18,2)       Sí Renta
  `valid_from`            DATE                No Inicio
  `valid_to`              DATE                Sí Fin
  `created_at`            TIMESTAMPTZ         No Registro

------------------------------------------------------------------------

## 5.5 Dominio: proveedores y servicios contratados

### Tabla `suppliers`

Registro maestro de proveedores.

  ---------------------------------------------------------------------------
  Campo               Tipo                              Nulo Descripción
  ------------------- ---------------- --------------------- ----------------
  `id`                UUID                                No Identificador

  `document_type`     VARCHAR(20)                         Sí Tipo de
                                                             documento

  `document_number`   VARCHAR(30)                         Sí RUC u otro

  `legal_name`        VARCHAR(200)                        No Razón
                                                             social/nombre

  `trade_name`        VARCHAR(200)                        Sí Nombre comercial

  `email`             VARCHAR(254)                        Sí Correo

  `phone`             VARCHAR(30)                         Sí Teléfono

  `address`           TEXT                                Sí Dirección

  `banking_notes`     TEXT                                Sí Referencia no
                                                             sensible a datos
                                                             bancarios

  `is_active`         BOOLEAN                             No Estado

  `created_at`        TIMESTAMPTZ                         No Creación

  `updated_at`        TIMESTAMPTZ                         No Modificación
  ---------------------------------------------------------------------------

Los datos bancarios completos, si se requieren, deben definirse en una
entidad específica con controles de acceso; no se recomienda guardar
números de cuenta en un campo libre.

### Tabla `supplier_contacts`

Contactos del proveedor.

  Campo            Tipo             Nulo Descripción
  ---------------- -------------- ------ ---------------
  `id`             UUID               No Identificador
  `supplier_id`    UUID               No Proveedor
  `contact_name`   VARCHAR(150)       No Nombre
  `position`       VARCHAR(100)       Sí Cargo
  `email`          VARCHAR(254)       Sí Correo
  `phone`          VARCHAR(30)        Sí Teléfono
  `is_primary`     BOOLEAN            No Principal

### Tabla `supplier_contracts`

Contratos o acuerdos de servicio con proveedores.

  Campo                   Tipo            Nulo Descripción
  ----------------------- ------------- ------ ---------------------
  `id`                    UUID              No Identificador
  `company_id`            UUID              No Empresa contratante
  `supplier_id`           UUID              No Proveedor
  `contract_number`       VARCHAR(80)       Sí Número
  `service_description`   TEXT              No Servicio contratado
  `starts_on`             DATE              Sí Inicio
  `ends_on`               DATE              Sí Fin
  `contract_status`       VARCHAR(40)       No Estado
  `notes`                 TEXT              Sí Observaciones
  `created_at`            TIMESTAMPTZ       No Creación
  `updated_at`            TIMESTAMPTZ       No Modificación

### Tabla `supplier_services`

Detalle de los servicios contratados a proveedores.

  ---------------------------------------------------------------------------------
  Campo                    Tipo                              Nulo Descripción
  ------------------------ ---------------- --------------------- -----------------
  `id`                     UUID                                No Identificador

  `supplier_contract_id`   UUID                                No Contrato
                                                                  proveedor

  `service_type`           VARCHAR(100)                        No Tipo de servicio

  `capacity_description`   VARCHAR(120)                        Sí Capacidad/ancho
                                                                  de banda

  `installation_cost`      NUMERIC(18,2)                       Sí Costo de
                                                                  instalación

  `recurring_cost`         NUMERIC(18,2)                       Sí Renta

  `currency_code`          CHAR(3)                             No Moneda

  `activation_date`        DATE                                Sí Activación

  `billing_start_date`     DATE                                Sí Inicio de
                                                                  facturación

  `node_id`                UUID                                Sí Nodo relacionado

  `customer_service_id`    UUID                                Sí Servicio de
                                                                  cliente
                                                                  relacionado, si
                                                                  aplica

  `is_active`              BOOLEAN                             No Estado
  ---------------------------------------------------------------------------------

### Tabla `supplier_contract_changes`

Historial de cambios de condiciones de contratos con proveedores, por
ejemplo, variación de ancho de banda.

  Campo                    Tipo            Nulo Descripción
  ------------------------ ------------- ------ --------------------
  `id`                     UUID              No Identificador
  `supplier_contract_id`   UUID              No Contrato
  `supplier_service_id`    UUID              Sí Servicio afectado
  `effective_date`         DATE              No Fecha efectiva
  `change_description`     TEXT              No Descripción
  `previous_values`        JSONB             Sí Valores anteriores
  `new_values`             JSONB             Sí Valores nuevos
  `changed_by_user_id`     UUID              Sí Usuario
  `created_at`             TIMESTAMPTZ       No Registro

### Tabla `supplier_invoices`

Facturas u obligaciones documentadas de proveedores.

  ----------------------------------------------------------------------------------
  Campo                      Tipo                              Nulo Descripción
  -------------------------- ---------------- --------------------- ----------------
  `id`                       UUID                                No Identificador

  `company_id`               UUID                                No Empresa que debe
                                                                    pagar

  `supplier_id`              UUID                                No Proveedor

  `supplier_contract_id`     UUID                                Sí Contrato
                                                                    relacionado

  `invoice_number`           VARCHAR(80)                         No Número de
                                                                    factura

  `issue_date`               DATE                                Sí Emisión

  `due_date`                 DATE                                Sí Vencimiento

  `billing_period`           VARCHAR(30)                         Sí Periodo
                                                                    facturado

  `currency_code`            CHAR(3)                             No Moneda original

  `subtotal_amount`          NUMERIC(18,2)                       Sí Subtotal

  `tax_amount`               NUMERIC(18,2)                       Sí Impuesto, si
                                                                    corresponde

  `credit_note_amount`       NUMERIC(18,2)                       Sí Notas de crédito

  `total_amount`             NUMERIC(18,2)                       No Total
                                                                    documentado

  `withholding_amount`       NUMERIC(18,2)                       Sí Detracción en
                                                                    moneda de
                                                                    origen, sujeto a
                                                                    validación

  `exchange_rate_id`         UUID                                Sí Tipo de cambio
                                                                    aplicado

  `withholding_amount_pen`   NUMERIC(18,2)                       Sí Equivalente en
                                                                    PEN, sujeto a
                                                                    validación

  `payable_amount`           NUMERIC(18,2)                       Sí Importe neto por
                                                                    pagar

  `payment_status`           VARCHAR(40)                         No Estado de pago

  `notes`                    TEXT                                Sí Observaciones

  `created_at`               TIMESTAMPTZ                         No Registro
  ----------------------------------------------------------------------------------

La fórmula de detracción y el significado exacto de cada importe deben
confirmarse con los formatos y responsables contables antes de
implementar cálculos automáticos.

### Tabla `supplier_payments`

Pagos realizados a proveedores.

  Campo                  Tipo              Nulo Descripción
  ---------------------- --------------- ------ ---------------------
  `id`                   UUID                No Identificador
  `company_id`           UUID                No Empresa pagadora
  `supplier_id`          UUID                No Proveedor
  `payment_date`         DATE                No Fecha de pago
  `amount`               NUMERIC(18,2)       No Importe pagado
  `currency_code`        CHAR(3)             No Moneda
  `payment_method_id`    UUID                Sí Medio de pago
  `operation_number`     VARCHAR(100)        Sí Número de operación
  `reference`            VARCHAR(180)        Sí Referencia
  `notes`                TEXT                Sí Observaciones
  `created_by_user_id`   UUID                Sí Usuario registrador
  `created_at`           TIMESTAMPTZ         No Registro

### Tabla `supplier_payment_allocations`

Relaciona pagos de proveedores con una o varias facturas.

  Campo                   Tipo              Nulo Descripción
  ----------------------- --------------- ------ ------------------
  `id`                    UUID                No Identificador
  `supplier_payment_id`   UUID                No Pago
  `supplier_invoice_id`   UUID                No Factura
  `allocated_amount`      NUMERIC(18,2)       No Importe aplicado

Permite pagos parciales o pagos que cubren más de una obligación, si el
procedimiento real lo permite. Debe validarse con el formato de pagos.

### Tabla `supplier_node_rentals`

Registro específico de alquiler de nodos, separado del catálogo de nodos
y del contrato del proveedor cuando el documento operativo lo requiera.

  Campo                  Tipo              Nulo Descripción
  ---------------------- --------------- ------ ----------------------
  `id`                   UUID                No Identificador
  `company_id`           UUID                No Empresa arrendataria
  `supplier_id`          UUID                Sí Arrendador/proveedor
  `node_id`              UUID                Sí Nodo
  `rental_description`   TEXT                No Descripción
  `starts_on`            DATE                Sí Inicio
  `ends_on`              DATE                Sí Fin
  `amount`               NUMERIC(18,2)       Sí Importe
  `currency_code`        CHAR(3)             Sí Moneda
  `payment_method_id`    UUID                Sí Medio de pago
  `operation_number`     VARCHAR(100)        Sí Número de operación
  `notes`                TEXT                Sí Observaciones

------------------------------------------------------------------------

## 5.6 Dominio: moneda y tipo de cambio

### Tabla `currencies`

Catálogo de monedas utilizadas.

  Campo              Tipo            Nulo Descripción
  ------------------ ------------- ------ -----------------------------------
  `code`             CHAR(3)           No Código ISO, por ejemplo PEN o USD
  `name`             VARCHAR(80)       No Nombre
  `symbol`           VARCHAR(8)        Sí Símbolo
  `decimal_places`   SMALLINT          No Decimales permitidos
  `is_active`        BOOLEAN           No Estado

### Tabla `exchange_rates`

Histórico de tipo de cambio consultado desde la fuente aprobada.

  -------------------------------------------------------------------------------
  Campo                   Tipo                              Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `source_code`           VARCHAR(40)                         No Fuente,
                                                                 inicialmente
                                                                 SUNAT

  `rate_date`             DATE                                No Fecha de
                                                                 referencia

  `base_currency_code`    CHAR(3)                             No Moneda base

  `quote_currency_code`   CHAR(3)                             No Moneda cotizada

  `buy_rate`              NUMERIC(18,6)                       Sí Tipo de cambio
                                                                 compra

  `sell_rate`             NUMERIC(18,6)                       Sí Tipo de cambio
                                                                 venta

  `reference_rate`        NUMERIC(18,6)                       Sí Tasa de
                                                                 referencia si se
                                                                 define

  `retrieved_at`          TIMESTAMPTZ                         No Fecha de
                                                                 consulta

  `source_reference`      TEXT                                Sí Referencia de
                                                                 consulta

  `is_validated`          BOOLEAN                             No Validación de la
                                                                 tasa
  -------------------------------------------------------------------------------

### Tabla `payment_methods`

Catálogo de medios de pago respaldados por el levantamiento.

  ------------------------------------------------------------------------
  Campo            Tipo                              Nulo Descripción
  ---------------- ---------------- --------------------- ----------------
  `id`             UUID                                No Identificador

  `code`           VARCHAR(40)                         No Código

  `name`           VARCHAR(80)                         No Cuenta bancaria,
                                                          Yape, efectivo,
                                                          cheque u otro
                                                          aprobado

  `is_active`      BOOLEAN                             No Estado
  ------------------------------------------------------------------------

**Regla importante:** las operaciones históricas deben conservar el tipo
de cambio aplicado. No recalcular importes históricos usando la tasa
vigente.

------------------------------------------------------------------------

## 5.7 Dominio: facturación y documentos

### Tabla `document_types`

Catálogo de tipos de documento emitidos o registrados.

  ---------------------------------------------------------------------------
  Campo               Tipo                              Nulo Descripción
  ------------------- ---------------- --------------------- ----------------
  `id`                UUID                                No Identificador

  `code`              VARCHAR(40)                         No Código

  `name`              VARCHAR(100)                        No Recibo interno,
                                                             factura, invoice
                                                             u otro

  `is_tax_document`   BOOLEAN                             No Indica
                                                             naturaleza
                                                             tributaria
                                                             validada

  `is_electronic`     BOOLEAN                             No Indica emisión
                                                             electrónica

  `is_active`         BOOLEAN                             No Estado
  ---------------------------------------------------------------------------

No se debe asumir que todo documento comercial es tributario. La
clasificación se debe validar con contabilidad.

### Tabla `document_series`

Series y numeración por empresa y tipo de documento.

  Campo                Tipo            Nulo Descripción
  -------------------- ------------- ------ -----------------------
  `id`                 UUID              No Identificador
  `company_id`         UUID              No Empresa
  `document_type_id`   UUID              No Tipo de documento
  `series_code`        VARCHAR(20)       No Serie
  `next_number`        BIGINT            No Siguiente correlativo
  `number_padding`     SMALLINT          Sí Longitud de relleno
  `is_active`          BOOLEAN           No Estado

**Restricción:** serie única por empresa y tipo de documento. El
mecanismo de asignación debe ser transaccional para evitar correlativos
duplicados. Los correlativos iniciales y reglas exactas están pendientes
de validación.

### Tabla `billing_documents`

Cabecera de recibos, facturas, invoices u otros documentos.

  --------------------------------------------------------------------------------
  Campo                    Tipo                              Nulo Descripción
  ------------------------ ---------------- --------------------- ----------------
  `id`                     UUID                                No Identificador

  `company_id`             UUID                                No Empresa emisora

  `document_type_id`       UUID                                No Tipo

  `document_series_id`     UUID                                Sí Serie

  `customer_account_id`    UUID                                Sí Cuenta del
                                                                  cliente

  `customer_service_id`    UUID                                Sí Servicio
                                                                  relacionado

  `document_number`        VARCHAR(80)                         Sí Número completo

  `issue_date`             DATE                                No Emisión

  `due_date`               DATE                                Sí Vencimiento

  `billing_period_start`   DATE                                Sí Inicio del
                                                                  periodo

  `billing_period_end`     DATE                                Sí Fin del periodo

  `currency_code`          CHAR(3)                             No Moneda

  `exchange_rate_id`       UUID                                Sí Tipo de cambio
                                                                  utilizado

  `subtotal_amount`        NUMERIC(18,2)                       No Subtotal

  `tax_amount`             NUMERIC(18,2)                       No Impuestos

  `discount_amount`        NUMERIC(18,2)                       No Descuentos

  `total_amount`           NUMERIC(18,2)                       No Total

  `document_status`        VARCHAR(40)                         No Estado del
                                                                  documento

  `emission_status`        VARCHAR(40)                         Sí Estado de
                                                                  emisión
                                                                  electrónica

  `external_document_id`   VARCHAR(120)                        Sí Identificador
                                                                  del proveedor
                                                                  externo, si se
                                                                  implementa

  `notes`                  TEXT                                Sí Observaciones

  `created_by_user_id`     UUID                                Sí Usuario emisor

  `created_at`             TIMESTAMPTZ                         No Registro
  --------------------------------------------------------------------------------

**Regla:** la empresa, serie y número deben quedar asociados de forma
inmutable después de emitir el documento, salvo un procedimiento de
anulación/corrección aprobado.

### Tabla `billing_document_items`

Detalle de conceptos facturados.

  Campo                    Tipo              Nulo Descripción
  ------------------------ --------------- ------ ------------------------------------
  `id`                     UUID                No Identificador
  `billing_document_id`    UUID                No Documento
  `billing_concept_id`     UUID                Sí Concepto de catálogo
  `description`            TEXT                No Descripción histórica del concepto
  `quantity`               NUMERIC(18,4)       No Cantidad
  `unit_price`             NUMERIC(18,4)       No Precio unitario
  `line_discount_amount`   NUMERIC(18,2)       No Descuento
  `line_tax_amount`        NUMERIC(18,2)       No Impuesto
  `line_total_amount`      NUMERIC(18,2)       No Total de línea

### Tabla `billing_concepts`

Catálogo configurable de conceptos facturables.

  Campo             Tipo              Nulo Descripción
  ----------------- --------------- ------ --------------------------------------
  `id`              UUID                No Identificador
  `company_id`      UUID                Sí Empresa propietaria si es específico
  `code`            VARCHAR(50)         No Código
  `name`            VARCHAR(120)        No Nombre
  `description`     TEXT                Sí Descripción
  `default_price`   NUMERIC(18,2)       Sí Precio sugerido
  `currency_code`   CHAR(3)             Sí Moneda sugerida
  `is_active`       BOOLEAN             No Estado

### Tabla `billing_document_status_history`

Historial de cambios de estado del documento.

  Campo                   Tipo            Nulo Descripción
  ----------------------- ------------- ------ -----------------
  `id`                    UUID              No Identificador
  `billing_document_id`   UUID              No Documento
  `previous_status`       VARCHAR(40)       Sí Estado anterior
  `new_status`            VARCHAR(40)       No Estado nuevo
  `changed_at`            TIMESTAMPTZ       No Fecha
  `changed_by_user_id`    UUID              Sí Usuario
  `reason`                TEXT              Sí Motivo

### Tabla `document_delivery_records`

Seguimiento del envío de documentos, cuando se confirme el canal y
procedimiento.

  Campo                   Tipo             Nulo Descripción
  ----------------------- -------------- ------ -----------------
  `id`                    UUID               No Identificador
  `billing_document_id`   UUID               No Documento
  `delivery_channel`      VARCHAR(40)        No Canal utilizado
  `recipient`             VARCHAR(254)       Sí Destinatario
  `delivery_status`       VARCHAR(40)        No Estado
  `sent_at`               TIMESTAMPTZ        Sí Fecha de envío
  `error_message`         TEXT               Sí Error
  `created_at`            TIMESTAMPTZ        No Registro

**Pendiente:** confirmar canales de envío y si este seguimiento será
parte de Fase 1.

------------------------------------------------------------------------

## 5.8 Dominio: cobranza y pagos de clientes

### Tabla `customer_obligations`

Representa una obligación de pago de un cliente, generada a partir de un
documento u otra fuente autorizada.

  -------------------------------------------------------------------------------
  Campo                   Tipo                              Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `company_id`            UUID                                No Empresa
                                                                 acreedora

  `customer_account_id`   UUID                                No Cuenta del
                                                                 cliente

  `customer_service_id`   UUID                                Sí Servicio
                                                                 relacionado

  `billing_document_id`   UUID                                Sí Documento origen

  `obligation_code`       VARCHAR(80)                         Sí Código interno

  `description`           TEXT                                No Concepto

  `issue_date`            DATE                                Sí Fecha de emisión

  `due_date`              DATE                                Sí Vencimiento

  `currency_code`         CHAR(3)                             No Moneda

  `original_amount`       NUMERIC(18,2)                       No Importe original

  `balance_amount`        NUMERIC(18,2)                       No Saldo pendiente

  `obligation_status`     VARCHAR(40)                         No Pendiente,
                                                                 parcial,
                                                                 cancelada,
                                                                 anulada u otro
                                                                 aprobado

  `created_at`            TIMESTAMPTZ                         No Creación

  `updated_at`            TIMESTAMPTZ                         No Modificación
  -------------------------------------------------------------------------------

El saldo debe mantenerse mediante operaciones transaccionales y
conciliación interna. No debe modificarse libremente desde la interfaz.

### Tabla `customer_payments`

Registro de pagos recibidos de clientes.

  Campo                   Tipo              Nulo Descripción
  ----------------------- --------------- ------ -----------------------------
  `id`                    UUID                No Identificador
  `company_id`            UUID                No Empresa receptora
  `customer_account_id`   UUID                No Cuenta del cliente
  `payment_date`          TIMESTAMPTZ         No Fecha de pago
  `amount`                NUMERIC(18,2)       No Importe recibido
  `currency_code`         CHAR(3)             No Moneda
  `payment_method_id`     UUID                No Medio de pago
  `operation_number`      VARCHAR(100)        Sí Número de operación
  `received_by_user_id`   UUID                Sí Usuario que registra/recibe
  `reference`             VARCHAR(180)        Sí Referencia
  `notes`                 TEXT                Sí Observaciones
  `payment_status`        VARCHAR(40)         No Estado del pago
  `created_at`            TIMESTAMPTZ         No Registro

### Tabla `customer_payment_allocations`

Permite aplicar un pago a una o varias obligaciones y manejar pagos
parciales.

  Campo                      Tipo              Nulo Descripción
  -------------------------- --------------- ------ ------------------
  `id`                       UUID                No Identificador
  `customer_payment_id`      UUID                No Pago
  `customer_obligation_id`   UUID                No Obligación
  `allocated_amount`         NUMERIC(18,2)       No Importe aplicado
  `created_at`               TIMESTAMPTZ         No Registro

La suma aplicada no debe superar el importe disponible del pago ni el
saldo de la obligación. Estas validaciones deben ejecutarse en una
transacción.

### Tabla `withholding_records`

Registro de detracciones relacionadas con obligaciones o documentos,
sujeto a validación contable.

  Campo                      Tipo              Nulo Descripción
  -------------------------- --------------- ------ ------------------------
  `id`                       UUID                No Identificador
  `company_id`               UUID                No Empresa
  `customer_obligation_id`   UUID                Sí Obligación relacionada
  `billing_document_id`      UUID                Sí Documento relacionado
  `currency_code`            CHAR(3)             No Moneda del importe
  `withholding_rate`         NUMERIC(8,5)        Sí Porcentaje
  `base_amount`              NUMERIC(18,2)       Sí Base de cálculo
  `withholding_amount`       NUMERIC(18,2)       No Importe
  `exchange_rate_id`         UUID                Sí Tipo de cambio
  `withholding_amount_pen`   NUMERIC(18,2)       Sí Equivalente PEN
  `status`                   VARCHAR(40)         No Estado
  `created_at`               TIMESTAMPTZ         No Registro

**Pendiente crítico:** validar si la detracción se registra en USD, cómo
se calcula, qué porcentaje aplica y cuál es el tratamiento tributario.
No activar fórmulas automáticas con esta definición preliminar.

### Tabla `collection_settlements`

Cabecera de rendiciones de recaudación.

  Campo                   Tipo              Nulo Descripción
  ----------------------- --------------- ------ -----------------------------
  `id`                    UUID                No Identificador
  `company_id`            UUID                No Empresa
  `responsible_user_id`   UUID                No Responsable de la rendición
  `settlement_date`       DATE                No Fecha
  `currency_code`         CHAR(3)             No Moneda
  `declared_amount`       NUMERIC(18,2)       No Importe declarado
  `delivered_amount`      NUMERIC(18,2)       Sí Importe entregado
  `settlement_status`     VARCHAR(40)         No Estado
  `notes`                 TEXT                Sí Observaciones
  `created_by_user_id`    UUID                Sí Usuario registrador
  `created_at`            TIMESTAMPTZ         No Creación

### Tabla `collection_settlement_items`

Detalle de pagos incluidos en una rendición.

  Campo                        Tipo              Nulo Descripción
  ---------------------------- --------------- ------ ------------------
  `id`                         UUID                No Identificador
  `collection_settlement_id`   UUID                No Rendición
  `customer_payment_id`        UUID                No Pago rendido
  `included_amount`            NUMERIC(18,2)       No Importe incluido
  `notes`                      TEXT                Sí Observaciones

El flujo de rendición y sus aprobaciones deben ajustarse al
procedimiento real; no se presume una aprobación multinivel.

------------------------------------------------------------------------

## 5.9 Dominio: inventario y equipos

### Tabla `equipment_types`

Catálogo de tipos de equipos: ONU, SFP, router, firewall, módem, equipos
de radio y otros respaldados por las actas.

  Campo           Tipo             Nulo Descripción
  --------------- -------------- ------ ---------------
  `id`            UUID               No Identificador
  `code`          VARCHAR(50)        No Código
  `name`          VARCHAR(100)       No Nombre
  `description`   TEXT               Sí Descripción
  `is_active`     BOOLEAN            No Estado

### Tabla `equipment`

Registro individual de equipos identificables.

  ----------------------------------------------------------------------------------
  Campo                 Tipo                              Nulo Descripción
  --------------------- ---------------- --------------------- ---------------------
  `id`                  UUID                                No Identificador

  `company_id`          UUID                                No Empresa
                                                               propietaria/gestora

  `equipment_type_id`   UUID                                No Tipo

  `barcode`             VARCHAR(100)                        Sí Código de barras

  `serial_number`       VARCHAR(120)                        Sí Número de serie

  `brand`               VARCHAR(100)                        Sí Marca

  `model`               VARCHAR(100)                        Sí Modelo

  `mac_address`         MACADDR                             Sí Dirección MAC, si
                                                               corresponde

  `equipment_status`    VARCHAR(40)                         No Estado

  `ownership_type`      VARCHAR(40)                         Sí Propio, comodato,
                                                               alquiler u otro
                                                               validado

  `purchase_date`       DATE                                Sí Fecha de adquisición

  `notes`               TEXT                                Sí Observaciones

  `created_at`          TIMESTAMPTZ                         No Registro

  `updated_at`          TIMESTAMPTZ                         No Modificación
  ----------------------------------------------------------------------------------

**Restricciones:** `barcode` y `serial_number` deben ser únicos dentro
del alcance que defina la empresa. Se debe permitir registrar equipos
sin código de barras y completar su identificación posteriormente.

### Tabla `customer_service_equipment`

Historial de asociación de equipos a servicios de clientes.

  Campo                   Tipo            Nulo Descripción
  ----------------------- ------------- ------ ----------------------------
  `id`                    UUID              No Identificador
  `customer_service_id`   UUID              No Servicio
  `equipment_id`          UUID              No Equipo
  `assigned_at`           TIMESTAMPTZ       No Fecha de asignación
  `returned_at`           TIMESTAMPTZ       Sí Fecha de retiro/devolución
  `assignment_status`     VARCHAR(40)       No Estado
  `notes`                 TEXT              Sí Observaciones

Permite conservar historial de asignaciones, retiros y cambios de
equipo.

### Tabla `equipment_movements`

Historial de movimientos de equipos.

  --------------------------------------------------------------------------------------
  Campo                       Tipo                              Nulo Descripción
  --------------------------- ---------------- --------------------- -------------------
  `id`                        UUID                                No Identificador

  `equipment_id`              UUID                                No Equipo

  `company_id`                UUID                                No Empresa

  `movement_type`             VARCHAR(40)                         No Asignación, retiro,
                                                                     traslado u otro
                                                                     aprobado

  `from_reference`            VARCHAR(150)                        Sí Ubicación/origen
                                                                     descriptivo

  `to_reference`              VARCHAR(150)                        Sí Ubicación/destino
                                                                     descriptivo

  `related_intervention_id`   UUID                                Sí Intervención
                                                                     relacionada

  `movement_at`               TIMESTAMPTZ                         No Fecha

  `performed_by_user_id`      UUID                                Sí Responsable

  `notes`                     TEXT                                Sí Observaciones
  --------------------------------------------------------------------------------------

### Tabla `inventory_items`

Catálogo de herramientas y productos seleccionables por el técnico.

  Campo               Tipo             Nulo Descripción
  ------------------- -------------- ------ ---------------
  `id`                UUID               No Identificador
  `company_id`        UUID               No Empresa
  `code`              VARCHAR(60)        No Código
  `name`              VARCHAR(150)       No Nombre
  `description`       TEXT               Sí Descripción
  `unit_of_measure`   VARCHAR(30)        Sí Unidad
  `is_active`         BOOLEAN            No Estado

### Tabla `inventory_movements`

Movimientos de inventario asociados a intervenciones o personal.

  Campo                    Tipo              Nulo Descripción
  ------------------------ --------------- ------ ----------------------
  `id`                     UUID                No Identificador
  `company_id`             UUID                No Empresa
  `inventory_item_id`      UUID                No Producto/herramienta
  `intervention_id`        UUID                Sí Intervención
  `performed_by_user_id`   UUID                No Técnico/usuario
  `movement_type`          VARCHAR(30)         No Tipo de movimiento
  `quantity`               NUMERIC(18,4)       No Cantidad
  `movement_at`            TIMESTAMPTZ         No Fecha
  `notes`                  TEXT                Sí Observaciones

El alcance de inventario debe limitarse a las operaciones confirmadas:
registro de herramientas/productos retirados o utilizados por el
técnico. No se presume un módulo completo de compras o almacenes.

------------------------------------------------------------------------

## 5.10 Dominio: instalaciones, mantenimiento y actas

### Tabla `interventions`

Registro principal de una intervención técnica.

  -------------------------------------------------------------------------------
  Campo                   Tipo                              Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `company_id`            UUID                                No Empresa
                                                                 responsable

  `customer_service_id`   UUID                                No Servicio
                                                                 atendido

  `intervention_code`     VARCHAR(80)                         Sí Código de
                                                                 intervención

  `intervention_type`     VARCHAR(40)                         No Instalación,
                                                                 mantenimiento o
                                                                 retiro

  `intervention_status`   VARCHAR(40)                         No Estado

  `scheduled_at`          TIMESTAMPTZ                         Sí Fecha programada

  `started_at`            TIMESTAMPTZ                         Sí Inicio

  `completed_at`          TIMESTAMPTZ                         Sí Finalización

  `assigned_to_user_id`   UUID                                Sí Técnico asignado

  `created_by_user_id`    UUID                                Sí Usuario que
                                                                 registra

  `address_id`            UUID                                Sí Ubicación

  `latitude`              NUMERIC(10,7)                       Sí Latitud de la
                                                                 intervención

  `longitude`             NUMERIC(10,7)                       Sí Longitud de la
                                                                 intervención

  `notes`                 TEXT                                Sí Observaciones

  `created_at`            TIMESTAMPTZ                         No Creación

  `updated_at`            TIMESTAMPTZ                         No Modificación
  -------------------------------------------------------------------------------

La asignación a varios técnicos requeriría una tabla puente
`intervention_assignees`; se incorpora si el flujo operativo confirma
equipos de trabajo.

### Tabla `intervention_assignees`

  Campo               Tipo            Nulo Descripción
  ------------------- ------------- ------ ----------------------------
  `intervention_id`   UUID              No Intervención
  `user_id`           UUID              No Técnico/participante
  `assignment_role`   VARCHAR(50)       Sí Función en la intervención
  `assigned_at`       TIMESTAMPTZ       No Fecha

### Tabla `service_acts`

Datos del acta de conformidad e instalación.

  --------------------------------------------------------------------------------------
  Campo                       Tipo                              Nulo Descripción
  --------------------------- ---------------- --------------------- -------------------
  `id`                        UUID                                No Identificador

  `intervention_id`           UUID                                No Intervención

  `act_number`                VARCHAR(80)                         Sí Número de acta

  `act_date`                  DATE                                No Fecha del acta

  `circuit_reference`         VARCHAR(120)                        Sí Circuito

  `installer_name`            VARCHAR(150)                        Sí Instalador
                                                                     consignado

  `product_description`       TEXT                                Sí Producto/servicio

  `delivery_note_number`      VARCHAR(80)                         Sí Guía de remisión

  `customer_representative`   VARCHAR(150)                        Sí Representante del
                                                                     cliente

  `customer_conformity`       BOOLEAN                             Sí Conformidad del
                                                                     cliente

  `customer_observations`     TEXT                                Sí Observaciones

  `signed_at`                 TIMESTAMPTZ                         Sí Fecha/hora de firma

  `created_at`                TIMESTAMPTZ                         No Registro
  --------------------------------------------------------------------------------------

### Tabla `service_act_signatures`

Referencia a la firma manuscrita capturada en el dispositivo.

  ------------------------------------------------------------------------------------
  Campo                        Tipo                              Nulo Descripción
  ---------------------------- ---------------- --------------------- ----------------
  `id`                         UUID                                No Identificador

  `service_act_id`             UUID                                No Acta

  `signer_name`                VARCHAR(150)                        Sí Nombre del
                                                                      firmante

  `signer_role`                VARCHAR(100)                        Sí Cargo/relación

  `signature_file_reference`   TEXT                                No Referencia al
                                                                      archivo de firma

  `captured_at`                TIMESTAMPTZ                         No Captura

  `device_id`                  UUID                                Sí Dispositivo
                                                                      utilizado
  ------------------------------------------------------------------------------------

Esta firma es una evidencia gráfica de conformidad y no debe denominarse
firma digital certificada.

### Tabla `intervention_equipment_details`

Detalle técnico de los equipos incluidos en una intervención o acta.

  ----------------------------------------------------------------------------------
  Campo                      Tipo                              Nulo Descripción
  -------------------------- ---------------- --------------------- ----------------
  `id`                       UUID                                No Identificador

  `intervention_id`          UUID                                No Intervención

  `equipment_id`             UUID                                Sí Equipo
                                                                    registrado en
                                                                    inventario, si
                                                                    existe

  `equipment_type_id`        UUID                                Sí Tipo

  `brand`                    VARCHAR(100)                        Sí Marca

  `model`                    VARCHAR(100)                        Sí Modelo

  `serial_number`            VARCHAR(120)                        Sí Serie

  `mac_address`              MACADDR                             Sí MAC

  `power_value`              NUMERIC(12,4)                       Sí Potencia
                                                                    registrada

  `interfaces_description`   TEXT                                Sí Interfaces

  `notes`                    TEXT                                Sí Observaciones
  ----------------------------------------------------------------------------------

### Tabla `intervention_measurements`

Mediciones y parámetros técnicos obtenidos durante la intervención.

  -----------------------------------------------------------------------------
  Campo                 Tipo                              Nulo Descripción
  --------------------- ---------------- --------------------- ----------------
  `id`                  UUID                                No Identificador

  `intervention_id`     UUID                                No Intervención

  `measurement_type`    VARCHAR(60)                         No Potencia,
                                                               velocidad,
                                                               navegación u
                                                               otro parámetro
                                                               aprobado

  `measurement_value`   NUMERIC(18,6)                       Sí Valor numérico

  `unit`                VARCHAR(30)                         Sí Unidad

  `measurement_text`    TEXT                                Sí Resultado
                                                               descriptivo

  `measured_at`         TIMESTAMPTZ                         Sí Fecha/hora

  `notes`               TEXT                                Sí Observaciones
  -----------------------------------------------------------------------------

### Tabla `intervention_evidences`

Metadatos de fotografías y evidencias antes/después.

  -------------------------------------------------------------------------------
  Campo                   Tipo                              Nulo Descripción
  ----------------------- ---------------- --------------------- ----------------
  `id`                    UUID                                No Identificador

  `intervention_id`       UUID                                No Intervención

  `evidence_type`         VARCHAR(40)                         No before, after u
                                                                 otro tipo
                                                                 aprobado

  `file_reference`        TEXT                                No Ruta/clave del
                                                                 almacenamiento

  `file_name`             VARCHAR(255)                        Sí Nombre original

  `mime_type`             VARCHAR(100)                        Sí Tipo MIME

  `file_size_bytes`       BIGINT                              Sí Tamaño

  `captured_at`           TIMESTAMPTZ                         Sí Fecha de captura

  `latitude`              NUMERIC(10,7)                       Sí Latitud

  `longitude`             NUMERIC(10,7)                       Sí Longitud

  `uploaded_at`           TIMESTAMPTZ                         Sí Fecha de
                                                                 sincronización

  `uploaded_by_user_id`   UUID                                Sí Usuario
  -------------------------------------------------------------------------------

### Tabla `intervention_checklist_items`

Registro flexible de verificaciones de la intervención. Debe definirse
el catálogo de preguntas/campos a partir del acta y del formato de
revisión técnica.

  Campo               Tipo             Nulo Descripción
  ------------------- -------------- ------ ------------------------
  `id`                UUID               No Identificador
  `intervention_id`   UUID               No Intervención
  `check_code`        VARCHAR(80)        No Código de verificación
  `check_label`       VARCHAR(180)       No Texto presentado
  `result`            VARCHAR(40)        Sí Resultado
  `value_text`        TEXT               Sí Valor registrado
  `notes`             TEXT               Sí Observaciones

La tabla no reemplaza el diseño definitivo de la revisión técnica
previa; sus campos y reglas siguen pendientes.

------------------------------------------------------------------------

## 5.11 Dominio: aplicación móvil, dispositivos y sincronización

### Tabla `user_devices`

Dispositivos vinculados a cuentas de usuario.

  -----------------------------------------------------------------------------
  Campo                 Tipo                              Nulo Descripción
  --------------------- ---------------- --------------------- ----------------
  `id`                  UUID                                No Identificador

  `user_id`             UUID                                No Usuario
                                                               propietario

  `device_name`         VARCHAR(120)                        Sí Nombre del
                                                               dispositivo

  `platform`            VARCHAR(30)                         No Android u otra
                                                               plataforma
                                                               aprobada

  `device_identifier`   TEXT                                Sí Identificador
                                                               técnico
                                                               protegido

  `mac_address`         MACADDR                             Sí MAC si el
                                                               sistema
                                                               operativo la
                                                               expone de forma
                                                               fiable

  `app_version`         VARCHAR(40)                         Sí Versión
                                                               instalada

  `is_active`           BOOLEAN                             No Vinculación
                                                               activa

  `registered_at`       TIMESTAMPTZ                         No Fecha de
                                                               vinculación

  `last_seen_at`        TIMESTAMPTZ                         Sí Última actividad

  `revoked_at`          TIMESTAMPTZ                         Sí Desvinculación
  -----------------------------------------------------------------------------

**Advertencia técnica:** Android moderno restringe el acceso a
direcciones MAC reales. No debe dependerse de la MAC como identificador
único garantizado. Se recomienda un identificador de
instalación/dispositivo generado por la aplicación y protegido,
conservando MAC solo como dato complementario si está disponible.

### Tabla `mobile_sync_batches`

Registro de lotes de sincronización enviados por la aplicación móvil.

  Campo                 Tipo            Nulo Descripción
  --------------------- ------------- ------ ---------------------
  `id`                  UUID              No Identificador
  `user_device_id`      UUID              No Dispositivo
  `user_id`             UUID              No Usuario
  `started_at`          TIMESTAMPTZ       No Inicio
  `completed_at`        TIMESTAMPTZ       Sí Finalización
  `sync_status`         VARCHAR(40)       No Estado
  `records_received`    INTEGER           No Registros recibidos
  `records_processed`   INTEGER           No Procesados
  `records_rejected`    INTEGER           No Rechazados
  `error_summary`       TEXT              Sí Resumen de errores

### Tabla `mobile_sync_operations`

Registro idempotente de cada operación sincronizada desde el móvil.

  Campo                    Tipo             Nulo Descripción
  ------------------------ -------------- ------ -------------------------------
  `id`                     UUID               No Identificador del servidor
  `mobile_sync_batch_id`   UUID               No Lote
  `client_operation_id`    UUID               No ID generado en el dispositivo
  `entity_type`            VARCHAR(80)        No Tipo de entidad
  `entity_id`              UUID               Sí Identificador de entidad
  `operation_type`         VARCHAR(30)        No create, update u otro
  `payload_hash`           VARCHAR(128)       No Hash de contenido
  `processing_status`      VARCHAR(40)        No Estado
  `processed_at`           TIMESTAMPTZ        Sí Procesamiento
  `error_message`          TEXT               Sí Error

**Restricción:** `client_operation_id` debe ser único dentro del alcance
definido para evitar duplicar operaciones al reintentar
sincronizaciones.

### Tabla `mobile_sync_conflicts`

Registro de conflictos detectados durante sincronización.

  Campo                        Tipo            Nulo Descripción
  ---------------------------- ------------- ------ ----------------------------
  `id`                         UUID              No Identificador
  `mobile_sync_operation_id`   UUID              No Operación
  `entity_type`                VARCHAR(80)       No Entidad
  `entity_id`                  UUID              No Registro afectado
  `server_version`             JSONB             Sí Estado del servidor
  `device_version`             JSONB             Sí Estado del dispositivo
  `conflict_status`            VARCHAR(40)       No Pendiente, resuelto u otro
  `resolution_strategy`        VARCHAR(40)       Sí Estrategia aplicada
  `resolved_by_user_id`        UUID              Sí Usuario
  `resolved_at`                TIMESTAMPTZ       Sí Fecha
  `created_at`                 TIMESTAMPTZ       No Registro

**Pendiente crítico:** la matriz indica que "prevalece" una versión,
pero no identifica si prevalece servidor, dispositivo o el último
cambio. No implementar resolución automática hasta aprobar la regla por
tipo de dato.

------------------------------------------------------------------------

## 5.12 Dominio: tareas, asignaciones y seguimiento técnico

### Tabla `work_tasks`

Tareas operativas asignables a personal, especialmente para
intervenciones técnicas.

  Campo                  Tipo             Nulo Descripción
  ---------------------- -------------- ------ ---------------
  `id`                   UUID               No Identificador
  `company_id`           UUID               No Empresa
  `task_code`            VARCHAR(80)        Sí Código
  `title`                VARCHAR(180)       No Título
  `description`          TEXT               Sí Descripción
  `task_type`            VARCHAR(50)        No Tipo
  `task_status`          VARCHAR(40)        No Estado
  `priority`             VARCHAR(30)        Sí Prioridad
  `due_at`               TIMESTAMPTZ        Sí Fecha límite
  `created_by_user_id`   UUID               No Creador
  `created_at`           TIMESTAMPTZ        No Creación

### Tabla `work_task_assignees`

  Campo                 Tipo            Nulo Descripción
  --------------------- ------------- ------ -------------
  `work_task_id`        UUID              No Tarea
  `user_id`             UUID              No Asignado
  `assigned_at`         TIMESTAMPTZ       No Asignación
  `assignment_status`   VARCHAR(40)       No Estado

La asignación y supervisión por gerente, subgerente y administradora se
ha identificado en las observaciones, pero las reglas exactas de
autorización deben quedar definidas en permisos.

### Tabla `user_location_events`

Eventos de ubicación del personal técnico, solo durante el alcance y
horario que la empresa autorice.

  Campo               Tipo              Nulo Descripción
  ------------------- --------------- ------ ----------------
  `id`                UUID                No Identificador
  `user_id`           UUID                No Técnico
  `user_device_id`    UUID                Sí Dispositivo
  `recorded_at`       TIMESTAMPTZ         No Fecha/hora
  `latitude`          NUMERIC(10,7)       No Latitud
  `longitude`         NUMERIC(10,7)       No Longitud
  `accuracy_meters`   NUMERIC(10,2)       Sí Precisión
  `source`            VARCHAR(30)         Sí Fuente
  `work_task_id`      UUID                Sí Tarea asociada

**Privacidad:** definir aviso, finalidad, horario, retención, acceso y
controles de consulta antes de habilitar seguimiento en tiempo real.

------------------------------------------------------------------------

## 5.13 Dominio: notificaciones y auditoría

### Tabla `notification_templates`

Plantillas de notificaciones configurables.

  Campo                Tipo             Nulo Descripción
  -------------------- -------------- ------ ---------------------
  `id`                 UUID               No Identificador
  `company_id`         UUID               Sí Empresa propietaria
  `code`               VARCHAR(80)        No Código
  `channel`            VARCHAR(30)        No Canal
  `subject_template`   VARCHAR(250)       Sí Asunto
  `body_template`      TEXT               No Cuerpo
  `is_active`          BOOLEAN            No Estado

### Tabla `notification_rules`

Reglas de programación y disparo de notificaciones.

  Campo           Tipo             Nulo Descripción
  --------------- -------------- ------ -------------------------------
  `id`            UUID               No Identificador
  `company_id`    UUID               Sí Empresa
  `template_id`   UUID               No Plantilla
  `event_code`    VARCHAR(100)       No Evento
  `days_offset`   INTEGER            Sí Días antes/después, si aplica
  `is_active`     BOOLEAN            No Estado
  `rule_config`   JSONB              Sí Parámetros configurables
  `created_at`    TIMESTAMPTZ        No Registro

### Tabla `notifications`

Notificaciones generadas y su estado de entrega.

  Campo                   Tipo             Nulo Descripción
  ----------------------- -------------- ------ ----------------------
  `id`                    UUID               No Identificador
  `company_id`            UUID               Sí Empresa
  `user_id`               UUID               Sí Usuario destinatario
  `recipient`             VARCHAR(254)       Sí Destinatario externo
  `channel`               VARCHAR(30)        No Canal
  `subject`               VARCHAR(250)       Sí Asunto
  `body`                  TEXT               No Contenido
  `notification_status`   VARCHAR(40)        No Estado
  `scheduled_at`          TIMESTAMPTZ        Sí Programación
  `sent_at`               TIMESTAMPTZ        Sí Envío
  `error_message`         TEXT               Sí Error
  `created_at`            TIMESTAMPTZ        No Registro

**Pendiente:** WhatsApp debe evaluarse técnica, contractual y
económicamente. No asumir que la API oficial es gratuita ni implementar
automatización por canales no autorizados.

### Tabla `audit_logs`

Auditoría de acciones relevantes del sistema.

  Campo              Tipo             Nulo Descripción
  ------------------ -------------- ------ ------------------------------
  `id`               UUID               No Identificador
  `company_id`       UUID               Sí Empresa relacionada
  `user_id`          UUID               Sí Usuario actor
  `action`           VARCHAR(60)        No Acción
  `entity_type`      VARCHAR(100)       No Tabla/entidad lógica
  `entity_id`        UUID               Sí Registro afectado
  `old_values`       JSONB              Sí Valores anteriores filtrados
  `new_values`       JSONB              Sí Valores nuevos filtrados
  `ip_address`       INET               Sí IP
  `user_agent`       TEXT               Sí Cliente
  `correlation_id`   UUID               Sí Correlación de petición
  `created_at`       TIMESTAMPTZ        No Fecha/hora

La auditoría debe ser de solo inserción para los usuarios de aplicación,
con controles de acceso y política de retención. No registrar
contraseñas, tokens, secretos ni datos sensibles completos en
`old_values` o `new_values`.

### Tabla `outbox_events`

Bandeja transaccional para publicar eventos de dominio de manera
confiable cuando corresponda.

  Campo              Tipo             Nulo Descripción
  ------------------ -------------- ------ ----------------------
  `id`               UUID               No Identificador
  `aggregate_type`   VARCHAR(100)       No Tipo de agregado
  `aggregate_id`     UUID               No ID del agregado
  `event_type`       VARCHAR(120)       No Tipo de evento
  `event_version`    INTEGER            No Versión del contrato
  `payload`          JSONB              No Evento
  `occurred_at`      TIMESTAMPTZ        No Fecha del evento
  `published_at`     TIMESTAMPTZ        Sí Publicación
  `attempt_count`    INTEGER            No Intentos
  `last_error`       TEXT               Sí Último error

------------------------------------------------------------------------

# 6. Relaciones principales

## 6.1 Organización y acceso

-   `companies` 1:N `company_settings`.
-   `users` N:M `companies` mediante `user_company_memberships`.
-   `users` N:M `roles` mediante `user_role_assignments`.
-   `roles` N:M `permissions` mediante `role_permissions`.
-   `modules` 1:N `permissions`.
-   `users` 1:N `user_sessions`.
-   `users` 1:N `user_verification_codes`.
-   `users` 1:N `user_devices`.

## 6.2 Clientes y servicios

-   `customers` 1:N `customer_accounts`.
-   `companies` 1:N `customer_accounts`.
-   `customers` 1:N `customer_addresses`.
-   `customers` 1:N `customer_contacts`.
-   `customer_accounts` 1:N `customer_services`.
-   `service_types` 1:N `customer_services`.
-   `service_plans` 1:N `customer_services`.
-   `customer_services` N:M `contracts` mediante `contract_services`.
-   `customer_services` 1:N `customer_service_equipment`.
-   `nodes` 1:N `customer_services`.

## 6.3 Proveedores

-   `companies` 1:N `supplier_contracts`.
-   `suppliers` 1:N `supplier_contracts`.
-   `supplier_contracts` 1:N `supplier_services`.
-   `supplier_contracts` 1:N `supplier_contract_changes`.
-   `suppliers` 1:N `supplier_invoices`.
-   `supplier_invoices` N:M `supplier_payments` mediante
    `supplier_payment_allocations`.
-   `nodes` 1:N `supplier_node_rentals`.

## 6.4 Facturación y cobranza

-   `companies` 1:N `billing_documents`.
-   `document_types` 1:N `billing_documents`.
-   `document_series` 1:N `billing_documents`.
-   `billing_documents` 1:N `billing_document_items`.
-   `billing_documents` 1:N `billing_document_status_history`.
-   `billing_documents` 0..1:N `customer_obligations`, según la regla de
    generación que se apruebe.
-   `customer_obligations` N:M `customer_payments` mediante
    `customer_payment_allocations`.
-   `customer_payments` N:M `collection_settlements` mediante
    `collection_settlement_items`.

## 6.5 Operación técnica y móvil

-   `customer_services` 1:N `interventions`.
-   `interventions` 1:N `service_acts` solo si se permite más de un
    acta; de lo contrario, restricción única por intervención.
-   `service_acts` 1:N `service_act_signatures`.
-   `interventions` 1:N `intervention_measurements`.
-   `interventions` 1:N `intervention_evidences`.
-   `interventions` 1:N `intervention_equipment_details`.
-   `interventions` N:M `users` mediante `intervention_assignees`.
-   `equipment` 1:N `customer_service_equipment`.
-   `users` 1:N `user_devices`.
-   `user_devices` 1:N `mobile_sync_batches`.
-   `mobile_sync_batches` 1:N `mobile_sync_operations`.
-   `mobile_sync_operations` 1:N `mobile_sync_conflicts` cuando se
    detecten conflictos.

------------------------------------------------------------------------

# 7. Reglas transversales de integridad

1.  Toda FK debe tener una política explícita de borrado. No usar
    `ON DELETE CASCADE` indiscriminadamente en registros financieros,
    contratos, auditoría o actas.
2.  Los registros financieros emitidos o utilizados deben conservar
    trazabilidad; preferir anulación lógica o estados controlados antes
    que borrado físico.
3.  Usar restricciones `UNIQUE` para códigos y números de documento
    dentro de su alcance real.
4.  Usar `CHECK` para importes no negativos, cantidades válidas y rangos
    cuando aplique.
5.  Los importes deben ser `NUMERIC`, con moneda explícita.
6.  Los documentos deben conservar los datos históricos relevantes
    usados al momento de emisión; no depender exclusivamente de datos
    maestros que pueden cambiar.
7.  Las operaciones de correlativos, pagos, aplicaciones y saldos deben
    ser transaccionales.
8.  Usar índices en FKs y columnas de búsqueda frecuente, después de
    revisar los patrones de consulta.
9.  Evitar índices duplicados y columnas indexadas sin caso de uso.
10. Normalizar correos y códigos antes de aplicar restricciones de
    unicidad.
11. Las fechas de operación deben manejar zona horaria y calendario
    laboral de forma explícita.
12. La eliminación lógica no debe reemplazar el control de estados del
    negocio.
13. Los campos sensibles deben clasificarse y protegerse; cifrado de
    aplicación o mecanismo equivalente para secretos recuperables.
14. Los cambios de esquema se realizan mediante migraciones versionadas
    y revisadas.
15. Los seeds de catálogos iniciales se mantienen separados de las
    migraciones.

------------------------------------------------------------------------

# 8. Estrategia de flexibilidad sin perder integridad

La base debe poder evolucionar, pero no debe convertirse en un esquema
ambiguo.

  -----------------------------------------------------------------------
  Necesidad futura                    Solución recomendada
  ----------------------------------- -----------------------------------
  Agregar un campo estable a una      Nueva columna mediante migración
  entidad                             

  Agregar un dato repetible           Nueva tabla relacionada

  Agregar un nuevo estado o categoría Registro en catálogo configurable

  Agregar una nueva empresa           Nuevo registro en `companies`

  Agregar un nuevo permiso            Nuevo registro en `permissions`

  Agregar un tipo de documento        Nuevo registro en `document_types`
                                      y configuración relacionada

  Registrar atributos variables de    JSONB acotado y validado
  una integración                     

  Mantener historial de condiciones   Tabla histórica con vigencia

  Agregar un módulo funcional         Nuevo contexto y tablas con límites
                                      claros

  Modificar una estructura ya         Migración aditiva y transición
  utilizada                           compatible
  -----------------------------------------------------------------------

**No se recomienda** una tabla universal `dynamic_fields` para almacenar
indiscriminadamente todos los campos de todas las entidades. Ese enfoque
debilita tipos, restricciones, consultas, reportes y trazabilidad.

## 8.1 Patrón de migración segura

Para cambios que afecten datos existentes:

1.  Crear migración aditiva.
2.  Añadir columna nullable o tabla nueva.
3.  Desplegar código compatible con estructura anterior y nueva.
4.  Rellenar datos mediante proceso controlado si corresponde.
5.  Validar consistencia.
6.  Aplicar restricciones `NOT NULL` o `UNIQUE` después de la
    validación.
7.  Retirar estructuras antiguas en una migración posterior, solo cuando
    ya no existan dependencias.

No editar migraciones que ya fueron aplicadas en ambientes compartidos o
productivos.

------------------------------------------------------------------------

# 9. Seguridad y protección de información

## 9.1 Datos sensibles

Los siguientes datos requieren clasificación y controles específicos:

-   Contraseña de router del cliente.
-   Tokens de sesión y códigos de verificación.
-   Identificadores de dispositivo.
-   Ubicación del personal técnico.
-   Evidencias fotográficas y firmas.
-   Información de pagos y datos bancarios, si posteriormente se
    incorporan.

Las contraseñas de routers no deben almacenarse en texto plano ni en un
campo de observaciones. Se recomienda un campo separado como
`router_password_ciphertext` en una tabla de credenciales técnicas, con
cifrado autenticado y gestión de claves fuera de la base de datos. Esta
tabla no se incorpora aún porque falta definir alcance, rotación, acceso
y auditoría.

## 9.2 Aislamiento multiempresa

-   Validar la membresía del usuario en la empresa solicitada.
-   Validar autorización por módulo, acción y alcance del registro.
-   Asegurar que las relaciones entre registros respeten la empresa
    propietaria.
-   No confiar en `company_id` enviado por el frontend sin autorización
    del backend.
-   Evaluar PostgreSQL Row-Level Security como defensa adicional,
    después de diseñar y probar el contexto transaccional.
-   Los usuarios autorizados podrán consultar información consolidada;
    los demás solo la información de empresas permitidas.

## 9.3 Auditoría

Registrar quién hizo qué, cuándo, sobre qué entidad y en qué empresa. La
auditoría debe excluir secretos y evitar almacenar copias
indiscriminadas de datos sensibles.

------------------------------------------------------------------------

# 10. Índices y restricciones iniciales sugeridos

Los índices definitivos se determinarán con consultas reales. Como punto
de partida:

  -----------------------------------------------------------------------
  Tabla                               Índice o restricción
  ----------------------------------- -----------------------------------
  `companies`                         UNIQUE (`code`), UNIQUE (`tax_id`)
                                      cuando aplique

  `users`                             UNIQUE sobre correo normalizado

  `user_company_memberships`          UNIQUE (`user_id`, `company_id`)

  `roles`                             UNIQUE (`code`)

  `permissions`                       UNIQUE (`code`)

  `customers`                         Índice por documento normalizado;
                                      unicidad pendiente de regla
                                      global/por empresa

  `customer_accounts`                 UNIQUE (`customer_id`,
                                      `company_id`), UNIQUE
                                      (`company_id`, `customer_code`) si
                                      se define

  `customer_services`                 Índice (`company_id`,
                                      `service_status`), índice
                                      (`customer_account_id`)

  `contracts`                         Índice (`company_id`,
                                      `contract_number`); unicidad según
                                      regla

  `suppliers`                         Índice por documento; unicidad
                                      según regla

  `supplier_invoices`                 UNIQUE según (`company_id`,
                                      `supplier_id`, `invoice_number`) si
                                      corresponde

  `billing_documents`                 UNIQUE (`company_id`,
                                      `document_type_id`,
                                      `document_number`) cuando el número
                                      exista

  `document_series`                   UNIQUE (`company_id`,
                                      `document_type_id`, `series_code`)

  `customer_obligations`              Índices (`company_id`,
                                      `obligation_status`, `due_date`) y
                                      (`customer_account_id`)

  `customer_payments`                 Índices (`company_id`,
                                      `payment_date`) y
                                      (`customer_account_id`)

  `equipment`                         Índice/UNIQUE por código de barras
                                      y serie según alcance

  `interventions`                     Índices (`company_id`,
                                      `intervention_status`),
                                      (`assigned_to_user_id`,
                                      `scheduled_at`)

  `mobile_sync_operations`            UNIQUE (`client_operation_id`) o
                                      compuesto según alcance de
                                      dispositivo

  `audit_logs`                        Índices (`company_id`,
                                      `created_at`), (`entity_type`,
                                      `entity_id`), (`user_id`,
                                      `created_at`)
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 11. Decisiones pendientes antes de congelar el modelo

Estas preguntas deben resolverse con responsables funcionales y
técnicos. La base puede avanzar en su diseño lógico, pero no debe
cerrarse físicamente sin estas definiciones.

  ------------------------------------------------------------------------------------------
                    N.º Tema             Definición pendiente     Impacto
  --------------------- ---------------- ------------------------ --------------------------
                      1 Identidad de     ¿Un registro maestro     `customers`,
                        clientes         global por DNI/RUC o     `customer_accounts`
                                         expedientes              
                                         independientes por       
                                         empresa?                 

                      2 Catálogo de      Lista de estados válidos Catálogos y transiciones
                        estados          por cliente, servicio,   
                                         contrato, documento,     
                                         pago e intervención      

                      3 Contratos        ¿Un contrato puede       `contracts`,
                                         abarcar varios clientes  `contract_services`
                                         o servicios? ¿Qué campos 
                                         exactos se requieren?    

                      4 Etapas           Configuración por        Etapas e historial
                        contractuales    empresa, modalidad o     
                                         tipo de contrato         

                      5 Calendario hábil Feriados y calendario    Cálculo de fechas
                                         aplicable al plazo de    
                                         instalación              

                      6 Tipo de cambio   Compra, venta o tasa     `exchange_rates`
                                         específica; frecuencia;  
                                         comportamiento ante      
                                         caída de SUNAT           

                      7 Recibos internos Revisar los nuevos       Documentos
                                         formatos y definir       
                                         numeración/campos        

                      8 Facturación      Resultado de pruebas,    Integración y documentos
                        electrónica      proveedor, estados,      
                                         anulaciones y auditoría  

                      9 Series           Series, correlativos     `document_series`
                                         iniciales y reglas por   
                                         empresa/tipo             

                     10 Detracciones     Porcentaje, base,        `withholding_records`
                                         moneda, cálculo,         
                                         oportunidad y            
                                         tratamiento contable     

                     11 Pagos parciales  Reglas de aplicación,    Cobranza
                                         reversión, saldo y pagos 
                                         sin obligación           
                                         identificada             

                     12 Rendición        Responsable, revisión,   `collection_settlements`
                                         evidencia, estados y     
                                         conciliación del         
                                         efectivo                 

                     13 Proveedores      Validar campos exactos y Proveedores
                                         relaciones de los        
                                         formatos de              
                                         registro/pago            

                     14 Alquiler de      Periodicidad,            `supplier_node_rentals`
                        nodos            vencimientos, pagos y    
                                         relación con contratos   

                     15 Equipos          Catálogo definitivo,     Inventario
                                         propiedad, estados,      
                                         códigos de barras y      
                                         equipos sin código       

                     16 Revisión técnica Campos y formato         Checklist de intervención
                        previa           definitivo               

                     17 Acta             Si una intervención      `service_acts`
                                         puede tener más de un    
                                         acta y qué campos son    
                                         obligatorios             

                     18 Mediciones       Unidades, límites,       Mediciones
                                         valores requeridos y     
                                         evidencias               

                     19 Inventario móvil Qué                      Inventario
                                         productos/herramientas   
                                         puede retirar el técnico 
                                         y cómo se descuenta      
                                         stock                    

                     20 Sincronización   Precedencia de cambios,  Sincronización
                        offline          conflictos y resolución  
                                         por tipo de dato         

                     21 Dispositivos     Identificador técnico    `user_devices`
                                         permitido y política de  
                                         desvinculación           

                     22 Ubicación        Horario, frecuencia,     Ubicación
                                         retención,               
                                         consentimiento y         
                                         perfiles autorizados     

                     23 Permisos         Matriz por empresa,      Autorización
                                         módulo, acción, registro 
                                         y campo sensible         

                     24 Notificaciones   Eventos, destinatarios,  Notificaciones
                                         canales, horarios y      
                                         reglas de reintento      

                     25 Archivos         Almacenamiento,          Evidencias
                                         retención, límites,      
                                         cifrado y acceso a       
                                         fotografías/firmas       
  ------------------------------------------------------------------------------------------

------------------------------------------------------------------------

# 12. Orden recomendado de implementación de la base de datos

## Etapa 1 --- Fundamentos

1.  `companies`
2.  `company_settings`
3.  `users`
4.  `user_company_memberships`
5.  `roles`
6.  `user_role_assignments`
7.  `modules`
8.  `permissions`
9.  `role_permissions`
10. `user_sessions`
11. `user_verification_codes`
12. `audit_logs`

## Etapa 2 --- Clientes y servicios

1.  `customer_types`
2.  `customers`
3.  `customer_accounts`
4.  `customer_addresses`
5.  `customer_contacts`
6.  `service_types`
7.  `service_plans`
8.  `service_plan_prices`
9.  `nodes`
10. `customer_services`
11. `commercial_agreements`
12. `contracts`
13. `contract_services`
14. `contract_stages`
15. `contract_stage_history`
16. `contract_modifications`
17. `service_commercial_conditions`

## Etapa 3 --- Proveedores y moneda

1.  `suppliers`
2.  `supplier_contacts`
3.  `supplier_contracts`
4.  `supplier_services`
5.  `supplier_contract_changes`
6.  `currencies`
7.  `exchange_rates`
8.  `payment_methods`
9.  `supplier_invoices`
10. `supplier_payments`
11. `supplier_payment_allocations`
12. `supplier_node_rentals`

## Etapa 4 --- Facturación y cobranza

1.  `document_types`
2.  `document_series`
3.  `billing_concepts`
4.  `billing_documents`
5.  `billing_document_items`
6.  `billing_document_status_history`
7.  `document_delivery_records` (si se confirma)
8.  `customer_obligations`
9.  `customer_payments`
10. `customer_payment_allocations`
11. `withholding_records`
12. `collection_settlements`
13. `collection_settlement_items`

## Etapa 5 --- Equipos y operación técnica

1.  `equipment_types`
2.  `equipment`
3.  `customer_service_equipment`
4.  `equipment_movements`
5.  `inventory_items`
6.  `inventory_movements`
7.  `work_tasks`
8.  `work_task_assignees`
9.  `interventions`
10. `intervention_assignees`
11. `service_acts`
12. `service_act_signatures`
13. `intervention_equipment_details`
14. `intervention_measurements`
15. `intervention_evidences`
16. `intervention_checklist_items`

## Etapa 6 --- Operación móvil y automatización

1.  `user_devices`
2.  `mobile_sync_batches`
3.  `mobile_sync_operations`
4.  `mobile_sync_conflicts`
5.  `user_location_events`
6.  `notification_templates`
7.  `notification_rules`
8.  `notifications`
9.  `outbox_events`

El orden es una secuencia de dependencias, no una obligación de crear
todas las tablas de una sola vez. Cada etapa requiere pruebas de
integridad y revisión funcional.

------------------------------------------------------------------------

# 13. Reglas para el modelo Prisma

-   Mantener los modelos Prisma alineados con las tablas y convenciones
    de nombres.
-   Si se usan nombres de modelo en PascalCase y campos en camelCase en
    Prisma, mapear explícitamente a nombres físicos `snake_case`
    mediante `@@map` y `@map`.
-   Mantener un único esquema PostgreSQL y migraciones versionadas.
-   Separar seeds de migraciones.
-   No utilizar `prisma db push` como mecanismo normal de evolución en
    ambientes compartidos o productivos.
-   No exponer modelos Prisma directamente desde controladores o
    respuestas HTTP.
-   Usar transacciones para pagos, asignación de correlativos,
    aplicaciones y cambios que deban ser atómicos.
-   Definir `onDelete` y `onUpdate` explícitamente.
-   No usar `Float` para dinero.
-   Mantener los límites de propiedad de datos por módulo.
-   Dividir el schema Prisma en varios archivos si crece, sin perder un
    único proceso reproducible de generación y migración.

------------------------------------------------------------------------

# 14. Criterios de aceptación de esta primera versión

Esta propuesta podrá pasar a diseño físico cuando:

-   [ ] Se confirme la estrategia de identidad y duplicidad de clientes
    por empresa.
-   [ ] Se valide el catálogo inicial de estados y tipos.
-   [ ] Se revisen los nuevos formatos de recibos y documentos.
-   [ ] Se validen los formatos de proveedores y alquiler de nodos.
-   [ ] Se cierre la regla de detracciones y tipo de cambio.
-   [ ] Se defina la matriz de permisos multiempresa.
-   [ ] Se definan los conflictos de sincronización offline.
-   [ ] Se validen los campos de revisión técnica y acta.
-   [ ] Se defina el almacenamiento de fotografías y firmas.
-   [ ] Se revise el diagrama entidad-relación.
-   [ ] Se revisen restricciones, índices y políticas de borrado.
-   [ ] Se apruebe una primera migración en un entorno de desarrollo.

------------------------------------------------------------------------

# 15. Conclusión

La versión 1 propone una base de datos relacional modular, centralizada
y multiempresa para soportar los procesos de Fase 1 de H-ISP. Su
flexibilidad se basa en una estructura normalizada, catálogos
configurables, tablas históricas, separación por dominios y migraciones
aditivas.

**No se recomienda crear todas las tablas de inmediato.** Primero deben
validarse las decisiones pendientes con mayor impacto ---identidad de
clientes, permisos, facturación, detracciones, sincronización offline y
actas---. Después se debe construir el diagrama entidad-relación,
revisar cardinalidades y restricciones, generar el esquema Prisma y
preparar migraciones por etapas.

La prioridad es conservar integridad y trazabilidad sin bloquear la
evolución funcional del sistema.

------------------------------------------------------------------------

## Anexo A --- Glosario de nombres

  Término                   Significado
  ------------------------- ------------------------------------------------
  `company`                 Empresa del grupo
  `customer`                Cliente maestro
  `customer_account`        Relación operativa del cliente con una empresa
  `customer_service`        Servicio prestado al cliente
  `supplier`                Proveedor
  `contract`                Contrato con cliente
  `supplier_contract`       Contrato con proveedor
  `billing_document`        Documento emitido
  `customer_obligation`     Obligación de pago del cliente
  `customer_payment`        Pago recibido
  `payment_allocation`      Aplicación de pago a obligación
  `intervention`            Trabajo técnico realizado o programado
  `service_act`             Acta de conformidad
  `equipment`               Equipo identificable
  `audit_log`               Registro de auditoría
  `mobile_sync_operation`   Operación sincronizada desde móvil

## Anexo B --- Consideración sobre la contraseña del router

El requerimiento de registrar IP y contraseña del router está
identificado en la documentación funcional, pero la contraseña no debe
incorporarse como texto libre en `customers` ni `customer_services`.

Antes de implementarla se debe aprobar: - Quién puede visualizarla y
bajo qué justificación. - Quién puede registrarla o actualizarla. - Si
se requiere recuperación/descifrado o solo validación. - Cómo se
gestionan claves de cifrado, rotación y auditoría. - Si el dato debe
estar disponible offline en la aplicación móvil.

Una vez definido, se recomienda una tabla independiente
`service_network_credentials` con campos como `id`,
`customer_service_id`, `router_ip_address`, `router_username` (si
aplica), `router_password_ciphertext`, `encryption_key_version`,
`created_at`, `updated_at` y `updated_by_user_id`. Esta tabla queda
deliberadamente fuera del esquema implementable de esta versión hasta
cerrar sus controles de seguridad.
