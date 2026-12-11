# H-ISP — Historias de usuario del Administrador General (Sistema Web)

**Producto:** Corporación ISONET  
**Proyecto:** H-ISP — COTAS PERÚ S.A.C.  
**Documento:** Especificación de historias de usuario — Rol Administrador General  
**Versión:** 1.0 — Borrador funcional para validación  
**Fecha:** 04/12/2026  
**Ámbito:** Aplicación web. No incluye historias de usuario del Técnico ni especificaciones de la aplicación móvil.

---

## 1. Propósito

Este documento define las historias de usuario del **Administrador General** en la aplicación web Corporación ISONET. El objetivo es describir, con suficiente detalle funcional, las capacidades que tendrá este usuario para administrar la plataforma, gestionar el acceso del personal, operar los módulos de negocio, consultar información de las cuatro empresas y supervisar la actividad registrada en H-ISP.

El documento servirá como base para:

- validar el alcance funcional del Administrador General;
- elaborar la matriz de permisos;
- diseñar los flujos y prototipos de la aplicación web;
- derivar requisitos funcionales y reglas de negocio;
- definir entidades y relaciones de la base de datos;
- preparar el backlog de desarrollo y los criterios de aceptación.

## 2. Alcance y delimitación

### 2.1 Incluido

El Administrador General tendrá acceso global a la plataforma web y podrá:

1. autenticarse y gestionar su cuenta;
2. administrar usuarios, roles y permisos;
3. administrar el contexto multiempresa;
4. consultar y gestionar clientes y sus servicios;
5. gestionar información comercial y contractual;
6. gestionar proveedores, servicios contratados, pagos y nodos, según el alcance respaldado por la documentación;
7. gestionar facturación y emisión de documentos;
8. gestionar cobranza y rendición;
9. consultar y supervisar instalaciones, mantenimientos, retiros y actas registradas desde la aplicación móvil;
10. consultar reportes y exportar información;
11. consultar la auditoría de acciones;
12. configurar recordatorios;
13. consultar el monitoreo del personal técnico desde la web, de acuerdo con el requerimiento registrado;
14. administrar catálogos y parámetros que se definan como configurables.

### 2.2 Fuera de este documento

- Historias de usuario del rol Técnico.
- Historias de usuario específicas del rol Administrador (usuario restringido).
- Funcionalidades exclusivas de la aplicación móvil.
- Implementación de pasarelas de pago o integraciones bancarias para cobro en línea, excluidas de esta etapa.
- Flujos de compras, cotizaciones, órdenes de compra o recepción de mercadería que no estén respaldados por la documentación revisada.
- Funcionalidades de personal, asistencia, planillas y caja chica como módulos comprometidos de Fase 1. Existen documentos de referencia, pero su incorporación al alcance debe confirmarse.
- Emisión definitiva mediante Feasy o APISPERU: su implementación está condicionada a pruebas satisfactorias.

### 2.3 Actores

| Actor | Participación en este documento |
|---|---|
| Administrador General | Actor principal de todas las historias de este documento. |
| Administrador | Usuario al que el Administrador General crea y asigna permisos. No es actor principal de estas historias. |
| Técnico | No participa como actor de estas historias. Sus intervenciones pueden generar datos que el Administrador General consulta desde la web. |
| Servicios externos | SUNAT, Feasy y APISPERU; intervienen únicamente en las integraciones que se validen. |

## 3. Modelo de roles y autorización

H-ISP mantendrá tres roles principales:

- **Administrador General:** acceso global y facultad de configurar los permisos del resto de usuarios.
- **Administrador:** acceso restringido según las asignaciones del Administrador General.
- **Técnico:** acceso operativo limitado a sus funciones, principalmente desde la aplicación móvil.

Este documento desarrolla únicamente las historias del Administrador General en la web.

### 3.1 Principios de autorización

1. El Administrador General dispone de acceso a las cuatro empresas y a todos los módulos web habilitados.
2. El Administrador General puede asignar a cada usuario Administrador permisos por empresa, módulo, submódulo, recurso, acción, alcance de registros y campos/categorías de información.
3. La existencia de un rol no implica acceso irrestricto: las acciones de los usuarios Administradores se limitan por sus permisos efectivos.
4. El sistema debe validar la autorización en el backend. Ocultar una opción en la interfaz no constituye un control de seguridad suficiente.
5. Las consultas consolidadas entre empresas estarán disponibles para el Administrador General.
6. Los datos sensibles, como contraseñas de routers y otros datos técnicos restringidos, requieren controles específicos incluso dentro de los módulos a los que se accede.
7. Las acciones relevantes deben quedar registradas en auditoría.
8. Un usuario podrá tener más de una asignación funcional si la política de acceso lo permite; no se crearán roles principales adicionales por cada área o cargo.

### 3.2 Acciones de permisos consideradas

- Consultar / listar.
- Crear / registrar.
- Editar / actualizar.
- Desactivar / activar.
- Eliminar, únicamente cuando el proceso permita eliminación y exista autorización expresa.
- Exportar.
- Aprobar o confirmar, solo en los procesos donde se defina este paso.
- Administrar configuración.

**Nota:** no se debe interpretar que todas las acciones anteriores estarán disponibles para todos los módulos. La matriz detallada determinará qué acciones aplican a cada recurso.

## 4. Convenciones para las historias

Formato:

> Como [actor], quiero [capacidad], para [beneficio].

Cada historia incluye:

- **Identificador:** código único.
- **Prioridad:** propuesta inicial para ordenar el backlog.
- **Descripción:** necesidad del Administrador General.
- **Precondiciones:** condiciones necesarias para ejecutar la historia.
- **Criterios de aceptación:** resultados verificables.
- **Reglas y observaciones:** restricciones y decisiones documentales.

### 4.1 Prioridades

| Prioridad | Significado |
|---|---|
| P0 — Crítica | Necesaria para habilitar la operación segura y multiempresa de la plataforma. |
| P1 — Alta | Necesaria para operar los procesos principales de Fase 1. |
| P2 — Media | Complementa la operación, supervisión o consulta. |
| P3 — Condicionada | Depende de validaciones, formatos o decisiones aún no cerradas. |

---

# 5. Historias de usuario — Acceso y seguridad

## HU-AG-001 — Iniciar sesión en la plataforma

**Prioridad:** P0  
**Como** Administrador General, **quiero** iniciar sesión mediante mis credenciales y el mecanismo de verificación definido, **para** acceder de forma segura a Corporación ISONET.

### Precondiciones
- El usuario Administrador General existe y está activo.
- Tiene credenciales válidas.
- La cuenta no se encuentra bloqueada por una política de seguridad.

### Criterios de aceptación
1. El sistema presenta un formulario de acceso con los campos de autenticación definidos.
2. El sistema valida las credenciales contra la cuenta registrada.
3. Si las credenciales son incorrectas, no permite el acceso y muestra un mensaje que no revele información sensible.
4. La autenticación contempla un código de verificación, conforme al requerimiento registrado; el canal de envío y su vigencia deben definirse.
5. El usuario solo accede después de completar satisfactoriamente las validaciones.
6. Al iniciar sesión, el sistema carga el contexto de Administrador General y sus capacidades globales.
7. El sistema registra el evento de inicio de sesión con usuario, fecha, hora y resultado.
8. La sesión se cierra automáticamente después de tres minutos sin actividad, según el requerimiento de seguridad registrado.
9. La expiración de sesión invalida el acceso a las operaciones protegidas y solicita autenticación nuevamente.
10. El sistema no debe considerar como actividad una operación automática en segundo plano si no existe interacción válida del usuario; el criterio exacto de actividad debe quedar establecido en diseño técnico.

### Reglas y observaciones
- La matriz registra código de verificación y cierre de sesión después de tres minutos de inactividad.
- Quedan por definir: canal del código, duración, número de intentos, bloqueo, política de contraseñas y tratamiento de dispositivos/sesiones simultáneas.

## HU-AG-002 — Cambiar la contraseña propia

**Prioridad:** P0  
**Como** Administrador General, **quiero** cambiar mi propia contraseña desde mi cuenta, **para** mantener la seguridad de mi acceso.

### Precondiciones
- El Administrador General inició sesión.

### Criterios de aceptación
1. El sistema permite acceder a la opción de cambio de contraseña desde la cuenta del Administrador General.
2. Solicita la contraseña actual y la nueva contraseña, junto con su confirmación.
3. Valida que la contraseña actual sea correcta.
4. Valida que la nueva contraseña cumpla la política de seguridad configurada.
5. Rechaza la operación si la confirmación no coincide.
6. Al completar el cambio, el sistema actualiza la credencial de forma segura.
7. El sistema registra el cambio en auditoría sin almacenar la contraseña en texto plano.
8. El sistema informa que el cambio se realizó correctamente.

### Reglas y observaciones
- La política de complejidad, longitud, historial y reutilización está pendiente de definición.

## HU-AG-003 — Restablecer la contraseña de un usuario

**Prioridad:** P0  
**Como** Administrador General, **quiero** restablecer la contraseña de un usuario del sistema, **para** recuperar su acceso cuando sea necesario.

### Precondiciones
- El usuario objetivo está registrado.
- El Administrador General tiene una sesión válida.

### Criterios de aceptación
1. El Administrador General puede localizar al usuario por los datos identificadores disponibles.
2. El sistema permite iniciar el procedimiento de restablecimiento desde la ficha del usuario.
3. La operación no muestra ni recupera la contraseña anterior.
4. El sistema aplica el mecanismo seguro definido para establecer una nueva contraseña temporal o iniciar un cambio controlado.
5. El sistema solicita al usuario cambiar la contraseña temporal en el siguiente acceso, si se adopta ese mecanismo.
6. El restablecimiento queda registrado en auditoría, identificando al Administrador General que lo ejecutó, al usuario afectado, la fecha y la hora.
7. El sistema confirma el resultado sin revelar la nueva contraseña en registros de auditoría.

### Reglas y observaciones
- La matriz indica que el restablecimiento de contraseñas del personal será realizado por el Administrador General.
- El mecanismo concreto (contraseña temporal, enlace o código) está pendiente de definición.

## HU-AG-004 — Cerrar sesión

**Prioridad:** P0  
**Como** Administrador General, **quiero** cerrar mi sesión manualmente, **para** impedir que otra persona utilice mi acceso.

### Criterios de aceptación
1. La interfaz presenta una opción visible para cerrar sesión.
2. Al ejecutarla, el backend invalida la sesión o token correspondiente conforme al mecanismo de autenticación.
3. El sistema redirige al formulario de inicio de sesión.
4. Las rutas protegidas dejan de ser accesibles con la sesión cerrada.
5. El cierre queda registrado en auditoría cuando corresponda.

---

# 6. Historias de usuario — Administración de usuarios, roles y permisos

## HU-AG-005 — Registrar un usuario del sistema

**Prioridad:** P0  
**Como** Administrador General, **quiero** registrar usuarios del personal, **para** habilitar su participación en las operaciones de H-ISP.

### Datos funcionales identificados
- Nombres y apellidos o identificación del personal.
- Documento de identidad, cuando corresponda.
- Uno o más correos corporativos.
- Número de celular.
- Indicación de si el celular fue proporcionado por la empresa, si se mantiene ese dato en el alcance.
- Rol principal: Administrador o Técnico.
- Empresas autorizadas.
- Estado de la cuenta.
- Permisos específicos.

### Precondiciones
- El Administrador General inició sesión.
- Los catálogos necesarios se encuentran disponibles.

### Criterios de aceptación
1. El sistema presenta un formulario para registrar al usuario.
2. Permite ingresar los datos de identificación y contacto definidos.
3. Permite registrar uno o más correos corporativos, de acuerdo con la observación de la matriz.
4. Permite registrar el número de celular y, cuando corresponda, indicar si es un equipo proporcionado por la empresa.
5. Permite asignar uno de los roles operativos definidos: Administrador o Técnico.
6. No permite crear otro usuario con un identificador único duplicado, según la regla que se defina.
7. Permite asignar las empresas a las que podrá acceder el usuario.
8. Permite guardar el usuario inicialmente con estado activo o con el estado inicial que se establezca.
9. El sistema confirma el registro y genera la identidad interna del usuario.
10. La creación queda registrada en auditoría.

### Reglas y observaciones
- El Administrador General no se registra desde el flujo ordinario de alta de personal.
- La matriz menciona que un personal puede tener múltiples roles, pero la decisión posterior establece tres roles principales. Debe resolverse si esto significa múltiples asignaciones/permisos sin crear nuevos roles principales.
- No se deben inventar campos laborales adicionales que no estén confirmados.

## HU-AG-006 — Consultar y buscar usuarios

**Prioridad:** P0  
**Como** Administrador General, **quiero** consultar y buscar los usuarios registrados, **para** administrar sus cuentas y revisar sus asignaciones.

### Criterios de aceptación
1. El sistema presenta un listado de usuarios registrados.
2. Permite buscar por nombre, documento, correo, rol o estado, según los campos disponibles.
3. Permite filtrar por empresa autorizada y estado de cuenta.
4. El listado muestra, como mínimo, identificación del usuario, rol, empresas asignadas y estado.
5. Permite abrir la ficha de un usuario para consultar sus datos y permisos.
6. La consulta puede abarcar usuarios de todas las empresas.

## HU-AG-007 — Editar la información de un usuario

**Prioridad:** P0  
**Como** Administrador General, **quiero** modificar los datos de un usuario, **para** mantener actualizada su información y sus asignaciones.

### Criterios de aceptación
1. El Administrador General puede abrir la ficha de un usuario existente.
2. Puede modificar los datos personales y de contacto permitidos.
3. Puede agregar, modificar o retirar correos corporativos.
4. Puede actualizar el número de celular y la condición de equipo proporcionado por la empresa, si aplica.
5. Puede modificar las empresas autorizadas y la configuración de acceso.
6. El sistema valida los campos obligatorios y formatos.
7. Los cambios se guardan únicamente si superan las validaciones.
8. El sistema conserva el historial de cambios relevante y registra quién modificó qué y cuándo.

## HU-AG-008 — Activar o desactivar usuarios

**Prioridad:** P0  
**Como** Administrador General, **quiero** activar o desactivar una cuenta, **para** controlar el acceso del personal sin perder su historial.

### Criterios de aceptación
1. El Administrador General puede cambiar el estado de una cuenta activa a inactiva y viceversa.
2. Antes de desactivar, el sistema solicita confirmación.
3. Una cuenta desactivada no puede iniciar sesión ni ejecutar operaciones protegidas.
4. La desactivación no elimina los registros históricos, operaciones ni auditorías asociados al usuario.
5. La reactivación restablece el acceso conforme a los permisos vigentes.
6. El cambio de estado queda registrado en auditoría.

## HU-AG-009 — Configurar permisos por empresa

**Prioridad:** P0  
**Como** Administrador General, **quiero** definir las empresas a las que puede acceder cada usuario, **para** separar la información y las operaciones de las cuatro empresas del grupo.

### Criterios de aceptación
1. El sistema permite seleccionar una o varias empresas para cada usuario.
2. El Administrador General puede autorizar acceso a COTAS, ISONET, MEGAS e ISONET CORP, según el catálogo definitivo.
3. El sistema permite que un usuario acceda a una sola empresa o a varias.
4. El sistema permite al Administrador General consultar información de las cuatro empresas.
5. Un usuario Administrador solo puede consultar o modificar información de las empresas asignadas.
6. El backend valida la empresa autorizada en cada operación.
7. Los filtros y listados no deben revelar registros de empresas no autorizadas.
8. La asignación o retiro de una empresa queda registrado en auditoría.

## HU-AG-010 — Configurar permisos por módulo y submódulo

**Prioridad:** P0  
**Como** Administrador General, **quiero** habilitar o restringir módulos y submódulos para cada usuario Administrador, **para** adaptar su acceso a las responsabilidades asignadas.

### Criterios de aceptación
1. El sistema presenta el catálogo de módulos y submódulos habilitados.
2. El Administrador General puede habilitar o deshabilitar el acceso a cada módulo para un usuario.
3. Puede configurar accesos distintos por empresa cuando corresponda.
4. Los módulos no autorizados no aparecen como opciones disponibles para el usuario restringido.
5. Aunque una ruta sea conocida, el backend rechaza el acceso no autorizado.
6. El cambio de permisos se aplica según la política de actualización de sesiones definida.
7. El sistema registra la modificación de permisos.

## HU-AG-011 — Configurar permisos por acción

**Prioridad:** P0  
**Como** Administrador General, **quiero** definir qué acciones puede realizar cada usuario dentro de cada módulo, **para** separar las facultades de consulta y modificación.

### Criterios de aceptación
1. El sistema permite configurar permisos de consulta, creación, edición, desactivación y exportación cuando apliquen.
2. El sistema permite configurar acciones adicionales como aprobación o eliminación únicamente cuando estén definidas para el proceso.
3. El Administrador General puede otorgar permiso de lectura sin otorgar permiso de escritura.
4. El Administrador General puede otorgar permisos distintos para recursos del mismo módulo.
5. El backend valida cada acción antes de ejecutarla.
6. Las acciones denegadas no modifican información.
7. Los cambios de permisos quedan auditados.

## HU-AG-012 — Restringir el alcance de registros

**Prioridad:** P0  
**Como** Administrador General, **quiero** limitar los registros que puede consultar o modificar un usuario, **para** controlar el acceso a clientes y operaciones específicas.

### Criterios de aceptación
1. El sistema permite definir alcance por empresa.
2. Permite limitar el acceso a determinados clientes o conjuntos de registros cuando la regla del módulo lo permita.
3. Permite definir si el usuario puede consultar todos los registros autorizados o únicamente los que le fueron asignados.
4. Permite separar el alcance de lectura del alcance de escritura.
5. Los listados, búsquedas, exportaciones y consultas directas respetan el alcance configurado.
6. El backend impide acceder a registros fuera del alcance, incluso mediante identificadores directos.
7. El Administrador General conserva la capacidad de consultar información global.

### Regla pendiente
La matriz requiere permisos detallados por empresa, módulo, acción, cliente y campos sensibles. La estructura exacta de reglas y excepciones debe definirse en la matriz maestra de permisos.

## HU-AG-013 — Configurar permisos por campos y categorías sensibles

**Prioridad:** P0  
**Como** Administrador General, **quiero** restringir campos o categorías de información, **para** evitar que usuarios no autorizados consulten datos sensibles.

### Criterios de aceptación
1. El sistema permite clasificar campos o categorías como restringidos.
2. Permite asignar acceso de lectura y, si corresponde, edición a usuarios autorizados.
3. Los campos sensibles no deben aparecer en formularios, fichas, reportes ni exportaciones cuando el usuario no tenga permiso.
4. La API no debe devolver campos restringidos al usuario no autorizado.
5. El acceso a credenciales y datos técnicos sensibles debe estar protegido.
6. Las consultas de información sensible deben auditarse cuando se defina como acción relevante.

### Datos sensibles identificados
- Contraseña del router del cliente.
- IP y otros datos técnicos restringidos.
- Cualquier otro campo que la clasificación de información determine.

## HU-AG-014 — Autorizar consulta consolidada multiempresa

**Prioridad:** P0  
**Como** Administrador General, **quiero** consultar información individual o consolidada de las empresas, **para** supervisar el grupo empresarial desde una sola plataforma.

### Criterios de aceptación
1. El sistema permite seleccionar una empresa específica.
2. Permite seleccionar varias empresas o todas las empresas autorizadas.
3. Los resultados identifican a qué empresa pertenece cada registro.
4. Los reportes consolidados conservan la separación y trazabilidad por empresa.
5. Los usuarios restringidos solo pueden consolidar empresas que tengan asignadas.
6. La plataforma no requiere cerrar sesión para cambiar el contexto de empresa.
7. El sistema no utiliza bases de datos independientes por empresa: trabaja con una plataforma y base de datos centralizadas.

## HU-AG-015 — Consultar la auditoría de usuarios y permisos

**Prioridad:** P0  
**Como** Administrador General, **quiero** consultar los cambios realizados sobre usuarios y permisos, **para** controlar quién tiene acceso y cómo se modificó.

### Criterios de aceptación
1. El sistema registra altas, modificaciones, desactivaciones y reactivaciones de usuarios.
2. Registra cambios de roles, empresas autorizadas, permisos por módulo, acciones, registros y campos.
3. Cada evento identifica al usuario que ejecutó la acción, la fecha y hora, el tipo de operación y el elemento afectado.
4. Cuando corresponda, conserva el valor anterior y el nuevo valor, evitando registrar secretos en texto plano.
5. Permite filtrar por usuario, fecha, tipo de acción y recurso afectado.
6. El Administrador General puede consultar el detalle del evento.
7. Los registros de auditoría no pueden ser modificados por usuarios ordinarios desde la interfaz funcional.

---

# 7. Historias de usuario — Gestión multiempresa

## HU-AG-016 — Registrar y mantener las empresas del grupo

**Prioridad:** P0  
**Como** Administrador General, **quiero** registrar y mantener la información de las empresas del grupo, **para** configurar la operación multiempresa de H-ISP.

### Criterios de aceptación
1. El sistema dispone de un catálogo central de empresas.
2. Permite registrar la información de identificación empresarial requerida.
3. Permite editar los datos de una empresa conforme a permisos de configuración.
4. Permite activar o desactivar una empresa sin eliminar sus registros históricos.
5. Cada empresa dispone de un identificador interno único.
6. Los registros operativos quedan asociados a una empresa.
7. El catálogo contempla las cuatro empresas identificadas: COTAS, ISONET, MEGAS e ISONET CORP, sujeto a confirmar sus razones sociales y datos fiscales exactos.

## HU-AG-017 — Seleccionar el contexto de trabajo

**Prioridad:** P0  
**Como** Administrador General, **quiero** cambiar entre la vista de una empresa y la vista consolidada, **para** consultar y gestionar la información según el contexto requerido.

### Criterios de aceptación
1. La interfaz permite seleccionar una empresa o una vista consolidada.
2. El contexto seleccionado se muestra claramente en la interfaz.
3. Los listados, indicadores y formularios reflejan el contexto seleccionado.
4. El cambio de contexto no requiere cerrar sesión.
5. Las operaciones de creación o actualización exigen que el registro quede asociado a la empresa correspondiente.
6. El sistema evita guardar registros sin empresa cuando el proceso requiera pertenencia empresarial.

---

# 8. Historias de usuario — Gestión de clientes (P01)

## HU-AG-018 — Registrar clientes domésticos y corporativos

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar clientes domésticos y corporativos, **para** centralizar su información en H-ISP.

### Criterios de aceptación
1. El sistema permite registrar clientes domésticos como personas naturales.
2. Permite registrar clientes corporativos como personas jurídicas.
3. Solicita los datos de identificación correspondientes: nombres y apellidos o razón social, DNI o RUC.
4. Valida el formato de DNI y RUC conforme a las reglas definidas.
5. Permite asociar el cliente a una o varias empresas mediante sus relaciones empresariales y servicios.
6. Controla duplicados según la regla de identidad que se defina.
7. No permite guardar un cliente sin correo electrónico, conforme a la regla confirmada en la matriz.
8. El registro queda asociado a la empresa correspondiente.
9. El sistema confirma el alta y permite consultar la ficha creada.

## HU-AG-019 — Registrar ubicación y contactos del cliente

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar las direcciones, ubicación geográfica y contactos del cliente, **para** disponer de información completa para la gestión comercial y operativa.

### Criterios de aceptación
1. Permite registrar dirección de facturación y dirección de instalación por separado.
2. Permite registrar zona y referencias de ubicación.
3. Permite almacenar latitud y longitud del punto de instalación.
4. La ubicación debe poder visualizarse o seleccionarse mediante Google Maps, de acuerdo con la integración que se implemente.
5. Permite registrar una fotografía de la fachada del cliente, según el requerimiento incorporado en la matriz.
6. Permite registrar uno o varios teléfonos.
7. Permite registrar contactos asociados, incluyendo nombre y cargo o relación.
8. En clientes corporativos permite registrar múltiples contactos.
9. Valida los campos obligatorios y formatos antes de guardar.

### Pendientes
- Definir proveedor y condiciones de uso de mapas.
- Definir almacenamiento y tratamiento de fotografías.
- Confirmar si se permiten varios correos y cuál se utiliza para comunicaciones.

## HU-AG-020 — Consultar, buscar y actualizar clientes

**Prioridad:** P1  
**Como** Administrador General, **quiero** buscar, consultar y actualizar clientes, **para** mantener la información centralizada y vigente.

### Criterios de aceptación
1. Permite buscar por nombre, razón social, DNI, RUC y empresa.
2. Permite filtrar por tipo de cliente, empresa y estado cuando esos datos existan.
3. Muestra una ficha integral del cliente con sus datos de identificación, contacto, ubicación y servicios.
4. Permite editar los campos autorizados.
5. El sistema valida cambios y conserva la trazabilidad.
6. Permite identificar si el cliente tiene servicios en más de una empresa.

## HU-AG-021 — Asociar múltiples servicios a un cliente

**Prioridad:** P1  
**Como** Administrador General, **quiero** asociar varios servicios a un mismo cliente, **para** representar clientes con múltiples conexiones, domicilios o sucursales.

### Criterios de aceptación
1. Una ficha de cliente puede relacionarse con varios servicios.
2. Cada servicio mantiene su propia empresa prestadora, dirección de instalación, plan, capacidad y estado.
3. El sistema permite registrar servicios en distintas sucursales o ubicaciones del mismo cliente.
4. El sistema permite consultar todos los servicios vinculados a un cliente.
5. La modificación de un servicio no altera automáticamente los datos de los demás servicios.
6. La pertenencia empresarial de cada servicio queda identificada.

## HU-AG-022 — Gestionar planes, condiciones y datos del servicio

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar y gestionar los planes y condiciones de cada servicio, **para** mantener la información comercial y operativa del cliente.

### Criterios de aceptación
1. Permite asociar un plan al servicio.
2. Permite registrar capacidad o ancho de banda contratado.
3. Permite mantener planes configurables y modificables según las condiciones comerciales aprobadas.
4. Permite registrar datos comerciales y contractuales estructurados.
5. Permite consultar el resumen del servicio y sus condiciones vigentes.
6. Los cambios relevantes conservan historial.

## HU-AG-023 — Gestionar estados e historial del servicio

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar y actualizar el estado de un servicio y su historial, **para** conocer su situación a lo largo del tiempo.

### Criterios de aceptación
1. El sistema contempla los estados identificados: pendiente de instalación, activo, suspendido y desactivado.
2. Permite registrar fecha de activación y fecha de desactivación cuando corresponda.
3. Cada cambio de estado registra usuario, fecha y hora.
4. La ficha muestra el estado actual y el historial de cambios.
5. El sistema valida las transiciones permitidas según las reglas del ciclo de vida.
6. Las actualizaciones automáticas derivadas de intervenciones técnicas se reflejan en la ficha, conforme a las reglas de P06.

## HU-AG-024 — Consultar equipos y datos técnicos del cliente

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar los equipos asociados a cada servicio y sus datos técnicos, **para** supervisar los recursos instalados y la configuración relacionada.

### Criterios de aceptación
1. Permite consultar equipos asociados al cliente y al servicio.
2. Muestra tipo, marca, modelo, serie y demás campos técnicos definidos.
3. Permite identificar el equipo mediante su código de barras cuando corresponda.
4. Permite consultar IP y otros datos técnicos conforme a la clasificación de información.
5. Las contraseñas de routers se muestran únicamente bajo el control de seguridad definido; no se exponen en listados ni exportaciones generales.
6. El acceso y consulta de información sensible quedan sujetos a auditoría.

### Regla de alcance
La lectura de códigos de barras se orienta también al registro de materiales y productos de almacén. Esta historia cubre la consulta web de equipos asociados al cliente; el flujo de inventario se especifica por separado.

---

# 9. Historias de usuario — Gestión comercial y contractual (P02)

## HU-AG-025 — Registrar condiciones comerciales del servicio

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar y consultar las condiciones comerciales de un servicio, **para** mantener el detalle de lo pactado con el cliente.

### Criterios de aceptación
1. Permite asociar las condiciones comerciales con un cliente, una empresa y un servicio.
2. Permite registrar plan, capacidad, tecnología, nodo y demás atributos definidos para el servicio.
3. Permite registrar moneda, precio de instalación y renta.
4. Permite registrar convenios aplicables; los convenios se consideran clientes conforme a la decisión registrada, sin perder su naturaleza de acuerdo.
5. Permite consultar las condiciones vigentes.
6. Los cambios de condiciones conservan historial.

## HU-AG-026 — Registrar contratación y modalidad contractual

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar los datos estructurados de la contratación, **para** mantener trazabilidad de la relación contractual con el cliente.

### Criterios de aceptación
1. Permite registrar número de contrato, fecha, vigencia y vencimiento cuando correspondan.
2. Permite registrar orden de servicio y referencias contractuales.
3. Permite seleccionar la modalidad identificada: compra directa, contrataciones o licitaciones.
4. Permite registrar las etapas o estados del contrato de acuerdo con una configuración variable.
5. No obliga a todos los contratos a seguir una única secuencia fija.
6. Permite registrar los datos contractuales estructurados sin asumir un repositorio de archivos contractuales.
7. Permite asociar el contrato al cliente, empresa y servicio correspondiente.

## HU-AG-027 — Registrar condiciones económicas y tipo de cambio

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar y mantener las condiciones económicas del servicio y el tipo de cambio aplicable, **para** registrar operaciones en soles y dólares de forma consistente.

### Criterios de aceptación
1. El sistema permite registrar operaciones en soles y dólares.
2. La fuente prevista para el tipo de cambio es SUNAT.
3. El sistema obtiene o permite actualizar el tipo de cambio conforme a la frecuencia que se defina.
4. La operación conserva el tipo de cambio aplicado en el momento de su registro.
5. Una actualización posterior del tipo de cambio no modifica operaciones históricas.
6. El sistema muestra la moneda original y, cuando corresponda, el equivalente calculado.

### Pendientes
- Definir tipo de cambio a utilizar (compra, venta u otro criterio aplicable).
- Definir frecuencia de consulta.
- Definir qué sucede si SUNAT no está disponible.

## HU-AG-028 — Registrar modificaciones contractuales y comerciales

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar modificaciones de las condiciones de un contrato o servicio, **para** conservar la situación vigente y el historial de cambios.

### Criterios de aceptación
1. Permite registrar cambios de plan, capacidad, renta, traslado u otras condiciones que estén contempladas en el proceso.
2. Permite registrar fecha efectiva del cambio.
3. Permite asociar el cambio con su contrato y servicio.
4. Conserva el valor anterior y el nuevo valor cuando corresponda.
5. Permite consultar el historial de modificaciones.
6. La modificación no elimina los datos históricos.

## HU-AG-029 — Controlar vigencia y plazo de instalación contractual

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar la vigencia contractual y el plazo de instalación definido para cada contrato, **para** supervisar el cumplimiento de las condiciones pactadas.

### Criterios de aceptación
1. El sistema muestra fecha de inicio, vencimiento y estado de vigencia del contrato.
2. El plazo de instalación se registra según el contrato y se expresa en días hábiles cuando corresponda.
3. El sistema no impone un plazo universal de 30 días.
4. Para clientes corporativos nuevos que requieran estudio de campo, se contempla la etapa previa al inicio de instalación.
5. Para clientes que retornan y cuya ubicación e infraestructura ya se conocen, se puede continuar directamente al flujo de instalación, sin estudio de campo previo.
6. El sistema permite identificar el estado del proceso contractual y de instalación.

---

# 10. Historias de usuario — Gestión de proveedores (P03)

> **Base documental:** formatos de registro de proveedores, pago a proveedores, registro de servicios 2026 y registro de alquiler de nodos entregados en la tercera entrega. El alcance se limita a la información y operaciones observables en esos documentos. No se agregan flujos de compras no documentados.

## HU-AG-030 — Registrar proveedores

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar proveedores y sus datos de identificación y contacto, **para** centralizar la información de las empresas o personas que prestan servicios.

### Criterios de aceptación
1. Permite registrar la razón social o nombre del proveedor.
2. Permite registrar RUC o DNI, según corresponda.
3. Permite registrar teléfonos y contactos disponibles.
4. Permite registrar información de cuenta corriente cuando corresponda.
5. Permite asociar el proveedor con la empresa contratante.
6. Valida los datos obligatorios y controla duplicados según la regla definida.
7. Permite consultar y actualizar la ficha del proveedor.
8. Conserva trazabilidad de modificaciones.

## HU-AG-031 — Registrar servicios contratados a proveedores

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar los servicios contratados a cada proveedor, **para** controlar sus condiciones técnicas, comerciales y económicas.

### Criterios de aceptación
1. Permite asociar uno o varios servicios a un proveedor.
2. Registra empresa contratante, tipo de servicio y capacidad cuando aplique.
3. Registra número y fecha de contrato.
4. Registra costos de instalación, moneda y costo de renta.
5. Registra fecha de activación, facturación y estado del servicio cuando corresponda.
6. Permite registrar IP asignadas, IP LAN, pool de IP e identificador de servicio cuando correspondan al servicio.
7. Permite relacionar el servicio con el cliente y dirección del cliente cuando así se registre en el formato fuente.
8. Permite consultar y modificar las condiciones del servicio contratado durante su vigencia, conservando historial de cambios.

## HU-AG-032 — Registrar pagos y obligaciones de proveedores

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar las obligaciones y pagos de proveedores, **para** controlar los importes pendientes y pagados.

### Criterios de aceptación
1. Permite asociar el pago con proveedor, empresa contratante y servicio.
2. Permite registrar periodo, número de factura, fecha de emisión y vencimiento.
3. Permite registrar monto por servicio, notas de crédito y total a pagar.
4. Permite registrar detracción en dólares, tipo de cambio y detracción equivalente en soles, de acuerdo con la regla validada.
5. Permite registrar renta a pagar y fechas de pago de detracción y renta por separado.
6. Permite registrar estado y observaciones.
7. Permite diferenciar obligaciones pendientes y facturas pagadas.
8. Los cambios de estado y pagos quedan trazables.

### Pendientes
- Confirmar reglas de cálculo y tratamiento de detracciones.
- Confirmar estados válidos y condiciones de cierre.
- Confirmar si se registran pagos parciales a proveedores.

## HU-AG-033 — Consultar y filtrar pagos a proveedores

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar pagos y obligaciones de proveedores por periodo, **para** supervisar vencimientos y pagos realizados.

### Criterios de aceptación
1. Permite filtrar por año, mes y semana.
2. Permite filtrar por proveedor, empresa, servicio y estado cuando esos datos estén disponibles.
3. Permite consultar obligaciones pendientes.
4. Permite consultar facturas pagadas.
5. Muestra fechas de emisión, vencimiento y pago, importes y estado.
6. Permite consultar los registros de forma individual o consolidada según el contexto multiempresa.

## HU-AG-034 — Gestionar servicios recurrentes, nodos y alquileres

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar y consultar los servicios recurrentes y alquileres de nodos, **para** controlar los compromisos económicos y operativos asociados.

### Criterios de aceptación
1. Permite registrar los servicios documentados en el registro de servicios 2026.
2. Permite registrar los datos del nodo y del arrendador.
3. Permite registrar periodos, montos, medios de pago y números de operación cuando estén presentes en el formato.
4. Permite asociar el registro con la empresa correspondiente.
5. Permite consultar el historial por nodo, proveedor y periodo.
6. Permite mantener la información de convenios relacionados con nodos, según la regla de negocio que se confirme.

## HU-AG-035 — Programar recordatorios de proveedores

**Prioridad:** P2  
**Como** Administrador General, **quiero** programar recordatorios vinculados a los contratos y vencimientos de proveedores, **para** anticipar obligaciones y fechas importantes.

### Criterios de aceptación
1. Permite configurar recordatorios asociados a un proveedor, servicio o contrato.
2. Permite definir la fecha o anticipación del recordatorio.
3. Permite identificar el vencimiento u obligación que origina el recordatorio.
4. Permite consultar los recordatorios próximos y vencidos.
5. El recordatorio identifica el proveedor, concepto, fecha y empresa relacionada.
6. El sistema registra la configuración y el estado del recordatorio.

### Pendientes
- Definir canales de notificación, destinatarios, frecuencia, repetición y tratamiento de recordatorios vencidos.

---

# 11. Historias de usuario — Facturación y emisión de documentos (P04)

## HU-AG-036 — Consultar información preparada para facturación

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar la información de clientes, servicios, periodos y conceptos necesarios para facturar, **para** verificar los datos antes de emitir documentos.

### Criterios de aceptación
1. Permite consultar clientes y servicios asociados.
2. Permite identificar empresa emisora, periodo, plan, concepto, moneda e importes aplicables.
3. Permite consultar convenios y conceptos asociados cuando correspondan.
4. Permite identificar obligaciones o documentos pendientes relacionados.
5. Los datos consultados respetan la empresa y el servicio al que pertenecen.

## HU-AG-037 — Emitir y consultar documentos internos según los nuevos formatos

**Prioridad:** P1 / P3 condicionado  
**Como** Administrador General, **quiero** gestionar la emisión de los nuevos recibos internos, **para** generar los documentos que la empresa utilizará en su operación.

### Criterios de aceptación
1. El sistema utiliza exclusivamente los nuevos formatos que la empresa entregue y apruebe.
2. Los formatos antiguos incluidos en el levantamiento se consideran referencia histórica y no se implementan como formato vigente.
3. El documento muestra los datos de cliente, servicio, periodo, conceptos e importes que establezca la plantilla aprobada.
4. El sistema conserva la relación entre el documento emitido, cliente, servicio y empresa.
5. Permite consultar el documento emitido y su estado.
6. La numeración y serie se aplican según la configuración definida para cada empresa y tipo documental.

### Dependencia
Los nuevos formatos de recibos deben entregarse y validarse antes de cerrar el diseño de esta historia.

## HU-AG-038 — Emitir facturas electrónicas mediante proveedor validado

**Prioridad:** P3 — Condicionada a pruebas  
**Como** Administrador General, **quiero** emitir facturas electrónicas mediante una integración validada, **para** generar comprobantes electrónicos desde H-ISP.

### Criterios de aceptación
1. La integración solo se habilita después de que las pruebas con Feasy y APISPERU hayan sido satisfactorias y la empresa haya seleccionado el proveedor o estrategia de integración.
2. El sistema envía los datos requeridos del comprobante al proveedor seleccionado.
3. El sistema recibe y conserva la respuesta del proveedor.
4. El documento queda asociado al cliente, empresa, operación y solicitud que lo originó.
5. El sistema conserva el estado de emisión y la información de respuesta necesaria para seguimiento.
6. Un error de validación no debe provocar el envío automático del mismo comprobante a otro proveedor como si fuera una caída.
7. Antes de reintentar o utilizar un proveedor alternativo, el sistema verifica el estado de la operación para evitar duplicidad.
8. Los comprobantes emitidos deben poder consultarse y descargarse según las capacidades confirmadas del proveedor.

### Dependencias y pendientes
- Resultado de pruebas con Feasy y APISPERU.
- Confirmar proveedor principal y proveedor de contingencia, si ambos son viables.
- Definir reglas de idempotencia, reintentos, consulta de estado y contingencia.
- Confirmar alcance de validación tributaria y consulta en SUNAT.

## HU-AG-039 — Gestionar invoices y documentos comerciales

**Prioridad:** P1  
**Como** Administrador General, **quiero** generar y consultar invoices comerciales con los formatos aprobados, **para** atender la facturación comercial no tributaria que corresponda.

### Criterios de aceptación
1. El sistema contempla los dos formatos de invoice identificados, una vez confirmados como formatos vigentes.
2. Permite asociar el documento al cliente, empresa, servicio y periodo.
3. Presenta los conceptos, importes, moneda y datos comerciales correspondientes.
4. Identifica claramente que el invoice no es un comprobante tributario cuando así lo establezca el formato.
5. Permite consultar y exportar el documento.
6. Conserva la trazabilidad de emisión.

## HU-AG-040 — Gestionar series y numeración por empresa

**Prioridad:** P1  
**Como** Administrador General, **quiero** configurar series y reglas de numeración por empresa y tipo de documento, **para** mantener el control de emisión documental.

### Criterios de aceptación
1. El sistema permite configurar series por empresa.
2. Permite definir el tipo de documento al que corresponde cada serie.
3. Controla la secuencia de numeración para evitar duplicados dentro del ámbito definido.
4. Conserva el correlativo utilizado en cada documento.
5. No permite modificar retroactivamente la numeración de documentos emitidos.
6. Los intentos de emisión concurrentes no generan correlativos duplicados.

### Pendientes
- Tipos documentales definitivos.
- Series exactas por empresa.
- Correlativos iniciales y reglas de reinicio o continuidad.

## HU-AG-041 — Consultar seguimiento de emisión y documentos pendientes

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar el estado de emisión y seguimiento de documentos, **para** identificar documentos pendientes, emitidos, pagados o con observaciones.

### Criterios de aceptación
1. Permite consultar documentos por empresa, cliente, periodo y estado.
2. Permite distinguir documentos pendientes de emisión y documentos emitidos, cuando esos estados se definan.
3. Muestra los datos de emisión, vencimiento, importe y observaciones disponibles.
4. Permite consultar la respuesta del proveedor de facturación cuando se trate de documentos electrónicos.
5. Permite exportar la información según los formatos habilitados.

---

# 12. Historias de usuario — Gestión de cobranza (P05)

## HU-AG-042 — Consultar obligaciones pendientes de clientes

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar las obligaciones pendientes de los clientes, **para** supervisar los importes por cobrar.

### Criterios de aceptación
1. Permite consultar obligaciones por cliente, empresa, periodo y estado.
2. Muestra importe facturado, importe pagado y saldo pendiente cuando corresponda.
3. Permite diferenciar clientes domésticos y corporativos.
4. Permite identificar el documento o concepto que origina la obligación.
5. Permite consultar información individual o consolidada.

## HU-AG-043 — Registrar pagos de clientes

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar pagos recibidos de clientes, **para** actualizar sus obligaciones y saldos.

### Criterios de aceptación
1. Permite seleccionar la obligación o documento al que se aplica el pago.
2. Permite registrar fecha, monto y medio de pago.
3. Contempla los medios identificados: cuenta bancaria, Yape, efectivo y cheque.
4. Permite registrar observaciones y referencias disponibles.
5. Actualiza el saldo pendiente de la obligación conforme al importe aplicado.
6. Conserva el historial de pagos.
7. No integra pasarelas ni bancos para cobrar en línea en esta etapa.

## HU-AG-044 — Registrar pagos parciales y consultar saldos

**Prioridad:** P1  
**Como** Administrador General, **quiero** registrar pagos parciales y consultar los saldos resultantes, **para** mantener el control de obligaciones no canceladas totalmente.

### Criterios de aceptación
1. Permite registrar un pago inferior al saldo pendiente.
2. Calcula el saldo restante a partir del importe adeudado y los pagos aplicados.
3. Mantiene la obligación pendiente mientras exista saldo, según las reglas de estado que se definan.
4. Permite consultar el detalle de pagos parciales.
5. Evita aplicar un pago por encima del saldo sin una regla explícita que lo autorice.

## HU-AG-045 — Gestionar detracciones de cobranza

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar y registrar la información de detracciones, **para** mantener separado su control respecto de los importes de renta u otros conceptos.

### Criterios de aceptación
1. Permite registrar la detracción como concepto diferenciado.
2. Permite registrar moneda, importe, fecha y estado según las reglas aprobadas.
3. Considera la observación de que las detracciones se manejan en dólares, sujeta a validación de las reglas concretas.
4. Permite consultar el estado de la detracción.
5. Conserva trazabilidad de modificaciones y pagos.

### Pendientes
- Porcentaje y base de cálculo.
- Regla de conversión monetaria.
- Tratamiento de detracciones en operaciones de clientes y proveedores, que deben modelarse por separado.

## HU-AG-046 — Consultar y gestionar rendiciones de recaudación

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar las rendiciones de recaudación, **para** supervisar el dinero recaudado y su entrega o registro.

### Criterios de aceptación
1. Permite consultar rendiciones registradas.
2. Muestra responsable, periodo, importe y detalle disponible.
3. Permite consultar medios de pago y referencias asociadas.
4. Permite revisar el estado de la rendición y observaciones.
5. Permite registrar o actualizar información solo en los casos autorizados por el flujo que se defina.
6. Las modificaciones quedan auditadas.

### Pendiente
La documentación indica que la ingeniera realiza la rendición y que el acceso se asigna por rol/permisos. Debe confirmarse el flujo exacto, responsables y acciones del Administrador General.

## HU-AG-047 — Consultar resumen de caja y reportes de cobranza

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar resúmenes de caja y reportes de cobranza, **para** supervisar la recaudación y los saldos pendientes.

### Criterios de aceptación
1. Permite consultar montos recaudados, pendientes y totales por periodo.
2. Permite filtrar por empresa, cliente, periodo y estado.
3. Permite consultar los medios de pago registrados.
4. Permite visualizar información individual o consolidada.
5. Permite exportar la información a los formatos habilitados.
6. Los totales deben corresponder con los registros de origen y respetar moneda y periodo.

---

# 13. Historias de usuario — Instalaciones, actas y supervisión desde la web (P06)

> El Técnico no es actor de estas historias. La web permite al Administrador General consultar y supervisar información generada por las intervenciones registradas desde la aplicación móvil.

## HU-AG-048 — Consultar instalaciones y trabajos técnicos

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar las instalaciones, mantenimientos y retiros registrados, **para** supervisar las intervenciones realizadas sobre los servicios.

### Criterios de aceptación
1. Presenta un listado de intervenciones.
2. Permite filtrar por empresa, cliente, servicio, técnico, tipo de trabajo, fecha y estado cuando esos datos estén disponibles.
3. Distingue instalación, mantenimiento y retiro.
4. Permite abrir el detalle de cada intervención.
5. Muestra la relación con el cliente, servicio y equipos asociados.
6. Respeta la clasificación de información sensible.

## HU-AG-049 — Consultar actas de conformidad

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar las actas de conformidad registradas desde la aplicación móvil, **para** verificar la información y el resultado de cada intervención.

### Criterios de aceptación
1. Permite listar actas registradas.
2. Permite filtrar por empresa, cliente, servicio, técnico, fecha y estado.
3. Muestra los datos de identificación del acta y la intervención.
4. Permite consultar los datos técnicos registrados en el acta.
5. Permite consultar las fotografías y evidencias asociadas cuando estén disponibles.
6. Permite consultar la firma manuscrita capturada en la aplicación móvil.
7. Identifica fecha, hora y técnico responsable del registro.
8. La firma se presenta como firma manuscrita capturada en pantalla, no como firma digital certificada.

## HU-AG-050 — Supervisar el estado de las actas

**Prioridad:** P1  
**Como** Administrador General, **quiero** supervisar el estado de las actas y sus intervenciones, **para** identificar registros incompletos o pendientes de revisión.

### Criterios de aceptación
1. El sistema muestra el estado actual de cada acta.
2. Permite consultar fecha de registro y responsable.
3. Permite identificar actas con información pendiente, si el flujo contempla esa condición.
4. Permite consultar observaciones registradas.
5. Los cambios de estado que se habiliten quedan registrados en auditoría.

### Pendiente
Los estados definitivos y la existencia de una revisión/aprobación administrativa del acta deben confirmarse. No se debe introducir una aprobación obligatoria si el proceso no la contempla.

## HU-AG-051 — Consultar equipos y materiales asociados a intervenciones

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar los equipos y materiales relacionados con las intervenciones, **para** mantener trazabilidad de los recursos utilizados.

### Criterios de aceptación
1. Permite consultar equipos asociados a una intervención.
2. Muestra tipo, marca, modelo, serie y código de barras cuando corresponda.
3. Permite identificar el cliente y servicio al que quedó asociado el equipo.
4. Permite consultar materiales seleccionados desde el inventario cuando el flujo móvil esté habilitado.
5. Diferencia los equipos instalados, retirados o mantenidos según la información registrada.
6. No confunde el código de barras de producto de almacén con un identificador QR.

## HU-AG-052 — Consultar monitoreo del personal técnico

**Prioridad:** P2  
**Como** Administrador General, **quiero** consultar el monitoreo del personal técnico en tiempo real desde la web, **para** supervisar la ubicación y actividad operativa del personal.

### Criterios de aceptación
1. La web presenta un apartado de monitoreo del personal técnico.
2. Permite consultar al personal técnico habilitado para monitoreo.
3. Muestra la información de ubicación disponible en tiempo real o la última ubicación recibida, identificando su fecha y hora.
4. Permite identificar al técnico y su estado de actividad conforme a los datos que reporte la aplicación móvil.
5. Considera el horario laboral registrado de 8:00 a. m. a 6:15 p. m. como referencia inicial, sujeto a configuración.
6. No presenta una ubicación como actual si los datos recibidos están desactualizados.
7. El acceso al monitoreo queda restringido y auditado.

### Dependencias y pendientes
- Definir frecuencia de envío de ubicación, precisión, tratamiento de pérdida de conectividad y retención del historial.
- Definir avisos de privacidad y política interna de monitoreo.
- La captura de ubicación depende de la aplicación móvil; esta historia solo describe la consulta web.

---

# 14. Historias de usuario — Inventario y códigos de barras

## HU-AG-053 — Administrar el catálogo de materiales y productos

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar y administrar el catálogo de materiales y productos del almacén, **para** mantener una fuente central de información para las operaciones web y móviles.

### Criterios de aceptación
1. Permite registrar productos y materiales con los datos que defina el catálogo.
2. Permite asociar un código de barras a un producto o material.
3. Permite consultar productos por nombre, código interno o código de barras.
4. El sistema valida la unicidad del identificador conforme al modelo de codificación que se apruebe.
5. Permite actualizar los datos del producto según permisos.
6. El catálogo puede ser consultado por la aplicación móvil para seleccionar herramientas y productos autorizados.

## HU-AG-054 — Consultar existencias y movimientos de inventario

**Prioridad:** P1 — Alcance detallado pendiente  
**Como** Administrador General, **quiero** consultar las existencias y movimientos de materiales y productos, **para** supervisar los recursos disponibles en almacén.

### Criterios de aceptación
1. Permite consultar las existencias por producto y almacén, si se confirma más de un almacén.
2. Permite consultar los movimientos registrados.
3. Permite identificar entradas y salidas cuando los tipos de movimiento sean definidos.
4. Permite consultar el usuario, fecha, producto y cantidad de cada movimiento.
5. La lectura de código de barras permite identificar el producto relacionado.
6. Las operaciones que alteran existencias quedan registradas.

### Pendientes críticos
- Definir si cada unidad física tendrá un código único o si se usará un código compartido por tipo de producto.
- Definir campos de producto, unidad de medida, categorías y almacenes.
- Definir entradas, salidas, devoluciones, ajustes y transferencias que efectivamente se implementarán.
- Definir si el Administrador General puede autorizar temporalmente a un Técnico a registrar productos desde la aplicación móvil. La web deberá permitir gestionar esa autorización si se confirma.

## HU-AG-055 — Administrar autorizaciones excepcionales de inventario

**Prioridad:** P2 — Condicionada  
**Como** Administrador General, **quiero** habilitar o retirar permisos específicos para que un usuario Técnico registre determinados movimientos de inventario desde la aplicación móvil, **para** controlar las operaciones excepcionales de almacén.

### Criterios de aceptación
1. El sistema permite asignar la autorización solo a usuarios identificados.
2. Permite definir el alcance de la autorización y las acciones permitidas.
3. Permite establecer vigencia o retirar el permiso cuando corresponda.
4. La aplicación móvil solo habilita la función si el backend confirma el permiso vigente.
5. El movimiento queda asociado al usuario que lo realizó.
6. La autorización y su uso quedan registrados en auditoría.

### Dependencia
La matriz menciona que el permiso para que el Técnico registre productos desde móvil puede ser opcional o temporal. La historia se mantiene condicionada a la confirmación del flujo.

---

# 15. Historias de usuario — Reportes y exportaciones

## HU-AG-056 — Consultar reportes por empresa o de forma consolidada

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar reportes individuales y consolidados, **para** supervisar los resultados de las cuatro empresas.

### Criterios de aceptación
1. Permite seleccionar una empresa o varias empresas.
2. Permite consultar información consolidada cuando corresponda al reporte.
3. Permite filtrar por periodo, cliente y estado, según la naturaleza del reporte.
4. Cuando corresponda, permite filtrar por zona, proveedor, servicio u otros atributos disponibles.
5. Los resultados identifican la empresa de origen.
6. Los datos respetan los permisos y la clasificación de información.

## HU-AG-057 — Exportar reportes a Excel, PDF y Word

**Prioridad:** P1  
**Como** Administrador General, **quiero** exportar reportes en Excel, PDF y Word, **para** utilizar la información en los formatos requeridos por la empresa.

### Criterios de aceptación
1. Permite exportar reportes a Excel, PDF y Word cuando exista una plantilla aprobada para el reporte.
2. Conserva la estructura y presentación de las plantillas que entregue la empresa.
3. Incluye los filtros aplicados y el periodo consultado en el resultado, cuando corresponda.
4. Respeta los permisos de acceso a campos y registros.
5. El archivo exportado contiene los datos del resultado consultado y no información fuera del alcance autorizado.
6. La exportación queda registrada cuando sea una acción auditada.

### Dependencia
La empresa proporcionará las plantillas de reportes. No se debe asumir que una plantilla genérica sustituye los formatos corporativos.

## HU-AG-058 — Consultar catálogo de reportes disponibles

**Prioridad:** P2  
**Como** Administrador General, **quiero** consultar el catálogo de reportes disponibles, **para** identificar qué reportes puede utilizar cada área y qué información contienen.

### Criterios de aceptación
1. Presenta los reportes disponibles por módulo o área.
2. Muestra una descripción del contenido y filtros disponibles.
3. Identifica los formatos de exportación disponibles.
4. Permite al Administrador General revisar qué reportes están habilitados.
5. La disponibilidad para otros usuarios depende de sus permisos.

### Pendiente
El catálogo definitivo depende de las plantillas y necesidades que entregue cada área.

---

# 16. Historias de usuario — Auditoría y trazabilidad

## HU-AG-059 — Consultar auditoría global del sistema

**Prioridad:** P0  
**Como** Administrador General, **quiero** consultar un registro centralizado de las acciones realizadas en H-ISP, **para** conocer quién realizó cada cambio, cuándo y sobre qué información.

### Criterios de aceptación
1. El sistema registra las acciones relevantes realizadas en los módulos habilitados.
2. Cada registro identifica usuario, fecha, hora, módulo, recurso, operación y resultado.
3. Cuando corresponda, conserva los valores anteriores y nuevos.
4. Permite filtrar por usuario, empresa, módulo, tipo de acción y periodo.
5. Permite abrir el detalle de un evento.
6. Permite identificar operaciones fallidas o denegadas cuando el diseño de auditoría las contemple.
7. Los datos sensibles no se guardan en texto plano dentro de la auditoría.
8. Los usuarios sin privilegios de auditoría no pueden alterar los registros.

### Pendientes
- Definir catálogo de eventos auditables por módulo.
- Definir periodo de retención.
- Definir política de exportación y acceso al registro.

## HU-AG-060 — Consultar historial de cambios de un registro

**Prioridad:** P1  
**Como** Administrador General, **quiero** consultar el historial de cambios de un cliente, servicio, contrato, proveedor, documento o registro operativo, **para** reconstruir su evolución.

### Criterios de aceptación
1. Los recursos que requieran historial muestran una línea de tiempo de cambios.
2. Cada cambio identifica usuario, fecha, hora y tipo de modificación.
3. Cuando sea aplicable, presenta valor anterior y valor nuevo.
4. Permite distinguir el dato vigente de los datos históricos.
5. El historial no permite alterar el registro original desde la vista de consulta.

---

# 17. Historias de usuario — Recordatorios y notificaciones

## HU-AG-061 — Crear y programar recordatorios

**Prioridad:** P2  
**Como** Administrador General, **quiero** crear recordatorios programados, **para** dar seguimiento a vencimientos, obligaciones y actividades importantes.

### Criterios de aceptación
1. Permite crear un recordatorio con título, descripción, fecha y hora.
2. Permite asociarlo a un proveedor, contrato, pago u otro elemento del sistema cuando corresponda.
3. Permite configurar anticipación o fecha de notificación.
4. Permite consultar recordatorios próximos, atendidos y vencidos.
5. Permite modificar o desactivar recordatorios conforme a permisos.
6. El sistema registra quién creó o modificó el recordatorio.

## HU-AG-062 — Consultar alertas de vencimientos de proveedores

**Prioridad:** P2  
**Como** Administrador General, **quiero** recibir o consultar alertas vinculadas a los vencimientos de pagos y contratos de proveedores, **para** anticipar obligaciones.

### Criterios de aceptación
1. El sistema identifica vencimientos configurados en los registros de proveedores.
2. Permite programar anticipación de avisos de acuerdo con el contrato o regla definida.
3. Presenta proveedor, concepto, empresa, fecha de vencimiento y estado.
4. Permite consultar las alertas desde la plataforma web.
5. Evita generar alertas duplicadas para un mismo evento y programación.

### Pendientes
- Definir canal de notificación (notificación interna, correo u otro).
- Definir destinatarios, reglas de repetición y horarios.
- La integración con WhatsApp no se considera comprometida hasta validar una solución técnica y condiciones de uso.

---

# 18. Historias de usuario — Configuración general de la plataforma

## HU-AG-063 — Administrar catálogos y parámetros generales

**Prioridad:** P1  
**Como** Administrador General, **quiero** administrar los catálogos y parámetros configurables de H-ISP, **para** mantener los valores utilizados por los módulos sin modificar código fuente.

### Criterios de aceptación
1. El sistema permite administrar únicamente los catálogos identificados como configurables.
2. Los cambios en catálogos se validan para evitar valores duplicados o inconsistentes.
3. Los catálogos utilizados por registros históricos conservan su referencia.
4. Desactivar un valor impide su uso en nuevos registros cuando corresponda, sin borrar su utilización histórica.
5. Los cambios quedan registrados en auditoría.

### Posibles catálogos identificados
- Empresas.
- Planes y capacidades.
- Tipos de servicio.
- Estados del servicio.
- Modalidades de contratación.
- Medios de pago.
- Tipos de trabajo técnico.
- Tipos y categorías de equipos/materiales.
- Tipos de documentos y series.
- Zonas y otros catálogos que se confirmen.

## HU-AG-064 — Consultar el inicio y los accesos generales de la plataforma

**Prioridad:** P2  
**Como** Administrador General, **quiero** visualizar una página de inicio con accesos a los módulos y herramientas principales, **para** navegar y acceder rápidamente a las funciones de la plataforma.

### Criterios de aceptación
1. Después de autenticarse, el sistema muestra la página de inicio de Corporación ISONET.
2. La página de inicio funciona como centro de navegación y no obliga a abrir directamente un dashboard analítico.
3. Presenta accesos a los módulos habilitados.
4. Incluye un buscador central cuando esté definido en el diseño de interfaz.
5. Permite acceder al dashboard como una opción independiente.
6. Los accesos se muestran de acuerdo con los permisos del usuario; para el Administrador General se muestran los módulos habilitados para su rol.
7. La navegación mantiene visible el contexto de empresa seleccionado.

### Nota
Esta historia recoge la decisión de diseño de la página inicial como centro de navegación. Los elementos visuales específicos se documentarán en el diseño UI/UX.

---

# 19. Requisitos transversales aplicables a las historias

Los siguientes requisitos deben considerarse al diseñar y desarrollar las historias anteriores.

## 19.1 Seguridad

- Autenticación y autorización centralizadas.
- Contraseñas almacenadas mediante hash seguro; nunca en texto plano.
- Verificación adicional mediante código, con canal y vigencia pendientes de definición.
- Cierre de sesión por tres minutos de inactividad, según requerimiento levantado.
- Validación de permisos en backend para cada operación.
- Restricción de campos sensibles.
- Auditoría de acciones relevantes.
- Protección contra acceso directo a registros no autorizados.

## 19.2 Multiempresa

- Una sola plataforma web.
- Una sola base de datos relacional centralizada.
- Cada registro empresarial debe conservar su pertenencia mediante una relación o identificador de empresa.
- El Administrador General puede consultar individualmente o de forma consolidada.
- Los usuarios Administradores solo acceden a las empresas, módulos y registros autorizados.
- Los filtros, búsquedas, reportes y exportaciones deben respetar el alcance empresarial.

## 19.3 Integridad y trazabilidad

- Los registros no deben perder su historial por una desactivación.
- Los cambios relevantes deben identificar usuario, fecha y hora.
- Los cálculos deben conservar moneda, periodo y tipo de cambio aplicado.
- Los documentos emitidos deben conservar su relación con la empresa, cliente y operación de origen.
- Las operaciones que puedan duplicarse deben contar con controles de idempotencia o unicidad.

## 19.4 Interfaz web

- La interfaz debe mostrar claramente el contexto de empresa.
- Los menús y acciones se presentan según permisos.
- Los formularios deben validar campos obligatorios y formatos.
- Las operaciones críticas deben solicitar confirmación cuando corresponda.
- Los mensajes de error no deben exponer secretos ni detalles internos sensibles.

---

# 20. Decisiones confirmadas y pendientes

## 20.1 Decisiones confirmadas para esta especificación

1. La aplicación web se denomina **Corporación ISONET**.
2. La plataforma trabaja con las cuatro empresas dentro de una sola solución y una sola base de datos relacional.
3. El Administrador General tendrá acceso global y será responsable de administrar los permisos de los demás usuarios.
4. Se mantienen tres roles principales: Administrador General, Administrador y Técnico.
5. Este documento solo especifica al Administrador General en la web; el Técnico no es actor.
6. Los permisos del Administrador serán detallados por empresa, módulo, acción, registro y campos sensibles.
7. La sesión se cierra después de tres minutos sin actividad.
8. Se contempla un código de verificación para el acceso.
9. El Administrador General puede restablecer contraseñas del personal y cambiar su propia contraseña.
10. La auditoría debe registrar quién realizó los cambios, cuándo y qué cambió.
11. Un cliente puede tener múltiples servicios y sucursales.
12. La visita previa se realiza para clientes nuevos cuando se requiera estudio de campo; para clientes que retornan y cuya infraestructura ya se conoce, se puede pasar directamente a instalación.
13. Se utilizarán códigos de barras, no QR.
14. Los materiales y productos del almacén se registrarán mediante lectura de códigos de barras.
15. Los pagos identificados incluyen cuenta bancaria, Yape, efectivo y cheque.
16. No se implementarán pasarelas de pago ni integraciones bancarias de cobro en esta etapa.
17. La facturación electrónica se implementará únicamente si las pruebas con Feasy y APISPERU resultan satisfactorias.
18. Los formatos antiguos de recibos no se consideran formatos vigentes; se utilizarán los nuevos formatos que entregue la empresa.
19. Los reportes deberán considerar exportación a Excel, PDF y Word conforme a las plantillas que proporcione la empresa.
20. El plazo de instalación no es fijo en 30 días; depende del contrato y se expresa en días hábiles cuando corresponda.

## 20.2 Pendientes que afectan el cierre de historias

| Código | Tema | Información pendiente | Historias afectadas |
|---|---|---|---|
| PD-01 | Política de contraseñas | Longitud, complejidad, bloqueo, reutilización y vigencia | HU-AG-001 a HU-AG-003 |
| PD-02 | Código de verificación | Canal, vigencia, intentos y reenvío | HU-AG-001 |
| PD-03 | Sesiones | Regla exacta de actividad, concurrencia y revocación | HU-AG-001, HU-AG-004 |
| PD-04 | Identidad de personal | Campos obligatorios y unicidad de documento/correo | HU-AG-005 a HU-AG-008 |
| PD-05 | Roles | Confirmar si un usuario puede tener asignaciones múltiples manteniendo solo tres roles principales | HU-AG-005, HU-AG-010 |
| PD-06 | Permisos | Matriz definitiva por empresa, módulo, acción, cliente, registro y campo | HU-AG-009 a HU-AG-015 |
| PD-07 | Empresas | Razón social, RUC y datos fiscales exactos de las cuatro empresas | HU-AG-016, HU-AG-017 |
| PD-08 | Clientes | Regla de duplicidad global o por empresa | HU-AG-018 a HU-AG-020 |
| PD-09 | Mapas y fotografías | Integración Google Maps y almacenamiento de foto de fachada | HU-AG-019 |
| PD-10 | Planes y estados | Catálogo y reglas de transición definitivas | HU-AG-022, HU-AG-023 |
| PD-11 | Datos sensibles | Campos, roles autorizados, cifrado y auditoría de consulta | HU-AG-013, HU-AG-024 |
| PD-12 | Contratos | Campos obligatorios, etapas configurables y modalidades | HU-AG-025 a HU-AG-029 |
| PD-13 | Tipo de cambio | Compra/venta, frecuencia y contingencia SUNAT | HU-AG-027 |
| PD-14 | Proveedores | Reglas completas de pagos, detracciones, estados y pagos parciales | HU-AG-030 a HU-AG-034 |
| PD-15 | Recordatorios | Canales, destinatarios, recurrencia y horarios | HU-AG-035, HU-AG-061, HU-AG-062 |
| PD-16 | Recibos | Nuevos formatos aprobados | HU-AG-037 |
| PD-17 | Facturación electrónica | Pruebas, proveedor principal, contingencia y manejo de duplicados | HU-AG-038 |
| PD-18 | Series | Tipos documentales, series y correlativos iniciales | HU-AG-040 |
| PD-19 | Rendición | Flujo, responsables y acciones autorizadas | HU-AG-046 |
| PD-20 | Actas | Estados y eventual revisión administrativa | HU-AG-049, HU-AG-050 |
| PD-21 | Monitoreo técnico | Frecuencia, retención, privacidad y pérdida de conectividad | HU-AG-052 |
| PD-22 | Inventario | Identificación unitaria o por tipo, almacenes, movimientos y campos | HU-AG-053, HU-AG-054 |
| PD-23 | Permiso excepcional de inventario | Alcance y vigencia de autorización al Técnico | HU-AG-055 |
| PD-24 | Reportes | Plantillas y catálogo definitivo | HU-AG-056 a HU-AG-058 |
| PD-25 | Auditoría | Eventos, retención y exportación | HU-AG-059, HU-AG-060 |
| PD-26 | Personal y caja chica | Confirmar inclusión o exclusión de Fase 1 | Puede originar historias adicionales |
| PD-27 | WhatsApp | Validar alternativa técnica, condiciones y límites antes de incorporarla | HU-AG-061, HU-AG-062 si se propone ese canal |

---

# 21. Trazabilidad de historias por módulo

| Módulo / área | Historias | Prioridad predominante |
|---|---|---|
| Acceso y seguridad | HU-AG-001 a HU-AG-004 | P0 |
| Usuarios, roles y permisos | HU-AG-005 a HU-AG-015 | P0 |
| Gestión multiempresa | HU-AG-016 a HU-AG-017 | P0 |
| Clientes (P01) | HU-AG-018 a HU-AG-024 | P1 |
| Comercial y contractual (P02) | HU-AG-025 a HU-AG-029 | P1 |
| Proveedores (P03) | HU-AG-030 a HU-AG-035 | P1/P2 |
| Facturación (P04) | HU-AG-036 a HU-AG-041 | P1/P3 |
| Cobranza (P05) | HU-AG-042 a HU-AG-047 | P1 |
| Instalaciones y actas (P06) | HU-AG-048 a HU-AG-052 | P1/P2 |
| Inventario | HU-AG-053 a HU-AG-055 | P1/P2 |
| Reportes y exportaciones | HU-AG-056 a HU-AG-058 | P1/P2 |
| Auditoría | HU-AG-059 a HU-AG-060 | P0/P1 |
| Recordatorios | HU-AG-061 a HU-AG-062 | P2 |
| Configuración general | HU-AG-063 a HU-AG-064 | P1/P2 |

**Total: 64 historias de usuario preliminares.** La cantidad podrá cambiar al descomponer historias demasiado amplias, incorporar los nuevos formatos y cerrar los pendientes.

---

# 22. Recomendación para convertir estas historias en backlog

No se recomienda iniciar el desarrollo de las 64 historias en paralelo. El orden técnico-funcional sugerido es:

1. **Fundamentos de acceso:** HU-AG-001 a HU-AG-004.
2. **Usuarios, permisos y multiempresa:** HU-AG-005 a HU-AG-017.
3. **Auditoría transversal:** HU-AG-015, HU-AG-059 y HU-AG-060, implementadas desde el inicio para no perder trazabilidad.
4. **Clientes y servicios:** HU-AG-018 a HU-AG-024.
5. **Comercial y contratos:** HU-AG-025 a HU-AG-029.
6. **Proveedores:** HU-AG-030 a HU-AG-035.
7. **Facturación y cobranza:** HU-AG-036 a HU-AG-047, considerando las dependencias de formatos y APIs.
8. **Instalaciones, actas e inventario:** HU-AG-048 a HU-AG-055, coordinadas con el desarrollo móvil.
9. **Reportes, recordatorios y configuración:** HU-AG-056 a HU-AG-064.

## 23. Criterio de aprobación

Una historia se considerará lista para desarrollo cuando:

- su actor y objetivo estén definidos;
- el flujo principal esté descrito;
- sus criterios de aceptación sean verificables;
- sus reglas de negocio estén confirmadas;
- sus datos de entrada y salida estén identificados;
- sus permisos y alcance multiempresa estén definidos;
- sus dependencias estén resueltas o explícitamente aceptadas;
- no existan contradicciones con la matriz funcional o los documentos de proceso vigentes.

Una historia condicionada por un documento, plantilla, prueba técnica o decisión pendiente no debe marcarse como lista para desarrollo hasta resolver esa dependencia.

---

## 24. Fuentes documentales consideradas

Este documento se elaboró tomando como base el material disponible del proyecto:

1. `HISP_Matriz_Definicion_Funcional_Fase_1.xlsx`, especialmente las hojas **Procesos Fase 1** y **Sistema Web**. La hoja **Aplicación Móvil** se consultó únicamente para identificar información que el Administrador General visualizará desde la web; no se redactaron historias del Técnico.
2. `P01_Gestion_de_Clientes_AS-IS.md`.
3. `P02_Gestion_Comercial_y_Contractual_AS-IS.md`.
4. `P03_Gestion_de_Proveedores_AS-IS.md` y la tercera entrega de documentos: formato de registro de proveedores, formato de pago a proveedores, registro de servicios 2026 y registro de alquiler de nodos.
5. `P04_Gestion_de_Facturacion_y_Emision_de_Documentos_AS-IS.md`.
6. `P05_Gestion_de_Cobranza_AS-IS.md`.
7. `P06_Gestion_de_Instalaciones_y_Conformidad_del_Servicio_AS-IS.md`.
8. `arquitectura_hisp_informe_tecnico.md`.
9. `estructura_y_estandares_desarrollo_hisp.md`.
10. `DOCUMENTACION PARA SISTEMA(1).zip`, con formatos de clientes, cobranza, recibos históricos, facturas, invoices y acta de conformidad.

### Criterio de uso de fuentes

- Los formatos antiguos de recibos se consideran históricos porque se indicó expresamente que serán reemplazados.
- La facturación electrónica permanece condicionada a pruebas satisfactorias con Feasy y APISPERU.
- Los documentos de personal y caja chica se consideran evidencia recibida, pero no se incorporan como alcance confirmado de Fase 1.
- Cuando una regla no está respaldada por las fuentes o por una decisión explícita, se señala como pendiente y no se completa mediante supuestos.

---

**Fin del documento — Historias de usuario del Administrador General para Corporación ISONET.**
