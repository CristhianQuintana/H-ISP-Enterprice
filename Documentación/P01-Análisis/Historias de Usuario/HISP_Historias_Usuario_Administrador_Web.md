# H-ISP — Historias de usuario del Administrador (Sistema Web)

**Producto:** Corporación ISONET  
**Proyecto:** H-ISP — COTAS PERÚ S.A.C.  
**Documento:** Especificación de historias de usuario — Rol Administrador  
**Versión:** 1.0 — Borrador funcional para validación  
**Fecha:** 04/12/2026  
**Ámbito:** Aplicación web. No incluye historias de usuario del Técnico ni funcionalidades exclusivas de la aplicación móvil.

---

## 1. Propósito

Este documento especifica las historias de usuario correspondientes al rol **Administrador** de Corporación ISONET. Describe las operaciones que puede ejecutar en la plataforma web dentro de los módulos, empresas, registros y acciones que le habilite el Administrador General.

El Administrador participa en la operación de los procesos empresariales, pero no administra la seguridad global de la plataforma. Sus capacidades efectivas dependen de la configuración de permisos asignada por el Administrador General.

Este documento servirá como base para:

- validar las capacidades operativas del rol Administrador;
- definir y revisar la matriz de permisos;
- diseñar pantallas, formularios, consultas y flujos web;
- especificar validaciones y reglas de negocio;
- derivar requisitos funcionales y criterios de aceptación;
- preparar el backlog y las pruebas funcionales.

## 2. Alcance y delimitación

### 2.1 Incluido

El Administrador podrá, únicamente cuando cuente con los permisos correspondientes:

1. iniciar y cerrar sesión;
2. consultar su perfil y modificar los datos personales permitidos;
3. acceder a las empresas habilitadas para su usuario;
4. consultar, registrar y actualizar clientes y sus servicios;
5. gestionar información comercial y contractual;
6. gestionar proveedores, servicios contratados, obligaciones y pagos;
7. realizar operaciones de facturación y emisión de documentos autorizadas;
8. registrar y consultar pagos y obligaciones de clientes;
9. consultar desde la web información de instalaciones, mantenimientos, retiros y actas generadas por el flujo técnico;
10. administrar el catálogo y los registros de inventario si recibe esos permisos;
11. consultar y exportar reportes autorizados;
12. consultar información de seguimiento y actividad operativa dentro de su alcance.

### 2.2 Fuera de este documento

- Administración de usuarios, creación de cuentas y asignación de roles.
- Creación, modificación o asignación de permisos. Estas facultades corresponden al Administrador General.
- Configuración global de seguridad, políticas de autenticación y parámetros generales de la plataforma.
- Acceso irrestricto a las cuatro empresas o a información consolidada: solo estará disponible si el Administrador General lo autoriza expresamente.
- Historias de usuario del Técnico y ejecución de intervenciones desde la aplicación móvil.
- Control de asistencia, planillas, uniformes y caja chica como módulos comprometidos de Fase 1; su inclusión requiere confirmación de alcance.
- Compras, cotizaciones, órdenes de compra, recepción de mercadería y homologación de proveedores, porque no están acreditadas como funcionalidades actuales en los documentos revisados.
- Pasarelas de pago e integraciones bancarias para cobro en línea, excluidas de esta etapa.
- Emisión definitiva de comprobantes electrónicos hasta completar las pruebas y seleccionar el proveedor de integración.

### 2.3 Actores y sistemas relacionados

| Actor / sistema | Participación |
|---|---|
| Administrador | Actor principal de las historias de este documento. |
| Administrador General | Configura y restringe los permisos del Administrador. No es sustituido por este rol. |
| Técnico | No es actor de estas historias. Puede generar registros técnicos que el Administrador consulta desde la web si está autorizado. |
| SUNAT | Fuente prevista para consulta del tipo de cambio; comportamiento de contingencia pendiente de definición. |
| Feasy / APISPERU | Proveedores candidatos para facturación electrónica, sujetos a pruebas y decisión de implementación. |

## 3. Modelo de acceso del Administrador

### 3.1 Principio fundamental

El rol Administrador **no equivale a acceso total**. El Administrador General determina qué puede hacer cada usuario Administrador. La plataforma debe aplicar los permisos tanto en la interfaz como en el backend.

La autorización se determinará considerando, según corresponda:

- **Empresa:** COTAS, ISONET, MEGAS e ISONET CORP.
- **Módulo y submódulo:** por ejemplo, Clientes, Facturación, Cobranza o Proveedores.
- **Acción:** consultar, registrar, editar, activar/desactivar, exportar u otra acción definida.
- **Alcance de registros:** todos los registros autorizados, registros de una empresa o registros asignados.
- **Campos sensibles:** datos cuya consulta o modificación esté restringida.

### 3.2 Reglas de autorización

1. El Administrador solo visualizará empresas que tenga asignadas.
2. El Administrador solo visualizará módulos y opciones para los que tenga permisos.
3. La disponibilidad de una opción de menú no sustituye la validación de autorización en el backend.
4. El Administrador no podrá concederse permisos, ampliar su alcance ni modificar la configuración de seguridad.
5. El Administrador no podrá acceder a registros de otra empresa cambiando parámetros, rutas, identificadores o solicitudes directas.
6. Los permisos de lectura y escritura se evaluarán por separado.
7. La consulta de contraseñas de routers, credenciales y otros datos sensibles estará sujeta a permisos específicos; no se asume que el permiso general de consulta incluya esos campos.
8. Las acciones relevantes deberán quedar registradas en auditoría, aunque el Administrador no tenga permiso para consultar o administrar la auditoría global.
9. Si un permiso es revocado durante una sesión, las siguientes operaciones deberán respetar la nueva autorización.
10. Los errores de autorización no deberán revelar información de registros a los que el usuario no tiene acceso.

### 3.3 Acciones que pueden asignarse

- Consultar / listar / buscar.
- Registrar / crear.
- Editar / actualizar.
- Activar / desactivar, cuando aplique.
- Exportar, cuando esté autorizado.
- Registrar pagos o movimientos, cuando el proceso lo contemple.
- Confirmar o aprobar, únicamente si se define expresamente para el proceso.

No se presume que el Administrador pueda eliminar registros. Para información financiera, contractual y operativa se deberá priorizar la anulación lógica, desactivación o registro de corrección cuando la regla de negocio lo establezca.

## 4. Convenciones de las historias

Cada historia incluye identificador, prioridad, descripción, precondiciones, criterios de aceptación y reglas/observaciones. Las prioridades son propuestas para planificación y deberán confirmarse durante el refinamiento.

| Prioridad | Significado |
|---|---|
| P0 — Crítica | Necesaria para operar de forma segura la plataforma y sus procesos base. |
| P1 — Alta | Necesaria para ejecutar procesos principales de Fase 1. |
| P2 — Media | Complementa consulta, seguimiento o productividad. |
| P3 — Condicionada | Depende de formatos, pruebas o decisiones aún no cerradas. |

---

# 5. Historias de usuario — Acceso y perfil

## HU-AD-001 — Iniciar sesión en la plataforma

**Prioridad:** P0

**Historia:** Como Administrador, quiero autenticarme en Corporación ISONET para acceder únicamente a las funciones que tengo autorizadas.

### Precondiciones
- El usuario debe existir y estar activo.
- Debe contar con credenciales válidas y un rol asignado.

### Criterios de aceptación
1. El sistema solicita las credenciales definidas para el acceso web.
2. Valida identidad, estado de la cuenta y autorización.
3. Si las credenciales son correctas, inicia la sesión y carga únicamente las opciones autorizadas.
4. Si la cuenta está desactivada, bloqueada o las credenciales son incorrectas, deniega el acceso sin revelar información sensible.
5. El sistema registra el evento de acceso conforme a la política de auditoría.

### Reglas y observaciones
- Los mecanismos de verificación adicional, recuperación y duración de sesión deben respetar la política definida por el Administrador General.

## HU-AD-002 — Cerrar sesión

**Prioridad:** P0

**Historia:** Como Administrador, quiero cerrar mi sesión para impedir que otra persona utilice mi cuenta desde el equipo que estoy usando.

### Precondiciones
- El Administrador debe tener una sesión autenticada.

### Criterios de aceptación
1. Existe una opción visible para cerrar sesión.
2. Al ejecutarla, la sesión deja de ser válida.
3. Al intentar acceder a una pantalla protegida después del cierre, el sistema solicita autenticación.
4. El cierre de sesión queda registrado cuando corresponda.

## HU-AD-003 — Consultar y actualizar mi perfil

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar mis datos de perfil y actualizar los campos permitidos para mantener mi información vigente.

### Precondiciones
- El Administrador debe haber iniciado sesión.

### Criterios de aceptación
1. El sistema muestra los datos de perfil que el usuario tiene permitido consultar.
2. Permite modificar únicamente los campos habilitados para autoedición.
3. Valida formato y obligatoriedad de los campos modificados.
4. Los cambios se guardan y se informa el resultado.
5. Los campos de rol, permisos, empresas asignadas y estado de cuenta no pueden ser modificados por el propio Administrador.

### Reglas y observaciones
- Los campos exactos del perfil y cuáles pueden autoeditarse deben definirse en el diseño de usuarios.

## HU-AD-004 — Cambiar mi contraseña

**Prioridad:** P1

**Historia:** Como Administrador, quiero cambiar mi contraseña para mantener protegida mi cuenta.

### Precondiciones
- El Administrador debe estar autenticado.

### Criterios de aceptación
1. El sistema solicita la contraseña actual y la nueva contraseña con su confirmación.
2. Valida la contraseña actual.
3. Valida las reglas de complejidad vigentes.
4. Rechaza la operación si la confirmación no coincide o la nueva contraseña no cumple la política.
5. Al guardar, confirma el cambio y aplica la política de renovación de sesión definida.

### Reglas y observaciones
- El Administrador no puede cambiar la contraseña de otros usuarios mediante esta historia.

---

# 6. Historias de usuario — Acceso multiempresa y navegación

## HU-AD-005 — Consultar las empresas habilitadas

**Prioridad:** P0

**Historia:** Como Administrador, quiero visualizar las empresas a las que fui autorizado para identificar el ámbito empresarial en el que puedo trabajar.

### Precondiciones
- El Administrador debe tener al menos una empresa asignada.

### Criterios de aceptación
1. El sistema muestra solo las empresas habilitadas para el usuario.
2. No aparecen empresas no autorizadas.
3. La información de cada empresa se identifica de forma inequívoca.
4. Si el usuario no tiene empresas habilitadas, el sistema informa que no dispone de un ámbito de trabajo autorizado.

## HU-AD-006 — Seleccionar el contexto de empresa

**Prioridad:** P0

**Historia:** Como Administrador, quiero seleccionar una de mis empresas autorizadas para operar dentro del contexto correspondiente.

### Precondiciones
- El usuario debe tener más de una empresa asignada o requerir seleccionar el contexto.

### Criterios de aceptación
1. El selector presenta únicamente empresas autorizadas.
2. Al seleccionar una empresa, las consultas y operaciones posteriores quedan limitadas a ese contexto.
3. El contexto seleccionado se muestra claramente en la interfaz.
4. Cambiar el contexto no permite conservar acceso a datos de la empresa anterior si esta no está seleccionada o autorizada.
5. El backend valida la empresa en cada operación.

### Reglas y observaciones
- La consulta consolidada de varias empresas no se presume para el Administrador; requiere permiso explícito.

## HU-AD-007 — Consultar los módulos habilitados

**Prioridad:** P0

**Historia:** Como Administrador, quiero visualizar los módulos y submódulos que tengo autorizados para acceder directamente a mis funciones de trabajo.

### Precondiciones
- Debe existir una configuración de permisos asignada al usuario.

### Criterios de aceptación
1. El menú muestra únicamente módulos y opciones autorizadas.
2. Los módulos se presentan según la estructura funcional de la plataforma.
3. Una ruta no autorizada no puede abrirse escribiendo directamente su URL.
4. La API rechaza operaciones que no estén permitidas aunque se invoquen fuera de la interfaz.

---

# 7. Historias de usuario — Gestión de clientes (P01)

## HU-AD-008 — Registrar un cliente

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar un cliente doméstico o corporativo para incorporarlo a la base de clientes de la empresa correspondiente.

### Precondiciones
- Debe tener permiso de registro en P01 para la empresa activa.
- Debe estar definido el tipo de cliente y los campos obligatorios.

### Criterios de aceptación
1. Permite seleccionar el tipo de cliente doméstico o corporativo cuando corresponda.
2. Permite registrar los datos de identificación disponibles en el formato vigente.
3. Valida los campos obligatorios y formatos de identificación.
4. Asocia el registro a la empresa del contexto activo.
5. Evita duplicados según las reglas de identificación que se definan.
6. Confirma el registro y genera o muestra el identificador del cliente.

### Reglas y observaciones
- La estructura final de campos debe consolidarse con los nuevos formatos de clientes.
- No se debe duplicar automáticamente la ficha de una persona por cada servicio o empresa; la relación cliente-empresa-servicio debe seguir el modelo de datos aprobado.

## HU-AD-009 — Registrar ubicación y datos de contacto del cliente

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar la ubicación y los datos de contacto del cliente para disponer de información suficiente para la prestación y gestión del servicio.

### Precondiciones
- Debe existir un cliente o estar en proceso de registro.
- Debe tener permiso para editar los datos de contacto y ubicación.

### Criterios de aceptación
1. Permite registrar direcciones de facturación e instalación cuando correspondan.
2. Permite registrar teléfono, celular y correo electrónico.
3. Valida los formatos definidos para los datos de contacto.
4. Permite registrar coordenadas y referencias de ubicación cuando el proceso lo requiera.
5. Permite asociar la fotografía de fachada si está contemplada en el formulario aprobado.
6. Los datos quedan asociados al cliente y a la ubicación correspondiente.

### Reglas y observaciones
- El correo electrónico se considera obligatorio según el levantamiento funcional anterior; validar si aplica a todos los tipos de cliente.
- La integración y comportamiento exacto de Google Maps deben especificarse técnicamente.

## HU-AD-010 — Buscar y consultar clientes

**Prioridad:** P1

**Historia:** Como Administrador, quiero buscar y consultar clientes para revisar su información dentro del alcance que tengo asignado.

### Precondiciones
- Debe tener permiso de consulta en P01.

### Criterios de aceptación
1. Permite buscar por los identificadores y criterios habilitados.
2. Permite filtrar por empresa, tipo de cliente y estado cuando el usuario tenga alcance sobre esos datos.
3. Muestra únicamente registros autorizados.
4. Al abrir un cliente, presenta sus datos generales y relaciones disponibles según permisos.
5. La búsqueda no revela coincidencias pertenecientes a empresas o registros restringidos.

## HU-AD-011 — Actualizar la información de un cliente

**Prioridad:** P1

**Historia:** Como Administrador, quiero actualizar los datos de un cliente para mantener su ficha vigente.

### Precondiciones
- Debe existir el cliente.
- Debe tener permiso de edición para el registro y los campos correspondientes.

### Criterios de aceptación
1. Permite modificar únicamente los campos autorizados.
2. Valida obligatoriedad, formato y consistencia de los datos.
3. Conserva la trazabilidad de los cambios.
4. No permite editar campos sensibles si el usuario no tiene permiso específico.
5. Informa el resultado de la actualización.

## HU-AD-012 — Asociar varios servicios a un cliente

**Prioridad:** P1

**Historia:** Como Administrador, quiero asociar varios servicios a un mismo cliente para representar correctamente los servicios que mantiene contratados.

### Precondiciones
- Debe existir el cliente.
- Debe tener permiso para gestionar servicios.

### Criterios de aceptación
1. Permite registrar más de un servicio asociado al mismo cliente.
2. Cada servicio queda vinculado a la empresa prestadora correspondiente.
3. Cada servicio conserva sus propios datos, condiciones y estado.
4. El sistema permite consultar los servicios relacionados desde la ficha del cliente.
5. No mezcla datos comerciales o técnicos de servicios distintos.

### Reglas y observaciones
- Un cliente puede tener servicios con diferentes empresas; la autorización del Administrador determina cuáles puede consultar o gestionar.

## HU-AD-013 — Registrar y actualizar datos de un servicio

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar y actualizar los datos de un servicio para mantener vigente la información comercial y operativa asociada al cliente.

### Precondiciones
- Debe existir el cliente y la relación con la empresa.
- Debe tener permiso sobre el submódulo de servicios.

### Criterios de aceptación
1. Permite registrar tipo de servicio, plan, capacidad, tecnología, nodo y demás campos definidos.
2. Permite asociar el servicio con la empresa correspondiente.
3. Valida los campos requeridos y los valores de catálogos configurados.
4. Las modificaciones quedan asociadas al servicio correcto.
5. Los datos no autorizados para el usuario se ocultan o presentan enmascarados según la política de campos.

## HU-AD-014 — Consultar historial y estado de servicios

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar el estado y el historial de un servicio para conocer sus cambios y situación registrada.

### Precondiciones
- Debe tener permiso de consulta del servicio y su historial.

### Criterios de aceptación
1. Muestra el estado vigente del servicio.
2. Permite consultar los cambios históricos disponibles.
3. Identifica fechas y datos de modificación cuando estén registrados.
4. No permite alterar el historial desde una consulta.

## HU-AD-015 — Consultar equipos y datos técnicos asociados al cliente

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar los equipos asociados a un servicio para revisar la información técnica disponible.

### Precondiciones
- Debe tener permiso de consulta de equipos.

### Criterios de aceptación
1. Muestra los equipos relacionados con el cliente o servicio.
2. Presenta los campos técnicos autorizados, como tipo, marca, modelo, serie o IP.
3. Los campos sensibles se muestran únicamente con permiso específico.
4. La consulta respeta la empresa y el alcance del registro.

### Reglas y observaciones
- El acceso a contraseñas de routers requiere autorización específica y controles de visualización.

---

# 8. Historias de usuario — Gestión comercial y contractual (P02)

## HU-AD-016 — Registrar condiciones comerciales del servicio

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar las condiciones comerciales de un servicio para mantener documentados sus términos económicos y operativos.

### Precondiciones
- Debe existir el cliente y el servicio.
- Debe tener permiso de creación o edición en P02.

### Criterios de aceptación
1. Permite registrar las condiciones comerciales definidas para el servicio.
2. Permite relacionar empresa prestadora, tipo de servicio, capacidad, tecnología y nodo cuando corresponda.
3. Permite registrar moneda, precio de instalación y renta según los campos aprobados.
4. Valida coherencia de moneda y valores.
5. Asocia las condiciones al servicio y empresa correctos.

## HU-AD-017 — Registrar modalidad y datos de contratación

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar la modalidad y los datos de contratación para mantener la referencia contractual del servicio.

### Precondiciones
- Debe tener permiso de gestión contractual.

### Criterios de aceptación
1. Permite seleccionar una modalidad documentada: compra directa, contrataciones o licitaciones.
2. Permite registrar número y fecha de contrato, vigencia, vencimiento y referencias disponibles.
3. Permite relacionar el contrato con el cliente, empresa y servicio.
4. Los campos obligatorios se validan antes de guardar.

### Reglas y observaciones
- No se presume gestión documental de archivos contractuales; el alcance levantado contempla conservar datos estructurados y relacionales.

## HU-AD-018 — Registrar condiciones económicas y moneda

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar las condiciones económicas del contrato para reflejar los importes pactados.

### Precondiciones
- Debe tener permiso de edición de condiciones económicas.

### Criterios de aceptación
1. Permite registrar importes en soles o dólares según corresponda.
2. Identifica claramente la moneda de cada importe.
3. Si se requiere conversión, utiliza el tipo de cambio aplicable registrado para la operación.
4. Conserva el valor histórico aplicado y no recalcula operaciones pasadas por una actualización posterior del tipo de cambio.

### Reglas y observaciones
- La fuente prevista del tipo de cambio es SUNAT. La frecuencia y el comportamiento cuando SUNAT no responda siguen pendientes.

## HU-AD-019 — Registrar modificaciones comerciales y contractuales

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar modificaciones de las condiciones de un servicio para mantener actualizada su información contractual.

### Precondiciones
- Debe existir un servicio o contrato.
- Debe tener permiso específico para modificar condiciones.

### Criterios de aceptación
1. Permite registrar los cambios que estén contemplados, como capacidad, renta, downgrade o traslado.
2. Identifica el servicio y contrato afectados.
3. Registra fecha de aplicación y datos modificados.
4. Conserva el historial anterior.
5. No sobrescribe información histórica sin trazabilidad.

### Reglas y observaciones
- Las adendas y referencias se registran según los campos aprobados; no se asume almacenamiento de documentos adjuntos.

## HU-AD-020 — Consultar vigencia y plazo de instalación

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar la vigencia contractual y el plazo de instalación para realizar seguimiento a los compromisos registrados.

### Precondiciones
- Debe tener permiso de consulta de contratos y servicios.

### Criterios de aceptación
1. Muestra fechas de firma, vigencia, vencimiento y plazo de instalación cuando estén registrados.
2. El plazo se interpreta en días hábiles.
3. Permite identificar el plazo particular asociado al contrato.
4. No aplica un plazo fijo de 30 días a todos los contratos.
5. Muestra alertas o estados solo cuando sus reglas hayan sido configuradas.

### Reglas y observaciones
- El cálculo de días hábiles requiere calendario y regla de cómputo por definir.

---

# 9. Historias de usuario — Gestión de proveedores (P03)

## HU-AD-021 — Registrar un proveedor

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar los datos de un proveedor para mantener su información comercial, contractual y de contacto.

### Precondiciones
- Debe tener permiso de registro en P03 para la empresa correspondiente.

### Criterios de aceptación
1. Permite registrar razón social o nombre, RUC/DNI y datos de contacto según el formato definido.
2. Permite registrar información de la empresa contratante.
3. Valida los campos obligatorios y formatos.
4. Asocia el proveedor con la empresa correspondiente.
5. Permite consultar posteriormente la ficha registrada.

### Reglas y observaciones
- Los formatos de proveedores incluidos en la documentación nueva respaldan campos comerciales y de contacto. La lista definitiva de campos debe validarse con el responsable del proceso.

## HU-AD-022 — Registrar servicios contratados a proveedores

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar los servicios contratados a un proveedor para mantener el detalle de la relación de servicio.

### Precondiciones
- Debe existir el proveedor.
- Debe tener permiso de gestión de servicios de proveedores.

### Criterios de aceptación
1. Permite asociar uno o varios servicios al proveedor.
2. Permite registrar tipo de servicio, capacidad, empresa contratante, cliente relacionado y dirección cuando corresponda.
3. Permite registrar número y fecha de contrato, activación y facturación.
4. Permite registrar datos técnicos previstos en el formato, como ID de servicio o información de direccionamiento IP, según permisos.
5. Cada servicio queda asociado al proveedor correcto.

### Reglas y observaciones
- Los datos técnicos sensibles deben protegerse mediante permisos de campo.

## HU-AD-023 — Actualizar información contractual y económica de un proveedor

**Prioridad:** P1

**Historia:** Como Administrador, quiero actualizar las condiciones registradas de un servicio de proveedor para reflejar los cambios vigentes.

### Precondiciones
- Debe existir un servicio de proveedor.
- Debe tener permiso de edición.

### Criterios de aceptación
1. Permite actualizar los campos autorizados de contrato, capacidad, costo de instalación y renta.
2. Permite registrar moneda y fechas relevantes.
3. Conserva trazabilidad de las modificaciones.
4. No altera pagos históricos ya registrados.

### Reglas y observaciones
- La documentación indica que contratos con proveedores pueden modificarse durante su vigencia; los campos y el procedimiento exactos deben confirmarse.

## HU-AD-024 — Registrar obligaciones y facturas de proveedores

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar las obligaciones económicas de un proveedor para controlar los importes y vencimientos pendientes.

### Precondiciones
- Debe tener permiso de registro en el submódulo de pagos a proveedores.
- Debe existir el proveedor o servicio relacionado.

### Criterios de aceptación
1. Permite registrar tipo y número de comprobante, fechas de emisión y vencimiento, periodo y monto.
2. Permite registrar notas de crédito cuando corresponda.
3. Permite registrar moneda, detracción y datos de conversión según las reglas aprobadas.
4. Calcula o presenta los importes derivados de acuerdo con las fórmulas validadas.
5. La obligación queda vinculada al proveedor, servicio y empresa contratante.

### Reglas y observaciones
- Los formatos de pago a proveedores contienen campos de factura, monto, nota de crédito, detracción en dólares, tipo de cambio y renta a pagar.
- Las reglas tributarias y de cálculo de detracción deben validarse antes de automatizarse.

## HU-AD-025 — Registrar el pago de una obligación a proveedor

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar el pago de una obligación de proveedor para actualizar su situación de pago.

### Precondiciones
- Debe existir una obligación registrada.
- Debe tener permiso de registrar pagos.

### Criterios de aceptación
1. Permite registrar fecha de pago y los datos de pago contemplados en el formato.
2. Permite registrar por separado la fecha de pago de detracción y la fecha de pago de renta cuando aplique.
3. Actualiza el estado de la obligación conforme a las reglas aprobadas.
4. Conserva el importe original y el historial de pagos.
5. Registra quién realizó la operación y cuándo.

### Reglas y observaciones
- No se presume integración bancaria. El registro es manual salvo que posteriormente se apruebe una integración.

## HU-AD-026 — Consultar obligaciones pendientes y pagadas de proveedores

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar obligaciones pendientes y pagadas para realizar seguimiento a los pagos de proveedores.

### Precondiciones
- Debe tener permiso de consulta en P03.

### Criterios de aceptación
1. Permite consultar obligaciones pendientes y pagadas.
2. Permite filtrar por proveedor, empresa, periodo y estado cuando esos filtros estén autorizados.
3. Muestra fechas, comprobante, importes y estado registrados.
4. Permite distinguir deuda pendiente de obligación pagada.
5. Los resultados respetan el alcance empresarial del usuario.

## HU-AD-027 — Consultar pagos por día, mes y año

**Prioridad:** P2

**Historia:** Como Administrador, quiero filtrar los pagos de proveedores por día, mes y año para revisar su comportamiento en distintos periodos.

### Precondiciones
- Debe tener permiso de consulta de pagos.

### Criterios de aceptación
1. Permite seleccionar el periodo de consulta.
2. Presenta los pagos que coinciden con los filtros.
3. Permite combinar filtros disponibles sin mostrar registros no autorizados.
4. Los totales corresponden al conjunto de resultados y moneda identificados.

## HU-AD-028 — Registrar servicios recurrentes y alquileres de nodos

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar servicios recurrentes y alquileres de nodos para controlar sus condiciones y pagos periódicos.

### Precondiciones
- Debe tener permiso de gestión del registro de servicios y nodos.

### Criterios de aceptación
1. Permite registrar el servicio, proveedor o arrendador, periodo, monto y fechas disponibles en los formatos.
2. Permite registrar datos del nodo y condiciones del alquiler cuando corresponda.
3. Permite consultar el historial asociado al servicio o nodo.
4. Las obligaciones resultantes pueden relacionarse con los registros de pago correspondientes.

### Reglas y observaciones
- La documentación incluye hojas de registro de servicios, alquiler de nodos y registro de nodos. No se deben añadir flujos de compra no documentados.

## HU-AD-029 — Consultar historial de servicios y pagos de un proveedor

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar el historial de servicios y pagos de un proveedor para revisar la información registrada de su relación con la empresa.

### Precondiciones
- Debe tener permiso de consulta del proveedor y sus operaciones.

### Criterios de aceptación
1. Presenta los servicios asociados al proveedor.
2. Presenta las obligaciones y pagos relacionados dentro del alcance autorizado.
3. Permite identificar periodos y estados.
4. No mezcla operaciones de empresas no autorizadas.

---

# 10. Historias de usuario — Facturación y emisión de documentos (P04)

## HU-AD-030 — Consultar información de clientes preparada para facturación

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero consultar la información necesaria para facturar a un cliente para verificar los datos antes de emitir el documento.

### Precondiciones
- Debe tener permiso de consulta en P04 y de acceso a los datos relacionados.

### Criterios de aceptación
1. Muestra los datos del cliente y del servicio requeridos por el formato vigente.
2. Permite identificar empresa emisora, periodo, concepto, moneda e importe cuando estén disponibles.
3. Advierte datos obligatorios faltantes antes de iniciar la emisión.
4. Respeta permisos de empresa y de campos.

## HU-AD-031 — Emitir documentos internos según los nuevos formatos

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero generar los documentos internos vigentes para registrar y comunicar los importes correspondientes al cliente.

### Precondiciones
- Debe tener permiso de emisión.
- Los nuevos formatos y reglas de numeración deben estar aprobados.

### Criterios de aceptación
1. El sistema utiliza exclusivamente los formatos nuevos aprobados.
2. Permite seleccionar el cliente, periodo y conceptos aplicables.
3. Calcula importes conforme a las reglas confirmadas.
4. Genera el documento con la empresa, serie y numeración que correspondan.
5. Permite consultar el documento generado.

### Reglas y observaciones
- Los recibos del archivo anterior están obsoletos y no deben tratarse como formato vigente.
- Los nuevos formatos aún deben incorporarse y validarse.

## HU-AD-032 — Gestionar facturas electrónicas mediante el proveedor habilitado

**Prioridad:** P3

**Historia:** Como Administrador autorizado, quiero emitir una factura electrónica mediante el proveedor de integración habilitado para formalizar la operación tributaria.

### Precondiciones
- Debe tener permiso de emisión.
- Debe haberse seleccionado y habilitado el proveedor de facturación después de las pruebas.
- La empresa y sus credenciales de integración deben estar configuradas por personal autorizado.

### Criterios de aceptación
1. Permite preparar y enviar los datos requeridos para emitir el comprobante.
2. Muestra la respuesta del proveedor y el estado de la operación.
3. Permite consultar el comprobante y su respuesta cuando la emisión sea confirmada.
4. No declara emitido un comprobante si el proveedor no confirma el resultado.
5. Evita reenvíos que puedan generar duplicidad.
6. Registra el proveedor utilizado y la trazabilidad de la solicitud.

### Reglas y observaciones
- Feasy y APISPERU están sujetos a pruebas. La selección de proveedor principal y la estrategia de contingencia no están cerradas.

## HU-AD-033 — Consultar el estado de emisión de documentos

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar el estado de los documentos emitidos o pendientes para dar seguimiento a su procesamiento.

### Precondiciones
- Debe tener permiso de consulta de P04.

### Criterios de aceptación
1. Permite filtrar por empresa, cliente, periodo, tipo de documento y estado cuando estén habilitados.
2. Muestra el estado real registrado por el sistema o proveedor.
3. Distingue operaciones pendientes, confirmadas y rechazadas según los estados definidos.
4. Permite revisar mensajes de respuesta sin exponer credenciales ni datos técnicos sensibles.

## HU-AD-034 — Gestionar invoices y documentos comerciales

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero generar y consultar invoices comerciales para documentar las operaciones que utilizan esos formatos.

### Precondiciones
- Debe tener permiso para emitir o consultar invoices.
- Los formatos comerciales deben estar aprobados.

### Criterios de aceptación
1. Permite seleccionar el formato comercial correspondiente.
2. Incluye los datos del cliente, servicio, periodo, conceptos e importes requeridos.
3. Identifica claramente la empresa emisora y la moneda.
4. El documento generado conserva el diseño aprobado.
5. No se presenta como comprobante tributario si el formato no tiene esa condición.

### Reglas y observaciones
- La documentación identifica dos formatos de invoice. Debe confirmarse si ambos siguen vigentes para la nueva implementación.

## HU-AD-035 — Consultar documentos y exportar sus representaciones

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar y obtener la representación de los documentos autorizados para revisar o compartir la información según el procedimiento vigente.

### Precondiciones
- Debe tener permiso de consulta y, si aplica, de exportación.

### Criterios de aceptación
1. Permite abrir documentos dentro del alcance autorizado.
2. Permite descargar o exportar únicamente los formatos habilitados.
3. Conserva el diseño aprobado para cada tipo documental.
4. No permite alterar el contenido de un documento emitido mediante una descarga.

### Reglas y observaciones
- Los canales de envío a clientes no están definidos; esta historia no presupone envío por correo o WhatsApp.

## HU-AD-036 — Consultar series y numeración por empresa

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar las series y numeraciones disponibles para identificar la secuencia documental correspondiente a la empresa.

### Precondiciones
- Debe tener permiso de consulta de configuración documental.

### Criterios de aceptación
1. Muestra las series correspondientes a la empresa activa.
2. Distingue la numeración de cada empresa.
3. No permite modificar series ni correlativos salvo autorización específica de configuración.
4. Evita utilizar una serie perteneciente a otra empresa.

### Reglas y observaciones
- Las series propias por empresa están contempladas; faltan definir tipos exactos, correlativos iniciales y reglas de asignación.

---

# 11. Historias de usuario — Gestión de cobranza (P05)

## HU-AD-037 — Consultar obligaciones pendientes de clientes

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero consultar las obligaciones pendientes de los clientes para dar seguimiento a los importes por cobrar.

### Precondiciones
- Debe tener permiso de consulta en P05.

### Criterios de aceptación
1. Permite consultar obligaciones por cliente y periodo.
2. Muestra importe, moneda, vencimiento y estado registrados.
3. Permite filtrar por empresa, tipo de cliente, periodo y estado según permisos.
4. Los resultados respetan el alcance de registros autorizado.

## HU-AD-038 — Registrar un pago de cliente

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar un pago recibido de un cliente para actualizar su obligación y dejar constancia de la recaudación.

### Precondiciones
- Debe existir una obligación o concepto cobrable.
- Debe tener permiso para registrar pagos.

### Criterios de aceptación
1. Permite identificar cliente, documento u obligación y periodo.
2. Permite registrar fecha, monto y medio de pago.
3. Los medios contemplados incluyen cuenta bancaria, Yape, efectivo y cheque.
4. Valida que el monto y la moneda sean consistentes con la obligación.
5. Actualiza el estado y saldo conforme a las reglas de pago.
6. Registra al usuario y fecha de la operación.

### Reglas y observaciones
- No se implementan pasarelas de pago ni integraciones bancarias en esta fase.

## HU-AD-039 — Registrar pagos parciales y consultar saldos

**Prioridad:** P1

**Historia:** Como Administrador, quiero registrar pagos parciales para mantener el saldo pendiente de cada obligación.

### Precondiciones
- Debe existir una obligación con saldo pendiente.
- Debe tener permiso de registro de pagos.

### Criterios de aceptación
1. Permite registrar un importe menor al saldo pendiente cuando la regla lo permita.
2. Calcula el saldo restante correctamente.
3. Conserva cada movimiento de pago.
4. Muestra el total original, pagos acumulados y saldo pendiente.
5. No marca como cancelada una obligación que mantiene saldo, salvo regla expresamente definida.

### Reglas y observaciones
- Los documentos revisados contienen ejemplos de pagos parciales; las reglas de aplicación y redondeo deben validarse.

## HU-AD-040 — Registrar conceptos adicionales de cobranza autorizados

**Prioridad:** P2

**Historia:** Como Administrador, quiero registrar conceptos adicionales respaldados por las reglas vigentes para reflejar correctamente los importes cobrables.

### Precondiciones
- Debe tener permiso para registrar conceptos.
- El concepto debe encontrarse en el catálogo aprobado.

### Criterios de aceptación
1. Permite seleccionar conceptos habilitados.
2. No permite crear conceptos libres si el usuario no tiene permiso de administrar el catálogo.
3. Asocia el concepto al cliente y obligación correspondiente.
4. Muestra el importe y descripción registrados.

### Reglas y observaciones
- No se deben incorporar conceptos adicionales que no estén respaldados por los documentos y decisiones aprobadas.

## HU-AD-041 — Consultar y registrar información de detracciones

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero consultar y registrar los datos de detracción asociados a una operación para mantener su seguimiento.

### Precondiciones
- Debe tener permiso específico de consulta o registro de detracciones.

### Criterios de aceptación
1. Muestra la detracción asociada a la operación.
2. Permite registrar los datos que hayan sido definidos como obligatorios.
3. Identifica la moneda y el importe.
4. Conserva fechas y estado registrados.

### Reglas y observaciones
- Se ha indicado que las detracciones de determinados pagos se manejan en dólares; porcentaje, cálculo, moneda por operación y reglas deben validarse antes de automatizar.

## HU-AD-042 — Registrar información de rendición de recaudación

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero registrar o consultar la información de rendición que me corresponda para mantener trazabilidad del dinero recaudado.

### Precondiciones
- Debe tener permiso específico sobre rendiciones.

### Criterios de aceptación
1. Muestra los datos de rendición permitidos al usuario.
2. Permite registrar únicamente los campos y acciones autorizados.
3. Identifica responsable, periodo, importes y referencias disponibles en el formato aprobado.
4. Conserva la trazabilidad de las modificaciones.

### Reglas y observaciones
- La documentación indica que la rendición está a cargo de personal específico y que los permisos se asignan al crear usuarios; el flujo exacto debe confirmarse.

## HU-AD-043 — Consultar resumen de cobranza y recaudación

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar los resúmenes de cobranza para conocer los importes facturados, recaudados y pendientes dentro de mi alcance.

### Precondiciones
- Debe tener permiso de consulta de reportes de P05.

### Criterios de aceptación
1. Muestra los totales de facturación, recaudación y pendiente según los datos registrados.
2. Permite filtrar por empresa y periodo autorizado.
3. Permite distinguir importes por medio de pago cuando la fuente lo registre.
4. Los totales se calculan sobre el conjunto de registros visible y autorizado.

## HU-AD-044 — Consultar el historial de pagos de un cliente

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar el historial de pagos de un cliente para verificar las operaciones registradas.

### Precondiciones
- Debe tener permiso de consulta del cliente y sus pagos.

### Criterios de aceptación
1. Muestra los pagos asociados al cliente.
2. Presenta fecha, monto, medio, periodo y estado disponibles.
3. Permite identificar pagos parciales y saldos cuando corresponda.
4. No muestra pagos de clientes fuera del alcance del usuario.

---

# 12. Historias de usuario — Consulta y supervisión de instalaciones (P06)

## HU-AD-045 — Consultar instalaciones, mantenimientos y retiros

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero consultar las intervenciones técnicas registradas para realizar seguimiento administrativo y operativo.

### Precondiciones
- Debe tener permiso de consulta del módulo P06.

### Criterios de aceptación
1. Permite filtrar intervenciones por empresa, cliente, servicio, tipo de trabajo, fecha y estado según disponibilidad.
2. Distingue instalación, mantenimiento y retiro.
3. Muestra información general de la intervención y su estado.
4. No permite modificar datos técnicos restringidos sin permiso específico.

### Reglas y observaciones
- El Administrador consulta desde la web; la ejecución de la intervención corresponde al flujo técnico móvil.

## HU-AD-046 — Consultar actas de conformidad

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar las actas de conformidad registradas para verificar la información de las intervenciones.

### Precondiciones
- Debe tener permiso de consulta de actas.

### Criterios de aceptación
1. Permite localizar actas por número, cliente, servicio, fecha o empresa cuando esos datos existan.
2. Muestra los datos registrados en el acta.
3. Permite consultar la firma manuscrita y evidencias disponibles conforme a permisos.
4. Identifica actas pendientes o completas según los estados definidos.
5. No permite alterar la firma registrada.

## HU-AD-047 — Revisar evidencias de una intervención

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero consultar las fotografías y evidencias técnicas asociadas a una intervención para verificar la información registrada.

### Precondiciones
- Debe tener permiso de consulta de evidencias.

### Criterios de aceptación
1. Permite visualizar fotografías antes y después cuando estén disponibles.
2. Permite consultar evidencias de potencia, velocidad y navegación cuando estén registradas.
3. Relaciona cada evidencia con la intervención correspondiente.
4. Respeta restricciones de acceso y privacidad.

## HU-AD-048 — Consultar el estado de las tareas técnicas

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero consultar el estado de las tareas técnicas para conocer su avance.

### Precondiciones
- Debe tener permiso de consulta de tareas o supervisión.

### Criterios de aceptación
1. Muestra tareas y estados disponibles dentro del alcance autorizado.
2. Permite filtrar por periodo, empresa, responsable o estado cuando estos datos existan.
3. Distingue tareas asignadas, en proceso y finalizadas únicamente si esos estados se definen en el flujo.
4. No permite ejecutar acciones propias del Técnico desde esta historia.

### Reglas y observaciones
- La asignación y supervisión desde la web debe validarse con el alcance definitivo del módulo de tareas.

## HU-AD-049 — Consultar el seguimiento del personal técnico

**Prioridad:** P3

**Historia:** Como Administrador autorizado, quiero consultar la información de seguimiento técnico disponible para apoyar la supervisión operativa.

### Precondiciones
- Debe tener permiso específico de consulta de seguimiento.

### Criterios de aceptación
1. Muestra únicamente datos de seguimiento habilitados para el Administrador.
2. Respeta el horario y las reglas de monitoreo que se definan.
3. No expone ubicación o datos personales fuera de la finalidad autorizada.
4. La consulta se limita a la empresa y alcance asignados.

### Reglas y observaciones
- El monitoreo en tiempo real y el horario laboral 8:00 a. m. a 6:15 p. m. aparecen en el levantamiento; falta definir qué perfiles web podrán consultarlo y qué datos exactos se mostrarán.

---

# 13. Historias de usuario — Inventario y códigos de barras

## HU-AD-050 — Registrar materiales y productos del almacén

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero registrar materiales y productos del almacén para disponer de un catálogo centralizado de inventario.

### Precondiciones
- Debe tener permiso de gestión de inventario.

### Criterios de aceptación
1. Permite registrar los datos de identificación y descripción definidos para el producto.
2. Permite asociar un código de barras conforme a la regla aprobada.
3. Valida campos obligatorios y evita duplicidades según la política de identificación.
4. Permite clasificar productos y materiales mediante catálogos aprobados.
5. Asocia el registro a la empresa o almacén que corresponda.

### Reglas y observaciones
- La decisión funcional es registrar materiales y productos del almacén mediante códigos de barras. No se ha cerrado si el código identifica una unidad física o un tipo de producto.

## HU-AD-051 — Consultar y buscar productos por código de barras

**Prioridad:** P1

**Historia:** Como Administrador, quiero buscar un producto por su código de barras para identificarlo rápidamente en el catálogo.

### Precondiciones
- Debe tener permiso de consulta de inventario.

### Criterios de aceptación
1. Permite ingresar o leer el código desde un dispositivo compatible cuando la interfaz lo soporte.
2. Devuelve el producto asociado al código registrado.
3. Si no existe coincidencia, informa que el código no está registrado.
4. No muestra información de productos fuera del alcance empresarial del usuario.

## HU-AD-052 — Actualizar la información del catálogo de productos

**Prioridad:** P1

**Historia:** Como Administrador autorizado, quiero actualizar los datos permitidos de un producto para mantener vigente el catálogo.

### Precondiciones
- Debe existir el producto.
- Debe tener permiso de edición.

### Criterios de aceptación
1. Permite modificar los campos autorizados.
2. Valida que el código de barras no genere duplicidad.
3. Conserva trazabilidad de cambios relevantes.
4. No modifica movimientos históricos al actualizar la ficha.

## HU-AD-053 — Consultar existencias y movimientos de inventario

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero consultar las existencias y movimientos registrados para conocer la situación del inventario.

### Precondiciones
- Debe tener permiso de consulta de existencias y movimientos.

### Criterios de aceptación
1. Muestra las existencias calculadas a partir de movimientos registrados, si el modelo de inventario ya está definido.
2. Permite filtrar por producto, código, almacén y periodo cuando corresponda.
3. Presenta entradas y salidas con fecha y referencia.
4. Los resultados respetan empresa y permisos.

### Reglas y observaciones
- Las reglas de entradas, salidas, ajustes, transferencias, unidades y stock mínimo requieren definición funcional antes de construir el flujo completo.

## HU-AD-054 — Registrar movimientos de inventario autorizados

**Prioridad:** P2

**Historia:** Como Administrador autorizado, quiero registrar movimientos de inventario permitidos para mantener actualizado el control de materiales y productos.

### Precondiciones
- Debe tener permiso explícito para registrar el tipo de movimiento.
- Deben estar definidos los tipos de movimiento y sus reglas.

### Criterios de aceptación
1. Solo permite registrar tipos de movimiento habilitados.
2. Identifica producto, cantidad, almacén, fecha y referencia requeridos.
3. Valida disponibilidad cuando el movimiento represente una salida.
4. Actualiza existencias conforme a la regla aprobada.
5. Registra al usuario responsable y conserva trazabilidad.

### Reglas y observaciones
- No se deben implementar entradas por compra, recepción de mercadería u otros flujos no confirmados.

---

# 14. Historias de usuario — Reportes, consultas y exportación

## HU-AD-055 — Consultar reportes de los módulos autorizados

**Prioridad:** P1

**Historia:** Como Administrador, quiero consultar reportes de los módulos a los que tengo acceso para dar seguimiento a la operación.

### Precondiciones
- Debe tener permiso de consulta de reportes del módulo correspondiente.

### Criterios de aceptación
1. Solo muestra reportes autorizados.
2. Permite aplicar filtros disponibles como empresa, periodo, estado y cliente/proveedor.
3. Los indicadores se calculan con registros incluidos en el alcance del usuario.
4. Muestra la fecha o periodo de referencia del reporte.

## HU-AD-056 — Exportar información autorizada

**Prioridad:** P2

**Historia:** Como Administrador, quiero exportar los resultados que tengo permiso de consultar para utilizarlos en actividades de gestión.

### Precondiciones
- Debe tener permiso de exportación para el recurso correspondiente.

### Criterios de aceptación
1. Permite exportar únicamente los registros incluidos en la consulta autorizada.
2. Respeta filtros y alcance empresarial aplicados.
3. No incluye campos sensibles si el usuario no tiene permiso para exportarlos.
4. Identifica el formato disponible y genera un archivo consistente con los datos mostrados.

### Reglas y observaciones
- Los formatos específicos de exportación deben confirmarse por módulo; no se presume que todos los datos puedan exportarse a todos los formatos.

## HU-AD-057 — Consultar actividad de mis operaciones

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar la actividad asociada a mis operaciones para verificar las acciones que he realizado.

### Precondiciones
- Debe tener permiso de consulta de su actividad o historial operativo.

### Criterios de aceptación
1. Muestra las operaciones asociadas al usuario dentro del alcance permitido.
2. Presenta fecha, módulo, acción y referencia del registro cuando esos datos estén disponibles.
3. No permite modificar ni eliminar los registros de auditoría.
4. No concede acceso a la auditoría global de otros usuarios.

### Reglas y observaciones
- La consulta de auditoría global corresponde al Administrador General, salvo autorización diferenciada.

---

# 15. Historias de usuario — Notificaciones y recordatorios

## HU-AD-058 — Consultar notificaciones asignadas

**Prioridad:** P2

**Historia:** Como Administrador, quiero consultar las notificaciones que me corresponden para atender vencimientos y actividades de mi responsabilidad.

### Precondiciones
- Debe tener habilitado el servicio de notificaciones y contar con permisos sobre el evento.

### Criterios de aceptación
1. Muestra notificaciones dirigidas al usuario o a su ámbito autorizado.
2. Identifica el evento, fecha y referencia relacionada.
3. Permite marcar como atendida o leída únicamente si esa acción está habilitada.
4. No muestra notificaciones de otras empresas o usuarios sin autorización.

## HU-AD-059 — Configurar recordatorios operativos autorizados

**Prioridad:** P3

**Historia:** Como Administrador autorizado, quiero configurar recordatorios dentro de los parámetros permitidos para dar seguimiento a vencimientos y eventos operativos.

### Precondiciones
- Debe tener permiso de configuración de recordatorios para el módulo.
- Los tipos de evento y canales deben estar definidos.

### Criterios de aceptación
1. Permite seleccionar únicamente eventos configurables habilitados.
2. Permite establecer anticipación o momento de notificación dentro de los límites definidos.
3. Permite seleccionar destinatarios autorizados.
4. Muestra el resultado de guardar la configuración.

### Reglas y observaciones
- Los recordatorios programables para clientes, vencimientos de planes y proveedores se identificaron en el levantamiento, pero faltan precisar eventos, destinatarios, canales y límites de configuración.

---

# 16. Reglas transversales para todas las historias del Administrador

1. **Autorización obligatoria:** cada operación debe validar los permisos efectivos del usuario en el backend.
2. **Aislamiento multiempresa:** ninguna consulta, modificación o exportación puede exceder las empresas y registros autorizados.
3. **Separación de lectura y escritura:** tener permiso para consultar no implica tener permiso para registrar, editar, anular o exportar.
4. **Protección de campos sensibles:** los permisos de módulo no conceden automáticamente acceso a contraseñas, credenciales, IP u otros datos restringidos.
5. **Trazabilidad:** las operaciones de creación, modificación, pago, emisión y cambios de estado deben registrar usuario, fecha y referencia del registro, de acuerdo con la política de auditoría.
6. **Integridad histórica:** los cambios de condiciones contractuales, pagos y documentos no deben alterar silenciosamente la información histórica.
7. **No duplicidad:** las operaciones de emisión y registro financiero deben contemplar controles de duplicidad e idempotencia cuando corresponda.
8. **Validación de datos:** los formularios deben validar campos obligatorios, formatos, relaciones y reglas antes de guardar.
9. **Acceso denegado:** el sistema no debe revelar datos de registros no autorizados en mensajes, búsquedas, exportaciones ni respuestas de API.
10. **Permisos actualizados:** la aplicación debe respetar revocaciones y cambios de permisos en las operaciones posteriores.

# 17. Decisiones y dependencias pendientes

| N.º | Tema | Definición pendiente / dependencia | Impacto |
|---:|---|---|---|
| 1 | Matriz de permisos | Definir por usuario, empresa, módulo, submódulo, acción, registro y campo sensible. | Todas las historias |
| 2 | Nuevos recibos | Incorporar y validar los formatos vigentes; los antiguos quedan descartados. | HU-AD-031 |
| 3 | Feasy y APISPERU | Ejecutar pruebas, seleccionar proveedor y definir contingencia sin duplicar comprobantes. | HU-AD-032 y HU-AD-033 |
| 4 | Series y correlativos | Definir tipos documentales, series, correlativos iniciales y reglas por empresa. | HU-AD-031, HU-AD-034 y HU-AD-036 |
| 5 | Tipo de cambio SUNAT | Definir frecuencia, tipo de cambio aplicable y comportamiento ante indisponibilidad. | HU-AD-018 |
| 6 | P03 | Validar campos definitivos, responsables y reglas de registro y pago de proveedores. | HU-AD-021 a HU-AD-029 |
| 7 | Detracciones | Confirmar porcentaje, base de cálculo, moneda y tratamiento de diferencias. | HU-AD-024, HU-AD-025 y HU-AD-041 |
| 8 | Inventario | Definir código por unidad o por tipo de producto, lector/cámara, almacenes, unidades y movimientos. | HU-AD-050 a HU-AD-054 |
| 9 | P06 desde web | Precisar qué tareas puede asignar o supervisar el Administrador y qué acciones son solo móviles. | HU-AD-045 a HU-AD-049 |
| 10 | Rendiciones | Definir responsable, flujo, campos, estados y permisos. | HU-AD-042 |
| 11 | Notificaciones | Definir eventos, canales, destinatarios y configuración permitida al Administrador. | HU-AD-058 y HU-AD-059 |
| 12 | Personal y caja chica | Confirmar si estos procesos forman parte de Fase 1. | Fuera del alcance actual |
| 13 | Exportaciones | Definir formatos disponibles y restricciones por tipo de dato. | HU-AD-056 |
| 14 | Eliminación y anulación | Definir por proceso cuándo corresponde desactivar, anular o corregir en lugar de eliminar. | Transversal |

# 18. Consideraciones para el refinamiento y desarrollo

Antes de convertir estas historias en tareas técnicas, cada una deberá revisarse con el responsable funcional y completar, cuando corresponda:

- campos exactos de entrada y salida;
- validaciones y mensajes de error;
- estados y transiciones permitidas;
- permisos mínimos requeridos;
- reglas de alcance multiempresa;
- relaciones con otras entidades y procesos;
- comportamiento ante errores, duplicidad o concurrencia;
- criterios de prueba positivos, negativos y de autorización.

Las historias condicionadas no deben desarrollarse como funcionalidad definitiva hasta cerrar sus dependencias. Las prioridades propuestas tampoco sustituyen la planificación del Product Owner.

## 19. Delimitación final

El rol **Administrador** es un usuario operativo de la aplicación web. Puede gestionar información y ejecutar procesos empresariales, pero solo dentro de los permisos que le asigne el Administrador General. No administra usuarios, roles, permisos ni la configuración global de seguridad.

El documento no incluye al Técnico como actor ni traslada al Administrador las tareas propias de la aplicación móvil. Cuando el Administrador consulta instalaciones, actas o evidencias, lo hace desde la web y dentro de su ámbito autorizado.

Este documento constituye la versión inicial de historias de usuario del Administrador y debe validarse junto con la matriz de permisos y las decisiones pendientes antes de considerarse una especificación funcional cerrada.
