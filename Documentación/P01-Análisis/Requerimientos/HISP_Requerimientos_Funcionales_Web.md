# H-ISP — Especificación de Requerimientos Funcionales
## Sistema Web: Corporación ISONET

**Código:** RF-WEB-HISP-001  
**Versión:** 1.0  
**Estado:** Borrador funcional consolidado para validación  
**Proyecto:** H-ISP — COTAS PERÚ S.A.C.  
**Aplicación:** Corporación ISONET (sistema web)  
**Alcance:** Fase 1  
**Actores:** Administrador general y Administrador  
**Fecha de elaboración:** 04/12/2026

---

## 1. Propósito

Este documento define los requerimientos funcionales de la aplicación web **Corporación ISONET**, componente web de la plataforma H-ISP. Describe los servicios, operaciones y comportamientos que el sistema deberá ofrecer durante la Fase 1.

La especificación se construye a partir de la matriz funcional de Fase 1, los documentos AS-IS de los procesos P01–P06, los formatos empresariales proporcionados y las decisiones posteriores comunicadas por el proyecto.

Este documento no reemplaza las historias de usuario. Las historias describen necesidades desde la perspectiva de cada actor; los requerimientos funcionales consolidan las capacidades que el sistema debe implementar.

## 2. Fuentes documentales consideradas

- `HISP_Matriz_Definicion_Funcional_Fase_1.xlsx`, hojas **Procesos Fase 1** y **Sistema Web**.
- `P01_Gestion_de_Clientes_AS-IS.md`.
- `P02_Gestion_Comercial_y_Contractual_AS-IS.md`.
- `P03_Gestion_de_Proveedores_AS-IS.md`, actualizado con la nueva documentación.
- `P04_Gestion_de_Facturacion_y_Emision_de_Documentos_AS-IS.md`.
- `P05_Gestion_de_Cobranza_AS-IS.md`.
- `P06_Gestion_de_Instalaciones_y_Conformidad_del_Servicio_AS-IS.md`.
- `Informe_Integral_Levantamiento_Analisis_Procesos_H-ISP_AS-IS.docx`.
- Archivos de `JONNY.zip`: registro de proveedores, pago a proveedores, registro de servicios 2026, alquiler de nodos y documentación complementaria.
- Archivos de `DOCUMENTACION PARA SISTEMA(1).zip`: registros de clientes, cobranza, formatos anteriores de recibos, facturas, invoices y acta de conformidad.
- Decisiones posteriores del usuario sobre roles, facturación electrónica, códigos de barras, visitas previas, recibos y permisos.

### 2.1 Criterio de trazabilidad

Cada requerimiento se identifica con un código único. Su estado indica el grado de definición:

- **Confirmado:** la capacidad o regla está expresamente respaldada por la matriz, documentos o decisión posterior.
- **Condicionado:** la capacidad está prevista, pero su implementación depende de pruebas, aprobación de formato o decisión pendiente.
- **Pendiente:** existe una necesidad identificada, pero falta definir regla, campos, catálogo, alcance o comportamiento.
- **Excluido:** no forma parte de la Fase 1 conforme a una decisión expresa.

Los requerimientos condicionados y pendientes no deben convertirse en comportamiento definitivo sin cerrar su dependencia.

## 3. Alcance funcional de la aplicación web

Corporación ISONET será la aplicación web de una plataforma centralizada para las cuatro empresas del grupo. El sistema deberá permitir la gestión de información y operaciones de acuerdo con los permisos asignados a cada usuario.

### 3.1 Actores de la aplicación web

**Administrador general**
- Tiene el nivel global de administración de la plataforma.
- Gestiona usuarios, permisos, empresas y configuraciones generales.
- Puede consultar información individual o consolidada de las empresas, de acuerdo con las reglas de administración.

**Administrador**
- Ejecuta las operaciones de los módulos que le fueron autorizados.
- Su acceso depende de los permisos asignados por el Administrador general.
- No administra ni amplía sus propios permisos.
- No obtiene acceso global por el solo hecho de tener el rol Administrador.

**Fuera del alcance de este documento**
- El Técnico no es actor del sistema web para esta especificación. Sus funciones se documentan en las historias de usuario de H-ISP App.
- Las funciones de supervisión y asignación de tareas a técnicos se deberán especificar para los actores de supervisión que correspondan, sin confundirlas con el rol Técnico.

### 3.2 Procesos incluidos

| Código | Proceso | Alcance web |
|---|---|---|
| P01 | Gestión de clientes | Registro, consulta, actualización y asociación de servicios |
| P02 | Gestión comercial y contractual del servicio | Planes, convenios, condiciones, contratos, vigencia y modificaciones |
| P03 | Gestión de proveedores | Proveedores, servicios contratados, pagos y nodos según documentación disponible |
| P04 | Gestión de facturación y emisión de documentos | Preparación, registro, emisión condicionada y seguimiento de documentos |
| P05 | Gestión de cobranza | Obligaciones, pagos, pagos parciales, detracciones, rendición y reportes |
| P06 | Gestión de instalaciones y conformidad del servicio | Consulta web de intervenciones, actas, firmas, equipos y seguimiento |
| Transversal | Administración y seguridad | Usuarios, permisos, multiempresa, auditoría |
| Transversal | Reportes y exportaciones | Consultas, filtros y salidas documentales |
| Transversal | Notificaciones y recordatorios | Programación de avisos y vencimientos |
| Transversal | Inventario | Catálogo y trazabilidad de materiales/productos con códigos de barras, según alcance por cerrar |

## 4. Requerimientos funcionales

# RF-01 — Autenticación y acceso

### RF-WEB-001 — Inicio de sesión
**Descripción:** El sistema deberá permitir que los usuarios registrados ingresen a Corporación ISONET mediante credenciales válidas.

**Actores:** Administrador general y Administrador.  
**Estado:** Confirmado.

**Criterios:**
- Validar las credenciales contra el mecanismo de autenticación central.
- Identificar el usuario y su estado.
- Cargar los permisos y empresas autorizadas.
- Impedir el acceso a usuarios desactivados o no autorizados.
- No revelar si el error corresponde específicamente al usuario o a la contraseña.

### RF-WEB-002 — Control de acceso según rol y permisos
**Descripción:** El sistema deberá habilitar las funciones de acuerdo con el rol y los permisos efectivos del usuario.

**Estado:** Confirmado.

**Criterios:**
- Diferenciar Administrador general y Administrador.
- El Administrador general tendrá capacidades globales de administración.
- El Administrador accederá solo a las empresas, módulos, registros, acciones y campos que le hayan sido autorizados.
- El control deberá aplicarse en la interfaz y en el backend.
- La ocultación de opciones en la interfaz no sustituye la validación del backend.

### RF-WEB-003 — Política de sesión
**Descripción:** El sistema deberá controlar la vigencia de las sesiones.

**Estado:** Confirmado parcialmente.

**Criterios:**
- La matriz establece cierre automático de sesión después de tres minutos sin actividad.
- El sistema deberá considerar actividad del usuario para reiniciar el periodo de inactividad.
- Al expirar la sesión, las operaciones protegidas deberán requerir autenticación nuevamente.

**Pendiente:** precisar qué eventos cuentan como actividad y cómo se manejarán formularios con información no guardada.

### RF-WEB-004 — Código de verificación en el acceso
**Descripción:** El sistema deberá contemplar el uso de un código de verificación como parte de la seguridad del inicio de sesión.

**Estado:** Confirmado como requerimiento general; mecanismo pendiente.

**Pendiente:** definir canal de envío, vigencia, número de intentos, reenvío, recuperación y tratamiento de pérdida de acceso al canal.

### RF-WEB-005 — Cambio de contraseña del personal
**Descripción:** El Administrador general deberá poder cambiar la contraseña de un usuario del personal desde la administración de usuarios.

**Estado:** Confirmado.

**Restricción:** no se implementará una opción autónoma de restablecimiento de contraseña para el personal en el flujo ordinario descrito por la matriz. El Administrador general podrá cambiar la contraseña del personal desde el sistema.

### RF-WEB-006 — Cambio de contraseña del Administrador general
**Descripción:** El Administrador general deberá poder cambiar su propia contraseña desde el sistema.

**Estado:** Confirmado.

**Pendiente:** definir política de complejidad, historial, expiración y recuperación segura.

# RF-02 — Administración de usuarios

### RF-WEB-007 — Registrar usuarios
**Descripción:** El Administrador general deberá poder registrar usuarios del personal.

**Estado:** Confirmado.

**Datos identificados en la matriz y observaciones:**
- Datos de identificación del personal.
- Rol o roles asignados.
- Empresas autorizadas.
- Datos de contacto.
- Uno o más correos corporativos.
- Número de celular.
- Indicación de celular proporcionado por la empresa, cuando corresponda.

**Criterios:**
- Validar los datos obligatorios que se definan.
- Evitar duplicidades según identificadores definidos.
- Asociar el usuario con sus empresas y permisos iniciales.
- Mantener trazabilidad del alta.

### RF-WEB-008 — Editar usuarios
**Descripción:** El Administrador general deberá poder modificar la información de los usuarios.

**Estado:** Confirmado.

**Criterios:**
- Permitir actualizar datos autorizados.
- Permitir modificar roles y permisos.
- Registrar quién realizó el cambio y cuándo.
- No eliminar el historial de actividad generado por el usuario.

### RF-WEB-009 — Activar y desactivar usuarios
**Descripción:** El Administrador general deberá poder habilitar o inhabilitar el acceso de un usuario.

**Estado:** Confirmado.

**Criterios:**
- La desactivación deberá impedir nuevos accesos.
- La desactivación no deberá eliminar el historial.
- La reactivación deberá restablecer el acceso conforme a los permisos vigentes.
- Los cambios deberán quedar auditados.

### RF-WEB-010 — Asignar roles principales
**Descripción:** El Administrador general deberá asignar los roles principales definidos para la plataforma.

**Estado:** Confirmado por decisión del proyecto.

**Roles principales:**
- Administrador general.
- Administrador.
- Técnico (rol operativo de la aplicación móvil; no es actor de esta especificación web).

**Regla:** un usuario podrá tener más de un rol cuando la configuración lo permita; el acceso efectivo se determinará mediante permisos.

### RF-WEB-011 — Asignar empresas autorizadas
**Descripción:** El Administrador general deberá configurar a qué empresas puede acceder cada usuario.

**Estado:** Confirmado.

**Criterios:**
- Permitir asignar una o varias empresas.
- Restringir consultas y operaciones a las empresas autorizadas.
- Permitir acceso consolidado solo cuando se conceda expresamente.
- Mantener la asignación en la sesión y en las validaciones del backend.

### RF-WEB-012 — Configurar permisos por módulo y submódulo
**Descripción:** El Administrador general deberá configurar los módulos y submódulos disponibles para cada usuario.

**Estado:** Confirmado.

### RF-WEB-013 — Configurar permisos por acción
**Descripción:** El sistema deberá permitir asignar permisos de lectura, creación, edición y eliminación, además de otras acciones específicas que se definan para cada módulo.

**Estado:** Confirmado.

**Pendiente:** catálogo definitivo de acciones por módulo; no asumir que todas las acciones CRUD aplican a todos los recursos.

### RF-WEB-014 — Configurar permisos por alcance de registros
**Descripción:** El sistema deberá permitir restringir qué registros puede consultar o modificar un usuario dentro de un módulo.

**Estado:** Confirmado; matriz detallada pendiente.

**Alcances identificados:**
- Registros de una empresa específica.
- Registros de varias empresas autorizadas.
- Registros de clientes determinados.
- Registros asignados o delimitados por criterios que apruebe la empresa.

### RF-WEB-015 — Configurar permisos por campos y categorías
**Descripción:** El sistema deberá permitir habilitar u ocultar categorías y campos de información según los permisos.

**Estado:** Confirmado.

**Ejemplos de información sensible:** IP y contraseña de routers y otros datos técnicos o credenciales definidos por la empresa.

### RF-WEB-016 — Restringir información sensible
**Descripción:** El sistema deberá controlar la consulta de información sensible conforme a permisos específicos.

**Estado:** Confirmado.

**Pendiente:** clasificación completa de campos sensibles, política de visualización, cifrado y registro de consultas.

### RF-WEB-017 — Autorizar consultas consolidadas
**Descripción:** El sistema deberá permitir que el Administrador general autorice a determinados usuarios a consultar información de varias empresas de forma consolidada.

**Estado:** Confirmado.

### RF-WEB-018 — Consultar y administrar actividad de usuarios
**Descripción:** El Administrador general deberá poder consultar información de actividad relevante de los usuarios a través del módulo de auditoría.

**Estado:** Confirmado.

# RF-03 — Gestión multiempresa

### RF-WEB-019 — Mantener las cuatro empresas en una sola plataforma
**Descripción:** El sistema deberá administrar las cuatro empresas dentro de una única plataforma web y una única base de datos centralizada.

**Estado:** Confirmado.

**Restricción:** no se desarrollarán cuatro sistemas ni cuatro bases de datos independientes.

### RF-WEB-020 — Registrar la pertenencia empresarial en cada registro
**Descripción:** Cada registro de negocio deberá conservar la empresa a la que pertenece.

**Estado:** Confirmado.

**Criterio:** los registros deberán conservar su identificación empresarial durante su ciclo de vida.

### RF-WEB-021 — Consultar información por empresa
**Descripción:** El sistema deberá permitir filtrar y consultar información de una empresa específica.

**Estado:** Confirmado.

### RF-WEB-022 — Consultar información consolidada
**Descripción:** El sistema deberá permitir consultas conjuntas de varias empresas para usuarios autorizados.

**Estado:** Confirmado.

### RF-WEB-023 — Filtrar listados y reportes por empresa
**Descripción:** Los listados y reportes deberán permitir filtrar por empresa dentro del alcance autorizado.

**Estado:** Confirmado.

### RF-WEB-024 — Restringir la información según empresa autorizada
**Descripción:** El sistema deberá impedir que un usuario consulte o modifique registros de empresas no autorizadas.

**Estado:** Confirmado.

### RF-WEB-025 — Trabajar con varias empresas sin cerrar sesión
**Descripción:** Un usuario autorizado podrá trabajar con más de una empresa dentro de la misma sesión.

**Estado:** Confirmado.

**Pendiente:** definir la interacción de selección de empresa y cómo se identifica visualmente el contexto empresarial activo.

# RF-04 — Gestión de clientes (P01)

### RF-WEB-026 — Registrar clientes domésticos
**Descripción:** El sistema deberá permitir registrar clientes domésticos como personas naturales.

**Estado:** Confirmado.

### RF-WEB-027 — Registrar clientes corporativos
**Descripción:** El sistema deberá permitir registrar clientes corporativos como personas jurídicas.

**Estado:** Confirmado.

### RF-WEB-028 — Registrar identificación del cliente
**Descripción:** El sistema deberá registrar DNI o RUC según el tipo de cliente, además de nombres y apellidos o razón social.

**Estado:** Confirmado.

### RF-WEB-029 — Registrar direcciones del cliente
**Descripción:** El sistema deberá permitir registrar dirección de facturación y dirección de instalación, cuando corresponda.

**Estado:** Confirmado.

### RF-WEB-030 — Registrar contactos y teléfonos
**Descripción:** El sistema deberá permitir registrar contactos y números telefónicos asociados al cliente.

**Estado:** Confirmado.

### RF-WEB-031 — Exigir correo electrónico
**Descripción:** El sistema deberá exigir un correo electrónico para completar el registro del cliente.

**Estado:** Confirmado.

### RF-WEB-032 — Registrar ubicación geográfica
**Descripción:** El sistema deberá registrar latitud y longitud de la ubicación del cliente o instalación.

**Estado:** Confirmado.

### RF-WEB-033 — Registrar ubicación mediante Google Maps y fotografía de fachada
**Descripción:** El sistema deberá permitir registrar la ubicación del cliente con referencia geográfica de Google Maps y fotografía de fachada.

**Estado:** Confirmado como decisión posterior.

**Pendiente:** definir integración técnica, fuente de coordenadas, formato y almacenamiento de fotografía.

### RF-WEB-034 — Consultar y buscar clientes
**Descripción:** El sistema deberá permitir consultar clientes y aplicar filtros de búsqueda.

**Estado:** Confirmado.

### RF-WEB-035 — Editar información del cliente
**Descripción:** El sistema deberá permitir actualizar datos del cliente conforme a los permisos.

**Estado:** Confirmado.

### RF-WEB-036 — Asociar múltiples servicios a un cliente
**Descripción:** El sistema deberá permitir que un cliente tenga más de un servicio.

**Estado:** Confirmado.

### RF-WEB-037 — Registrar planes por servicio
**Descripción:** El sistema deberá asociar el plan correspondiente a cada servicio del cliente.

**Estado:** Confirmado.

### RF-WEB-038 — Registrar información técnica del servicio
**Descripción:** El sistema deberá registrar capacidad, equipos y parámetros técnicos asociados al servicio.

**Estado:** Confirmado.

### RF-WEB-039 — Registrar IP y contraseña del router
**Descripción:** El sistema deberá permitir registrar IP y contraseña del router como información técnica sensible.

**Estado:** Confirmado.

**Restricción:** su consulta deberá estar restringida por permisos. La política de cifrado, visualización y acceso debe cerrarse antes de producción.

### RF-WEB-040 — Gestionar clientes por empresa
**Descripción:** El sistema deberá mantener la relación del cliente con la empresa correspondiente.

**Estado:** Confirmado por decisión posterior.

**Regla:** cuando un cliente contrata servicios con más de una empresa, se gestionará por empresa según la regla acordada; el modelo deberá conservar las relaciones sin confundir los servicios prestados por cada entidad.

### RF-WEB-041 — Consultar antecedentes del cliente
**Descripción:** El sistema deberá permitir consultar antecedentes y observaciones del cliente.

**Estado:** Pendiente.

**Pendiente:** definir qué tipos de antecedentes se registran y cuáles se muestran en el historial.

# RF-05 — Planes, convenios y condiciones comerciales (P02)

### RF-WEB-042 — Registrar planes comerciales
**Descripción:** El sistema deberá permitir registrar planes comerciales.

**Estado:** Confirmado.

### RF-WEB-043 — Modificar planes comerciales
**Descripción:** El sistema deberá permitir modificar planes y sus condiciones.

**Estado:** Confirmado.

### RF-WEB-044 — Activar y desactivar planes
**Descripción:** El sistema deberá permitir activar o desactivar planes para nuevas contrataciones.

**Estado:** Confirmado.

**Pendiente:** definir el tratamiento de servicios existentes cuando un plan se desactive o modifique.

### RF-WEB-045 — Registrar precios, moneda y condiciones
**Descripción:** El sistema deberá registrar precios y condiciones comerciales del plan.

**Estado:** Confirmado.

**Regla:** las monedas admitidas son soles (PEN) y dólares estadounidenses (USD).

### RF-WEB-046 — Registrar tipos de servicio y capacidad
**Descripción:** El sistema deberá permitir clasificar el tipo de servicio y registrar su capacidad.

**Estado:** Confirmado; catálogo de tipos pendiente.

### RF-WEB-047 — Registrar convenios comerciales
**Descripción:** El sistema deberá permitir registrar convenios de distinta naturaleza.

**Estado:** Confirmado.

### RF-WEB-048 — Registrar acuerdos de uso de infraestructura
**Descripción:** El sistema deberá permitir registrar acuerdos como el uso de infraestructura o espacios físicos de un cliente para instalar equipos.

**Estado:** Confirmado.

### RF-WEB-049 — Tratar los convenios como clientes
**Descripción:** Los convenios deberán poder registrarse dentro del listado de clientes y contar con una clasificación que los identifique como convenios.

**Estado:** Confirmado.

### RF-WEB-050 — Asociar planes y convenios a servicios
**Descripción:** El sistema deberá vincular planes y convenios con el cliente o servicio correspondiente.

**Estado:** Confirmado.

### RF-WEB-051 — Registrar etapas previas a la contratación
**Descripción:** El sistema deberá registrar etapas como carta de presentación, análisis de requerimientos y propuesta económica como datos estructurados.

**Estado:** Confirmado.

**Restricción:** no se almacenarán archivos de contratos ni documentos adjuntos como repositorio documental en esta fase.

### RF-WEB-052 — Registrar análisis de requerimientos
**Descripción:** El sistema deberá registrar la información estructurada del análisis de requerimientos del cliente.

**Estado:** Confirmado; campos por definir.

### RF-WEB-053 — Registrar propuesta económica
**Descripción:** El sistema deberá registrar monto, moneda, fecha y estado de la propuesta económica.

**Estado:** Confirmado.

### RF-WEB-054 — Configurar etapas y estados contractuales
**Descripción:** El sistema deberá permitir registrar etapas y estados variables del proceso contractual, debido a que los contratos no siguen necesariamente la misma secuencia.

**Estado:** Confirmado como comportamiento configurable.

**Pendiente:** definir quién configura el catálogo, cómo se ordenan las etapas y qué condiciones permiten avanzar entre ellas.

### RF-WEB-055 — Registrar datos del contrato
**Descripción:** El sistema deberá registrar los datos estructurados del contrato firmado, vinculados con empresa, cliente y condiciones.

**Estado:** Confirmado.

### RF-WEB-056 — Registrar modalidad de contratación
**Descripción:** El sistema deberá permitir clasificar la modalidad de contratación en compra directa, contrataciones o licitaciones.

**Estado:** Confirmado.

### RF-WEB-057 — Registrar fecha de firma y vigencia
**Descripción:** El sistema deberá registrar fecha de firma, inicio, fin y situación de vigencia del contrato o servicio.

**Estado:** Confirmado.

### RF-WEB-058 — Controlar plazo de instalación en días hábiles
**Descripción:** El sistema deberá controlar el plazo de instalación asociado al contrato, utilizando días hábiles y el plazo específico registrado para ese caso.

**Estado:** Confirmado parcialmente.

**Reglas:**
- No se utilizará un plazo fijo universal de 30 días.
- El plazo dependerá del contrato y de lo acordado con el cliente.
- Se debe considerar que la instalación puede ejecutarse antes y el tiempo restante utilizarse para pruebas.

**Pendiente:** definir calendario laboral, feriados, fecha inicial de cómputo y tratamiento de cambios de plazo.

### RF-WEB-059 — Registrar modificaciones comerciales y contractuales
**Descripción:** El sistema deberá permitir registrar modificaciones de planes, capacidad, renta, condiciones y datos contractuales.

**Estado:** Confirmado.

### RF-WEB-060 — Conservar historial de modificaciones
**Descripción:** El sistema deberá conservar la trazabilidad de cambios en la información comercial y contractual.

**Estado:** Confirmado.

**Criterio:** auditoría deberá identificar usuario, fecha/hora, elemento afectado y cambio realizado.

### RF-WEB-061 — Consultar vigencia y situación del servicio
**Descripción:** El sistema deberá permitir consultar el estado y vigencia de contratos y servicios.

**Estado:** Confirmado.

### RF-WEB-062 — Programar notificaciones de vencimiento
**Descripción:** El sistema deberá permitir programar avisos relacionados con vencimientos de planes y servicios.

**Estado:** Confirmado como funcionalidad programable.

**Ejemplos expresamente planteados:** avisos unos días antes, un día antes o después del vencimiento. Los intervalos y destinatarios deben ser configurables.

# RF-06 — Gestión de proveedores (P03)

La documentación nueva permite definir una base funcional para P03. El alcance se limita a los registros y controles respaldados por los formatos disponibles. No se incorporan compras, cotizaciones, órdenes de compra, recepción de mercadería ni otros flujos que no estén documentados.

### RF-WEB-063 — Registrar proveedores
**Descripción:** El sistema deberá permitir registrar proveedores y sus datos de identificación.

**Estado:** Confirmado por los formatos nuevos.

**Datos observados:**
- RUC/DNI, según corresponda.
- Nombre o razón social.
- Datos de contacto.
- Información de la empresa contratante.
- Observaciones.

### RF-WEB-064 — Consultar y buscar proveedores
**Descripción:** El sistema deberá permitir consultar proveedores registrados y localizar sus datos.

**Estado:** Confirmado por necesidad operativa y formatos.

### RF-WEB-065 — Editar información del proveedor
**Descripción:** El sistema deberá permitir actualizar los datos del proveedor conforme a permisos.

**Estado:** Confirmado por la gestión de registros y contratos modificables.

### RF-WEB-066 — Registrar servicios contratados a proveedores
**Descripción:** El sistema deberá permitir registrar los servicios contratados a cada proveedor.

**Estado:** Confirmado por `FORMATO DE REGISTRO DE PROVEEDORES.xlsx` y `REGISTRO DE SERVICIOS 2026.xlsx`.

**Datos observados:**
- Empresa contratante.
- Proveedor.
- Tipo de servicio.
- Capacidad.
- Número y fecha de contrato.
- Fecha de activación.
- Fecha de facturación.
- Costos de instalación y renta.
- Moneda.
- Datos técnicos asociados al servicio, cuando correspondan.
- Cliente y dirección vinculados, cuando correspondan.
- Estado y observaciones.

### RF-WEB-067 — Registrar condiciones económicas de servicios de proveedores
**Descripción:** El sistema deberá registrar costos de instalación, renta, moneda y demás condiciones económicas contenidas en los formatos.

**Estado:** Confirmado.

### RF-WEB-068 — Modificar condiciones de contratos con proveedores
**Descripción:** El sistema deberá permitir actualizar condiciones de un contrato de proveedor durante su vigencia, por ejemplo, cambios de ancho de banda.

**Estado:** Confirmado.

**Criterio:** la modificación deberá conservar historial y trazabilidad.

### RF-WEB-069 — Registrar facturas y obligaciones de pago a proveedores
**Descripción:** El sistema deberá registrar la información de facturas y obligaciones pendientes de pago a proveedores.

**Estado:** Confirmado por `FORMATO PAGO A PROVEEDORES.xlsx`.

**Datos observados:**
- Empresa contratante.
- Proveedor.
- Lugar de instalación.
- Periodo del servicio.
- Número de factura.
- Fecha de emisión.
- Fecha de vencimiento.
- Monto por servicio.
- Notas de crédito.
- Total a pagar.
- Detracción en dólares.
- Tipo de cambio.
- Detracción en soles.
- Renta a pagar.
- Fechas de pago de detracción y renta.
- Estado y observaciones.

### RF-WEB-070 — Registrar pagos a proveedores
**Descripción:** El sistema deberá permitir registrar las fechas y datos de pago de las obligaciones de proveedores.

**Estado:** Confirmado por formatos.

### RF-WEB-071 — Consultar pagos a proveedores por periodo
**Descripción:** El sistema deberá permitir filtrar la información de pagos a proveedores por año, mes y semana.

**Estado:** Confirmado por decisión posterior.

### RF-WEB-072 — Clasificar requerimientos de pago por quincena
**Descripción:** El sistema deberá permitir identificar los requerimientos de pago correspondientes a primera y segunda quincena.

**Estado:** Confirmado por decisión posterior.

### RF-WEB-073 — Generar reportes de proveedores
**Descripción:** El sistema deberá permitir consultar reportes de deudas pendientes y facturas pagadas.

**Estado:** Confirmado por los formatos proporcionados.

### RF-WEB-074 — Registrar servicios y pagos asociados a nodos
**Descripción:** El sistema deberá permitir registrar alquileres de nodos y su información asociada.

**Estado:** Confirmado por `REGISTRO DE SERVICIOS 2026.xlsx`, hojas de alquiler y registro de nodos.

**Datos observados:** nodo, arrendador, periodos, condiciones, montos, medios de pago y números de operación.

### RF-WEB-075 — Programar recordatorios de proveedores
**Descripción:** El sistema deberá permitir programar recordatorios asociados a contratos y vencimientos de proveedores.

**Estado:** Confirmado como requerimiento; eventos y destinatarios por definir.

### RF-WEB-076 — Consultar el historial de condiciones y pagos de proveedores
**Descripción:** El sistema deberá permitir consultar la información histórica disponible de contratos, condiciones y pagos de proveedores.

**Estado:** Pendiente de definir el nivel de historial y vistas.

# RF-07 — Tipo de cambio

### RF-WEB-077 — Consultar tipo de cambio desde SUNAT
**Descripción:** El sistema deberá consultar el tipo de cambio desde el portal de SUNAT.

**Estado:** Confirmado.

### RF-WEB-078 — Actualizar el tipo de cambio automáticamente
**Descripción:** El sistema deberá actualizar el valor cuando corresponda conforme a la fuente definida.

**Estado:** Confirmado; frecuencia y mecanismo técnico pendientes.

### RF-WEB-079 — Consultar tipo de cambio vigente
**Descripción:** El sistema deberá mostrar el tipo de cambio vigente disponible.

**Estado:** Confirmado.

### RF-WEB-080 — Conservar histórico del tipo de cambio
**Descripción:** El sistema deberá conservar los valores históricos consultados.

**Estado:** Confirmado.

### RF-WEB-081 — Registrar el tipo de cambio aplicado a cada operación
**Descripción:** Cada operación que utilice conversión deberá conservar el tipo de cambio aplicado en el momento de su registro.

**Estado:** Confirmado.

**Regla:** no recalcular operaciones históricas cuando cambie el tipo de cambio vigente.

### RF-WEB-082 — Operar con PEN y USD
**Descripción:** El sistema deberá admitir soles peruanos y dólares estadounidenses.

**Estado:** Confirmado.

**Pendiente:** la respuesta «no tiene» respecto de contingencia ante falta de respuesta de SUNAT no define si se bloquea la operación o qué valor se utiliza. No implementar un mecanismo de contingencia por inferencia.

# RF-08 — Facturación y emisión de documentos (P04)

### RF-WEB-083 — Preparar información para facturación
**Descripción:** El sistema deberá reunir la información del cliente, servicio, plan, periodo y condiciones necesarias para registrar o emitir documentos.

**Estado:** Confirmado.

### RF-WEB-084 — Consultar información de cliente y servicio para facturar
**Descripción:** El sistema deberá permitir consultar la información asociada al cliente y servicio requerida para facturación.

**Estado:** Confirmado.

### RF-WEB-085 — Registrar conceptos facturables
**Descripción:** El sistema deberá permitir registrar y administrar conceptos facturables.

**Estado:** Confirmado; catálogo de conceptos pendiente de consolidación.

### RF-WEB-086 — Registrar periodos de facturación
**Descripción:** El sistema deberá permitir registrar el periodo al que corresponde cada documento.

**Estado:** Confirmado; ciclos y reglas periódicas pendientes.

### RF-WEB-087 — Registrar moneda e importes
**Descripción:** El sistema deberá registrar importes en PEN o USD conforme al documento.

**Estado:** Confirmado.

### RF-WEB-088 — Registrar recibos internos con el nuevo formato
**Descripción:** El sistema deberá contemplar el registro de recibos internos utilizando el formato vigente que proporcionará la empresa.

**Estado:** Condicionado.

**Regla:** los formatos antiguos de recibos incluidos en la documentación anterior quedan como referencia histórica y no deben considerarse la plantilla vigente. El usuario indicó que se trabajará con nuevos recibos.

**Pendiente:** recibir el nuevo formato y definir la numeración/correlativo. La observación de que los recibos anteriores ya no se manejan impide asumir que su flujo siga vigente.

### RF-WEB-089 — Registrar facturas
**Descripción:** El sistema deberá registrar facturas y su información asociada.

**Estado:** Confirmado.

### RF-WEB-090 — Integrar emisión electrónica con proveedor externo
**Descripción:** El sistema podrá integrarse con un proveedor de facturación electrónica para emitir documentos oficiales, sujeto a pruebas satisfactorias.

**Estado:** Condicionado.

**Proveedores que se evaluarán:** Feasy y APISPERU.

**Criterio de aceptación para la decisión:** realizar pruebas funcionales y verificar que la emisión se complete correctamente y que los documentos puedan consultarse en SUNAT según el flujo aplicable.

No se declara confirmada la implementación productiva de ninguno de los proveedores hasta concluir las pruebas.

### RF-WEB-091 — Evaluar proveedor alternativo de facturación
**Descripción:** La arquitectura deberá permitir evaluar la utilización de un proveedor secundario de facturación como contingencia si el proveedor principal presenta una indisponibilidad confirmada.

**Estado:** Propuesta técnica derivada de una decisión del usuario; requiere diseño y validación.

**Criterios por definir:** detección de indisponibilidad, idempotencia, consulta de estado, prevención de doble emisión, tratamiento de solicitudes cuyo resultado sea incierto y registro del proveedor utilizado.

### RF-WEB-092 — Registrar invoices comerciales
**Descripción:** El sistema deberá permitir registrar invoices utilizando los dos formatos comerciales identificados por la empresa.

**Estado:** Confirmado.

**Restricción:** los ejemplos revisados indican que son documentos comerciales no válidos para efectos tributarios. No deben confundirse con facturas electrónicas.

### RF-WEB-093 — Gestionar conceptos de facturación
**Descripción:** El sistema deberá permitir gestionar el catálogo de conceptos utilizados en los documentos.

**Estado:** Confirmado.

### RF-WEB-094 — Aplicar condición de convenio de Internet gratuito
**Descripción:** El sistema deberá contemplar que los convenios registrados como clientes reciben el servicio de Internet gratuito, conforme a la condición informada.

**Estado:** Confirmado parcialmente.

**Pendiente:** definir cómo se refleja la condición en facturación y cobranza, y qué conceptos o documentos se generan, si corresponde.

### RF-WEB-095 — Controlar documentos emitidos
**Descripción:** El sistema deberá permitir consultar documentos emitidos y su estado.

**Estado:** Confirmado.

### RF-WEB-096 — Registrar seguimiento de envío
**Descripción:** El sistema deberá registrar fecha y estado de envío del documento al cliente.

**Estado:** Confirmado; medio de envío pendiente.

### RF-WEB-097 — Exportar documentos según formatos empresariales
**Descripción:** El sistema deberá generar documentos conservando el diseño de los ejemplos o plantillas que la empresa valide.

**Estado:** Confirmado como criterio de formato; plantillas nuevas pendientes de validación.

### RF-WEB-098 — Gestionar series y numeración por empresa
**Descripción:** El sistema deberá administrar series propias para cada empresa y numeración de documentos.

**Estado:** Confirmado parcialmente.

**Pendiente:** tipos de documento numerados, correlativos iniciales, reglas de secuencia, anulaciones y tratamiento de numeraciones anteriores.

# RF-09 — Cobranza (P05)

### RF-WEB-099 — Consultar obligaciones pendientes
**Descripción:** El sistema deberá mostrar obligaciones pendientes por cliente, periodo y empresa.

**Estado:** Confirmado.

### RF-WEB-100 — Registrar estados de pago
**Descripción:** El sistema deberá registrar y consultar el estado de cada obligación.

**Estado:** Confirmado.

**Estados respaldados por los documentos:** pendiente, parcial, cancelado/pagado y, para ciertos registros, anulado. La equivalencia y catálogo unificado deben validarse.

### RF-WEB-101 — Registrar pagos de clientes domésticos
**Descripción:** El sistema deberá permitir registrar pagos asociados a obligaciones de clientes domésticos.

**Estado:** Confirmado.

### RF-WEB-102 — Registrar pagos de clientes corporativos
**Descripción:** El sistema deberá permitir registrar pagos asociados a facturas o invoices de clientes corporativos.

**Estado:** Confirmado.

### RF-WEB-103 — Registrar fecha, medio y monto del pago
**Descripción:** El sistema deberá registrar fecha, medio e importe del pago.

**Estado:** Confirmado.

**Medios identificados:** cuenta bancaria, Yape, efectivo y cheque.

### RF-WEB-104 — Registrar pagos parciales
**Descripción:** El sistema deberá permitir registrar pagos por una parte de la obligación.

**Estado:** Confirmado.

### RF-WEB-105 — Calcular y consultar saldos pendientes
**Descripción:** El sistema deberá calcular el saldo restante después de registrar pagos parciales.

**Estado:** Confirmado.

### RF-WEB-106 — Registrar y controlar detracciones
**Descripción:** El sistema deberá registrar importes y estados de detracciones vinculadas con obligaciones correspondientes.

**Estado:** Confirmado; reglas de cálculo pendientes.

**Observación documentada:** la matriz posterior señala detracciones en dólares. Deben definirse porcentajes, moneda de origen, tipo de cambio y datos requeridos antes de implementar cálculos.

### RF-WEB-107 — Registrar rendiciones de recaudación
**Descripción:** El sistema deberá permitir registrar rendiciones y controlar la entrega del dinero recaudado.

**Estado:** Confirmado.

**Pendiente:** precisar flujo, responsables, validaciones y datos del registro. La ingeniera actualmente realiza esta actividad, pero la asignación futura dependerá de roles y permisos.

### RF-WEB-108 — Consultar montos recaudados
**Descripción:** El sistema deberá permitir consultar montos recaudados por periodo, empresa o cliente.

**Estado:** Confirmado.

### RF-WEB-109 — Consultar obligaciones pendientes
**Descripción:** El sistema deberá permitir consultar las obligaciones no canceladas.

**Estado:** Confirmado.

### RF-WEB-110 — Consultar resumen de caja
**Descripción:** El sistema deberá mostrar un resumen de recaudación y caja conforme a los datos registrados.

**Estado:** Confirmado; composición exacta del resumen pendiente.

### RF-WEB-111 — Exportar reportes de cobranza
**Descripción:** El sistema deberá permitir exportar reportes de cobranza en Excel y PDF.

**Estado:** Confirmado.

### RF-WEB-112 — Excluir pasarelas e integraciones bancarias
**Descripción:** En la Fase 1, el sistema no implementará pasarelas de pago ni integraciones bancarias para conciliación o cobro en línea.

**Estado:** Excluido.

**Criterio:** los pagos se registrarán conforme a la operación definida por la empresa, sin asumir confirmación automática de bancos o pasarelas.

# RF-10 — Instalaciones y actas: consulta web (P06)

### RF-WEB-113 — Consultar instalaciones
**Descripción:** El sistema web deberá permitir consultar los registros de instalaciones realizados desde la aplicación móvil.

**Estado:** Confirmado.

### RF-WEB-114 — Consultar información técnica de intervenciones
**Descripción:** El sistema deberá permitir consultar información técnica registrada por el Técnico, de acuerdo con permisos.

**Estado:** Confirmado.

### RF-WEB-115 — Consultar actas registradas desde móvil
**Descripción:** El sistema deberá permitir visualizar las actas registradas desde H-ISP App.

**Estado:** Confirmado.

### RF-WEB-116 — Consultar estado de las actas
**Descripción:** El sistema deberá mostrar el estado de cada acta.

**Estado:** Confirmado; catálogo de estados pendiente.

### RF-WEB-117 — Consultar firmas asociadas
**Descripción:** El sistema deberá permitir consultar la firma manuscrita asociada al acta.

**Estado:** Confirmado.

**Restricción:** la firma capturada en pantalla no se debe presentar como firma digital certificada.

### RF-WEB-118 — Consultar equipos asociados a intervenciones
**Descripción:** El sistema deberá permitir consultar los equipos registrados en instalaciones, mantenimientos y retiros.

**Estado:** Confirmado.

### RF-WEB-119 — Consultar seguimiento de instalaciones frente al plazo contractual
**Descripción:** El sistema deberá permitir comparar el avance de instalación con el plazo particular registrado para el contrato.

**Estado:** Confirmado parcialmente.

**Regla:** no utilizar 30 días fijos; considerar el plazo variable expresado en días hábiles.

# RF-11 — Inventario y códigos de barras

### RF-WEB-120 — Registrar catálogo de materiales y productos
**Descripción:** El sistema deberá permitir registrar materiales y productos del almacén.

**Estado:** Confirmado como objetivo funcional posterior.

### RF-WEB-121 — Asociar códigos de barras a productos
**Descripción:** El sistema deberá permitir asociar un código de barras a cada producto o material según el modelo de identificación que apruebe la empresa.

**Estado:** Confirmado en cuanto al uso de códigos de barras; modalidad de asignación pendiente.

### RF-WEB-122 — Consultar productos por código de barras
**Descripción:** El sistema deberá permitir localizar y consultar un producto mediante su código de barras.

**Estado:** Confirmado.

### RF-WEB-123 — Registrar movimientos de inventario
**Descripción:** El sistema deberá contemplar los movimientos de materiales y productos relacionados con las operaciones de almacén.

**Estado:** Pendiente de alcance detallado.

**Pendiente:** definir tipos de movimiento, responsables, aprobaciones, cantidades, devolución, consumo y reglas de existencias. No asumir un flujo de compras o recepción no documentado.

### RF-WEB-124 — Autorizar registro de productos desde móvil
**Descripción:** El sistema web deberá permitir asignar un permiso específico para que un usuario Técnico pueda registrar productos en inventario desde la aplicación móvil, si la empresa habilita esa opción.

**Estado:** Confirmado como permiso opcional.

# RF-12 — Reportes y exportaciones

### RF-WEB-125 — Consultar información por empresa
**Descripción:** El sistema deberá permitir generar consultas y reportes limitados a una empresa autorizada.

**Estado:** Confirmado.

### RF-WEB-126 — Consultar información consolidada
**Descripción:** El sistema deberá permitir reportes conjuntos de varias empresas para usuarios autorizados.

**Estado:** Confirmado.

### RF-WEB-127 — Filtrar reportes por periodo
**Descripción:** Los reportes deberán permitir filtros por rango de fechas o periodo.

**Estado:** Confirmado.

### RF-WEB-128 — Filtrar reportes por cliente
**Descripción:** Los reportes deberán permitir filtrar por cliente dentro del alcance autorizado.

**Estado:** Confirmado.

### RF-WEB-129 — Filtrar reportes por estado
**Descripción:** Los reportes deberán permitir filtrar por estado de los registros cuando corresponda.

**Estado:** Confirmado.

### RF-WEB-130 — Exportar a Excel
**Descripción:** El sistema deberá permitir exportar información y reportes a Excel.

**Estado:** Confirmado.

### RF-WEB-131 — Exportar a PDF
**Descripción:** El sistema deberá permitir exportar información y reportes a PDF.

**Estado:** Confirmado.

### RF-WEB-132 — Exportar según plantillas empresariales
**Descripción:** El sistema deberá permitir generar reportes en los formatos utilizados por la empresa, incluyendo Excel, Word y PDF cuando corresponda.

**Estado:** Confirmado como necesidad; plantillas por solicitar y validar.

# RF-13 — Auditoría

### RF-WEB-133 — Registrar auditoría de operaciones
**Descripción:** El sistema deberá registrar las modificaciones y acciones relevantes realizadas por los usuarios.

**Estado:** Confirmado.

**Datos mínimos identificados:**
- Usuario que ejecutó la acción.
- Fecha y hora.
- Acción realizada.
- Registro afectado.
- Información modificada, cuando corresponda.

### RF-WEB-134 — Consultar auditoría
**Descripción:** El Administrador general y los usuarios autorizados deberán poder consultar el historial de auditoría.

**Estado:** Confirmado.

### RF-WEB-135 — Identificar cambios antes y después
**Descripción:** La auditoría deberá permitir identificar qué información cambió y, cuando aplique, sus valores anteriores y posteriores.

**Estado:** Confirmado como objetivo de monitoreo; granularidad y retención pendientes.

### RF-WEB-136 — Restringir acceso a auditoría
**Descripción:** El sistema deberá restringir la consulta de auditoría a los perfiles autorizados.

**Estado:** Confirmado por el modelo de permisos.

# RF-14 — Notificaciones y recordatorios

### RF-WEB-137 — Configurar programaciones de notificaciones
**Descripción:** El sistema deberá ofrecer un apartado para programar notificaciones y recordatorios relacionados con operaciones y vencimientos.

**Estado:** Confirmado.

### RF-WEB-138 — Programar avisos de vencimiento de planes
**Descripción:** El sistema deberá permitir definir anticipación o retraso de avisos de vencimiento de planes de clientes.

**Estado:** Confirmado.

### RF-WEB-139 — Programar recordatorios de proveedores
**Descripción:** El sistema deberá permitir configurar recordatorios vinculados con contratos, fechas de pago y vencimientos de proveedores.

**Estado:** Confirmado.

### RF-WEB-140 — Definir destinatarios y condiciones de notificación
**Descripción:** El sistema deberá permitir definir destinatarios y condiciones de las notificaciones programadas.

**Estado:** Pendiente de detalle.

### RF-WEB-141 — Evaluar canal WhatsApp
**Descripción:** El proyecto contempla investigar una solución gratuita para enviar mensajes por WhatsApp.

**Estado:** Pendiente de viabilidad y condiciones del proveedor.

**Restricción:** no asumir que WhatsApp Business Platform/API ofrece envío gratuito ilimitado ni incorporar un proveedor no validado.

# RF-15 — Monitoreo del personal técnico desde web

### RF-WEB-142 — Consultar monitoreo del personal técnico
**Descripción:** El sistema web deberá ofrecer una sección para visualizar información de monitoreo del personal técnico en tiempo real, conforme a los datos enviados por la aplicación móvil.

**Estado:** Confirmado como necesidad; detalle operativo pendiente.

**Criterios por definir:** mapa, frecuencia de actualización, estado de conexión, última posición recibida, historial, acceso por empresa y zona, conservación de datos y tratamiento de pausas.

### RF-WEB-143 — Restringir consulta de ubicación del personal
**Descripción:** El sistema deberá limitar la consulta de ubicación del personal a usuarios autorizados.

**Estado:** Requisito derivado del modelo de permisos; matriz específica pendiente.

# RF-16 — Funciones de personal relacionadas con datos de contacto

### RF-WEB-144 — Registrar correos corporativos del personal
**Descripción:** El sistema deberá permitir asociar uno o más correos corporativos a un usuario del personal.

**Estado:** Confirmado por decisión posterior.

### RF-WEB-145 — Registrar número de celular del personal
**Descripción:** El sistema deberá permitir registrar un número de celular del personal e identificar cuando el dispositivo o número haya sido proporcionado por la empresa.

**Estado:** Confirmado por decisión posterior.

---

## 5. Reglas de negocio transversales

| Código | Regla |
|---|---|
| RN-WEB-001 | La plataforma será única para las cuatro empresas y utilizará una base de datos centralizada. |
| RN-WEB-002 | Cada registro de negocio deberá conservar su empresa de pertenencia. |
| RN-WEB-003 | Un usuario solo podrá acceder a empresas, módulos, registros, acciones y campos autorizados. |
| RN-WEB-004 | El Administrador general controla la asignación de permisos; el Administrador no puede ampliar sus propios permisos. |
| RN-WEB-005 | Un cliente puede tener múltiples servicios. |
| RN-WEB-006 | La relación cliente-empresa se gestiona por empresa conforme a la decisión del proyecto. |
| RN-WEB-007 | Los convenios también se registran como clientes y deben clasificarse como convenios. |
| RN-WEB-008 | Los planes son variables y modificables. |
| RN-WEB-009 | Las etapas y estados contractuales deben ser configurables, porque los contratos no son iguales. |
| RN-WEB-010 | El plazo de instalación se define por contrato y se expresa en días hábiles; no existe un plazo fijo universal de 30 días. |
| RN-WEB-011 | No se almacenarán archivos de contratos como repositorio documental; se registrarán datos estructurados. |
| RN-WEB-012 | Las monedas de operación identificadas son PEN y USD. |
| RN-WEB-013 | La fuente definida para tipo de cambio es SUNAT; la contingencia cuando no responda continúa pendiente. |
| RN-WEB-014 | El tipo de cambio aplicado a una operación debe conservarse y no cambiar retroactivamente. |
| RN-WEB-015 | Las series documentales serán propias por empresa; correlativos y reglas detalladas pendientes. |
| RN-WEB-016 | La facturación electrónica se implementará solo si las pruebas con Feasy/APISPERU resultan satisfactorias y se verifica el funcionamiento requerido. |
| RN-WEB-017 | Se evaluará una API secundaria para contingencia, evitando duplicidad de emisión. |
| RN-WEB-018 | Los formatos antiguos de recibos quedan como históricos; se utilizarán los nuevos formatos que proporcione la empresa. |
| RN-WEB-019 | Los pagos de clientes se registran sin pasarelas ni integraciones bancarias en esta fase. |
| RN-WEB-020 | Los medios de pago identificados son cuenta bancaria, Yape, efectivo y cheque. |
| RN-WEB-021 | Los conceptos adicionales de cobranza se limitarán a los respaldados por los documentos revisados. |
| RN-WEB-022 | Los pagos a proveedores podrán filtrarse por año, mes y semana y clasificarse por primera y segunda quincena. |
| RN-WEB-023 | Las condiciones de contratos con proveedores pueden modificarse durante su vigencia y deben conservar trazabilidad. |
| RN-WEB-024 | Los recordatorios de proveedores deben poder programarse según contrato y vencimiento. |
| RN-WEB-025 | La identificación de productos y materiales utilizará códigos de barras, no QR. |
| RN-WEB-026 | El registro de productos desde móvil dependerá de un permiso específico. |
| RN-WEB-027 | La auditoría deberá permitir identificar quién realizó una acción, cuándo y qué cambió. |
| RN-WEB-028 | La firma del acta capturada en móvil es manuscrita en pantalla y no equivale a firma digital certificada. |
| RN-WEB-029 | El monitoreo de técnicos desde web debe corresponder al horario laboral definido para la aplicación móvil, sujeto a reglas de actualización y privacidad. |

---

## 6. Exclusiones explícitas de la Fase 1

1. Cuatro sistemas o bases de datos independientes por empresa.
2. Almacenamiento de contratos y archivos contractuales como repositorio documental.
3. Integraciones bancarias para conciliación automática.
4. Pasarelas de pago.
5. Códigos QR para identificación de equipos o productos.
6. Implementación productiva de facturación electrónica antes de completar las pruebas y validaciones.
7. Funcionalidades de compras, cotizaciones, órdenes de compra y recepción de mercadería que no estén respaldadas por el levantamiento de P03.
8. Cualquier módulo de personal, planillas o caja chica que no haya sido confirmado expresamente como parte de Fase 1.

---

## 7. Dependencias y decisiones pendientes

| Código | Tema | Información requerida |
|---|---|---|
| DP-WEB-001 | Política de contraseñas | Complejidad, longitud, historial y reglas de cambio. |
| DP-WEB-002 | Código de verificación | Canal, vigencia, reintentos y recuperación. |
| DP-WEB-003 | Permisos detallados | Matriz por empresa, módulo, submódulo, acción, cliente, registro y campo sensible. |
| DP-WEB-004 | Campos sensibles | Clasificación, cifrado, visualización y auditoría de acceso. |
| DP-WEB-005 | Cliente y duplicados | Regla de identificación y tratamiento de clientes con servicios en varias empresas. |
| DP-WEB-006 | Antecedentes de clientes | Tipos de antecedentes y reglas de consulta. |
| DP-WEB-007 | Planes | Tratamiento de contratos vigentes cuando un plan cambie o se desactive. |
| DP-WEB-008 | Convenios | Catálogo de tipos y vínculo con cliente, ubicación, nodo y servicio. |
| DP-WEB-009 | Contratos | Catálogo configurable de etapas/estados y reglas de transición. |
| DP-WEB-010 | Días hábiles | Calendario laboral, feriados, fecha inicial y modificaciones del plazo. |
| DP-WEB-011 | P03 | Confirmar catálogo de proveedores y reglas completas de pagos, detracciones, servicios y nodos. |
| DP-WEB-012 | Tipo de cambio | Frecuencia, compra/venta y comportamiento ante indisponibilidad de SUNAT. |
| DP-WEB-013 | Recibos | Nuevo formato, vigencia del flujo y numeración. |
| DP-WEB-014 | Facturación electrónica | Resultados de pruebas de Feasy y APISPERU y validación de documentos en SUNAT. |
| DP-WEB-015 | API secundaria | Criterios de failover, consulta de estado, idempotencia y prevención de doble emisión. |
| DP-WEB-016 | Series y correlativos | Tipos documentales, series por empresa, correlativos iniciales y anulaciones. |
| DP-WEB-017 | Envío de documentos | Canales y estados de envío. |
| DP-WEB-018 | Detracciones | Porcentajes, moneda, base de cálculo y tipo de cambio. |
| DP-WEB-019 | Rendiciones | Responsables, pasos, validaciones y evidencias. |
| DP-WEB-020 | Inventario | Modelo de códigos, movimientos, existencias, devoluciones y consumo. |
| DP-WEB-021 | Reportes | Plantillas y catálogo de reportes por área. |
| DP-WEB-022 | WhatsApp | Viabilidad técnica, términos, límites y costo de la solución. |
| DP-WEB-023 | Monitoreo | Frecuencia, mapa, historial, filtros, permisos y conservación. |
| DP-WEB-024 | Personal | Confirmar si personal y caja chica forman parte de Fase 1. |

---

## 8. Trazabilidad con historias de usuario

Los requerimientos de este documento deberán vincularse con las historias de usuario de:
- `HISP_Historias_Usuario_Administrador_General_Web.md`
- `HISP_Historias_Usuario_Administrador_Web.md`

La trazabilidad debe permitir identificar:
- Requerimiento funcional.
- Historia de usuario relacionada.
- Actor.
- Módulo.
- Criterio de aceptación.
- Estado de definición.
- Dependencia o decisión pendiente.

Las historias de usuario y requerimientos deberán mantenerse consistentes. Si cambia una decisión de negocio, se actualizarán ambos documentos y la matriz funcional.

---

## 9. Criterios para considerar un requerimiento listo para desarrollo

Un requerimiento podrá pasar a desarrollo cuando:
1. Su alcance esté delimitado.
2. El actor y los permisos estén definidos.
3. Los datos de entrada y salida estén identificados.
4. Las validaciones y reglas de negocio estén documentadas.
5. Se conozcan los estados y transiciones aplicables.
6. Sus dependencias externas estén disponibles o tengan una estrategia acordada.
7. Los criterios de aceptación sean verificables.
8. No contradiga una decisión confirmada de la matriz o de la empresa.

**Fin del documento.**
