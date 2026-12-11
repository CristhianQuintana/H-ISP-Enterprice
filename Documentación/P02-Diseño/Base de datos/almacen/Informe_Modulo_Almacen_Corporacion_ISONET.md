# INFORME TÉCNICO-FUNCIONAL

## Incorporación del módulo de almacén en Corporación ISONET --- H-ISP

**Organización:** COTAS PERÚ S.A.C.\
**Sistema web:** Corporación ISONET\
**Sistema móvil relacionado:** H-ISP App\
**Módulo:** Gestión de almacén e inventario\
**Versión:** 1.0\
**Estado:** Propuesta funcional consolidada para validación e
implementación\
**Fecha:** 7 de diciembre de 2026

------------------------------------------------------------------------

## 1. Propósito

Definir la incorporación del módulo de almacén en Corporación ISONET,
estableciendo su alcance funcional, organización, operaciones,
interacción con H-ISP App, controles de acceso, trazabilidad y criterios
de migración de la información existente.

El módulo centralizará la administración del catálogo de productos, las
categorías, marcas, unidades de medida, almacenes físicos y movimientos
de inventario. La información será gestionada desde un backend central y
almacenada en PostgreSQL.

## 2. Contexto y situación actual

COTAS dispone de información de inventario en un archivo Excel
denominado `Productos_2026-12-04.xlsx`. La revisión previa identificó
133 productos y 11,354 unidades, distribuidas de la siguiente manera:

  Condición       Cantidad
  ----------- ------------
  Nuevas            11,100
  Usadas               213
  Dañadas               41
  **Total**     **11,354**

El archivo contiene, entre otros, código, nombre, descripción,
categoría, marca, modelo, ubicación, cantidades por condición y fechas
de creación y actualización.

Se observaron tres etiquetas de ubicación en los registros: `ALMACÉN 1`,
`ALMACÉN 2` y `SÓTANO`. La operación física, según lo indicado, dispone
de dos almacenes: uno en el sótano y otro en un piso del edificio. La
correspondencia entre las etiquetas del archivo y los dos almacenes
físicos debe validarse antes de migrar.

Los datos anteriores son una referencia del inventario revisado y deben
cotejarse nuevamente contra el archivo original durante la preparación
de la migración.

## 3. Objetivos

### 3.1. Objetivo general

Incorporar en Corporación ISONET un módulo de almacén que permita
administrar productos y controlar las existencias mediante un registro
centralizado y trazable de movimientos.

### 3.2. Objetivos específicos

-   Centralizar el catálogo de productos.
-   Organizar los productos mediante categorías jerárquicas.
-   Administrar marcas y unidades de medida como catálogos
    independientes.
-   Representar los dos almacenes físicos.
-   Registrar entradas, salidas, devoluciones, transferencias, ajustes y
    bajas.
-   Consultar existencias por producto, almacén y condición operativa.
-   Integrar las operaciones autorizadas desde H-ISP App.
-   Mantener la identificación del usuario que registra cada movimiento.
-   Facilitar la migración controlada de la información del Excel.

## 4. Alcance funcional

### 4.1. Incluido

1.  Administración del catálogo de productos.
2.  Administración de categorías y subcategorías.
3.  Administración de marcas.
4.  Administración de unidades de medida.
5.  Administración de almacenes.
6.  Registro y consulta de movimientos de inventario.
7.  Consulta de existencias calculadas desde movimientos confirmados.
8.  Registro de observaciones y referencias operativas.
9.  Asociación opcional de movimientos con tareas y técnicos.
10. Integración con H-ISP App para operaciones autorizadas.
11. Consideración de funcionamiento offline y sincronización posterior
    en la aplicación móvil.
12. Migración inicial de productos y existencias, previa validación de
    los datos.

### 4.2. Fuera del alcance de esta versión

-   Registro individual de cada unidad física mediante una tabla de
    activos serializados (`product_assets`).
-   Gestión de ubicaciones internas, estantes, pasillos o posiciones
    dentro del almacén.
-   Tabla independiente de saldos (`inventory_balances`); las
    existencias se calcularán desde los movimientos.
-   Asignaciones de stock mediante `stock_assignments` y
    `stock_assignment_details`.
-   Conteos físicos formales y conciliaciones mediante `stock_counts` y
    `stock_count_details`.
-   Detalle de movimientos en una tabla independiente
    `inventory_movement_details`; cada registro de movimiento
    representará un producto.
-   Tabla independiente de imágenes o códigos de barras.

Estas exclusiones corresponden a las decisiones tomadas para la versión
actual y pueden reconsiderarse mediante una modificación de alcance.

## 5. Arquitectura e integración

El módulo se incorporará al sistema central H-ISP con la arquitectura
tecnológica definida para el proyecto:

-   Backend: NestJS.
-   Persistencia: PostgreSQL.
-   ORM: Prisma.
-   Aplicación web: Corporación ISONET.
-   Aplicación móvil: H-ISP App.
-   Comunicación: API del backend central.

Corporación ISONET y H-ISP App no mantendrán inventarios separados.
Ambas interfaces consumirán los servicios del backend central y
consultarán la misma información.

### 5.1. Vista lógica

``` text
                 CORPORACIÓN ISONET
                 Aplicación web
                       |
                       |
                  API H-ISP
                       |
              Backend NestJS
                       |
             Módulo de almacén
                       |
                  PostgreSQL
                       |
              H-ISP App (Flutter)
              Operaciones móviles
```

La aplicación móvil podrá almacenar operaciones pendientes cuando no
tenga conexión. La confirmación definitiva deberá realizarse en el
backend, después de validar permisos, consistencia e idempotencia.

## 6. Organización funcional del módulo web

Se propone organizar el módulo en las siguientes secciones.

### 6.1. Resumen de almacén

Presentará información operativa general:

-   Total de productos registrados.
-   Existencias por almacén.
-   Cantidades por condición operativa.
-   Productos por debajo del stock mínimo, cuando este dato haya sido
    configurado.
-   Movimientos recientes.
-   Accesos a las operaciones principales.

Los indicadores deben calcularse a partir de los registros confirmados.
No se deben presentar cifras de ejemplo como datos reales.

### 6.2. Catálogo de productos

Permitirá:

-   Consultar productos.
-   Buscar por código, nombre, marca o modelo.
-   Filtrar por categoría, almacén y estado de catálogo cuando
    corresponda.
-   Crear productos.
-   Editar información.
-   Activar o desactivar productos.
-   Consultar existencias relacionadas.
-   Consultar historial de movimientos.
-   Registrar código de barras e imagen cuando existan.

El catálogo identifica el tipo de producto. No representa por sí mismo
la cantidad disponible.

### 6.3. Categorías

Las categorías se organizarán jerárquicamente mediante una categoría
padre y sus subcategorías.

Estructura propuesta:

1.  **Equipos de red y telecomunicaciones**
    -   Routers
        -   Router doméstico
        -   Router corporativo
    -   ONU / ONT
    -   Switches
    -   Media Converters
    -   Access Points
    -   Módems
    -   Antenas
2.  **Infraestructura de fibra óptica**
    -   Fibra óptica
    -   Patch Cords y Pigtails
    -   Splitters
    -   Conectores de fibra óptica
    -   Acopladores
    -   Cajas NAP
    -   Cajas de distribución óptica
    -   Cajas y mufas de empalme
    -   Tubos de empalme
3.  **Herrajes y accesorios de instalación**
    -   Accesorios de sujeción
    -   Hebillas
    -   Preformados
4.  **Herramientas y equipos técnicos**
    -   Fusionadoras
    -   Cortadores de fibra
    -   Herramientas de fibra óptica
    -   Herramientas de corte
    -   Sangradores
    -   Lupas
    -   Equipos de iluminación para fibra óptica
5.  **Equipos eléctricos, informáticos y otros**
    -   Fuentes de alimentación
    -   Estabilizadores
    -   Racks y accesorios
    -   Equipos de videovigilancia
        -   DVR
        -   Cámaras
    -   Periféricos informáticos
        -   Mouse
        -   Teclados
    -   Materiales de protección
        -   Guantes
    -   Materiales auxiliares
        -   Cintas
        -   Discos de corte

La clasificación es la estructura acordada como propuesta. Los productos
cuyo nombre no permita determinar claramente su función deberán
validarse antes de asignarles una categoría definitiva.

Reglas: - Evitar categorías duplicadas por diferencias de mayúsculas,
singular o plural. - No utilizar marcas como categorías. - No crear
categorías por cada modelo. - No utilizar estados de conservación como
categorías. - No eliminar categorías que tengan productos asociados sin
reasignarlos previamente.

### 6.4. Marcas

Se administrarán en un catálogo independiente. El usuario autorizado
podrá registrar nuevas marcas y mantener las existentes. La marca se
seleccionará al crear o editar un producto; no se ingresará como texto
libre en cada producto.

### 6.5. Unidades de medida

Se administrarán como catálogo independiente. Se proponen inicialmente
unidad (UND), metro (M), rollo (ROL), caja (CJ), paquete (PQT) y kit
(KIT). La lista final deberá corresponder a la forma real en que COTAS
controla sus productos.

### 6.6. Almacenes

Se registrarán inicialmente dos almacenes:

-   Almacén del sótano.
-   Almacén del piso del edificio.

Los códigos `ALM-01` y `ALM-02` son identificadores propuestos. La
ubicación física y la correspondencia con las etiquetas del Excel
deberán ser confirmadas por el responsable del almacén.

No se manejarán ubicaciones internas detalladas en esta versión.

### 6.7. Movimientos de inventario

El módulo deberá permitir registrar los siguientes tipos de movimiento:

  Tipo           Operación
  -------------- -------------------------------
  `ENTRY`        Ingreso de productos
  `EXIT`         Salida de productos
  `RETURN`       Devolución
  `TRANSFER`     Transferencia entre almacenes
  `ADJUSTMENT`   Ajuste de existencias
  `WRITE_OFF`    Baja definitiva

Cada movimiento debe identificar el producto, cantidad, condición
operativa, almacén correspondiente, usuario que registra y referencia o
motivo.

Estados previstos:

-   `DRAFT`: borrador; no afecta existencias.
-   `CONFIRMED`: confirmado; afecta existencias.
-   `VOIDED`: anulado; no debe afectar el saldo vigente.

Las operaciones confirmadas no deben modificarse silenciosamente. Una
corrección deberá conservar trazabilidad mediante el mecanismo de
anulación y el registro correcto que corresponda.

### 6.8. Consulta de existencias

El sistema permitirá consultar existencias por:

-   Producto.
-   Código.
-   Categoría.
-   Marca.
-   Almacén.
-   Condición operativa: nuevo, usado o dañado.

Las existencias se calcularán considerando los movimientos confirmados:

-   Entrada: incrementa el almacén de destino.
-   Salida: reduce el almacén de origen.
-   Devolución: incrementa el almacén receptor.
-   Transferencia: reduce el origen e incrementa el destino.
-   Ajuste: incrementa o reduce según el motivo y signo de la operación.
-   Baja: reduce las existencias disponibles.

La consulta debe evitar contar dos veces una transferencia. Debe
validarse que el movimiento tenga los almacenes requeridos según su
tipo.

## 7. Integración con H-ISP App

H-ISP App permitirá ejecutar operaciones de inventario según los
permisos asignados al usuario.

### 7.1. Flujo operativo propuesto

``` text
Supervisor asigna tarea
          |
          v
Habilita permisos al técnico
          |
          v
Técnico ingresa a H-ISP App
          |
          v
Accede al módulo de inventario
          |
          v
Selecciona operación
          |
          v
Registra producto y cantidad
          |
          v
Backend valida permisos y datos
          |
          v
Registra movimiento
          |
          v
Consulta de existencias actualizada
```

### 7.2. Separación de permisos

Crear un producto en el catálogo no equivale a ingresar existencias.

Permisos propuestos:

  Permiso                                   Descripción
  ----------------------------------------- ------------------------------
  `products.create`                         Crear productos del catálogo
  `inventory_movements.create_entry`        Registrar ingresos
  `inventory_movements.create_exit`         Registrar salidas
  `inventory_movements.create_transfer`     Registrar transferencias
  `inventory_movements.create_adjustment`   Registrar ajustes

La autorización deberá validarse en backend, no únicamente ocultando
botones en la interfaz.

### 7.3. Asociación con tareas

Cuando el movimiento esté relacionado con una tarea, se podrá registrar
`task_id`. También podrá registrarse el técnico relacionado mediante
`technician_id`.

`registered_by` identificará al usuario autenticado que realizó el
registro. No debe confundirse con el técnico relacionado ni con una
persona que entrega o recibe físicamente los productos.

### 7.4. Operación offline

La aplicación móvil deberá poder conservar operaciones pendientes
localmente y sincronizarlas cuando recupere conexión.

Cada operación móvil deberá incluir una clave de idempotencia para
evitar duplicados por reintentos. El backend validará nuevamente:

-   Identidad del usuario.
-   Permisos vigentes.
-   Producto y almacén.
-   Cantidad.
-   Tipo de movimiento.
-   Disponibilidad de existencias cuando aplique.
-   Clave de idempotencia.

La aplicación debe diferenciar una operación pendiente de sincronización
de una operación confirmada por el servidor.

## 8. Seguridad, permisos y auditoría

El acceso al módulo debe respetar el modelo de autorización general de
H-ISP.

Controles mínimos:

-   Autenticación obligatoria.
-   Autorización por permiso y alcance de empresa.
-   Validación de los almacenes accesibles al usuario.
-   Validación de cantidades positivas.
-   Validación de movimientos según su tipo.
-   Prevención de salidas que excedan las existencias disponibles.
-   Idempotencia en operaciones móviles.
-   Registro del usuario que realiza cada operación.
-   Conservación de fechas de creación y confirmación.
-   Protección de operaciones confirmadas contra modificaciones no
    trazables.

La plataforma contempla una base central multiempresa. Por tanto, la
implementación debe respetar el aislamiento por empresa mediante el
contexto de autorización y las relaciones de datos correspondientes. El
esquema de seis tablas descrito en el informe de base de datos es
funcional; la incorporación de `company_id` y sus restricciones debe
alinearse con el modelo multiempresa general de H-ISP antes de generar
las migraciones definitivas.

## 9. Migración de la información existente

La migración se ejecutará de forma controlada.

### 9.1. Etapas

1.  Respaldar el archivo original.
2.  Inspeccionar y validar los 133 registros.
3.  Normalizar códigos y nombres.
4.  Homogeneizar categorías.
5.  Consolidar marcas.
6.  Definir unidades de medida.
7.  Mapear las tres etiquetas de ubicación a los dos almacenes físicos.
8.  Cargar catálogos.
9.  Cargar productos.
10. Registrar existencias iniciales mediante movimientos.
11. Comparar totales y cantidades por condición.
12. Aprobar la migración.

### 9.2. Validaciones

-   No duplicar códigos de producto.
-   No duplicar marcas por diferencias de escritura.
-   No asignar categorías inexistentes.
-   No perder descripciones ni modelos.
-   Verificar que el total coincida con nuevas + usadas + dañadas.
-   Verificar que la suma migrada por almacén coincida con el origen
    después de resolver las ubicaciones.
-   Mantener el archivo original como respaldo.

Las existencias iniciales deben registrarse como movimientos confirmados
de apertura o ingreso inicial, con referencia que identifique la
migración. No se deben inventar fechas históricas si el archivo no
permite acreditarlas.

## 10. Reglas de negocio principales

1.  Todo producto debe tener código único.
2.  Todo producto debe tener nombre y categoría válida.
3.  La marca y unidad de medida deben seleccionarse de sus catálogos
    cuando correspondan.
4.  Las cantidades de movimientos deben ser mayores que cero.
5.  Los movimientos en borrador no afectan existencias.
6.  Solo los movimientos confirmados afectan existencias.
7.  Una transferencia debe afectar origen y destino como una operación
    coherente.
8.  Una salida no debe producir existencias negativas.
9.  Cada movimiento debe identificar al usuario que lo registró.
10. Los movimientos relacionados con tareas deben conservar su
    referencia.
11. Las operaciones móviles deben ser idempotentes.
12. Los productos con movimientos históricos no deben eliminarse
    físicamente; se recomienda desactivarlos o aplicar eliminación
    lógica.
13. Una categoría con productos asociados no debe eliminarse sin
    reasignación.
14. Los estados operativos deben manejarse separadamente de las
    categorías.

## 11. Decisiones pendientes de validación

  ------------------------------------------------------------------------
                           N.º Tema                  Definición pendiente
  ---------------------------- --------------------- ---------------------
                             1 Ubicaciones           Correspondencia entre
                                                     `ALMACÉN 1`,
                                                     `ALMACÉN 2`, `SÓTANO`
                                                     y los dos almacenes
                                                     físicos

                             2 Ingresos móviles      Confirmación directa
                                                     del técnico o
                                                     aprobación de
                                                     encargado

                             3 Salidas móviles       Perfil autorizado
                                                     para aprobar o
                                                     registrar salidas

                             4 Categorías            Validación de
                                                     productos con nombres
                                                     ambiguos

                             5 Unidades              Confirmación de
                                                     unidades de medida
                                                     definitivas

                             6 Número de serie       Definir si se
                                                     conserva como dato
                                                     opcional en el
                                                     catálogo o si no se
                                                     utilizará en esta
                                                     versión

                             7 Stock mínimo          Definir si será
                                                     obligatorio o
                                                     configurable por
                                                     producto

                             8 Multiempresa          Alinear el alcance de
                                                     almacenes y productos
                                                     con la separación por
                                                     empresa de H-ISP
  ------------------------------------------------------------------------

## 12. Criterios de aceptación

El módulo podrá considerarse funcionalmente implementado cuando:

-   Se puedan crear, consultar, editar y desactivar productos.
-   Se puedan administrar categorías jerárquicas.
-   Se puedan administrar marcas y unidades.
-   Se puedan registrar los dos almacenes.
-   Se puedan registrar los tipos de movimiento definidos.
-   El stock se calcule correctamente desde movimientos confirmados.
-   Las transferencias resten del origen y sumen al destino.
-   Las salidas no permitan stock negativo.
-   Los movimientos identifiquen al usuario que los registra.
-   Los permisos se validen desde backend.
-   H-ISP App pueda registrar operaciones autorizadas y sincronizarlas
    sin duplicados.
-   La migración sea conciliada contra el inventario original.

## 13. Conclusión técnica

El módulo de almacén se integrará como una capacidad del sistema central
H-ISP, accesible desde Corporación ISONET y H-ISP App. El catálogo se
organizará mediante categorías jerárquicas y catálogos independientes de
marcas y unidades. Las existencias se obtendrán del historial de
movimientos confirmados, evitando mantener una tabla de saldos
independiente en esta versión.

La estructura funcional está definida como propuesta consolidada. Antes
de implementar las migraciones definitivas deben resolverse las
decisiones pendientes, en especial el mapeo de almacenes, la aprobación
de movimientos móviles y la compatibilidad con el modelo multiempresa.
