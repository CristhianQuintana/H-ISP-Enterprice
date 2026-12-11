# H-ISP — Informe general del proyecto web y objetivo de la Fase 1

**Organización:** COTAS PERÚ S.A.C.  
**Plataforma:** H-ISP  
**Aplicación web:** Corporación ISONET  
**Fase:** Fase 1 — MVP web  
**Versión:** 1.0  
**Fecha:** 07/12/2026  
**Estado:** Documento de definición general consolidado; sujeto a validación de las decisiones y requerimientos pendientes.

---

## 1. Resumen ejecutivo

H-ISP es una iniciativa de centralización de la gestión empresarial de COTAS PERÚ S.A.C. y de las empresas relacionadas que forman parte de su operación. El proyecto contempla una plataforma común para organizar información y operaciones comerciales, administrativas, financieras y operativas, con acceso controlado según la empresa, el usuario y los permisos que tenga asignados.

Este informe se concentra exclusivamente en el **componente web denominado Corporación ISONET**. No describe el desarrollo de H-ISP App como producto móvil, aunque reconoce que ambos componentes compartirán el backend y la base de datos centralizados cuando corresponda.

El objetivo de la Fase 1 web es construir un **MVP empresarial funcional, seguro y multiempresa** que permita administrar usuarios y permisos, gestionar clientes y sus servicios, mantener información comercial y contractual, registrar proveedores, preparar y emitir los documentos contemplados, y controlar obligaciones, pagos y saldos. También se incorporan capacidades transversales de consulta, reportes, auditoría y seguimiento que estén definidas y habilitadas para esta fase.

La Fase 1 se organiza en tres sprints planificados de cinco días laborables cada uno. El resultado esperado es una primera versión integrada de Corporación ISONET, validada funcionalmente y técnicamente. La liberación a producción dependerá de que se cumplan los criterios de aceptación, se resuelvan los defectos bloqueantes y se validen las dependencias críticas, especialmente las relacionadas con facturación electrónica.

---

## 2. Contexto y necesidad del proyecto

La operación de las empresas requiere administrar información que actualmente se encuentra distribuida en distintos formatos y registros. Entre los datos identificados se encuentran clientes, servicios, planes, condiciones comerciales, contratos y sus vigencias, proveedores, servicios contratados, pagos, documentos de facturación y cobranza.

La dispersión de información y las diferencias entre formatos dificultan mantener una vista consistente de la operación, consultar antecedentes, controlar cambios y consolidar información de las empresas. El proyecto busca establecer una plataforma centralizada que permita registrar y consultar estos datos bajo reglas comunes, sin eliminar las particularidades que corresponden a cada empresa.

La solución no pretende imponer un procedimiento empresarial que no haya sido levantado. Los formatos y documentos revisados permiten conocer registros y actividades actuales, pero no siempre describen el procedimiento completo que origina cada operación. Por ello, el sistema debe implementar las funcionalidades respaldadas por el levantamiento y mantener como pendientes las reglas que todavía requieren validación.

### 2.1 Problema que aborda la Fase 1

La Fase 1 aborda la necesidad de disponer de un sistema web centralizado para administrar información empresarial y ejecutar operaciones básicas de los procesos priorizados, con control de acceso multiempresa y trazabilidad.

### 2.2 Resultado que se busca

Pasar de registros separados y procesos parcialmente manuales a una plataforma web integrada en la que los usuarios autorizados puedan:

- Identificar y administrar la información de cada empresa desde una plataforma común.
- Registrar y consultar clientes y los servicios que tienen asociados.
- Mantener información comercial y contractual de los servicios.
- Registrar proveedores y la información de servicios, condiciones y pagos que esté respaldada por los formatos disponibles.
- Preparar y controlar documentos de facturación y emisión.
- Registrar obligaciones, pagos, pagos parciales y saldos de cobranza.
- Consultar información y generar reportes dentro de los permisos asignados.
- Mantener trazabilidad de operaciones y modificaciones relevantes.

---

## 3. Identificación del producto web

### 3.1 Nombre

**Corporación ISONET** es el nombre de la aplicación web que forma parte de la plataforma H-ISP.

### 3.2 Naturaleza

Es un sistema web empresarial de gestión centralizada, con acceso autenticado y autorización granular. No se plantea como cuatro aplicaciones independientes: la solución utiliza una plataforma común y una base de datos centralizada, con separación lógica de la información por empresa.

### 3.3 Usuarios principales del sistema web

La especificación funcional web identifica dos actores principales:

**Administrador general**
- Administra la configuración general de la plataforma.
- Gestiona usuarios, roles, permisos y empresas autorizadas.
- Puede acceder a funciones globales y a información consolidada únicamente conforme a las reglas de administración definidas.
- Es responsable de asignar y modificar los permisos del personal.

**Administrador**
- Utiliza los módulos y funciones que le fueron habilitados.
- Su acceso se limita a las empresas, módulos, submódulos, acciones, registros y campos autorizados.
- No puede ampliar sus propios permisos ni obtener acceso global por el solo hecho de tener este rol.

**Aclaración:** el Técnico es un actor operativo de H-ISP App. Sus funciones móviles no forman parte del alcance de esta especificación web. Las funciones de supervisión de técnicos desde web se consideran únicamente en la medida en que estén descritas y autorizadas en los requerimientos correspondientes.

---

## 4. Objetivo de la Fase 1

### 4.1 Objetivo general

Desarrollar e implementar la primera versión funcional de **Corporación ISONET**, como sistema web centralizado y multiempresa de COTAS PERÚ S.A.C., que permita administrar de forma segura y trazable los usuarios, clientes, servicios, información comercial y contractual, proveedores, documentos de facturación y operaciones de cobranza priorizadas para la Fase 1, aplicando controles de acceso según empresa, módulo, acción y alcance de información, y consolidando los datos en una base de datos relacional centralizada.

### 4.2 Objetivos específicos

1. Establecer la arquitectura base del sistema web, su estructura modular, el entorno de ejecución y la conexión con la base de datos centralizada.
2. Implementar autenticación, gestión de sesiones, usuarios, roles y permisos, con autorización efectiva en el backend.
3. Implementar el modelo multiempresa para que las cuatro empresas puedan operar desde una sola plataforma sin exponer información a usuarios no autorizados.
4. Desarrollar la gestión de clientes y permitir asociar a cada cliente uno o varios servicios conforme a las reglas del negocio.
5. Registrar y mantener los datos comerciales, técnicos y contractuales vinculados a los servicios, respetando la variabilidad de planes, convenios, condiciones y vigencias.
6. Desarrollar la gestión de proveedores con el alcance que está respaldado por los formatos y registros revisados.
7. Implementar las capacidades de preparación, registro, emisión y seguimiento de documentos contempladas en P04, manteniendo condicionada la emisión electrónica hasta verificar la compatibilidad tributaria y técnica del proveedor.
8. Implementar el control de obligaciones, pagos completos y parciales, saldos, medios de pago y rendiciones contempladas en P05.
9. Incorporar consultas, filtros, reportes y exportaciones priorizados para que los usuarios autorizados puedan revisar información por empresa o de forma consolidada cuando tengan permiso.
10. Registrar las operaciones y modificaciones relevantes para mantener trazabilidad de quién realizó una acción, cuándo se realizó y qué información cambió.
11. Aplicar requisitos no funcionales de seguridad, integridad, rendimiento, mantenibilidad, disponibilidad, compatibilidad y observabilidad desde el diseño y desarrollo.
12. Ejecutar pruebas funcionales, de integración, seguridad y aceptación para determinar si el MVP cumple las condiciones necesarias para su liberación.

---

## 5. Alcance funcional de la Fase 1 web

La Fase 1 incluye los procesos empresariales P01 a P06 en el nivel de implementación web definido en la matriz y en la especificación de requerimientos. La inclusión de un proceso no significa que todos sus procedimientos estén completamente definidos ni que todas sus actividades deban automatizarse en esta fase.

### 5.1 Procesos incluidos

| Código | Proceso | Alcance previsto en Corporación ISONET |
|---|---|---|
| P01 | Gestión de clientes | Registro, consulta, búsqueda y actualización de clientes; asociación de servicios; información general, ubicación y datos técnicos permitidos. |
| P02 | Gestión comercial y contractual del servicio | Registro y mantenimiento de planes, convenios, condiciones comerciales, contratos o referencias contractuales, vigencias, equipos asociados y modificaciones documentadas. |
| P03 | Gestión de proveedores | Registro y mantenimiento de proveedores; servicios contratados; condiciones económicas; obligaciones y pagos a proveedores; registros relacionados con servicios y alquiler de nodos, según los formatos revisados. |
| P04 | Gestión de facturación y emisión de documentos | Preparación de datos facturables; recibos internos; invoices comerciales; facturas y emisión electrónica condicionada; series, numeración, control y seguimiento de documentos. |
| P05 | Gestión de cobranza | Consulta de obligaciones; registro de pagos completos y parciales; cálculo de saldos; medios de pago; detracciones conforme a reglas validadas; rendiciones y reportes de recaudación. |
| P06 | Gestión de instalaciones y conformidad del servicio | Consulta web de instalaciones e intervenciones registradas desde el componente móvil; consulta de actas, estados, firmas y equipos asociados; seguimiento frente al plazo contractual cuando esté definido. |

### 5.2 Funciones transversales

Además de los procesos anteriores, el sistema contempla las siguientes capacidades:

- Administración de usuarios, roles, empresas y permisos.
- Control de acceso por empresa, módulo, submódulo, acción, registro y campo, según matriz autorizada.
- Auditoría de accesos y operaciones relevantes.
- Consultas y reportes con filtros por empresa, periodo, cliente y estado, según cada módulo.
- Exportación a Excel y PDF, y generación de documentos conforme a plantillas empresariales aprobadas.
- Configuración y consulta del tipo de cambio con fuente SUNAT, conservando el valor aplicado históricamente a cada operación.
- Notificaciones y recordatorios de vencimientos cuando se hayan definido sus reglas, destinatarios y canales.
- Catálogo y consulta de productos/materiales y códigos de barras, con movimientos y permisos conforme al alcance que se valide.
- Consulta de información de seguimiento técnico desde web, con restricciones de acceso y privacidad.

Estas funciones transversales deben implementarse según el estado de definición de cada requerimiento. Una capacidad marcada como pendiente o condicionada no se considera automáticamente aprobada para producción.

---

## 6. Descripción funcional de los módulos

### 6.1 Administración, identidad y seguridad

Este módulo constituye la base de la plataforma. Permite que el Administrador general gestione las identidades y autorizaciones necesarias para operar el sistema.

**Capacidades principales:**
- Inicio y cierre de sesión.
- Control de vigencia de sesión; la matriz funcional establece cierre por tres minutos de inactividad, sujeto a precisar qué eventos cuentan como actividad y cómo se protegen formularios no guardados.
- Código de verificación como control adicional; el canal, vigencia, reintentos y recuperación están pendientes de definición.
- Registro, edición, activación y desactivación de usuarios.
- Asignación de uno o varios roles cuando la configuración lo permita.
- Asignación de empresas autorizadas.
- Configuración de permisos por módulo, submódulo y acción.
- Restricción de acceso por alcance de registros y por campos sensibles.
- Cambio de contraseña del personal por el Administrador general y cambio de contraseña propia del Administrador general, conforme a los flujos definidos.

La autorización debe validarse en el backend en cada operación protegida. Ocultar un botón o una sección en la interfaz no constituye un control de seguridad suficiente.

### 6.2 Gestión de clientes — P01

Permite administrar la información de clientes domésticos y corporativos, y consultar los servicios vinculados a cada uno.

**Capacidades principales:**
- Registrar, consultar, buscar y actualizar clientes.
- Diferenciar información doméstica y corporativa conforme a los campos utilizados por la empresa.
- Asociar uno o varios servicios a un cliente.
- Relacionar la ficha del cliente con la empresa correspondiente.
- Registrar información de contacto y correo electrónico obligatorio, conforme a la regla levantada.
- Registrar ubicación y coordenadas cuando correspondan; se ha identificado el uso de Google Maps y fotografía de fachada como parte del levantamiento funcional.
- Consultar información técnica asociada al servicio, con acceso restringido a los usuarios autorizados.
- Mantener historial y trazabilidad de cambios relevantes.

**Reglas relevantes:**
- Un cliente puede tener múltiples servicios.
- La relación del cliente con cada empresa debe respetar la regla de registro por empresa definida por el proyecto.
- Los convenios también se registran como clientes y deben clasificarse como convenios.
- Los datos técnicos sensibles, como credenciales de router, no deben quedar visibles para usuarios sin autorización específica.

### 6.3 Gestión comercial y contractual del servicio — P02

Permite registrar las condiciones comerciales y contractuales que caracterizan cada servicio.

**Capacidades principales:**
- Registrar tipo de servicio, capacidad, tecnología, plan y empresa prestadora.
- Registrar precios, moneda, renta, instalación y conceptos económicos que correspondan.
- Registrar convenios y sus condiciones.
- Registrar referencias de contratos, órdenes de servicio y fechas relevantes.
- Mantener vigencia, activación, estado y desactivación del servicio.
- Registrar equipos asociados, nodo y modalidad de entrega cuando esos datos estén disponibles.
- Registrar modificaciones comerciales o contractuales y conservar trazabilidad.

**Reglas relevantes:**
- Los planes son variables y modificables.
- Las etapas y estados contractuales deben ser configurables, porque los contratos no siguen necesariamente un flujo idéntico.
- El plazo de instalación se define por contrato y se expresa en días hábiles; no se debe aplicar un plazo fijo universal.
- No se implementará un repositorio de archivos contractuales. La Fase 1 registra información estructurada y referencias, no almacena contratos como repositorio documental.

### 6.4 Gestión de proveedores — P03

Permite mantener la información de proveedores y los datos asociados a servicios, condiciones económicas y pagos que se encuentran respaldados por los formatos empresariales revisados.

**Capacidades previstas:**
- Registrar, consultar y actualizar proveedores.
- Registrar servicios contratados y sus condiciones económicas.
- Registrar cambios de condiciones durante la vigencia, conservando historial.
- Registrar facturas u obligaciones de pago a proveedores, de acuerdo con la información disponible.
- Registrar pagos y consultar el historial por periodo.
- Filtrar o clasificar requerimientos de pago por periodo y quincena cuando corresponda.
- Registrar servicios y pagos asociados a nodos.
- Generar consultas y reportes de proveedores.
- Programar recordatorios vinculados a vencimientos cuando las reglas estén definidas.

**Límite importante:** los documentos revisados no acreditan un procedimiento integral de compras. Por tanto, no se debe asumir que la Fase 1 incluye cotizaciones, órdenes de compra, aprobaciones de compra, recepción de mercadería o automatización completa de adquisiciones.

### 6.5 Tipo de cambio y monedas

El sistema debe contemplar operaciones en soles (PEN) y dólares estadounidenses (USD).

**Capacidades previstas:**
- Consultar el tipo de cambio desde SUNAT.
- Actualizarlo automáticamente, conforme a una frecuencia que debe aprobarse.
- Mostrar el tipo de cambio vigente.
- Conservar el histórico.
- Registrar el tipo de cambio aplicado a cada operación para evitar que una actualización posterior modifique importes históricos.
- Evitar sumar importes en monedas distintas sin una conversión explícita.

**Pendiente:** definir si se utilizará tipo de cambio compra, venta u otro criterio por operación, frecuencia de actualización y comportamiento cuando SUNAT no esté disponible.

### 6.6 Facturación y emisión de documentos — P04

Permite preparar, registrar y controlar los documentos comerciales y tributarios contemplados en los formatos y decisiones del proyecto.

**Capacidades previstas:**
- Consultar los datos del cliente y servicio necesarios para facturar.
- Registrar conceptos facturables, periodos, moneda e importes.
- Generar o registrar recibos internos utilizando los nuevos formatos aprobados.
- Registrar invoices comerciales conforme a los formatos identificados.
- Gestionar series y numeración por empresa, una vez aprobadas las reglas.
- Registrar facturas y controlar documentos emitidos.
- Registrar estados y seguimiento de envío.
- Exportar documentos de acuerdo con los formatos empresariales.
- Integrar un proveedor externo de emisión electrónica únicamente después de validar su compatibilidad.

**Condición crítica de facturación electrónica:** no basta con que una API permita emitir facturas o boletas convencionales. Se debe verificar que el proveedor y el flujo soporten el documento tributario que corresponde a la operación de telecomunicaciones de COTAS, así como su registro y validación ante SUNAT. Las pruebas con Feasy y APISPERU y la validación del documento aplicable deben completarse antes de habilitar la emisión electrónica productiva.

La aplicación debe evitar duplicidad de emisión ante reintentos o contingencias entre proveedores. Los mecanismos concretos de idempotencia, consulta de estado y failover requieren validación técnica.

### 6.7 Gestión de cobranza — P05

Permite controlar obligaciones de clientes, registrar pagos y calcular saldos pendientes.

**Capacidades previstas:**
- Consultar obligaciones pendientes.
- Registrar estados de pago.
- Registrar pagos domésticos y corporativos.
- Registrar fecha, medio y monto del pago.
- Registrar pagos completos y parciales.
- Calcular y consultar saldos pendientes.
- Registrar y controlar detracciones conforme a reglas aprobadas.
- Registrar rendiciones de recaudación.
- Consultar montos recaudados y resúmenes de caja.
- Exportar reportes de cobranza.

**Medios de pago identificados:** cuenta bancaria, Yape, efectivo y cheque.

**Ejemplo de pago parcial:** si una obligación es de S/ 246.00 y se registra un pago de S/ 100.00, el saldo pendiente debe ser S/ 146.00.

**Límites:** no se incluyen pasarelas de pago, integraciones bancarias automáticas ni conciliación bancaria automatizada. Las reglas de detracciones —porcentaje, base de cálculo, moneda y tipo de cambio— deben validarse antes de automatizar cálculos. El estado `PARCIAL` está propuesto para representar pagos parciales y requiere validación formal del catálogo de estados.

### 6.8 Instalaciones y conformidad — P06, consulta web

La ejecución de instalaciones, mantenimientos y retiros se encuentra vinculada principalmente a H-ISP App. En Corporación ISONET se contempla la consulta de la información registrada desde el componente móvil, según permisos y requerimientos confirmados.

**Capacidades web previstas:**
- Consultar instalaciones e intervenciones.
- Consultar información técnica registrada.
- Consultar actas registradas desde móvil.
- Consultar estado de las actas.
- Consultar firmas manuscritas capturadas en pantalla.
- Consultar equipos asociados a una intervención.
- Consultar el seguimiento de instalaciones frente al plazo contractual cuando la regla esté definida.

La firma capturada en móvil es una firma manuscrita digitalizada y no debe presentarse como firma digital certificada. La identificación de equipos/materiales se basa en códigos de barras, no en QR, conforme a la decisión del proyecto.

### 6.9 Inventario y códigos de barras

La especificación web contempla un catálogo de productos y materiales, asociación de códigos de barras, consulta, movimientos y control de permisos para registros relacionados con la aplicación móvil.

El alcance exacto de existencias, entradas, salidas, devoluciones, consumo, ajustes y valorización requiere validación. No se debe implementar un sistema integral de almacén si las reglas no han sido levantadas y aprobadas.

### 6.10 Reportes, exportaciones, auditoría y notificaciones

**Reportes y exportaciones:** consultas por empresa, periodo, cliente y estado; información consolidada únicamente para usuarios autorizados; exportación a Excel/PDF y plantillas empresariales aprobadas.

**Auditoría:** registrar quién ejecutó una acción, cuándo, sobre qué entidad y qué cambió, con controles para impedir modificaciones no autorizadas de los registros de auditoría.

**Notificaciones:** se consideran avisos y recordatorios de vencimientos de planes y obligaciones relacionadas con proveedores, cuando estén definidos destinatarios, reglas, frecuencia y canal. WhatsApp permanece sujeto a evaluación de viabilidad técnica, términos y costos; no se asume que exista una API oficial gratuita e ilimitada.

**Monitoreo técnico:** se contempla consulta de información de seguimiento del personal técnico desde web, respetando el horario y las restricciones de privacidad definidas. La frecuencia de actualización, visualización histórica y alcance de supervisión deben quedar especificados antes de cerrar la funcionalidad.

---

## 7. Arquitectura y lineamientos técnicos del proyecto web

La arquitectura propuesta busca mantener una base común, modular y evolutiva, evitando separar cada empresa en una aplicación o base de datos independiente.

### 7.1 Arquitectura lógica

- **Frontend web:** interfaz de Corporación ISONET.
- **Backend central:** API desarrollada con NestJS.
- **Persistencia:** PostgreSQL centralizada.
- **ORM:** Prisma.
- **Ejecución y entorno:** Docker y Docker Compose para desarrollo y pruebas.
- **Arquitectura de aplicación:** monolito modular, con separación de responsabilidades y organización hexagonal por módulo cuando corresponda.

### 7.2 Tecnologías consideradas

| Componente | Tecnología considerada | Estado |
|---|---|---|
| Backend | NestJS + TypeScript | Base técnica propuesta para el proyecto. |
| Frontend | Next.js + TypeScript o React + Vite + TypeScript | Decisión pendiente; debe seleccionarse una sola alternativa antes de implementar. |
| Base de datos | PostgreSQL | Definida como base relacional centralizada. |
| ORM | Prisma | Tecnología propuesta para acceso y migraciones de datos. |
| Contenedores | Docker / Docker Compose | Considerados para reproducibilidad del entorno. |
| Cache/colas | Redis y BullMQ | Componentes opcionales; incorporar solo si el caso funcional y la operación lo justifican. |
| Autenticación | JWT/sesiones y controles asociados | El mecanismo definitivo debe quedar documentado en las decisiones de arquitectura. |

La selección del framework frontend, la estrategia exacta de sesión, el mecanismo de verificación y la incorporación de Redis/BullMQ deben cerrarse mediante decisiones técnicas registradas. No se deben mantener dos frontends paralelos ni introducir componentes de infraestructura sin una necesidad concreta.

### 7.3 Organización modular

Se propone organizar el backend por dominios funcionales, por ejemplo:

- Identidad y acceso.
- Empresas y permisos.
- Clientes.
- Servicios y contratos.
- Proveedores.
- Tipo de cambio.
- Facturación.
- Cobranza.
- Instalaciones y actas (consulta web e integración con móvil).
- Inventario.
- Reportes y exportaciones.
- Auditoría y notificaciones.

Cada módulo debe mantener separación entre dominio, aplicación, infraestructura y presentación cuando sea aplicable. Los módulos no deben acceder directamente a las tablas o lógica interna de otros módulos sin contratos o servicios definidos.

### 7.4 Modelo multiempresa

La plataforma se construirá para las cuatro empresas del grupo con una sola aplicación web y una base de datos centralizada.

Principios obligatorios:
- Los registros empresariales deben conservar su empresa de pertenencia, mediante `company_id` o la relación equivalente aprobada en el modelo.
- El usuario solo puede consultar y operar sobre las empresas que tiene asignadas.
- Las consultas consolidadas requieren autorización expresa.
- El backend debe validar la empresa activa y el alcance autorizado en cada operación.
- Las relaciones entre entidades deben comprobar que los registros relacionados pertenecen a empresas compatibles.
- La interfaz no puede ser el único mecanismo de aislamiento.

### 7.5 Base de datos

PostgreSQL será la fuente central de persistencia. El diseño de datos es evolutivo y debe validarse mediante modelo entidad-relación, reglas de integridad y revisión funcional antes de consolidar migraciones definitivas.

Se debe priorizar:
- Nomenclatura uniforme y comprensible.
- Claves primarias y foráneas consistentes.
- Restricciones de unicidad y validación.
- Relaciones explícitas entre cliente, empresa y servicios.
- Historial de cambios donde el negocio lo requiera.
- Precisión decimal para importes monetarios.
- Conservación del tipo de cambio histórico.
- Protección de credenciales y otros datos sensibles.
- Estrategia de migraciones controlada y versionada.

El diseño preliminar no debe tratarse como esquema inmutable: el modelo puede evolucionar a medida que se cierren reglas pendientes, sin perder integridad ni trazabilidad.

---

## 8. Seguridad, permisos y protección de información

La seguridad es una condición transversal de la Fase 1, no una tarea que deba añadirse al final.

### 8.1 Autorización granular

El acceso debe considerar, según corresponda:
- Empresa autorizada.
- Módulo y submódulo.
- Acción permitida: lectura, creación, edición, eliminación u operación específica.
- Alcance de registros.
- Visibilidad y edición de campos sensibles.

### 8.2 Protección de datos sensibles

La información técnica puede incluir direcciones IP y credenciales de equipos de red. Estos datos deben clasificarse y protegerse con controles adecuados de almacenamiento, acceso, visualización, transmisión y auditoría. No deben aparecer en listados, exportaciones o respuestas de API para usuarios sin autorización.

### 8.3 Auditoría

Se deben registrar las acciones administrativas y las operaciones relevantes de los módulos, incluyendo actor, fecha/hora, entidad afectada, operación y cambios antes/después cuando corresponda. El acceso a auditoría debe estar restringido.

### 8.4 Seguridad de API y aplicación

Se deben aplicar validación de entradas, autorización en backend, gestión segura de secretos, manejo controlado de errores, protección de sesiones, controles contra abuso y pruebas de acceso cruzado entre empresas.

Los detalles técnicos y casos de prueba se desarrollan en el Plan Integral de Seguridad V1 y en el Plan Maestro de Pruebas V1.

---

## 9. Organización de la Fase 1: roadmap web

La planificación web se organiza en tres sprints consecutivos de cinco días laborables cada uno. Esta planificación es una propuesta de ejecución y depende de la disponibilidad del equipo, cierre de decisiones y validación del alcance. La aplicación móvil tiene un roadmap independiente y se desarrolla en paralelo.

### 9.1 Sprint 1 — Fundamentos de arquitectura, seguridad e identidad

**Duración planificada:** 5 días laborables.

**Propósito:** construir la base técnica y administrativa de Corporación ISONET.

**Trabajo principal:**
- Preparar repositorio, estructura y entorno de desarrollo.
- Implementar backend NestJS y frontend según framework aprobado.
- Configurar PostgreSQL, Prisma y migraciones iniciales.
- Preparar Docker y variables de entorno.
- Crear el modelo inicial de empresas, usuarios, roles, permisos y sesiones.
- Implementar login, logout, gestión de sesiones y controles de autenticación.
- Implementar autorización por empresa, módulo y acción en backend.
- Construir layout general, menú lateral, barra superior y Home.
- Incorporar auditoría inicial de eventos críticos.
- Ejecutar pruebas de autenticación, permisos, aislamiento multiempresa e integración.

**Resultado esperado:** una aplicación web ejecutable en la que los usuarios autorizados puedan iniciar sesión y acceder exclusivamente a las empresas y opciones que les correspondan.

**No corresponde a este sprint:** CRUD completo de clientes, proveedores, facturación, cobranza ni desarrollo de la app móvil.

### 9.2 Sprint 2 — Gestión empresarial: clientes, servicios y proveedores

**Duración planificada:** 5 días laborables.

**Propósito:** convertir la base técnica en módulos de gestión empresarial utilizables.

**Trabajo principal:**
- Implementar registro, búsqueda, consulta y actualización de clientes domésticos y corporativos.
- Implementar la relación entre clientes y uno o varios servicios.
- Registrar datos técnicos, ubicación y coordenadas cuando correspondan.
- Registrar información comercial y contractual vinculada a los servicios.
- Manejar planes, convenios, precios, moneda, vigencia, estados y modificaciones conforme a las reglas confirmadas.
- Implementar gestión de proveedores basada en los formatos revisados.
- Registrar servicios contratados, condiciones económicas, obligaciones y pagos a proveedores en el alcance documentado.
- Registrar servicios y pagos asociados a nodos cuando corresponda.
- Integrar permisos, auditoría y validaciones multiempresa.
- Ejecutar pruebas funcionales y de integridad.

**Resultado esperado:** módulos de clientes, servicios y proveedores operativos, integrados con usuarios, permisos, empresas y auditoría.

**Límite:** no desarrollar un proceso integral de compras que no esté respaldado por el levantamiento.

### 9.3 Sprint 3 — Facturación, cobranza, QA y liberación del MVP

**Duración planificada:** 5 días laborables.

**Propósito:** implementar las operaciones de facturación y cobranza, integrar los módulos y preparar la versión candidata a liberación.

**Trabajo principal:**
- Configurar datos de facturación, conceptos, periodos, monedas y series según reglas aprobadas.
- Implementar recibos internos con los nuevos formatos.
- Implementar invoices comerciales.
- Implementar registro y control de facturas.
- Evaluar e integrar proveedor de emisión electrónica solo si supera las pruebas requeridas.
- Implementar seguimiento de emisión y envío.
- Implementar obligaciones de cobranza, pagos completos y parciales, saldos y medios de pago.
- Incorporar detracciones solo cuando las reglas de cálculo estén validadas.
- Implementar rendiciones y reportes básicos contemplados.
- Ejecutar pruebas integrales, regresión, seguridad y aceptación de usuario.
- Corregir defectos bloqueantes.
- Preparar despliegue, backups, monitoreo y documentación operativa.

**Resultado esperado:** MVP web integrado con facturación y cobranza funcionales dentro del alcance aprobado, validado en un entorno controlado y listo para decisión de liberación.

**Condición de liberación:** no habilitar emisión electrónica productiva sin verificar que el proveedor soporte el documento tributario requerido para la operación de COTAS y que el flujo haya sido probado y validado.

---

## 10. Entregables esperados de la Fase 1

Al cierre de la Fase 1 se espera disponer de los siguientes entregables, según el alcance finalmente aprobado:

1. Aplicación web Corporación ISONET ejecutable y desplegable.
2. Backend central con módulos organizados y API documentada.
3. Frontend web con autenticación, navegación y módulos de negocio incluidos.
4. Base de datos PostgreSQL con modelo y migraciones versionadas.
5. Gestión de empresas, usuarios, roles y permisos.
6. Aislamiento multiempresa probado en backend.
7. Módulos de clientes y servicios.
8. Módulo de información comercial y contractual.
9. Módulo de proveedores según alcance documentado.
10. Módulo de facturación y documentos, con las condiciones de emisión electrónica indicadas.
11. Módulo de cobranza y control de saldos.
12. Consultas web de instalaciones/actas que estén incluidas y definidas.
13. Reportes y exportaciones aprobados para la fase.
14. Auditoría de operaciones relevantes.
15. Pruebas funcionales, integración, seguridad y aceptación.
16. Documentación técnica de instalación, configuración, operación y despliegue.
17. Procedimiento de backup y recuperación probado en el nivel acordado.
18. Registro de limitaciones y funcionalidades pendientes para siguientes fases.

---

## 11. Exclusiones de la Fase 1 web

Las siguientes capacidades no forman parte del alcance web de esta fase, salvo aprobación formal de un cambio:

- Desarrollo de la aplicación móvil Flutter y sus funcionalidades offline.
- Captura móvil de instalaciones, mantenimientos, retiros, fotografías, mediciones y firma manuscrita.
- Sincronización offline de la aplicación móvil.
- Integraciones bancarias automáticas y conciliación bancaria formal.
- Pasarelas de pago.
- Automatización de compras, cotizaciones, órdenes de compra o recepción de mercadería no documentadas.
- Contabilidad general, libro mayor y declaraciones tributarias automáticas no especificadas.
- Intereses moratorios, refinanciamiento, cobranza judicial y suspensión/reconexión automática por deuda.
- Repositorio de archivos de contratos.
- Firma digital certificada.
- Uso de códigos QR para identificar productos/equipos; la identificación levantada utiliza códigos de barras.
- Emisión electrónica productiva antes de superar las validaciones técnicas y tributarias.
- Módulos de planillas, recursos humanos o caja chica que no hayan sido confirmados expresamente.
- Dashboard analítico completo. La Home es el punto de entrada y navegación; un Dashboard es una opción independiente y no debe confundirse con la Home.

---

## 12. Requisitos no funcionales y criterios de calidad

El MVP debe cumplir requisitos de calidad que permitan su operación segura y mantenimiento futuro.

### 12.1 Seguridad
- Autenticación obligatoria.
- Gestión segura de contraseñas y sesiones.
- Autorización en backend.
- Principio de mínimo privilegio.
- Aislamiento lógico entre empresas.
- Protección de campos sensibles.
- Auditoría protegida.

### 12.2 Integridad y consistencia
- Validación de datos de entrada.
- Prevención de duplicados conforme a reglas aprobadas.
- Integridad referencial entre empresas, clientes, servicios, documentos y pagos.
- Precisión decimal para importes.
- Conservación de valores históricos de tipo de cambio.
- Trazabilidad de cambios y restricciones a la eliminación de información con historial.

### 12.3 Rendimiento y capacidad
- Consultas y listados eficientes.
- Paginación y filtros para volúmenes de datos relevantes.
- Procesamiento controlado de exportaciones.
- Capacidad multiusuario acorde con el volumen esperado.

Los tiempos máximos de respuesta, concurrencia objetivo, disponibilidad y volúmenes deben aprobarse; no se deben presentar valores propuestos como compromisos definitivos sin medición y validación.

### 12.4 Disponibilidad y continuidad
- Manejo controlado de errores.
- Backups de base de datos.
- Procedimiento de recuperación ante fallos.
- Monitoreo de componentes y registro técnico de errores.

La frecuencia de backup, RPO, RTO y disponibilidad objetivo requieren aprobación.

### 12.5 Usabilidad y compatibilidad
- Interfaz coherente y jerarquía visual clara.
- Navegación consistente entre módulos.
- Formularios comprensibles y validaciones visibles.
- Diseño adaptable a los tamaños de pantalla previstos.
- Compatibilidad con navegadores objetivo, por definir y probar.

### 12.6 Mantenibilidad
- Arquitectura modular.
- Separación entre interfaz, lógica de aplicación y persistencia.
- Código versionado.
- Migraciones controladas.
- Pruebas automatizadas.
- Documentación técnica suficiente para instalación, mantenimiento y despliegue.

---

## 13. Criterios generales de aceptación de la Fase 1

La Fase 1 podrá considerarse funcionalmente aceptada cuando, como mínimo:

1. Los usuarios puedan autenticarse y el sistema aplique sus permisos efectivos.
2. Un usuario no pueda consultar ni modificar información de empresas no autorizadas, incluso invocando directamente la API.
3. El Administrador general pueda gestionar usuarios, empresas y permisos según las capacidades aprobadas.
4. Los clientes puedan registrarse, consultarse y asociarse con sus servicios conforme a las reglas definidas.
5. La información comercial y contractual de los servicios pueda mantenerse con trazabilidad.
6. Los proveedores y los datos de servicios/pagos asociados puedan gestionarse dentro del alcance documentado.
7. Los documentos de facturación contemplados puedan prepararse, registrarse y consultarse conforme a los formatos aprobados.
8. La emisión electrónica, si se habilita, haya superado pruebas técnicas y validación del documento tributario aplicable; de lo contrario, permanezca deshabilitada en producción y el bloqueo quede documentado.
9. Los pagos completos y parciales actualicen correctamente los saldos pendientes.
10. Los reportes y exportaciones respeten filtros, permisos y formatos aprobados.
11. Las acciones relevantes queden registradas en auditoría.
12. No existan defectos críticos o altos pendientes que comprometan seguridad, integridad o continuidad.
13. Se hayan ejecutado las pruebas definidas y se cuente con evidencias de aceptación.
14. Exista documentación de despliegue, configuración, backup y recuperación acorde con el entorno aprobado.

La aceptación funcional no implica automáticamente autorización de producción. La liberación requiere además aprobación operativa, disponibilidad de infraestructura y cumplimiento de los controles de seguridad y tributarios aplicables.

---

## 14. Riesgos y dependencias principales

| Riesgo / dependencia | Impacto | Tratamiento requerido |
|---|---|---|
| Framework frontend no confirmado | Puede generar retrabajo y duplicidad de implementación. | Seleccionar Next.js o React + Vite antes de iniciar desarrollo. |
| Matriz de permisos incompleta | Riesgo de exposición o bloqueo de operaciones. | Aprobar matriz por empresa, módulo, acción, registro y campo sensible. |
| Reglas de clientes y duplicidad pendientes | Registros inconsistentes. | Definir identificadores y tratamiento de clientes que operan en varias empresas. |
| Reglas contractuales variables | Cálculo incorrecto de vigencias o plazos. | Configurar estados y plazos por contrato; aprobar calendario de días hábiles. |
| Alcance de proveedores parcialmente documentado | Automatizar actividades no existentes o incompletas. | Limitar el desarrollo a formatos y operaciones verificadas. |
| Tipo de cambio SUNAT | Importes incorrectos o indisponibilidad de consulta. | Definir tipo de cambio aplicable, frecuencia y contingencia. |
| Compatibilidad de facturación electrónica | No poder emitir el documento tributario requerido. | Probar Feasy/APISPERU y validar el documento específico ante SUNAT antes de habilitar producción. |
| Series y correlativos pendientes | Duplicidad o numeración inválida. | Aprobar reglas por empresa y tipo documental. |
| Detracciones sin fórmula validada | Cálculos financieros incorrectos. | No automatizar hasta aprobar porcentaje, base, moneda y tipo de cambio. |
| Inventario parcialmente definido | Movimientos y existencias inconsistentes. | Cerrar reglas de entradas, salidas, devoluciones y ajustes antes de ampliar el módulo. |
| WhatsApp y notificaciones | Dependencia externa, costos y límites. | Evaluar proveedor, términos y costo; no asumir gratuidad. |
| Parámetros no funcionales pendientes | No es posible medir aceptación objetiva. | Aprobar concurrencia, rendimiento, disponibilidad, RPO/RTO y navegadores objetivo. |
| Duración de sprints frente al alcance | Riesgo de no completar todo el backlog en 15 días. | Priorizar MVP, controlar cambios y ajustar capacidad según tamaño real del equipo. |

---

## 15. Decisiones que deben cerrarse para ejecutar y liberar

Las siguientes decisiones aparecen como pendientes en la planificación y especificaciones. Deben resolverse mediante acuerdos registrados, no por suposición:

1. **Equipo de desarrollo:** cantidad y disponibilidad de desarrolladores, QA y soporte DevOps.
2. **Frontend:** Next.js + TypeScript o React + Vite + TypeScript.
3. **Autenticación:** mecanismo exacto de sesión, renovación, revocación y código de verificación.
4. **Permisos:** matriz completa de empresas, módulos, acciones, alcance de registros y campos sensibles.
5. **Facturación electrónica:** decisión sobre el comportamiento del MVP si Feasy/APISPERU no soportan el documento tributario requerido.
6. **Documentos:** formatos definitivos, series, correlativos, anulaciones y estados.
7. **Tipo de cambio:** tipo aplicable, frecuencia y contingencia.
8. **Detracciones:** fórmula y reglas de cálculo.
9. **Proveedores:** catálogo y reglas definitivas de servicios, pagos, nodos y recordatorios.
10. **Inventario:** alcance de movimientos y control de existencias.
11. **Notificaciones:** canal, destinatarios, frecuencia y viabilidad de WhatsApp.
12. **Monitoreo técnico:** horario, frecuencia, permisos, historial y tratamiento de ubicación.
13. **Infraestructura:** ambiente de staging/producción, dominio, certificados, backups y monitoreo.
14. **Objetivo de cierre:** determinar si el día 15 se espera un staging validado o una liberación productiva. La planificación no debe asumir producción sin aprobación.

---

## 16. Relación con la aplicación móvil

Corporación ISONET es el alcance de este informe. H-ISP App constituye un componente separado con su propio roadmap.

Ambos componentes se relacionan mediante servicios backend y datos compartidos cuando corresponda. Por ejemplo, la aplicación móvil puede registrar una intervención técnica y el sistema web puede consultar la información resultante, siempre que los requerimientos y permisos estén definidos.

La Fase 1 web no incluye desarrollar la aplicación Flutter, su base local, operación offline, sincronización, captura de evidencias ni firma manuscrita. Estas funciones pertenecen al plan móvil. La existencia de una relación entre ambos productos no convierte sus tareas en alcance del sprint web.

---

## 17. Indicadores para evaluar el resultado

Los indicadores siguientes permiten comprobar el avance y la calidad del MVP. Sus metas numéricas deben aprobarse cuando dependan de volúmenes o niveles de servicio todavía no definidos.

| Dimensión | Indicador verificable |
|---|---|
| Cobertura funcional | Requerimientos de Fase 1 implementados y aceptados / requerimientos aprobados para el MVP. |
| Seguridad multiempresa | Casos de prueba de aislamiento aprobados; ningún acceso cruzado no autorizado. |
| Administración | Flujos de usuarios, roles y permisos ejecutados correctamente. |
| Gestión empresarial | Operaciones de clientes, servicios y proveedores validadas con datos de prueba. |
| Facturación | Documentos generados y controlados según formatos; emisión electrónica validada o bloqueo documentado. |
| Cobranza | Pagos completos y parciales con saldos correctos. |
| Auditoría | Acciones críticas con actor, fecha y detalle de cambio registrados. |
| Calidad | Defectos críticos y altos pendientes al cierre. |
| Rendimiento | Tiempos medidos bajo una carga de prueba acordada. |
| Continuidad | Backup y procedimiento de recuperación probados. |
| Aceptación | Casos UAT aprobados por responsables designados. |

---

## 18. Documentos técnicos relacionados

Este informe proporciona la visión general del producto web y de su objetivo en la Fase 1. Debe leerse junto con los documentos de detalle:

- `HISP_Matriz_Definicion_Funcional_Fase_1.xlsx` — matriz de definición funcional.
- `HISP_Requerimientos_Funcionales_Web.md` — especificación de requerimientos funcionales web RF-WEB-001 a RF-WEB-145.
- `HISP_Requerimientos_No_Funcionales_Web.md` — especificación de requerimientos no funcionales RNF-WEB-001 a RNF-WEB-055.
- `HISP_Diseno_Preliminar_Base_de_Datos_V1.md` — diseño preliminar del modelo de datos.
- `HISP_Plan_Integral_de_Seguridad_V1.md` — controles y pruebas de seguridad.
- `HISP_Plan_Maestro_de_Pruebas_V1.md` — estrategia y catálogo de pruebas.
- `HISP_Informe_Detallado_Sprint_1.md` — arquitectura, identidad y seguridad base.
- `HISP_Informe_Detallado_Sprint_2.md` — clientes, servicios y proveedores.
- `HISP_Informe_Detallado_Sprint_3.md` — facturación, cobranza, QA y liberación.

Los documentos de requerimientos mantienen estados de confirmado, condicionado, pendiente y excluido. En caso de discrepancia, una decisión posterior aprobada por el responsable del negocio debe actualizar la matriz y los documentos relacionados para conservar una única fuente de verdad.

---

## 19. Declaración final del alcance

La Fase 1 de Corporación ISONET tiene como finalidad entregar una primera versión web que centralice y controle las operaciones empresariales priorizadas de COTAS PERÚ S.A.C. en una plataforma multiempresa, con usuarios y permisos diferenciados, información relacional consistente, módulos de clientes, servicios, proveedores, facturación y cobranza, y capacidades transversales de auditoría, consulta y reportes.

El éxito de esta fase no se mide por la cantidad de pantallas desarrolladas, sino por la capacidad del sistema para ejecutar correctamente los procesos aprobados, proteger la información de cada empresa, mantener la integridad de los datos y proporcionar trazabilidad verificable. Las funciones cuya regla de negocio, integración o validación tributaria permanezca pendiente deberán mantenerse condicionadas o fuera de producción hasta que exista aprobación.

**Fin del informe.**
