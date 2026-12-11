# INFORME TÉCNICO DE BASE DE DATOS

## Modelo de datos del módulo de almacén --- H-ISP

**Organización:** COTAS PERÚ S.A.C.\
**Sistema:** H-ISP / Corporación ISONET\
**Motor de base de datos:** PostgreSQL\
**Backend:** NestJS\
**ORM previsto:** Prisma\
**Versión:** 1.0\
**Estado:** Diseño lógico propuesto, pendiente de validación final\
**Fecha:** 7 de diciembre de 2026

------------------------------------------------------------------------

## 1. Propósito

Documentar el modelo de datos del módulo de almacén, detallando cada
tabla, campo, tipo de dato, propósito, relaciones, restricciones y
reglas de consistencia.

El diseño comprende seis tablas principales:

1.  `products`
2.  `product_categories`
3.  `brands`
4.  `units_of_measure`
5.  `warehouses`
6.  `inventory_movements`

No se incluye `product_assets` ni las tablas que fueron descartadas
durante el diseño.

## 2. Criterios generales del modelo

-   Identificadores primarios UUID.
-   Fechas almacenadas con `TIMESTAMPTZ`.
-   Nombres y códigos con restricciones de unicidad donde corresponda.
-   Claves foráneas para mantener integridad referencial.
-   Eliminación lógica para entidades maestras cuando sea necesario
    conservar historial.
-   Los movimientos confirmados constituyen la fuente de cálculo de
    existencias.
-   Los registros de movimiento representan un producto por fila.
-   Las tablas deberán integrarse con el contexto multiempresa general
    de H-ISP.

**Consideración multiempresa:** el proyecto H-ISP utiliza una plataforma
central para varias empresas. El presente modelo describe los campos
funcionales del módulo de almacén. Antes de implementar, se debe
resolver la inclusión de `company_id` en las entidades que requieran
aislamiento por empresa, junto con las claves foráneas y restricciones
compuestas correspondientes. No se debe asumir que el diseño está listo
para producción multiempresa sin esa definición.

## 3. Diagrama lógico de relaciones

``` text
product_categories
       |
       | parent_id
       +------> product_categories
       |
       +------< products >------ brands
                    |
                    +---------- units_of_measure
                    |
                    +------< inventory_movements
                                      |
                                      +---- warehouses (origin)
                                      |
                                      +---- warehouses (destination)
```

Relaciones principales:

-   Una categoría puede tener varias subcategorías.
-   Una categoría puede tener varios productos.
-   Una marca puede estar asociada a varios productos.
-   Una unidad de medida puede ser utilizada por varios productos.
-   Un producto puede tener múltiples movimientos.
-   Un almacén puede ser origen de múltiples movimientos.
-   Un almacén puede ser destino de múltiples movimientos.

## 4. Tabla `products`

### 4.1. Propósito

Almacena el catálogo maestro de productos. Representa el tipo de
producto que administra la empresa, no cada unidad física individual.

Ejemplo: `Router TP-Link Archer C6` representa un producto del catálogo.
Las cantidades disponibles se obtienen de los movimientos asociados.

### 4.2. Campos

  ---------------------------------------------------------------------------
  Campo               Tipo PostgreSQL            Obligatorio Descripción
  ------------------- ---------------- --------------------- ----------------
  `id`                UUID                                Sí Identificador
                                                             primario

  `code`              VARCHAR(50)                         Sí Código interno
                                                             único del
                                                             producto

  `name`              VARCHAR(200)                        Sí Nombre del
                                                             producto

  `description`       TEXT                                No Descripción
                                                             detallada

  `category_id`       UUID                                Sí Categoría del
                                                             producto

  `brand_id`          UUID                                No Marca asociada

  `model`             VARCHAR(120)                        No Modelo o
                                                             referencia
                                                             comercial

  `unit_id`           UUID                                Sí Unidad de medida

  `barcode`           VARCHAR(100)                        No Código de barras
                                                             del producto

  `image_path`        TEXT                                No Ruta de la
                                                             imagen
                                                             almacenada en el
                                                             servidor

  `minimum_stock`     DECIMAL(12,2)                       Sí Umbral de stock
                                                             mínimo

  `requires_serial`   BOOLEAN                             Sí Indica si el
                                                             producto
                                                             requiere
                                                             identificación
                                                             serial según la
                                                             operación

  `observations`      TEXT                                No Observaciones

  `created_at`        TIMESTAMPTZ                         Sí Fecha de
                                                             creación

  `updated_at`        TIMESTAMPTZ                         Sí Fecha de
                                                             actualización

  `deleted_at`        TIMESTAMPTZ                         No Fecha de
                                                             eliminación
                                                             lógica
  ---------------------------------------------------------------------------

### 4.3. Relaciones

-   `category_id` → `product_categories.id`
-   `brand_id` → `brands.id`
-   `unit_id` → `units_of_measure.id`

### 4.4. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `code` con UNIQUE.
-   `barcode` con UNIQUE cuando no sea NULL.
-   `category_id` como FOREIGN KEY.
-   `brand_id` como FOREIGN KEY nullable.
-   `unit_id` como FOREIGN KEY.
-   `minimum_stock >= 0`.
-   `requires_serial` con valor predeterminado `false`.
-   `created_at` y `updated_at` con valores predeterminados y
    actualización controlada desde la aplicación.

### 4.5. Consideraciones

`barcode` identifica el producto del catálogo. No reemplaza el número de
serie de una unidad física.

La imagen se almacenará en el servidor o almacenamiento de archivos;
PostgreSQL conservará solamente su ruta en `image_path`.

No se debe almacenar la cantidad disponible como un campo editable de
`products`, porque el stock se calculará desde los movimientos
confirmados.

`requires_serial` es un indicador de configuración. En este modelo no
existe una tabla de activos individuales que permita llevar trazabilidad
serial por unidad. Por ello, su utilidad queda limitada mientras no se
defina otro mecanismo de registro individual.

## 5. Tabla `product_categories`

### 5.1. Propósito

Administra las categorías y subcategorías de los productos mediante una
estructura jerárquica.

Una categoría raíz no tendrá categoría superior (`parent_id = NULL`).
Una subcategoría apuntará a su categoría padre.

### 5.2. Campos

  Campo           Tipo PostgreSQL     Obligatorio Descripción
  --------------- ----------------- ------------- ------------------------------------
  `id`            UUID                         Sí Identificador primario
  `name`          VARCHAR(120)                 Sí Nombre de la categoría
  `code`          VARCHAR(50)                  Sí Código único de la categoría
  `parent_id`     UUID                         No Categoría superior
  `description`   TEXT                         No Descripción
  `is_active`     BOOLEAN                      Sí Indica si la categoría está activa
  `created_at`    TIMESTAMPTZ                  Sí Fecha de creación
  `updated_at`    TIMESTAMPTZ                  Sí Fecha de actualización

### 5.3. Relaciones

-   `parent_id` → `product_categories.id`
-   `products.category_id` → `product_categories.id`

### 5.4. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `code` con UNIQUE.
-   `parent_id` como FOREIGN KEY autorreferenciada.
-   `is_active` con valor predeterminado `true`.
-   Impedir que una categoría sea su propia categoría padre.
-   Validar en la capa de aplicación que no se formen ciclos
    jerárquicos.
-   Evitar duplicados de nombre dentro del mismo nivel, considerando una
    normalización consistente.

### 5.5. Estructura de categorías

**1. Equipos de red y telecomunicaciones** - Routers - Router
doméstico - Router corporativo - ONU / ONT - Switches - Media
Converters - Access Points - Módems - Antenas

**2. Infraestructura de fibra óptica** - Fibra óptica - Patch Cords y
Pigtails - Splitters - Conectores de fibra óptica - Acopladores - Cajas
NAP - Cajas de distribución óptica - Cajas y mufas de empalme - Tubos de
empalme

**3. Herrajes y accesorios de instalación** - Accesorios de sujeción -
Hebillas - Preformados

**4. Herramientas y equipos técnicos** - Fusionadoras - Cortadores de
fibra - Herramientas de fibra óptica - Herramientas de corte -
Sangradores - Lupas - Equipos de iluminación para fibra óptica

**5. Equipos eléctricos, informáticos y otros** - Fuentes de
alimentación - Estabilizadores - Racks y accesorios - Equipos de
videovigilancia - DVR - Cámaras - Periféricos informáticos - Mouse -
Teclados - Materiales de protección - Guantes - Materiales auxiliares -
Cintas - Discos de corte

La clasificación deberá contrastarse con cada registro del inventario
antes de asignar las categorías definitivas.

## 6. Tabla `brands`

### 6.1. Propósito

Almacena las marcas disponibles para asociarlas con los productos. Se
mantiene separada para evitar repetir nombres de marca y permitir
incorporar nuevas marcas sin modificar la estructura de productos.

### 6.2. Campos

  Campo           Tipo PostgreSQL     Obligatorio Descripción
  --------------- ----------------- ------------- ------------------------
  `id`            UUID                         Sí Identificador primario
  `name`          VARCHAR(120)                 Sí Nombre de la marca
  `description`   TEXT                         No Descripción
  `is_active`     BOOLEAN                      Sí Estado de la marca
  `created_at`    TIMESTAMPTZ                  Sí Fecha de creación
  `updated_at`    TIMESTAMPTZ                  Sí Fecha de actualización

### 6.3. Relaciones

-   `products.brand_id` → `brands.id`

Una marca puede estar relacionada con muchos productos. Un producto
podrá tener una marca asociada o ninguna, según la información
disponible.

### 6.4. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `name` único, aplicando normalización para evitar duplicados por
    mayúsculas o espacios.
-   `is_active` con valor predeterminado `true`.
-   No eliminar físicamente una marca que tenga productos asociados;
    desactivarla o reasignar los productos.

## 7. Tabla `units_of_measure`

### 7.1. Propósito

Mantiene el catálogo de unidades de medida utilizadas para expresar
cantidades de productos.

### 7.2. Campos

  Campo           Tipo PostgreSQL     Obligatorio Descripción
  --------------- ----------------- ------------- ------------------------
  `id`            UUID                         Sí Identificador primario
  `name`          VARCHAR(80)                  Sí Nombre de la unidad
  `symbol`        VARCHAR(20)                  Sí Símbolo o abreviatura
  `description`   TEXT                         No Descripción
  `is_active`     BOOLEAN                      Sí Estado de la unidad
  `created_at`    TIMESTAMPTZ                  Sí Fecha de creación
  `updated_at`    TIMESTAMPTZ                  Sí Fecha de actualización

### 7.3. Relaciones

-   `products.unit_id` → `units_of_measure.id`

Una unidad de medida podrá estar asociada a múltiples productos.

### 7.4. Unidades iniciales propuestas

  Nombre    Símbolo
  --------- ---------
  Unidad    UND
  Metro     M
  Rollo     ROL
  Caja      CJ
  Paquete   PQT
  Kit       KIT

La lista es inicial y debe validarse con el responsable de almacén.

### 7.5. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `name` único.
-   `symbol` único cuando la convención interna lo permita.
-   `is_active` con valor predeterminado `true`.
-   No modificar una unidad utilizada en movimientos históricos sin
    evaluar el impacto.

## 8. Tabla `warehouses`

### 8.1. Propósito

Registra los almacenes físicos en los que se administran las
existencias.

### 8.2. Campos

  Campo           Tipo PostgreSQL     Obligatorio Descripción
  --------------- ----------------- ------------- -------------------------------
  `id`            UUID                         Sí Identificador primario
  `code`          VARCHAR(50)                  Sí Código único
  `name`          VARCHAR(120)                 Sí Nombre del almacén
  `description`   TEXT                         No Descripción
  `address`       TEXT                         No Dirección o referencia física
  `is_active`     BOOLEAN                      Sí Estado del almacén
  `created_at`    TIMESTAMPTZ                  Sí Fecha de creación
  `updated_at`    TIMESTAMPTZ                  Sí Fecha de actualización

### 8.3. Relaciones

-   `inventory_movements.warehouse_origin_id` → `warehouses.id`
-   `inventory_movements.warehouse_destination_id` → `warehouses.id`

Un almacén puede participar en múltiples movimientos como origen o
destino.

### 8.4. Registros iniciales propuestos

  Código propuesto   Nombre
  ------------------ -------------------------------
  ALM-01             Almacén del sótano
  ALM-02             Almacén del piso del edificio

Los códigos son referenciales. Deben confirmarse antes de crear los
registros definitivos.

### 8.5. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `code` con UNIQUE.
-   `is_active` con valor predeterminado `true`.
-   No desactivar un almacén si existen operaciones pendientes que
    requieran resolución.
-   No eliminar físicamente almacenes con movimientos históricos.

## 9. Tabla `inventory_movements`

### 9.1. Propósito

Almacena el historial de operaciones que modifican las existencias de
productos.

Esta tabla constituye la fuente de verdad para calcular el stock. Cada
fila representa un producto dentro de un movimiento. No se utilizará una
tabla adicional `inventory_movement_details`.

### 9.2. Campos

  ------------------------------------------------------------------------------------
  Campo                        Tipo PostgreSQL            Obligatorio Descripción
  ---------------------------- ---------------- --------------------- ----------------
  `id`                         UUID                                Sí Identificador
                                                                      primario

  `movement_code`              VARCHAR(50)                         Sí Código legible
                                                                      del movimiento

  `movement_type`              VARCHAR(30)                         Sí Tipo de
                                                                      operación

  `product_id`                 UUID                                Sí Producto
                                                                      afectado

  `warehouse_origin_id`        UUID                                No Almacén del que
                                                                      salen las
                                                                      unidades

  `warehouse_destination_id`   UUID                                No Almacén que
                                                                      recibe las
                                                                      unidades

  `technician_id`              UUID                                No Técnico
                                                                      relacionado con
                                                                      la operación

  `quantity`                   DECIMAL(12,2)                       Sí Cantidad
                                                                      involucrada

  `operational_status`         VARCHAR(30)                         Sí Condición de las
                                                                      unidades

  `reference`                  VARCHAR(100)                        No Referencia
                                                                      documental u
                                                                      operativa

  `reason`                     TEXT                                No Motivo del
                                                                      movimiento

  `status`                     VARCHAR(20)                         Sí Estado del
                                                                      movimiento

  `registered_by`              UUID                                Sí Usuario que
                                                                      registró la
                                                                      operación

  `confirmed_at`               TIMESTAMPTZ                         No Fecha de
                                                                      confirmación

  `observations`               TEXT                                No Observaciones

  `task_id`                    UUID                                No Tarea
                                                                      relacionada

  `device_id`                  UUID                                No Dispositivo
                                                                      desde el que se
                                                                      registró

  `idempotency_key`            UUID                                No Clave para
                                                                      prevenir
                                                                      duplicados

  `created_at`                 TIMESTAMPTZ                         Sí Fecha de
                                                                      creación del
                                                                      registro
  ------------------------------------------------------------------------------------

### 9.3. Relaciones

-   `product_id` → `products.id`
-   `warehouse_origin_id` → `warehouses.id`
-   `warehouse_destination_id` → `warehouses.id`
-   `registered_by` → entidad de usuarios del sistema H-ISP.
-   `technician_id` → entidad de técnicos o personal correspondiente.
-   `task_id` → entidad de tareas del sistema.
-   `device_id` → entidad de dispositivos registrados, si existe en el
    modelo general.

Las claves foráneas de usuarios, técnicos, tareas y dispositivos deberán
apuntar a los nombres y claves reales del esquema general de H-ISP. No
deben crearse entidades duplicadas dentro del módulo de almacén.

### 9.4. Tipos de movimiento

  Valor          Descripción       Efecto
  -------------- ----------------- -------------------------------------
  `ENTRY`        Entrada           Incrementa el almacén destino
  `EXIT`         Salida            Reduce el almacén origen
  `RETURN`       Devolución        Incrementa el almacén receptor
  `TRANSFER`     Transferencia     Reduce origen e incrementa destino
  `ADJUSTMENT`   Ajuste            Incrementa o reduce según el ajuste
  `WRITE_OFF`    Baja definitiva   Reduce existencias

### 9.5. Estados

  Valor         Descripción     Afecta stock
  ------------- ------------- --------------
  `DRAFT`       Borrador                  No
  `CONFIRMED`   Confirmado                Sí
  `VOIDED`      Anulado                   No

Un movimiento confirmado debe tener `confirmed_at`. Un movimiento en
borrador no debe modificar las existencias.

### 9.6. Condición operativa

Valores iniciales propuestos:

-   `NEW`: nuevo.
-   `USED`: usado.
-   `DAMAGED`: dañado.

Si la operación requiere estados adicionales, como en reparación,
deberán definirse expresamente antes de ampliar el catálogo de estados.

### 9.7. Restricciones recomendadas

-   `id` como PRIMARY KEY.
-   `movement_code` único.
-   `quantity > 0`.
-   `product_id` obligatorio y con FOREIGN KEY.
-   `registered_by` obligatorio.
-   `idempotency_key` única cuando no sea NULL, dentro del ámbito de
    empresa y operación que se defina.
-   `movement_type` limitado a los valores admitidos.
-   `status` limitado a los estados admitidos.
-   Validar los almacenes requeridos según el tipo de movimiento.
-   En `TRANSFER`, origen y destino deben ser distintos y ambos
    obligatorios.
-   En `ENTRY`, debe existir almacén destino.
-   En `EXIT` y `WRITE_OFF`, debe existir almacén origen.
-   En `RETURN`, debe existir el almacén que recibe.
-   La operación debe ejecutarse transaccionalmente para evitar saldos
    inconsistentes.

La validación de almacenes y reglas de transición debe implementarse en
backend y, cuando corresponda, reforzarse con restricciones de base de
datos.

## 10. Cálculo de existencias

No se creará la tabla `inventory_balances` en esta versión.

El saldo se obtendrá agregando los movimientos confirmados por producto,
almacén y condición operativa.

Reglas de cálculo:

  Movimiento               Origen       Destino
  ----------------- ------------- -------------
  Entrada                     ---   \+ cantidad
  Salida              \- cantidad           ---
  Devolución                  ---   \+ cantidad
  Transferencia       \- cantidad   \+ cantidad
  Ajuste positivo             ---   \+ cantidad
  Ajuste negativo     \- cantidad           ---
  Baja                \- cantidad           ---

El diseño debe permitir distinguir los saldos de `NEW`, `USED` y
`DAMAGED`.

Para una transferencia, el registro debe producir dos efectos de saldo
dentro de la misma transacción lógica. No debe duplicarse la cantidad
total del inventario: solo cambia su distribución entre almacenes.

Se recomienda implementar una vista SQL o una consulta agregada para
calcular el stock. La lógica exacta de signos debe centralizarse para
evitar que diferentes pantallas calculen saldos distintos.

## 11. Índices recomendados

Además de las claves primarias y restricciones únicas, se recomiendan
índices para las consultas frecuentes:

  ----------------------------------------------------------------------------------------
  Tabla                   Índice                                   Propósito
  ----------------------- ---------------------------------------- -----------------------
  `products`              `category_id`                            Filtrar por categoría

  `products`              `brand_id`                               Filtrar por marca

  `products`              `name`                                   Búsqueda por nombre,
                                                                   según estrategia de
                                                                   búsqueda

  `inventory_movements`   `product_id, created_at`                 Historial por producto

  `inventory_movements`   `warehouse_origin_id, created_at`        Movimientos de salida
                                                                   por almacén

  `inventory_movements`   `warehouse_destination_id, created_at`   Movimientos de entrada
                                                                   por almacén

  `inventory_movements`   `status, movement_type`                  Filtrar movimientos

  `inventory_movements`   `task_id`                                Consultar movimientos
                                                                   por tarea
  ----------------------------------------------------------------------------------------

Los índices definitivos deben ajustarse al volumen de datos y a los
patrones de consulta observados.

## 12. Tablas descartadas

Las siguientes tablas no forman parte del diseño actual:

  -----------------------------------------------------------------------
  Tabla                               Decisión
  ----------------------------------- -----------------------------------
  `product_assets`                    Descartada; no se registrará cada
                                      unidad física como entidad
                                      independiente

  `product_images`                    Descartada; se usará
                                      `products.image_path`

  `product_barcodes`                  Descartada; se usará
                                      `products.barcode`

  `warehouse_locations`               Descartada; no se manejarán
                                      ubicaciones internas

  `inventory_balances`                Descartada; el saldo se calcula
                                      desde movimientos

  `stock_assignments`                 Descartada

  `stock_assignment_details`          Descartada

  `stock_counts`                      Descartada para esta versión

  `stock_count_details`               Descartada para esta versión

  `inventory_movement_details`        Descartada; cada fila de movimiento
                                      representa un producto
  -----------------------------------------------------------------------

### Consecuencias de las exclusiones

-   Sin `product_assets`, no habrá trazabilidad individual de cada
    router, ONU u otro equipo por número de serie mediante una entidad
    propia.
-   Sin `warehouse_locations`, no se controlarán estantes ni posiciones
    internas.
-   Sin `inventory_balances`, las consultas de stock dependerán de la
    agregación de movimientos.
-   Sin `stock_counts`, no habrá un proceso formal de conteo físico y
    conciliación en esta versión.
-   Sin `inventory_movement_details`, una operación con varios productos
    requerirá una fila de movimiento por producto, manteniendo un
    identificador o referencia común si se necesita agruparla.

## 13. Integridad transaccional y concurrencia

El registro de movimientos debe ejecutarse mediante transacciones de
base de datos.

En particular:

1.  Validar el usuario y sus permisos.
2.  Validar el producto y los almacenes.
3.  Verificar la idempotencia.
4.  Calcular o bloquear de forma segura la existencia disponible cuando
    se registre una salida.
5.  Insertar el movimiento.
6.  Confirmar el movimiento.
7.  Confirmar la transacción.

Las salidas concurrentes sobre el mismo producto y almacén deben
protegerse para evitar que dos operaciones consuman simultáneamente las
mismas unidades disponibles.

La estrategia de bloqueo o aislamiento debe definirse durante la
implementación. No basta con consultar el saldo y luego insertar el
movimiento sin protección ante concurrencia.

## 14. Consideraciones multiempresa

H-ISP debe operar con una base central para varias empresas. Por ello,
antes de implementar se debe definir:

-   Si el catálogo de productos será compartido entre empresas o tendrá
    alcance por empresa.
-   Si las marcas y categorías serán globales o configurables por
    empresa.
-   Si cada almacén pertenece a una sola empresa.
-   Si un movimiento puede involucrar almacenes de empresas diferentes.
-   Cómo se garantizará que un usuario solo consulte y opere sobre
    empresas autorizadas.

Si las entidades son específicas por empresa, deberá agregarse
`company_id` y evaluar restricciones únicas compuestas, por ejemplo:

-   `UNIQUE(company_id, code)` en productos.
-   `UNIQUE(company_id, code)` en almacenes.
-   `UNIQUE(company_id, code)` en categorías.

Las relaciones entre entidades también deberán validar que pertenezcan a
la misma empresa, salvo que se defina explícitamente un catálogo global
compartido.

## 15. Datos iniciales y migración

Orden sugerido de carga:

1.  Crear categorías.
2.  Crear marcas.
3.  Crear unidades de medida.
4.  Crear almacenes.
5.  Crear productos.
6.  Registrar movimientos de apertura para las existencias iniciales.
7.  Conciliar cantidades.

Los movimientos de apertura deben conservar una referencia de migración.
Se deben separar las cantidades nuevas, usadas y dañadas mediante
registros diferenciados, para mantener el desglose de condición
operativa.

No se debe asignar un almacén definitivo a partir de `ALMACÉN 1`,
`ALMACÉN 2` o `SÓTANO` sin la validación de correspondencia física.

## 16. Resumen del modelo

    N.º Tabla                   Responsabilidad
  ----- ----------------------- ----------------------------
      1 `products`              Catálogo de productos
      2 `product_categories`    Categorías y subcategorías
      3 `brands`                Catálogo de marcas
      4 `units_of_measure`      Catálogo de unidades
      5 `warehouses`            Almacenes físicos
      6 `inventory_movements`   Historial de movimientos

**Total: seis tablas principales.**

## 17. Pendientes antes de generar migraciones

1.  Confirmar el mapeo de las ubicaciones del Excel a los dos almacenes.
2.  Definir aprobación o confirmación directa de ingresos registrados
    por técnicos.
3.  Definir autorización de salidas.
4.  Validar categorías de productos ambiguos.
5.  Confirmar las unidades de medida definitivas.
6.  Resolver el uso del número de serie, dado que no se implementará
    `product_assets`.
7.  Definir si `minimum_stock` será obligatorio o tendrá valor
    predeterminado cero.
8.  Resolver el alcance multiempresa y la inclusión de `company_id`.
9.  Confirmar las entidades reales de usuarios, técnicos, tareas y
    dispositivos para establecer sus claves foráneas.

## 18. Cierre

El modelo lógico propuesto contiene seis tablas principales y utiliza
`inventory_movements` como fuente de verdad para el cálculo de
existencias. Se han excluido deliberadamente las tablas que no forman
parte del alcance acordado.

Este documento describe el diseño funcional y lógico, no una migración
SQL lista para producción. La implementación deberá incorporar las
decisiones pendientes, especialmente el aislamiento multiempresa, las
reglas de aprobación y la integridad transaccional de los movimientos.
