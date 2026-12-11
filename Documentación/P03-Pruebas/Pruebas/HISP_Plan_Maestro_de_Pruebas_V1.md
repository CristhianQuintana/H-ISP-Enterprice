# H-ISP --- Plan Maestro de Pruebas de Software

## Estrategia, catálogo inicial y gestión evolutiva de pruebas

**Proyecto:** H-ISP --- COTAS PERÚ S.A.C.\
**Sistema web:** Corporación ISONET\
**Aplicación móvil:** H-ISP App\
**Backend:** API central de H-ISP\
**Base de datos:** PostgreSQL\
**Versión del documento:** 1.0\
**Estado:** Plan inicial de pruebas --- ampliable durante el proyecto\
**Fecha:** 04/12/2026

------------------------------------------------------------------------

# 1. Propósito

Establecer el enfoque de pruebas que se aplicará durante el ciclo de
vida de H-ISP, desde la construcción de la base de datos y los servicios
backend hasta la validación de la aplicación web, la aplicación móvil y
las integraciones.

Este documento será el **Plan Maestro de Pruebas** del proyecto. Su
contenido crecerá de forma controlada a medida que se implementen
funcionalidades, se identifiquen riesgos, se reciban nuevas definiciones
y se detecten defectos.

El plan define:

-   Estrategia general y niveles de prueba.
-   Tipos de prueba que se aplicarán.
-   Alcance por componente y proceso.
-   Condiciones para iniciar y cerrar ciclos de prueba.
-   Gestión de casos, datos, resultados, evidencias y defectos.
-   Catálogo inicial de escenarios de prueba.
-   Criterios de priorización y automatización.
-   Trazabilidad con requerimientos funcionales, no funcionales,
    historias de usuario y modelo de datos.
-   Reglas para ampliar y versionar el catálogo.

**Importante:** este documento define qué se debe probar y cómo
administrar las pruebas. No afirma que las pruebas ya se hayan ejecutado
ni que el sistema haya superado alguna validación.

------------------------------------------------------------------------

# 2. Contexto y alcance del proyecto

H-ISP es una plataforma centralizada para la gestión de procesos
comerciales, operativos, técnicos y financieros de las empresas del
grupo COTAS.

La solución considera:

1.  **Corporación ISONET:** aplicación web.
2.  **Backend H-ISP:** API y lógica de negocio compartida.
3.  **Base de datos centralizada:** PostgreSQL, con separación lógica
    multiempresa.
4.  **H-ISP App:** aplicación móvil con capacidad de trabajo sin
    conexión y sincronización posterior.
5.  **Servicios externos:** integraciones que se incorporen y aprueben
    durante el proyecto.

## 2.1 Procesos funcionales de Fase 1

  -----------------------------------------------------------------------
  Código                  Proceso                 Principales elementos
                                                  que se probarán
  ----------------------- ----------------------- -----------------------
  P01                     Gestión de clientes     Registro,
                                                  identificación,
                                                  contactos, direcciones,
                                                  geolocalización,
                                                  múltiples servicios y
                                                  datos técnicos

  P02                     Gestión comercial y     Planes, convenios,
                          contractual             condiciones, contratos,
                                                  etapas, vigencia y
                                                  modificaciones

  P03                     Gestión de proveedores  Proveedores, servicios
                                                  contratados, facturas,
                                                  obligaciones, pagos,
                                                  alquileres de nodos y
                                                  recordatorios

  P04                     Gestión de facturación  Preparación de
                          y emisión de documentos información, recibos,
                                                  facturas e invoices,
                                                  series, correlativos y
                                                  estados

  P05                     Gestión de cobranza     Obligaciones, pagos,
                                                  pagos parciales,
                                                  detracciones,
                                                  rendiciones y saldos

  P06                     Gestión de              Asignaciones, revisión
                          instalaciones y         técnica, instalación,
                          conformidad             mantenimiento, retiro,
                                                  equipos, mediciones,
                                                  evidencias, actas y
                                                  firma
  -----------------------------------------------------------------------

## 2.2 Componentes transversales

-   Autenticación y sesiones.
-   Usuarios, roles y permisos.
-   Acceso por empresa y consultas consolidadas autorizadas.
-   Auditoría y trazabilidad.
-   Catálogos y configuraciones.
-   Tipo de cambio.
-   Notificaciones.
-   Reportes y exportaciones.
-   Gestión de equipos e inventario.
-   Dispositivos móviles y sincronización offline.
-   Seguridad, rendimiento, disponibilidad y recuperación.

## 2.3 Exclusiones y condiciones

Las pruebas de funcionalidades no aprobadas se mantendrán fuera de la
ejecución hasta que exista definición funcional y técnica.

En particular:

-   Las pasarelas de pago y las integraciones bancarias no forman parte
    del alcance confirmado de Fase 1.
-   La facturación electrónica está condicionada a pruebas y revisión de
    la solución/proveedor. Se probará en un ambiente habilitado cuando
    se confirme su implementación.
-   WhatsApp no se considerará una integración disponible hasta validar
    proveedor, mecanismo, autorización, costos y límites.
-   La identificación de equipos se realizará mediante código de barras;
    no se deben crear casos de aceptación basados en QR.
-   La firma del acta es manuscrita capturada en pantalla; no debe
    confundirse con firma digital certificada.
-   La revisión técnica previa y algunos detalles de inventario,
    detracciones y conflictos offline requieren definiciones
    adicionales.

------------------------------------------------------------------------

# 3. Objetivos de calidad

Las pruebas buscarán demostrar que:

1.  Las funcionalidades implementadas cumplen los requerimientos
    aprobados.
2.  Los datos se registran, relacionan, consultan y actualizan de forma
    íntegra.
3.  La separación multiempresa se respeta en la interfaz, API y base de
    datos.
4.  Los permisos se validan en el backend y no dependen exclusivamente
    de la interfaz.
5.  Las operaciones financieras mantienen exactitud, trazabilidad y
    consistencia.
6.  Los documentos conservan numeración, empresa emisora, importes y
    formato aprobados.
7.  La aplicación móvil permite ejecutar los flujos definidos sin
    conexión y sincronizarlos sin duplicar registros.
8.  Los errores se controlan sin pérdida silenciosa de información.
9.  Los cambios nuevos no rompen funcionalidades que ya fueron
    aceptadas.
10. El sistema mantiene características adecuadas de seguridad,
    rendimiento, mantenibilidad y continuidad.

------------------------------------------------------------------------

# 4. Principios de pruebas

## 4.1 Pruebas desde etapas tempranas

Las pruebas no se ejecutarán únicamente al finalizar el desarrollo. Cada
componente se probará desde su implementación:

-   Modelo de datos y migraciones.
-   Funciones de dominio y servicios.
-   Endpoints de API.
-   Interfaz web.
-   Aplicación móvil.
-   Integraciones.
-   Flujos completos.

## 4.2 Trazabilidad

Todo caso de prueba debe vincularse, cuando corresponda, con al menos
uno de estos elementos:

-   Requerimiento funcional (`RF-WEB-xxx`).
-   Requerimiento no funcional (`RNF-WEB-xxx`).
-   Historia de usuario (`HU-TEC-xxx`).
-   Proceso (`P01` a `P06`).
-   Entidad, tabla o regla de base de datos.
-   Defecto o cambio que originó una regresión.

## 4.3 Separación entre requisito confirmado y supuesto

No se aprobará un resultado basándose en una regla que todavía no fue
acordada.

Cada prueba deberá indicar si su resultado esperado se basa en:

-   **Confirmado:** definido por la empresa o aprobado por el proyecto.
-   **Pendiente:** necesita definición funcional.
-   **Propuesto:** control recomendado que requiere aprobación.
-   **Condicionado:** depende de proveedor, infraestructura o
    integración.

Los casos pendientes podrán diseñarse, pero no deben marcarse como
aprobados hasta resolver su regla esperada.

## 4.4 Repetibilidad

Una prueba debe poder repetirse con datos y condiciones controladas. Se
registrarán versión del sistema, ambiente, datos utilizados, pasos,
resultado esperado y resultado obtenido.

## 4.5 Independencia de la interfaz

Las reglas críticas deben probarse también directamente sobre la API y,
cuando corresponda, mediante verificaciones de base de datos. No es
suficiente probar que un botón o pantalla se comporta correctamente.

------------------------------------------------------------------------

# 5. Estrategia y niveles de prueba

## 5.1 Pruebas unitarias

**Objetivo:** validar unidades pequeñas de lógica de negocio de forma
aislada.

**Aplicación:** - Validaciones de campos. - Cálculo de importes y
saldos. - Reglas de estados. - Conversión y aplicación de tipos de
cambio. - Validación de permisos. - Reglas de vencimiento. - Cálculos de
días hábiles cuando el calendario esté definido. - Normalización de
datos. - Transformaciones y funciones auxiliares.

**Responsabilidad:** desarrollador del componente.

**Ejecución:** durante el desarrollo y en cada integración de cambios.

## 5.2 Pruebas de integración

**Objetivo:** comprobar que componentes conectados intercambian
información correctamente.

**Aplicación:** - Backend con PostgreSQL. - Módulos entre sí. - API con
autenticación y autorización. - API con almacenamiento de archivos. -
API con colas de trabajo. - API con servicios externos. - Aplicación
móvil con API. - Emisión documental con numeración y registros
financieros.

**Responsabilidad:** desarrollo y QA.

## 5.3 Pruebas de API

**Objetivo:** validar los contratos HTTP y el comportamiento del backend
sin depender de la interfaz.

Se comprobarán: - Métodos y rutas. - Autenticación. - Autorización por
empresa, módulo, acción y alcance. - Validación de entrada. - Códigos
HTTP. - Estructura de respuesta. - Manejo de errores. - Paginación,
filtros y ordenamiento. - Idempotencia en operaciones que puedan
reintentarse. - Protección contra acceso a registros ajenos. -
Consistencia de datos después de cada operación.

## 5.4 Pruebas de base de datos

**Objetivo:** verificar el modelo relacional y la integridad de los
datos.

Se comprobarán: - Creación y ejecución de migraciones. - Claves
primarias y foráneas. - Restricciones `UNIQUE`, `CHECK` y `NOT NULL`. -
Cardinalidades y relaciones. - Aislamiento entre empresas. - Índices y
consultas. - Transacciones y rollback. - Integridad de saldos y
aplicaciones de pagos. - Correlativos concurrentes. - Históricos y
auditoría. - Compatibilidad de cambios de esquema. - Restauración de
respaldos en pruebas controladas.

No se aceptará que una validación crítica exista únicamente en el
frontend.

## 5.5 Pruebas funcionales

**Objetivo:** comprobar que los flujos de usuario cumplen los
requerimientos funcionales.

Se ejecutarán mediante interfaz web y móvil, según corresponda,
validando escenarios normales, alternativos y de error.

## 5.6 Pruebas de sistema y extremo a extremo (E2E)

**Objetivo:** validar procesos completos desde el inicio hasta el
resultado final.

Ejemplos: - Registrar cliente → asociar servicio → registrar contrato. -
Registrar proveedor → registrar servicio contratado → registrar
obligación → registrar pago. - Preparar documento → emitir documento →
generar obligación → registrar pago → actualizar saldo. - Asignar
intervención → ejecutar instalación → registrar evidencias → completar
acta → capturar firma → sincronizar. - Crear usuario → asignar empresa y
rol → comprobar acceso permitido y denegado.

## 5.7 Pruebas de regresión

**Objetivo:** verificar que una modificación no afecte funciones
previamente validadas.

Se ejecutarán después de: - Cambios en el modelo de datos. - Cambios de
permisos. - Modificaciones de reglas financieras. - Cambios de API. -
Cambios de interfaz. - Actualizaciones de dependencias. - Correcciones
de defectos. - Nuevas funcionalidades que compartan componentes.

## 5.8 Pruebas de aceptación de usuario (UAT)

**Objetivo:** obtener validación de los responsables de COTAS sobre los
flujos implementados.

Se utilizarán: - Casos basados en procesos reales. - Datos de prueba
aprobados. - Formatos empresariales vigentes. - Criterios de aceptación
previamente acordados. - Registro de observaciones y aprobación.

La aprobación técnica de QA no sustituye la aceptación funcional del
responsable de negocio.

------------------------------------------------------------------------

# 6. Tipos de prueba transversales

## 6.1 Pruebas positivas

Comprueban que una operación válida se complete correctamente.

Ejemplo: registrar un cliente con los datos obligatorios y asociarlo a
una empresa autorizada.

## 6.2 Pruebas negativas

Comprueban que una operación inválida sea rechazada de forma controlada.

Ejemplo: intentar guardar un cliente sin correo electrónico cuando el
campo es obligatorio.

## 6.3 Pruebas de límites y valores extremos

Comprueban límites permitidos y condiciones especiales.

Ejemplos: - Importe cero. - Importe máximo permitido. - Texto en
longitud límite. - Fecha de vencimiento igual a la fecha actual. -
Registro sin código de barras. - Velocidad o potencia fuera de rangos
que posteriormente se definan.

## 6.4 Pruebas de concurrencia

Comprueban el comportamiento cuando varios usuarios realizan operaciones
simultáneas.

Casos relevantes: - Dos usuarios emiten documentos de la misma serie. -
Dos usuarios registran pagos sobre una misma obligación. - Dos usuarios
modifican el mismo registro. - Varios técnicos sincronizan operaciones
en paralelo.

## 6.5 Pruebas de seguridad

Incluyen, según el riesgo y alcance aprobado: - Autenticación y gestión
de sesión. - Autorización y escalamiento de privilegios. - Acceso
directo a endpoints. - Aislamiento multiempresa. - Validación de
entradas. - Inyección SQL y otras inyecciones. - XSS y CSRF cuando
corresponda a la arquitectura. - Protección de secretos. - Exposición de
datos sensibles. - Manipulación de identificadores. - Rate limiting y
controles contra abuso. - Revisión de dependencias y configuración.

## 6.6 Pruebas de rendimiento

Evalúan: - Tiempo de respuesta. - Consultas de listados. - Filtros y
reportes. - Operaciones financieras. - Generación de documentos. -
Sincronización móvil. - Concurrencia de usuarios.

Los umbrales de aceptación deberán aprobarse antes de ejecutar una
prueba formal de rendimiento. No se fijan tiempos o cantidades de
usuarios sin conocer infraestructura y carga esperada.

## 6.7 Pruebas de disponibilidad y recuperación

Evalúan: - Reinicio controlado de servicios. - Pérdida temporal de
conexión con la base de datos. - Interrupción de integraciones. -
Reintentos. - Recuperación de procesos. - Respaldo y restauración. -
Consistencia después de una interrupción.

Los objetivos RPO, RTO y disponibilidad deben definirse con el
responsable de infraestructura.

## 6.8 Pruebas de compatibilidad y usabilidad

Se validarán: - Navegadores aprobados. - Resoluciones y tamaños de
pantalla. - Formularios y validaciones. - Navegación y jerarquía
visual. - Mensajes de error. - Accesibilidad básica. - Teclado y cámara
en dispositivos móviles. - Persistencia de datos al cambiar de pantalla
o perder conexión.

## 6.9 Pruebas de privacidad y manejo de archivos

Se comprobará: - Acceso autorizado a fotografías y firmas. - Protección
de URLs o referencias de archivos. - Validación de tipo y tamaño de
archivo. - Rechazo de archivos no permitidos. - Metadatos y relación con
la intervención. - Protección de datos personales y ubicación. -
Política de retención aprobada.

------------------------------------------------------------------------

# 7. Estrategia de pruebas de base de datos

La base de datos debe probarse como un componente crítico y no solo como
almacenamiento.

## 7.1 Migraciones

-   Aplicar todas las migraciones desde una base vacía.
-   Aplicar migraciones sobre una versión anterior con datos de prueba.
-   Comprobar que no se pierdan registros.
-   Comprobar que las restricciones nuevas no invaliden datos
    existentes.
-   Verificar rollback cuando la estrategia de migración lo permita.
-   Verificar que el esquema resultante coincide con el modelo esperado.

## 7.2 Integridad referencial

-   Rechazar referencias a empresas inexistentes.
-   Rechazar servicios asociados a cuentas de cliente inexistentes.
-   Rechazar pagos aplicados a obligaciones inexistentes.
-   Rechazar intervenciones asociadas a servicios inexistentes.
-   Impedir relaciones entre registros de empresas distintas cuando el
    negocio no lo permita.
-   Verificar políticas de borrado y actualización de claves.

## 7.3 Integridad financiera

-   No permitir importes inválidos.
-   No permitir que las aplicaciones superen el importe disponible del
    pago.
-   No permitir que una aplicación supere el saldo pendiente de una
    obligación.
-   Mantener consistencia entre importe original, aplicaciones y saldo.
-   Conservar el tipo de cambio aplicado a la operación.
-   Evitar el uso de tipos de punto flotante para importes monetarios.
-   Proteger correlativos contra duplicidad en concurrencia.
-   Mantener trazabilidad de anulaciones y correcciones.

Las fórmulas de detracción y ciertas reglas contables permanecen
pendientes de validación; sus casos se mantendrán bloqueados hasta su
aprobación.

## 7.4 Multiempresa en datos

-   Verificar que cada registro empresarial tenga la empresa correcta.
-   Comprobar consultas por empresa.
-   Comprobar consultas consolidadas autorizadas.
-   Comprobar que los filtros no puedan manipularse para recuperar
    registros de otra empresa.
-   Verificar que las FK y restricciones no permitan relaciones
    empresariales inconsistentes.

## 7.5 Evolución del esquema

-   Agregar una columna nullable y comprobar compatibilidad.
-   Agregar una tabla y comprobar que módulos existentes continúan
    operando.
-   Agregar un valor de catálogo sin modificar código innecesariamente.
-   Cambiar una relación mediante migración controlada.
-   Verificar que las versiones de backend y base de datos sean
    compatibles durante despliegues graduales.

------------------------------------------------------------------------

# 8. Estrategia de pruebas multiempresa

El aislamiento multiempresa es un requisito crítico.

Se utilizará como mínimo un conjunto de datos controlado con cuatro
empresas de prueba (`COMPANY_A`, `COMPANY_B`, `COMPANY_C`, `COMPANY_D`)
y usuarios con distintos alcances.

Escenarios de autorización:

  -----------------------------------------------------------------------
  Usuario de prueba                   Alcance esperado
  ----------------------------------- -----------------------------------
  Administrador general autorizado    Acceso a las empresas que tenga
                                      asignadas, incluida consulta
                                      consolidada si cuenta con permiso

  Administrador de una empresa        Acceso solo a la empresa asignada y
                                      a las acciones autorizadas

  Operador                            Acceso limitado por empresa,
                                      módulo, acción y alcance de
                                      registros

  Técnico                             Acceso a información técnica y
                                      tareas autorizadas, sin exposición
                                      de información administrativa o
                                      financiera no permitida

  Usuario desactivado                 Sin acceso a operaciones protegidas
  -----------------------------------------------------------------------

Se probarán accesos desde: - Menús y pantallas. - Endpoints API. -
Consultas con identificadores manipulados. - Exportaciones. -
Reportes. - Operaciones de creación y actualización. - Consultas
consolidadas.

**Criterio crítico:** una solicitud no autorizada debe ser rechazada
aunque el usuario conozca el identificador de un registro de otra
empresa.

------------------------------------------------------------------------

# 9. Estrategia de pruebas móviles y funcionamiento offline

La aplicación H-ISP App requiere pruebas específicas por operar con
conectividad intermitente.

## 9.1 Acceso y dispositivo

-   Inicio de sesión válido e inválido.
-   Validación del perfil y permisos.
-   Dispositivo vinculado y dispositivo no vinculado.
-   Desvinculación autorizada.
-   Acceso desde dispositivo revocado.
-   Sesión expirada.
-   Cierre de sesión con operaciones pendientes.

## 9.2 Operación técnica

-   Consulta de servicios autorizados.
-   Visualización del tipo de servicio y plan.
-   Consulta de información técnica permitida.
-   Ocultamiento de información administrativa y financiera.
-   Lectura de código de barras.
-   Identificación de equipo.
-   Registro manual de equipo no encontrado o sin código.
-   Instalación, mantenimiento y retiro.
-   Registro de mediciones y observaciones.
-   Evidencias antes/después.
-   Acta y firma manuscrita.

## 9.3 Offline

-   Descargar información autorizada antes de perder conexión.
-   Consultar información descargada sin conexión.
-   Registrar instalación sin conexión.
-   Registrar mantenimiento sin conexión.
-   Capturar firma y evidencias sin conexión.
-   Cerrar y volver a abrir la aplicación conservando pendientes.
-   Recuperar conectividad.
-   Reintentar sincronización.
-   Evitar duplicados por reintento.
-   Mostrar estado de sincronización.
-   Manejar errores parciales.
-   Detectar conflictos.

**Bloqueo funcional:** no debe definirse ni probarse como regla final la
precedencia de conflictos hasta determinar qué versión prevalece y en
qué tipos de datos. Los casos técnicos de detección de conflicto sí
pueden prepararse.

## 9.4 Dispositivos y permisos del sistema operativo

Se comprobarán: - Permiso de cámara. - Permiso de ubicación, si está
habilitado. - Almacenamiento local. - Comportamiento al revocar
permisos. - Restricciones de batería y ejecución en segundo plano. -
Compatibilidad con versiones Android definidas para el proyecto.

------------------------------------------------------------------------

# 10. Ambientes de prueba

Se propone separar ambientes para evitar que las pruebas alteren
información real.

  -----------------------------------------------------------------------
  Ambiente                Propósito               Datos
  ----------------------- ----------------------- -----------------------
  Desarrollo              Pruebas unitarias e     Datos sintéticos
                          integración temprana    

  QA / Testing            Ejecución formal de     Datos de prueba
                          casos y regresión       controlados

  UAT / Preproducción     Validación con          Datos ficticios o
                          responsables de negocio anonimizados

  Producción              Operación real y        Datos reales
                          monitoreo; pruebas      
                          controladas únicamente  
                          con autorización        
  -----------------------------------------------------------------------

## 10.1 Reglas de los ambientes

-   No utilizar datos reales sensibles en desarrollo o QA sin
    autorización y anonimización.
-   No conectar pruebas automatizadas destructivas a producción.
-   Mantener configuraciones y secretos separados por ambiente.
-   Usar proveedores sandbox cuando estén disponibles.
-   Registrar versión de aplicación, backend, esquema de base de datos y
    configuración.
-   Restaurar o preparar datos de prueba de forma repetible.
-   Proteger las evidencias de QA que contengan datos personales.

------------------------------------------------------------------------

# 11. Datos de prueba

Los datos de prueba deberán ser sintéticos y reproducibles.

## 11.1 Conjunto inicial recomendado

-   Cuatro empresas de prueba.
-   Usuarios con permisos globales y restringidos.
-   Clientes domésticos y corporativos.
-   Clientes con uno y varios servicios.
-   Clientes asociados a distintas empresas.
-   Planes con precios en PEN y USD.
-   Contratos con diferentes fechas y etapas.
-   Proveedores con varios servicios contratados.
-   Facturas de proveedores con vencimientos y pagos.
-   Documentos comerciales de distintos tipos.
-   Obligaciones pendientes, pagadas parcialmente y canceladas.
-   Pagos por cuenta bancaria, Yape, efectivo y cheque.
-   Equipos con código de barras, serie y equipos sin código.
-   Intervenciones de instalación, mantenimiento y retiro.
-   Actas con y sin observaciones.
-   Fotografías y firmas de prueba.
-   Dispositivos vinculados y revocados.
-   Operaciones móviles pendientes de sincronización.

## 11.2 Datos inválidos y límites

Preparar casos con: - Correo vacío o con formato inválido. - Documento
de identidad duplicado según regla aprobada. - Código de servicio
repetido dentro del mismo alcance. - Fechas inconsistentes. - Importes
negativos. - Importes con decimales y redondeos. - Moneda no
permitida. - FK inexistente. - Empresa no autorizada. - Código de barras
duplicado. - Archivo de tipo no permitido. - Datos de texto en
longitudes límite.

No se deben utilizar datos personales reales para construir casos
negativos.

------------------------------------------------------------------------

# 12. Gestión de casos de prueba

Cada caso de prueba debe tener un identificador único y estable.

## 12.1 Convención de identificadores

  Prefijo      Categoría
  ------------ -------------------------------
  `TC-AUTH`    Autenticación y sesiones
  `TC-USER`    Usuarios y permisos
  `TC-MULTI`   Multiempresa
  `TC-DB`      Base de datos
  `TC-CUST`    Clientes
  `TC-COMM`    Comercial y contratos
  `TC-SUPP`    Proveedores
  `TC-FX`      Tipo de cambio
  `TC-BILL`    Facturación y documentos
  `TC-COLL`    Cobranza
  `TC-EQ`      Equipos e inventario
  `TC-TECH`    Instalaciones y mantenimiento
  `TC-ACT`     Actas y firmas
  `TC-MOB`     Aplicación móvil
  `TC-SYNC`    Sincronización
  `TC-NOTIF`   Notificaciones
  `TC-SEC`     Seguridad
  `TC-PERF`    Rendimiento
  `TC-REC`     Recuperación
  `TC-E2E`     Pruebas extremo a extremo

## 12.2 Prioridad

  -----------------------------------------------------------------------
  Prioridad                           Criterio
  ----------------------------------- -----------------------------------
  P0 --- Crítica                      Riesgo de exposición de datos,
                                      acceso cruzado, pérdida de
                                      información, corrupción financiera
                                      o bloqueo total

  P1 --- Alta                         Funcionalidad central de Fase 1,
                                      errores de permisos, emisión,
                                      pagos, sincronización o
                                      intervención

  P2 --- Media                        Funcionalidad importante con
                                      alternativa operativa o impacto
                                      limitado

  P3 --- Baja                         Detalles visuales o comportamientos
                                      secundarios sin impacto crítico
  -----------------------------------------------------------------------

## 12.3 Estados de un caso

-   `DRAFT`: redactado, aún no revisado.
-   `READY`: precondiciones y resultado esperado definidos.
-   `BLOCKED`: no ejecutable por dependencia o definición pendiente.
-   `PASS`: ejecutado y aprobado.
-   `FAIL`: ejecutado y fallido.
-   `INCONCLUSIVE`: no se obtuvo resultado concluyente.
-   `NOT_RUN`: todavía no ejecutado.
-   `DEPRECATED`: retirado por cambio aprobado.

Un caso `BLOCKED` no debe contarse como aprobado ni como fallido.

## 12.4 Plantilla obligatoria de caso de prueba

``` markdown
### TC-XXXX-NNN — Nombre del caso

- **Módulo:**
- **Proceso:**
- **Tipo de prueba:**
- **Prioridad:**
- **Estado:**
- **Requerimiento relacionado:**
- **Historia de usuario relacionada:**
- **Tabla/entidad relacionada:**
- **Ambiente:**
- **Versión probada:**
- **Responsable:**

**Objetivo:**
Qué se desea validar.

**Precondiciones:**
Condiciones necesarias antes de ejecutar.

**Datos de prueba:**
Datos sintéticos que se utilizarán.

**Pasos:**
1. Acción.
2. Acción.
3. Acción.

**Resultado esperado:**
Comportamiento que debe cumplirse.

**Resultado obtenido:**
Completar durante la ejecución.

**Evidencia:**
Captura, respuesta API, consulta controlada, log o archivo.

**Observaciones:**
Anotaciones y defectos relacionados.
```

------------------------------------------------------------------------

# 13. Catálogo inicial de casos de prueba

Los casos siguientes constituyen la primera línea base del catálogo. Se
ampliarán cuando se implementen los módulos y se cierren las
definiciones pendientes.

## 13.1 Autenticación y sesiones

### TC-AUTH-001 --- Inicio de sesión con credenciales válidas

-   **Prioridad:** P1
-   **Tipo:** Funcional / API
-   **Precondición:** usuario activo con credenciales válidas.
-   **Pasos:** ingresar credenciales y completar la verificación
    requerida.
-   **Resultado esperado:** se autentica al usuario y se crea una sesión
    válida con sus permisos.

### TC-AUTH-002 --- Inicio de sesión con contraseña incorrecta

-   **Prioridad:** P1
-   **Tipo:** Negativa / Seguridad
-   **Pasos:** ingresar correo válido y contraseña incorrecta.
-   **Resultado esperado:** acceso denegado; no se exponen detalles que
    permitan descubrir credenciales.

### TC-AUTH-003 --- Acceso de usuario desactivado

-   **Prioridad:** P1
-   **Tipo:** Seguridad
-   **Pasos:** intentar iniciar sesión con una cuenta desactivada.
-   **Resultado esperado:** el sistema rechaza el acceso.

### TC-AUTH-004 --- Expiración de sesión por inactividad

-   **Prioridad:** P1
-   **Tipo:** Funcional / Seguridad
-   **Precondición:** sesión activa.
-   **Pasos:** permanecer sin actividad durante el periodo configurado
    de tres minutos e intentar una operación protegida.
-   **Resultado esperado:** sesión expirada y operación protegida
    rechazada.
-   **Nota:** definir previamente cómo se mide actividad y el
    comportamiento de advertencia.

### TC-AUTH-005 --- Código de verificación vencido o inválido

-   **Prioridad:** P1
-   **Tipo:** Seguridad
-   **Resultado esperado:** código rechazado.
-   **Estado:** bloqueado hasta definir canal, vigencia y política de
    intentos.

### TC-AUTH-006 --- Acceso directo a ruta protegida sin autenticación

-   **Prioridad:** P0
-   **Tipo:** Seguridad / API
-   **Pasos:** invocar una ruta privada sin token o sesión válida.
-   **Resultado esperado:** solicitud rechazada sin revelar información
    protegida.

## 13.2 Usuarios, roles y permisos

### TC-USER-001 --- Crear usuario con datos válidos

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** usuario creado con estado inicial y datos
    persistidos correctamente.

### TC-USER-002 --- Asignar más de un rol al mismo usuario

-   **Prioridad:** P1
-   **Tipo:** Funcional / Integración
-   **Resultado esperado:** el sistema conserva las asignaciones
    permitidas y aplica la combinación de permisos según la política
    aprobada.

### TC-USER-003 --- Intentar asignar una empresa no autorizada

-   **Prioridad:** P0
-   **Tipo:** Seguridad / Multiempresa
-   **Resultado esperado:** operación rechazada por backend.

### TC-USER-004 --- Operación no permitida por rol

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Pasos:** usuario sin permiso invoca directamente el endpoint de
    modificación.
-   **Resultado esperado:** backend deniega la operación aunque la
    interfaz no muestre el botón.

### TC-USER-005 --- Administrador intenta modificar configuración reservada al Administrador general

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** acceso denegado y evento auditable.

### TC-USER-006 --- Usuario consulta un campo sensible sin autorización

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** el campo se omite o la operación se deniega
    de acuerdo con la política aprobada; no debe filtrarse por API o
    exportación.

## 13.3 Multiempresa

### TC-MULTI-001 --- Consultar registros de la empresa autorizada

-   **Prioridad:** P0
-   **Tipo:** Funcional / Seguridad
-   **Resultado esperado:** se muestran únicamente los registros dentro
    del alcance del usuario.

### TC-MULTI-002 --- Intentar consultar registro de otra empresa manipulando el ID

-   **Prioridad:** P0
-   **Tipo:** Seguridad / API
-   **Resultado esperado:** acceso denegado o respuesta sin datos, según
    contrato de API aprobado.

### TC-MULTI-003 --- Crear registro con empresa no autorizada

-   **Prioridad:** P0
-   **Tipo:** Seguridad / Integración
-   **Resultado esperado:** el backend rechaza la creación.

### TC-MULTI-004 --- Consulta consolidada con permiso

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** se muestran datos de las empresas
    autorizadas, identificando la empresa de origen.

### TC-MULTI-005 --- Consulta consolidada sin permiso

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** acceso denegado; no se devuelven registros
    de otras empresas.

### TC-MULTI-006 --- Exportación respeta el filtro empresarial

-   **Prioridad:** P0
-   **Tipo:** Seguridad / Funcional
-   **Resultado esperado:** el archivo exportado contiene exclusivamente
    los registros autorizados.

## 13.4 Base de datos y migraciones

### TC-DB-001 --- Instalar esquema desde una base vacía

-   **Prioridad:** P1
-   **Tipo:** Base de datos / Integración
-   **Resultado esperado:** todas las migraciones se aplican y se crean
    las estructuras esperadas.

### TC-DB-002 --- Rechazar clave foránea inexistente

-   **Prioridad:** P1
-   **Tipo:** Integridad
-   **Resultado esperado:** la base de datos rechaza el registro
    huérfano.

### TC-DB-003 --- Rechazar duplicidad de clave única

-   **Prioridad:** P1
-   **Tipo:** Integridad
-   **Resultado esperado:** se rechaza la duplicidad conforme al alcance
    de unicidad aprobado.

### TC-DB-004 --- Impedir relación entre registros de empresas incompatibles

-   **Prioridad:** P0
-   **Tipo:** Integridad / Multiempresa
-   **Resultado esperado:** la operación no permite vincular registros
    que pertenecen a empresas incompatibles.

### TC-DB-005 --- Agregar columna mediante migración aditiva

-   **Prioridad:** P1
-   **Tipo:** Migración / Regresión
-   **Resultado esperado:** la migración se aplica sin pérdida de datos
    y la aplicación sigue operativa.

### TC-DB-006 --- Conservar registros históricos al modificar una condición

-   **Prioridad:** P1
-   **Tipo:** Integridad
-   **Resultado esperado:** el cambio no altera operaciones históricas
    que deben conservar su valor original.

### TC-DB-007 --- Rollback de transacción fallida

-   **Prioridad:** P1
-   **Tipo:** Integración / Base de datos
-   **Resultado esperado:** una operación compuesta fallida no deja
    datos parciales inconsistentes.

## 13.5 P01 --- Clientes

### TC-CUST-001 --- Registrar cliente doméstico con datos válidos

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** cliente y cuenta empresarial registrados
    correctamente.

### TC-CUST-002 --- Registrar cliente corporativo con datos válidos

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** cliente corporativo registrado con
    identificación y datos correspondientes.

### TC-CUST-003 --- Intentar registrar cliente sin correo electrónico

-   **Prioridad:** P1
-   **Tipo:** Negativa
-   **Resultado esperado:** el sistema impide guardar el registro.

### TC-CUST-004 --- Asociar varios servicios al mismo cliente

-   **Prioridad:** P1
-   **Tipo:** Funcional / Integración
-   **Resultado esperado:** el cliente conserva múltiples servicios sin
    duplicar indebidamente su registro maestro.

### TC-CUST-005 --- Registrar dirección con coordenadas

-   **Prioridad:** P2
-   **Tipo:** Funcional
-   **Resultado esperado:** dirección y coordenadas se almacenan
    correctamente.

### TC-CUST-006 --- Consultar datos de router sin permiso

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** IP y contraseña no se exponen a usuarios no
    autorizados.

### TC-CUST-007 --- Registrar cliente asociado a una empresa distinta

-   **Prioridad:** P0
-   **Tipo:** Multiempresa
-   **Resultado esperado:** el backend valida la empresa y rechaza una
    asociación no autorizada.

## 13.6 P02 --- Gestión comercial y contractual

### TC-COMM-001 --- Registrar plan comercial

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** plan creado con sus datos y estado.

### TC-COMM-002 --- Modificar precio conservando histórico

-   **Prioridad:** P1
-   **Tipo:** Integridad / Regresión
-   **Resultado esperado:** el nuevo precio aplica desde su vigencia y
    las operaciones anteriores conservan el importe utilizado.

### TC-COMM-003 --- Asociar contrato a varios servicios

-   **Prioridad:** P1
-   **Tipo:** Integración
-   **Resultado esperado:** se conservan todas las asociaciones válidas.

### TC-COMM-004 --- Registrar plazo de instalación en días hábiles

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** se almacena el plazo definido para el
    contrato.
-   **Estado:** cálculo de fecha límite pendiente de calendario y reglas
    de feriados.

### TC-COMM-005 --- Cambiar etapa contractual y conservar historial

-   **Prioridad:** P1
-   **Tipo:** Funcional / Auditoría
-   **Resultado esperado:** se registra etapa, fecha, usuario y
    transición.

### TC-COMM-006 --- Modificar condiciones contractuales

-   **Prioridad:** P1
-   **Tipo:** Funcional / Auditoría
-   **Resultado esperado:** se conservan valores anteriores, nuevos y
    fecha efectiva.

## 13.7 P03 --- Proveedores

### TC-SUPP-001 --- Registrar proveedor

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** proveedor registrado con los datos
    obligatorios del formato aprobado.

### TC-SUPP-002 --- Registrar servicio contratado

-   **Prioridad:** P1
-   **Tipo:** Funcional / Integración
-   **Resultado esperado:** servicio asociado al proveedor y empresa
    contratante.

### TC-SUPP-003 --- Modificar condición de servicio contratado

-   **Prioridad:** P1
-   **Tipo:** Funcional / Auditoría
-   **Resultado esperado:** modificación registrada con vigencia e
    histórico.

### TC-SUPP-004 --- Registrar factura de proveedor

-   **Prioridad:** P1
-   **Tipo:** Funcional / Integridad
-   **Resultado esperado:** obligación registrada con proveedor,
    empresa, número, fechas, moneda e importes.

### TC-SUPP-005 --- Registrar pago parcial a proveedor

-   **Prioridad:** P1
-   **Tipo:** Financiera
-   **Resultado esperado:** el pago se aplica por el importe registrado
    y el saldo se calcula de acuerdo con la regla aprobada.

### TC-SUPP-006 --- Filtrar pagos por periodo y quincena

-   **Prioridad:** P2
-   **Tipo:** Funcional
-   **Resultado esperado:** resultados corresponden al año, mes, semana
    y clasificación de quincena seleccionados.

### TC-SUPP-007 --- Registrar alquiler de nodo

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** alquiler vinculado a la empresa y
    referencias disponibles.

## 13.8 Tipo de cambio

### TC-FX-001 --- Registrar tipo de cambio consultado

-   **Prioridad:** P1
-   **Tipo:** Integración
-   **Resultado esperado:** se almacena la tasa, fuente, fecha de
    referencia y fecha de consulta.

### TC-FX-002 --- Conservar tipo de cambio histórico de operación

-   **Prioridad:** P0
-   **Tipo:** Integridad financiera
-   **Resultado esperado:** modificar la tasa vigente no altera
    operaciones pasadas.

### TC-FX-003 --- Intentar consultar fuente externa no disponible

-   **Prioridad:** P1
-   **Tipo:** Resiliencia / Integración
-   **Resultado esperado:** el sistema informa el fallo y aplica
    únicamente la política de contingencia aprobada.
-   **Estado:** bloqueado hasta definir comportamiento ante
    indisponibilidad de SUNAT.

### TC-FX-004 --- Operar con moneda no habilitada

-   **Prioridad:** P1
-   **Tipo:** Negativa
-   **Resultado esperado:** el sistema rechaza una moneda no autorizada.

## 13.9 P04 --- Facturación y documentos

### TC-BILL-001 --- Preparar información de facturación

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** se recuperan cliente, servicio, periodo,
    plan, importes y conceptos aplicables.

### TC-BILL-002 --- Emitir documento con serie autorizada

-   **Prioridad:** P0
-   **Tipo:** Funcional / Integridad
-   **Resultado esperado:** documento vinculado a la empresa y serie
    correctas, con número único.

### TC-BILL-003 --- Emitir documentos concurrentemente

-   **Prioridad:** P0
-   **Tipo:** Concurrencia
-   **Resultado esperado:** no se generan correlativos duplicados.

### TC-BILL-004 --- Intentar emitir documento sin datos obligatorios

-   **Prioridad:** P1
-   **Tipo:** Negativa
-   **Resultado esperado:** emisión rechazada y errores identificados.

### TC-BILL-005 --- Verificar cálculo de total del documento

-   **Prioridad:** P0
-   **Tipo:** Financiera
-   **Resultado esperado:** subtotal, descuentos, impuestos y total
    coinciden con la regla aprobada y los datos de prueba.

### TC-BILL-006 --- Generar documento respetando formato empresarial

-   **Prioridad:** P1
-   **Tipo:** Visual / Funcional
-   **Resultado esperado:** estructura, campos, formato y presentación
    corresponden al modelo aprobado.

### TC-BILL-007 --- Anular o corregir documento

-   **Prioridad:** P1
-   **Tipo:** Funcional / Auditoría
-   **Resultado esperado:** se ejecuta únicamente el procedimiento
    aprobado y se conserva trazabilidad.
-   **Estado:** reglas específicas pendientes.

### TC-BILL-008 --- Probar integración de facturación electrónica

-   **Prioridad:** P1
-   **Tipo:** Integración
-   **Resultado esperado:** solicitud, respuesta, estado y errores se
    procesan conforme al proveedor y ambiente de pruebas.
-   **Estado:** condicionado a selección y habilitación del proveedor.

## 13.10 P05 --- Cobranza

### TC-COLL-001 --- Consultar obligaciones pendientes

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** se muestran obligaciones con saldo pendiente
    dentro del alcance autorizado.

### TC-COLL-002 --- Registrar pago completo

-   **Prioridad:** P0
-   **Tipo:** Financiera
-   **Resultado esperado:** el pago se aplica y la obligación queda
    cancelada cuando el importe cubre el saldo.

### TC-COLL-003 --- Registrar pago parcial

-   **Prioridad:** P0
-   **Tipo:** Financiera
-   **Datos de ejemplo:** obligación de S/ 246.00 y pago de S/ 100.00.
-   **Resultado esperado:** saldo pendiente de S/ 146.00, si esa es la
    regla confirmada para el escenario.

### TC-COLL-004 --- Impedir aplicación superior al saldo

-   **Prioridad:** P0
-   **Tipo:** Negativa / Financiera
-   **Resultado esperado:** el backend rechaza la aplicación que excede
    el saldo.

### TC-COLL-005 --- Registrar pago con medio permitido

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** el pago conserva el medio seleccionado entre
    los habilitados.

### TC-COLL-006 --- Evitar duplicidad de pago por reintento

-   **Prioridad:** P0
-   **Tipo:** Integridad / Idempotencia
-   **Resultado esperado:** una misma operación reintentada no duplica
    el pago.

### TC-COLL-007 --- Registrar detracción

-   **Prioridad:** P1
-   **Tipo:** Financiera
-   **Estado:** bloqueado hasta validar porcentaje, base, moneda,
    cálculo y tratamiento contable.

### TC-COLL-008 --- Registrar rendición de recaudación

-   **Prioridad:** P1
-   **Tipo:** Funcional / Auditoría
-   **Resultado esperado:** rendición asociada al responsable y a los
    pagos incluidos según flujo aprobado.

## 13.11 Equipos e inventario

### TC-EQ-001 --- Registrar equipo con código de barras

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** equipo identificado y código almacenado
    según regla de unicidad.

### TC-EQ-002 --- Buscar equipo mediante código de barras

-   **Prioridad:** P1
-   **Tipo:** Integración / Móvil
-   **Resultado esperado:** se recupera el equipo correcto.

### TC-EQ-003 --- Registrar equipo sin código de barras

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** el registro manual se permite conforme a la
    política aprobada y queda identificable.

### TC-EQ-004 --- Rechazar código duplicado dentro del alcance definido

-   **Prioridad:** P1
-   **Tipo:** Integridad
-   **Resultado esperado:** se rechaza duplicidad conforme a la regla de
    unicidad aprobada.

### TC-EQ-005 --- Asociar equipo a servicio y conservar historial

-   **Prioridad:** P1
-   **Tipo:** Integración
-   **Resultado esperado:** se registra asignación y posterior retiro
    sin perder historial.

## 13.12 P06 --- Intervenciones, actas y firmas

### TC-TECH-001 --- Crear intervención de instalación

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** intervención asociada al servicio y empresa
    correctos.

### TC-TECH-002 --- Crear intervención de mantenimiento

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** intervención registrada con tipo
    mantenimiento.

### TC-TECH-003 --- Registrar retiro de equipo

-   **Prioridad:** P1
-   **Tipo:** Funcional / Integridad
-   **Resultado esperado:** retiro asociado al equipo, servicio e
    intervención, conservando historial.

### TC-TECH-004 --- Técnico consulta servicio asignado

-   **Prioridad:** P1
-   **Tipo:** Autorización
-   **Resultado esperado:** el técnico accede solo a los servicios
    autorizados.

### TC-TECH-005 --- Técnico intenta consultar servicio no asignado

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** acceso denegado según el alcance de
    permisos.

### TC-TECH-006 --- Registrar mediciones y observaciones

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** valores, unidades, fecha y observaciones
    quedan asociados a la intervención.

### TC-ACT-001 --- Completar acta con datos válidos

-   **Prioridad:** P1
-   **Tipo:** Funcional
-   **Resultado esperado:** acta asociada a intervención y datos
    obligatorios validados.

### TC-ACT-002 --- Impedir generación de acta incompleta

-   **Prioridad:** P1
-   **Tipo:** Negativa
-   **Resultado esperado:** se identifican los campos obligatorios
    faltantes.

### TC-ACT-003 --- Capturar firma manuscrita

-   **Prioridad:** P1
-   **Tipo:** Funcional / Móvil
-   **Resultado esperado:** firma almacenada como evidencia vinculada al
    acta.

### TC-ACT-004 --- Generar acta PDF

-   **Prioridad:** P1
-   **Tipo:** Documento / Integración
-   **Resultado esperado:** PDF generado con los datos y formato
    aprobados.

### TC-ACT-005 --- Proteger acceso a firma y evidencias

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** solo usuarios autorizados pueden consultar
    los archivos.

## 13.13 Aplicación móvil y sincronización

### TC-MOB-001 --- Vincular dispositivo autorizado

-   **Prioridad:** P1
-   **Tipo:** Funcional / Seguridad
-   **Resultado esperado:** dispositivo vinculado a la cuenta.

### TC-MOB-002 --- Bloquear dispositivo desvinculado

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** dispositivo revocado no puede realizar
    operaciones protegidas.

### TC-MOB-003 --- Consultar información previamente descargada sin conexión

-   **Prioridad:** P1
-   **Tipo:** Offline
-   **Resultado esperado:** la aplicación muestra la información local
    permitida.

### TC-MOB-004 --- Registrar intervención sin conexión

-   **Prioridad:** P0
-   **Tipo:** Offline / Funcional
-   **Resultado esperado:** registro guardado localmente y marcado como
    pendiente de sincronización.

### TC-MOB-005 --- Conservar pendientes después de cerrar la aplicación

-   **Prioridad:** P0
-   **Tipo:** Persistencia móvil
-   **Resultado esperado:** registros locales permanecen disponibles al
    reabrir la aplicación.

### TC-SYNC-001 --- Sincronizar operación pendiente

-   **Prioridad:** P0
-   **Tipo:** Integración
-   **Resultado esperado:** backend confirma recepción y la aplicación
    actualiza el estado.

### TC-SYNC-002 --- Reintentar sincronización sin duplicar

-   **Prioridad:** P0
-   **Tipo:** Idempotencia
-   **Resultado esperado:** reintentos de la misma operación no crean
    registros duplicados.

### TC-SYNC-003 --- Manejar error parcial de sincronización

-   **Prioridad:** P1
-   **Tipo:** Resiliencia
-   **Resultado esperado:** operaciones aceptadas y rechazadas se
    identifican individualmente, sin perder pendientes.

### TC-SYNC-004 --- Detectar conflicto entre versión local y servidor

-   **Prioridad:** P1
-   **Tipo:** Integridad
-   **Resultado esperado:** el conflicto se detecta y registra.
-   **Nota:** la resolución automática permanece bloqueada hasta aprobar
    la política de precedencia.

### TC-SYNC-005 --- Sincronizar evidencias, actas y firmas

-   **Prioridad:** P1
-   **Tipo:** Integración / Archivos
-   **Resultado esperado:** archivos y metadatos quedan asociados a la
    intervención correcta y se confirma su recepción.

## 13.14 Auditoría y notificaciones

### TC-NOTIF-001 --- Registrar cambio auditable

-   **Prioridad:** P1
-   **Tipo:** Auditoría
-   **Resultado esperado:** se conserva usuario, fecha, acción y entidad
    afectada.

### TC-NOTIF-002 --- Impedir modificación de auditoría por usuario ordinario

-   **Prioridad:** P0
-   **Tipo:** Seguridad
-   **Resultado esperado:** operación denegada.

### TC-NOTIF-003 --- Programar notificación de vencimiento

-   **Prioridad:** P2
-   **Tipo:** Funcional
-   **Resultado esperado:** regla y fecha de programación coinciden con
    configuración aprobada.

### TC-NOTIF-004 --- Manejar fallo del canal de notificación

-   **Prioridad:** P2
-   **Tipo:** Resiliencia / Integración
-   **Resultado esperado:** el error queda registrado y el reintento
    sigue la política aprobada.

------------------------------------------------------------------------

# 14. Pruebas de seguridad específicas

La validación de seguridad se realizará por capas.

## 14.1 Autenticación

-   Credenciales incorrectas.
-   Usuario desactivado.
-   Código de verificación incorrecto, vencido o reutilizado.
-   Sesión expirada.
-   Token revocado.
-   Intentos repetidos de autenticación.
-   Acceso sin autenticación.

## 14.2 Autorización

-   Escalamiento horizontal: usuario accede a registros de otro usuario
    o empresa.
-   Escalamiento vertical: usuario ordinario ejecuta acciones
    administrativas.
-   Acceso directo a endpoints.
-   Manipulación de IDs.
-   Modificación de parámetros `company_id`.
-   Exportación de datos fuera del alcance.
-   Acceso a campos sensibles.

## 14.3 Datos y aplicación

-   Inyección SQL.
-   XSS.
-   CSRF cuando aplique.
-   Validación de cargas y archivos.
-   Exposición de errores internos.
-   Secretos en logs.
-   Dependencias vulnerables.
-   Configuración insegura.
-   CORS y cabeceras de seguridad según arquitectura.

## 14.4 Criterio

Los hallazgos de seguridad se clasificarán por severidad y riesgo. Los
defectos críticos que permitan acceso no autorizado, exposición de
información sensible, alteración financiera o pérdida de datos
bloquearán la liberación hasta su corrección y revalidación.

------------------------------------------------------------------------

# 15. Pruebas de rendimiento y capacidad

Se planificarán pruebas específicas cuando se conozcan: -
Infraestructura de despliegue. - Recursos de CPU, memoria y
almacenamiento. - Concurrencia esperada. - Volumen inicial y crecimiento
de registros. - Patrones de consulta. - Tamaño de evidencias. - Ventanas
de operación y sincronización.

## 15.1 Escenarios candidatos

1.  Inicio de sesión concurrente.
2.  Consulta y búsqueda de clientes.
3.  Listado multiempresa con filtros.
4.  Reportes financieros.
5.  Emisión concurrente de documentos.
6.  Registro simultáneo de pagos.
7.  Sincronización de múltiples dispositivos.
8.  Carga y descarga de evidencias.
9.  Generación de PDF.
10. Consultas de auditoría.

## 15.2 Métricas

-   Tiempo de respuesta percentil 50, 95 y 99.
-   Tasa de solicitudes por segundo.
-   Errores por solicitud.
-   CPU y memoria.
-   Conexiones activas a PostgreSQL.
-   Tiempo de consultas.
-   Bloqueos y deadlocks.
-   Latencia de sincronización.
-   Tiempo de generación de documentos.

Los umbrales cuantitativos se definirán y aprobarán antes de declarar
una prueba de rendimiento como aprobada.

------------------------------------------------------------------------

# 16. Automatización de pruebas

La automatización se incorporará progresivamente. No se requiere
automatizar todos los casos desde el primer sprint.

## 16.1 Pirámide de automatización

1.  **Unitarias:** mayor volumen, rápidas y aisladas.
2.  **Integración/API:** validan lógica y contratos entre componentes.
3.  **E2E:** menor volumen, enfocadas en flujos críticos de negocio.
4.  **Manuales exploratorias y UAT:** validan experiencia, reglas no
    cerradas y escenarios de negocio.

## 16.2 Herramientas candidatas

La selección final depende del stack implementado y de la aprobación del
equipo.

  -----------------------------------------------------------------------
  Área                    Herramientas candidatas Uso
  ----------------------- ----------------------- -----------------------
  Backend NestJS          Jest                    Pruebas unitarias e
                                                  integración

  API                     Supertest / Postman o   Validación de endpoints
                          Newman                  

  Frontend web            Playwright              E2E y flujos de
                                                  interfaz

  Base de datos           PostgreSQL, scripts de  Integridad, migraciones
                          prueba y Prisma         y consultas

  Móvil Flutter           Flutter Test /          Unitarias, widgets e
                          Integration Test        integración

  Rendimiento API         k6                      Carga y rendimiento

  Seguridad estática      Semgrep / SonarQube     Análisis de código

  Dependencias            Trivy u otra            Vulnerabilidades de
                          herramienta aprobada    dependencias e imágenes

  Secretos                Gitleaks                Detección de secretos
                                                  expuestos
  -----------------------------------------------------------------------

Estas herramientas son candidatas y no implican que ya estén instaladas
o configuradas.

## 16.3 Integración continua

La canalización CI deberá incorporar gradualmente:

1.  Formato y análisis estático.
2.  Compilación.
3.  Pruebas unitarias.
4.  Pruebas de integración.
5.  Análisis de dependencias y secretos.
6.  Pruebas API.
7.  E2E seleccionadas.
8.  Construcción del artefacto.
9.  Publicación en ambiente permitido.

No desplegar a producción automáticamente si existen pruebas críticas
fallidas o vulnerabilidades bloqueantes según la política aprobada.

------------------------------------------------------------------------

# 17. Gestión de defectos

## 17.1 Clasificación por severidad

  -----------------------------------------------------------------------
  Severidad               Descripción             Ejemplo
  ----------------------- ----------------------- -----------------------
  S1 --- Crítica          Compromete seguridad,   Acceso entre empresas,
                          datos, dinero o         duplicación de pagos,
                          disponibilidad esencial pérdida de información

  S2 --- Alta             Impide una función      No permite emitir
                          central sin alternativa documentos o
                          aceptable               sincronizar
                                                  intervenciones

  S3 --- Media            Función parcialmente    Filtro o reporte con
                          incorrecta con          resultado incorrecto en
                          alternativa temporal    un escenario específico

  S4 --- Baja             Problema visual o menor Alineación o texto
                          sin impacto funcional   secundario
                          relevante               
  -----------------------------------------------------------------------

## 17.2 Estados del defecto

-   `NEW`: registrado.
-   `TRIAGED`: clasificado y priorizado.
-   `ASSIGNED`: asignado.
-   `IN_PROGRESS`: en corrección.
-   `FIXED`: corregido, pendiente de verificación.
-   `RETEST`: listo para reejecución.
-   `CLOSED`: verificado y cerrado.
-   `REOPENED`: volvió a presentarse.
-   `WONT_FIX`: no se corregirá, con justificación aprobada.
-   `BLOCKED`: depende de una definición o tercero.

## 17.3 Información mínima del defecto

-   ID.
-   Título.
-   Módulo y proceso.
-   Ambiente y versión.
-   Caso de prueba relacionado.
-   Prioridad y severidad.
-   Precondiciones.
-   Pasos para reproducir.
-   Resultado esperado.
-   Resultado obtenido.
-   Evidencia.
-   Responsable.
-   Estado.
-   Fecha de detección y corrección.
-   Casos de regresión relacionados.

## 17.4 Regla de cierre

Un defecto no se cierra solo porque el desarrollador indique que fue
corregido. QA debe ejecutar nuevamente el caso fallido y las regresiones
necesarias.

------------------------------------------------------------------------

# 18. Criterios de entrada y salida

## 18.1 Entrada a una ronda de pruebas

-   Requerimiento suficientemente definido.
-   Criterios de aceptación identificados.
-   Desarrollo integrado en el ambiente correspondiente.
-   Migraciones aplicadas.
-   Datos de prueba preparados.
-   Dependencias disponibles.
-   Versión identificada.
-   Casos de prueba revisados y listos.
-   No existen bloqueos conocidos que impidan ejecutar la ronda.

## 18.2 Salida de una ronda de pruebas

-   Todos los casos planificados tienen resultado registrado.
-   Los casos bloqueados están identificados y justificados.
-   Los defectos tienen severidad y responsable.
-   Los defectos críticos se corrigieron o existe una decisión formal de
    no liberar.
-   Las pruebas de regresión aplicables se ejecutaron.
-   Las evidencias están almacenadas.
-   Se elaboró el informe de resultados.
-   El responsable funcional revisó los puntos de aceptación
    correspondientes.

## 18.3 Criterios de liberación

Una versión no debe considerarse lista para producción si: - Existen
defectos S1 abiertos. - Existen vulnerabilidades críticas sin
tratamiento aprobado. - Hay fallos en aislamiento multiempresa. - Hay
inconsistencias financieras. - Se pierden o duplican operaciones
móviles. - Las migraciones no pueden aplicarse de forma controlada. - No
se ha probado la restauración cuando esta sea requisito de liberación. -
Los procesos críticos no cuentan con aceptación funcional.

Los umbrales globales de cobertura, rendimiento, disponibilidad y
defectos permitidos deben ser aprobados por el proyecto antes de
establecerse como criterio contractual.

------------------------------------------------------------------------

# 19. Evidencias y reportes de prueba

Cada ejecución debe conservar evidencias suficientes para reproducir y
verificar el resultado.

Tipos de evidencia: - Capturas de pantalla. - Grabaciones breves, cuando
aporten valor. - Request y response de API, sin secretos. - Logs
técnicos depurados. - Consultas de verificación de base de datos. -
Archivos PDF generados. - Evidencias de sincronización. - Reportes de
herramientas automatizadas. - Resultado de análisis estático y
seguridad.

## 19.1 Informe por ciclo de pruebas

Cada ciclo deberá documentar:

1.  Identificación del ciclo.
2.  Versión probada.
3.  Ambiente.
4.  Alcance.
5.  Casos planificados.
6.  Casos ejecutados.
7.  Casos aprobados, fallidos y bloqueados.
8.  Defectos detectados por severidad.
9.  Riesgos y limitaciones.
10. Evidencias.
11. Resultado general.
12. Recomendación de QA.
13. Aprobación funcional, si corresponde.

## 19.2 Indicadores

  -----------------------------------------------------------------------
  Indicador                           Fórmula o interpretación
  ----------------------------------- -----------------------------------
  Ejecución de pruebas                Casos ejecutados / casos
                                      planificados

  Tasa de aprobación                  Casos PASS / casos ejecutados

  Tasa de fallo                       Casos FAIL / casos ejecutados

  Casos bloqueados                    Cantidad de casos BLOCKED

  Defectos abiertos                   Total de defectos no cerrados

  Defectos críticos abiertos          Defectos S1 no cerrados

  Cobertura de requerimientos         Requerimientos con al menos un caso
                                      / requerimientos en alcance

  Reapertura                          Defectos reabiertos / defectos
                                      corregidos

  Automatización                      Casos automatizados / casos
                                      candidatos automatizables
  -----------------------------------------------------------------------

No interpretar un porcentaje alto de aprobación como garantía de calidad
si faltan pruebas críticas o hay requerimientos sin cobertura.

------------------------------------------------------------------------

# 20. Matriz de trazabilidad

La trazabilidad relacionará requisitos, casos, resultados y defectos.

  ----------------------------------------------------------------------------
  Elemento de     Identificador   Caso(s) de     Resultado      Defecto
  origen          de origen       prueba                        
  --------------- --------------- -------------- -------------- --------------
  Requerimiento   RF-WEB-xxx      TC-...         Pendiente      BUG-...
  funcional web                                                 

  Requerimiento   RNF-WEB-xxx     TC-...         Pendiente      BUG-...
  no funcional                                                  

  Historia de     HU-TEC-xxx      TC-...         Pendiente      BUG-...
  usuario móvil                                                 

  Proceso         P01--P06        TC-...         Pendiente      BUG-...
  empresarial                                                   

  Entidad de base Tabla           TC-DB-...      Pendiente      BUG-...
  de datos                                                      
  ----------------------------------------------------------------------------

La matriz debe mantenerse actualizada cada vez que se agregue, modifique
o retire un requisito.

------------------------------------------------------------------------

# 21. Pruebas por etapa del proyecto

  -----------------------------------------------------------------------
  Etapa de desarrollo                 Pruebas mínimas requeridas
  ----------------------------------- -----------------------------------
  Diseño de base de datos             Revisión de relaciones,
                                      restricciones, integridad y casos
                                      de migración

  Implementación de tablas y          Migración desde cero, integridad
  migraciones                         referencial, restricciones y
                                      rollback controlado

  Backend por módulo                  Unitarias, integración, API,
                                      autorización y validación de datos

  Frontend web por módulo             Funcionales, validación visual,
                                      permisos y E2E seleccionadas

  Aplicación móvil                    Unitarias, widgets, integración,
                                      permisos del dispositivo y
                                      escenarios offline

  Integración entre módulos           E2E, consistencia de datos y
                                      regresión

  Integraciones externas              Sandbox, errores, timeout,
                                      reintentos y trazabilidad

  Preparación para UAT                Regresión, seguridad, flujos
                                      críticos y datos de aceptación

  Preparación para producción         Pruebas de liberación, respaldos,
                                      recuperación, configuración y
                                      monitoreo
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 22. Definiciones pendientes para completar el plan

  ------------------------------------------------------------------------
                           N.º Tema                  Definición necesaria
  ---------------------------- --------------------- ---------------------
                             1 Responsables          Quién ejecuta
                                                     pruebas, quién revisa
                                                     y quién aprueba UAT

                             2 Ambientes             Infraestructura,
                                                     URLs, recursos y
                                                     responsables de cada
                                                     ambiente

                             3 Navegadores           Navegadores y
                                                     versiones
                                                     oficialmente
                                                     soportados

                             4 Dispositivos móviles  Modelos, versiones
                                                     Android y condiciones
                                                     mínimas

                             5 Rendimiento           Usuarios
                                                     concurrentes,
                                                     volúmenes, latencias
                                                     y percentiles
                                                     objetivo

                             6 Disponibilidad        Objetivo de
                                                     disponibilidad, RPO y
                                                     RTO

                             7 Seguridad             Política de severidad
                                                     y herramientas
                                                     aprobadas

                             8 Datos                 Política de
                                                     anonimización y
                                                     retención de datos de
                                                     prueba

                             9 Facturación           Proveedor definitivo,
                               electrónica           sandbox, escenarios y
                                                     reglas de
                                                     contingencia

                            10 SUNAT                 Política cuando la
                                                     fuente no responde o
                                                     devuelve información
                                                     inválida

                            11 Detracciones          Fórmulas, moneda,
                                                     porcentajes y reglas
                                                     contables

                            12 Offline               Precedencia y
                                                     resolución de
                                                     conflictos por
                                                     entidad

                            13 Actas                 Campos obligatorios,
                                                     reglas de firma y
                                                     formato definitivo

                            14 Archivos              Almacenamiento,
                                                     límites, formatos y
                                                     retención

                            15 Cobertura             Objetivo de cobertura
                                                     de código y
                                                     requerimientos

                            16 Liberación            Umbrales formales
                                                     para aprobar una
                                                     versión
  ------------------------------------------------------------------------

------------------------------------------------------------------------

# 23. Mantenimiento y crecimiento del catálogo de pruebas

Este documento debe mantenerse como una línea base evolutiva.

## 23.1 Cuándo agregar pruebas

Se incorporarán nuevos casos cuando: - Se agregue una funcionalidad. -
Se apruebe un requerimiento pendiente. - Se agregue o modifique una
tabla o relación. - Se cambie una regla de negocio. - Se corrija un
defecto que pueda reaparecer. - Se agregue una integración. - Se detecte
un nuevo riesgo. - Se identifique un escenario límite o de abuso. - Se
incorpore un nuevo rol, permiso o empresa. - Se modifique el
comportamiento offline.

## 23.2 Control de versiones

Cada actualización debe registrar:

  -----------------------------------------------------------------------
  Versión           Fecha             Cambio            Responsable
  ----------------- ----------------- ----------------- -----------------
  1.0               04/12/2026        Creación del Plan Equipo H-ISP
                                      Maestro y         
                                      catálogo inicial  

  -----------------------------------------------------------------------

Las nuevas versiones no deben eliminar resultados históricos. Los casos
retirados se marcarán como `DEPRECATED` y conservarán su motivo.

## 23.3 Regla para nuevos casos

Antes de agregar un caso se debe verificar: 1. Que no exista otro caso
equivalente. 2. Que el escenario sea reproducible. 3. Que tenga un
resultado esperado verificable. 4. Que esté vinculado a un requisito,
riesgo o defecto. 5. Que tenga prioridad. 6. Que se determine si será
manual, automatizado o ambos.

------------------------------------------------------------------------

# 24. Recomendación de ejecución inicial

Dado que el proyecto está pasando del análisis y diseño a la
construcción y validación técnica, se recomienda iniciar con la
siguiente secuencia:

### Ciclo 0 --- Preparación de QA

-   Definir ambientes y responsables.
-   Establecer repositorio de casos y evidencias.
-   Configurar datos sintéticos.
-   Definir convenciones de defectos.
-   Preparar ejecución automatizada en CI.

### Ciclo 1 --- Base de datos

-   Crear esquema de prueba.
-   Ejecutar migraciones desde cero.
-   Validar PK, FK, `UNIQUE`, `CHECK` y `NOT NULL`.
-   Validar relaciones multiempresa.
-   Probar transacciones y rollback.
-   Probar cambios aditivos del esquema.
-   Verificar auditoría y conservación de históricos.

### Ciclo 2 --- Seguridad y acceso

-   Autenticación.
-   Sesiones.
-   Roles.
-   Permisos.
-   Acceso por empresa.
-   Campos sensibles.
-   Auditoría.

### Ciclos posteriores --- Módulos funcionales

Implementar y probar cada módulo con su ciclo propio: 1. P01 ---
Clientes. 2. P02 --- Comercial y contractual. 3. P03 --- Proveedores. 4.
P04 --- Facturación. 5. P05 --- Cobranza. 6. P06 --- Instalaciones y
conformidad.

La secuencia puede ajustarse a las dependencias reales de desarrollo.
Cada módulo debe incluir pruebas unitarias, integración, API,
funcionales y regresión.

### Ciclo móvil

-   Acceso y dispositivo.
-   Consulta de información.
-   Código de barras.
-   Intervenciones.
-   Evidencias.
-   Actas y firma.
-   Offline.
-   Sincronización e idempotencia.

### Ciclo de liberación

-   Regresión completa.
-   Seguridad.
-   Rendimiento.
-   Recuperación.
-   UAT.
-   Aprobación de salida.

------------------------------------------------------------------------

# 25. Criterio final

El Plan Maestro de Pruebas de H-ISP será la referencia central para
organizar, ejecutar y demostrar la calidad del software durante todo el
proyecto.

Su aplicación debe ser continua y proporcional al riesgo de cada cambio.
Las pruebas de seguridad multiempresa, integridad financiera,
consistencia de base de datos y sincronización móvil tendrán prioridad
alta por el impacto que un fallo puede producir en la operación.

**Una funcionalidad no se considerará validada solo porque esté
implementada o porque funcione en un escenario normal.** Deberá contar
con casos definidos, resultados registrados, evidencias y verificación
de los escenarios negativos y de regresión que correspondan.

El documento crecerá junto con el proyecto, manteniendo trazabilidad,
control de versiones y separación clara entre requisitos confirmados,
decisiones pendientes y recomendaciones técnicas.
