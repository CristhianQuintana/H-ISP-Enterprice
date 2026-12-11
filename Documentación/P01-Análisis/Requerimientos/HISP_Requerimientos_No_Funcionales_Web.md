# H-ISP — Especificación de Requerimientos No Funcionales
## Sistema Web: Corporación ISONET

**Código:** RNF-WEB-HISP-001  
**Versión:** 1.0  
**Estado:** Borrador técnico-funcional para validación  
**Proyecto:** H-ISP — COTAS PERÚ S.A.C.  
**Aplicación:** Corporación ISONET (sistema web)  
**Alcance:** Fase 1  
**Actores:** Administrador general y Administrador  
**Fecha de elaboración:** 04/12/2026

---

## 1. Propósito

Este documento establece las características de calidad, restricciones y condiciones operativas que deberá cumplir el sistema web **Corporación ISONET**.

Los requerimientos no funcionales describen cómo debe comportarse el sistema en aspectos como seguridad, rendimiento, disponibilidad, integridad, mantenibilidad, compatibilidad, trazabilidad y protección de información. No sustituyen los requerimientos funcionales: los complementan.

## 2. Fuentes y criterio de clasificación

Se consideran:
- Matriz de definición funcional de Fase 1, especialmente la hoja **Sistema Web**.
- Documentación AS-IS de P01–P06 y el informe integral.
- Formatos y ejemplos empresariales proporcionados.
- Decisiones de arquitectura y seguridad comunicadas para H-ISP.

**Importante:** la matriz funcional no establece valores cuantitativos para todos los atributos de calidad. Por ello, este documento distingue:

- **Confirmado:** requisito expresamente indicado por la empresa o decisión del proyecto.
- **Propuesto:** control recomendado para lograr un sistema seguro y mantenible; requiere aprobación.
- **Pendiente de cuantificación:** se identifica la necesidad, pero falta acordar un umbral medible.
- **Condicionado:** depende de infraestructura, proveedor o definición técnica todavía no cerrada.

No se presentan objetivos de rendimiento, disponibilidad o recuperación como compromisos aprobados si la documentación no contiene esos valores.

---

## 3. Alcance

Los requisitos aplican a:
- Aplicación web Corporación ISONET.
- Backend central de H-ISP que atiende a la aplicación web.
- Base de datos centralizada.
- Integraciones externas utilizadas por los módulos web.
- Mecanismos de autenticación, autorización, auditoría y exportación.

El actor Técnico y la aplicación móvil no son objeto principal de este documento. Los requisitos de backend compartido que afecten a la aplicación móvil deberán armonizarse con su especificación correspondiente.

---

# 4. Requerimientos no funcionales

## RNF-01 — Seguridad de autenticación

### RNF-WEB-001 — Autenticación obligatoria
**Descripción:** Las funciones protegidas de Corporación ISONET deberán requerir autenticación válida.

**Estado:** Confirmado.

**Criterios verificables:**
- Las rutas y operaciones privadas no estarán disponibles para usuarios no autenticados.
- La identidad se validará en el backend.
- El sistema rechazará usuarios desactivados.
- Los errores de autenticación no expondrán información sensible.

### RNF-WEB-002 — Código de verificación
**Descripción:** El acceso deberá contemplar un código de verificación conforme al mecanismo que apruebe la empresa.

**Estado:** Confirmado como necesidad; mecanismo pendiente.

**Criterios verificables:**
- El código deberá estar asociado al intento o sesión de autenticación.
- Deberá tener una vigencia definida.
- Los intentos y reenvíos deberán estar controlados.
- El sistema no deberá aceptar códigos vencidos o ya utilizados cuando se defina su uso de un solo intento.

**Pendiente:** canal, vigencia, reintentos y recuperación.

### RNF-WEB-003 — Cierre automático por inactividad
**Descripción:** La sesión web deberá cerrarse automáticamente después de tres minutos sin actividad del usuario.

**Estado:** Confirmado.

**Criterios verificables:**
- El tiempo de inactividad se medirá de acuerdo con una política uniforme.
- Al cumplirse tres minutos, las operaciones protegidas deberán dejar de estar disponibles.
- El usuario deberá autenticarse nuevamente para continuar.
- Los datos no guardados deberán tratarse conforme a una política que evite pérdida silenciosa.

**Pendiente:** definir qué interacciones se consideran actividad y cómo se advierte la expiración.

### RNF-WEB-004 — Gestión segura de contraseñas
**Descripción:** Las contraseñas deberán almacenarse y procesarse mediante mecanismos seguros.

**Estado:** Propuesto, necesario para implementación.

**Criterios verificables:**
- No almacenar contraseñas en texto plano.
- No devolver contraseñas en respuestas del backend.
- Aplicar una política de longitud y complejidad aprobada.
- Evitar registrar contraseñas en logs.
- El cambio de contraseña deberá requerir autorización.

**Pendiente:** aprobar parámetros concretos de la política.

### RNF-WEB-005 — Protección de credenciales y datos técnicos sensibles
**Descripción:** La información sensible, como contraseñas de routers y credenciales técnicas, deberá estar protegida contra consulta y exposición no autorizadas.

**Estado:** Confirmado como necesidad; controles técnicos por cerrar.

**Criterios verificables:**
- Restringir la lectura mediante permisos explícitos.
- Evitar exponer valores sensibles en listados generales.
- No incluir secretos en logs, mensajes de error o exportaciones no autorizadas.
- Definir almacenamiento cifrado y gestión de claves antes de producción.
- Auditar las operaciones de consulta y modificación de datos sensibles según la política aprobada.

### RNF-WEB-006 — Autorización en backend
**Descripción:** Toda operación protegida deberá validar permisos en el backend.

**Estado:** Confirmado por el modelo de permisos del proyecto.

**Criterios verificables:**
- No confiar exclusivamente en controles visuales del frontend.
- Validar usuario, rol, empresa, módulo, acción, registro y campo cuando corresponda.
- Rechazar solicitudes directas no autorizadas.
- Aplicar la misma política a consultas, modificaciones, exportaciones y operaciones API.

### RNF-WEB-007 — Principio de mínimo privilegio
**Descripción:** Cada usuario deberá disponer únicamente de los accesos necesarios para sus responsabilidades.

**Estado:** Confirmado como criterio del modelo de permisos.

**Criterios verificables:**
- El Administrador no tendrá acceso global por defecto.
- Las empresas y módulos deberán asignarse explícitamente.
- Los permisos por acción y alcance deberán poder restringirse.
- Los permisos no concedidos deberán denegarse por defecto.

### RNF-WEB-008 — Separación de responsabilidades administrativas
**Descripción:** El Administrador no deberá poder ampliar sus propios permisos ni modificar la configuración global reservada al Administrador general.

**Estado:** Confirmado por decisión del proyecto.

**Criterios verificables:**
- Las operaciones de gestión global estarán restringidas al Administrador general.
- El Administrador solo podrá operar dentro de su autorización.
- El backend deberá validar esta separación incluso si se invoca una operación directamente.

---

## RNF-02 — Seguridad multiempresa y aislamiento de datos

### RNF-WEB-009 — Aislamiento lógico por empresa
**Descripción:** La plataforma deberá impedir accesos cruzados entre empresas cuando el usuario no tenga autorización.

**Estado:** Confirmado.

**Criterios verificables:**
- Los registros de negocio deberán mantener su empresa de pertenencia.
- Las consultas deberán limitarse a empresas autorizadas.
- Las operaciones de creación y modificación deberán validar el contexto empresarial.
- No deberá ser posible acceder a registros de otra empresa manipulando identificadores o parámetros de petición.

### RNF-WEB-010 — Consultas consolidadas controladas
**Descripción:** La consulta conjunta de varias empresas deberá estar disponible solo para usuarios autorizados.

**Estado:** Confirmado.

**Criterios verificables:**
- La consolidación deberá respetar las empresas permitidas.
- Los resultados deberán conservar la identificación de la empresa de origen.
- La exportación consolidada deberá aplicar los mismos permisos que la consulta en pantalla.

### RNF-WEB-011 — Integridad de pertenencia empresarial
**Descripción:** La pertenencia de un registro a una empresa deberá conservarse y no cambiarse accidentalmente durante las operaciones.

**Estado:** Confirmado como regla funcional; restricciones técnicas propuestas.

**Criterios verificables:**
- La empresa deberá validarse en cada operación.
- Las reasignaciones, si se autorizan, deberán seguir una regla específica y quedar auditadas.
- No se deberá inferir empresa a partir de datos editables del cliente.

---

## RNF-03 — Auditoría y trazabilidad

### RNF-WEB-012 — Registro de acciones relevantes
**Descripción:** El sistema deberá mantener auditoría de los cambios y acciones relevantes.

**Estado:** Confirmado.

**Datos mínimos:**
- Usuario.
- Fecha y hora.
- Acción.
- Registro afectado.
- Resultado de la operación cuando aplique.
- Valores anteriores y nuevos cuando corresponda y sea técnicamente viable.

### RNF-WEB-013 — Integridad de los registros de auditoría
**Descripción:** Los registros de auditoría deberán protegerse contra alteración o eliminación no autorizada.

**Estado:** Propuesto.

**Criterios verificables:**
- Los usuarios ordinarios no deberán poder modificar auditoría.
- Las operaciones administrativas sobre auditoría deberán estar restringidas.
- Los eventos deberán mantener su orden temporal y referencia al actor.
- Deberá existir una política de retención aprobada.

### RNF-WEB-014 — Trazabilidad de cambios comerciales y contractuales
**Descripción:** Los cambios de planes, condiciones, contratos y datos relevantes deberán poder rastrearse.

**Estado:** Confirmado.

**Criterios verificables:**
- Identificar quién modificó la información.
- Registrar fecha y hora.
- Identificar el elemento afectado.
- Conservar el historial definido por la empresa.
- Permitir consulta a usuarios autorizados.

### RNF-WEB-015 — Trazabilidad de operaciones financieras
**Descripción:** Los registros de facturación, pagos, detracciones, rendiciones y pagos a proveedores deberán conservar trazabilidad de sus cambios.

**Estado:** Propuesto a partir de las necesidades de control y auditoría.

**Criterios verificables:**
- Identificar usuario y momento de registro o modificación.
- Mantener referencias entre obligación, documento y pago.
- No sobrescribir silenciosamente el historial.
- Definir mecanismos de corrección o anulación en lugar de eliminar evidencia.

---

## RNF-04 — Integridad y consistencia de datos

### RNF-WEB-016 — Validación de datos de entrada
**Descripción:** El sistema deberá validar los datos antes de guardarlos.

**Estado:** Propuesto.

**Criterios verificables:**
- Validar campos obligatorios.
- Validar formatos de DNI, RUC, correo, fechas, importes y monedas conforme a reglas aprobadas.
- Rechazar valores incompatibles con el tipo de dato.
- Mostrar errores comprensibles y asociados al campo correspondiente.
- Validar también en el backend.

### RNF-WEB-017 — Prevención de duplicidad de registros
**Descripción:** El sistema deberá controlar duplicidades en entidades y operaciones para las que se definan identificadores únicos.

**Estado:** Pendiente de reglas de unicidad.

**Criterios verificables:**
- Aplicar controles de duplicidad a los identificadores aprobados.
- Evitar que una repetición de solicitud genere duplicados no deseados.
- Informar al usuario cuando se detecte un posible duplicado.
- No bloquear registros legítimos de un mismo cliente en empresas distintas cuando la regla de negocio lo permita.

### RNF-WEB-018 — Consistencia de relaciones
**Descripción:** Las relaciones entre clientes, empresas, servicios, planes, contratos, documentos, pagos, proveedores y nodos deberán conservar integridad referencial.

**Estado:** Propuesto, necesario para el modelo de datos.

**Criterios verificables:**
- No guardar referencias a entidades inexistentes.
- No permitir asociaciones incompatibles con las reglas de negocio.
- Definir tratamiento de registros relacionados cuando una entidad se desactive.
- Mantener las relaciones históricas necesarias.

### RNF-WEB-019 — Conservación del tipo de cambio histórico
**Descripción:** El valor del tipo de cambio aplicado a una operación deberá conservarse sin alteración retroactiva.

**Estado:** Confirmado.

**Criterios verificables:**
- Guardar el valor utilizado en la operación.
- Mantener la fecha o referencia temporal del valor aplicado.
- Cambios posteriores en la fuente no deberán recalcular operaciones históricas.

### RNF-WEB-020 — Precisión monetaria
**Descripción:** Los importes monetarios deberán manejarse con precisión decimal adecuada y moneda explícita.

**Estado:** Propuesto; precisión y redondeo pendientes de aprobación.

**Criterios verificables:**
- No utilizar representación binaria aproximada para cálculos monetarios.
- Identificar PEN o USD en cada importe.
- Definir reglas de redondeo por operación y documento.
- Evitar sumas entre monedas distintas sin conversión explícita.

### RNF-WEB-021 — No eliminación física de información con historial
**Descripción:** La desactivación de usuarios y elementos que deban conservar historial no deberá borrar sus registros históricos.

**Estado:** Confirmado para usuarios; propuesto para otras entidades según reglas de negocio.

**Criterios verificables:**
- Desactivar en lugar de eliminar cuando se requiera conservar trazabilidad.
- Mantener referencias históricas.
- Restringir la eliminación física a procesos autorizados y documentados.

---

## RNF-05 — Disponibilidad y continuidad operativa

### RNF-WEB-022 — Disponibilidad del sistema
**Descripción:** Corporación ISONET deberá estar disponible para los usuarios autorizados durante los periodos de operación de la empresa.

**Estado:** Pendiente de cuantificación.

**Criterios verificables por definir:**
- Porcentaje objetivo de disponibilidad mensual.
- Ventanas de mantenimiento.
- Horarios de soporte.
- Procedimiento de comunicación de indisponibilidad.

No se establece un porcentaje de SLA porque la documentación del proyecto no lo ha aprobado.

### RNF-WEB-023 — Manejo controlado de errores
**Descripción:** El sistema deberá manejar errores sin exponer información interna ni provocar pérdida silenciosa de datos.

**Estado:** Propuesto.

**Criterios verificables:**
- Mostrar mensajes funcionales comprensibles.
- No exponer stack traces, consultas SQL, secretos ni detalles internos al usuario.
- Registrar detalles técnicos en logs protegidos.
- Informar si una operación se completó, falló o quedó con resultado incierto.
- Evitar reintentos automáticos de operaciones no idempotentes sin control.

### RNF-WEB-024 — Respaldo de base de datos
**Descripción:** La base de datos deberá contar con mecanismos de respaldo y restauración.

**Estado:** Propuesto; política pendiente de aprobación.

**Pendiente de cuantificación:**
- Frecuencia de respaldos.
- Retención.
- Ubicación y separación de copias.
- Cifrado.
- Pruebas de restauración.
- RPO y RTO.

### RNF-WEB-025 — Recuperación ante fallos
**Descripción:** La solución deberá disponer de un procedimiento para recuperar la operación después de fallos de infraestructura o datos.

**Estado:** Propuesto; arquitectura de despliegue pendiente.

**Criterios por definir:**
- Procedimiento de recuperación.
- Responsables.
- Orden de restauración de servicios.
- Objetivos RPO/RTO.
- Validación de consistencia después de recuperar.

---

## RNF-06 — Rendimiento y capacidad

### RNF-WEB-026 — Tiempo de respuesta
**Descripción:** Las operaciones habituales de consulta y navegación deberán responder en tiempos adecuados para la operación.

**Estado:** Pendiente de cuantificación.

**Métricas por definir:**
- Tiempo objetivo para consultas simples.
- Tiempo objetivo para búsquedas y filtros.
- Tiempo objetivo para reportes.
- Tiempo máximo de generación de exportaciones.
- Condiciones de prueba y volumen de datos.

No se fija un umbral arbitrario sin conocer infraestructura, carga esperada y volumen real.

### RNF-WEB-027 — Capacidad multiusuario
**Descripción:** El sistema deberá soportar el uso concurrente del personal autorizado de las cuatro empresas.

**Estado:** Confirmado como necesidad; capacidad pendiente de cuantificación.

**Pendiente:** usuarios concurrentes estimados, picos de operación y volumen de transacciones.

### RNF-WEB-028 — Consultas y reportes eficientes
**Descripción:** Las consultas por empresa, periodo, cliente y estado deberán ejecutarse de manera eficiente.

**Estado:** Propuesto.

**Criterios verificables:**
- Aplicar filtros en backend.
- Evitar cargar todos los registros sin paginación cuando el volumen lo requiera.
- Medir consultas frecuentes.
- Optimizar consultas y estructuras de datos según resultados de pruebas.

### RNF-WEB-029 — Procesamiento de exportaciones
**Descripción:** La generación de archivos Excel, Word y PDF deberá manejar volúmenes de información sin bloquear innecesariamente la aplicación.

**Estado:** Propuesto; límites y estrategia pendientes.

**Pendiente:** tamaño máximo, generación en segundo plano, notificación de disponibilidad y tiempo objetivo.

---

## RNF-07 — Usabilidad y experiencia de usuario

### RNF-WEB-030 — Interfaz coherente
**Descripción:** La aplicación deberá mantener patrones de navegación, formularios, tablas, filtros y mensajes coherentes entre módulos.

**Estado:** Propuesto.

### RNF-WEB-031 — Jerarquía visual
**Descripción:** La interfaz deberá diferenciar visualmente títulos, subtítulos, campos, descripciones, metadatos y acciones.

**Estado:** Criterio de diseño definido por el proyecto.

**Identidad visual acordada:**
- Azul marino: `#142B50`.
- Azul tecnológico: `#087DB5`.
- Azul claro: `#EAF4FA`.
- Naranja: `#F47B27`.
- Blanco: `#FFFFFF`.
- Fondo claro: `#F4F6F9`.
- Texto principal: `#263445`.
- Texto secundario: `#64748B`.
- Tipografía: Inter.
- Tema claro; no implementar tema oscuro como identidad principal.

### RNF-WEB-032 — Navegación y acceso a módulos
**Descripción:** La interfaz deberá permitir localizar módulos y funciones de forma consistente.

**Estado:** Criterio de diseño definido.

**Criterios:**
- La página inicial será un centro de navegación y no abrirá directamente el Dashboard.
- El Dashboard se mantendrá como opción independiente del menú.
- El menú lateral y las opciones visibles deberán respetar permisos.
- La navegación deberá conservar contexto de empresa cuando corresponda.

### RNF-WEB-033 — Formularios comprensibles
**Descripción:** Los formularios deberán identificar campos obligatorios, errores y acciones disponibles.

**Estado:** Propuesto.

**Criterios verificables:**
- Mostrar etiquetas claras.
- Identificar campos obligatorios.
- Validar antes de guardar.
- Conservar los datos ingresados cuando se detecten errores recuperables.
- Confirmar operaciones sensibles o irreversibles.

### RNF-WEB-034 — Accesibilidad básica
**Descripción:** La interfaz deberá permitir uso comprensible mediante teclado, etiquetas y contraste suficiente.

**Estado:** Propuesto; nivel de conformidad pendiente.

**Pendiente:** definir estándar objetivo y pruebas de accesibilidad.

---

## RNF-08 — Compatibilidad y portabilidad

### RNF-WEB-035 — Compatibilidad con navegadores
**Descripción:** El sistema web deberá funcionar en los navegadores de escritorio aprobados por la empresa.

**Estado:** Pendiente de matriz de compatibilidad.

**Pendiente:** navegadores y versiones mínimas soportadas. No asumir soporte universal de navegadores antiguos.

### RNF-WEB-036 — Diseño adaptable
**Descripción:** La interfaz deberá adaptarse a resoluciones de escritorio y tabletas utilizadas por el personal.

**Estado:** Propuesto.

**Pendiente:** resoluciones mínimas y comportamiento móvil web. La aplicación móvil nativa es un cliente separado.

### RNF-WEB-037 — Compatibilidad con infraestructura de despliegue
**Descripción:** La aplicación deberá poder desplegarse en la infraestructura aprobada para H-ISP.

**Estado:** Condicionado.

**Contexto técnico previsto:** backend NestJS, frontend Next.js, PostgreSQL, Prisma, Redis y Docker. La topología final, dimensionamiento y ambiente de producción deben definirse antes del despliegue.

---

## RNF-09 — Mantenibilidad y arquitectura

### RNF-WEB-038 — Arquitectura modular
**Descripción:** El backend deberá organizarse por módulos de negocio y mantener separación de responsabilidades.

**Estado:** Decisión de arquitectura del proyecto.

**Criterio:** arquitectura de monolito modular con módulos delimitados y organización hexagonal/DDD conforme al diseño técnico.

### RNF-WEB-039 — Separación entre interfaz y lógica de negocio
**Descripción:** Las reglas de negocio no deberán depender exclusivamente de componentes de interfaz.

**Estado:** Propuesto.

**Criterios verificables:**
- Las reglas críticas deberán ejecutarse en backend.
- La interfaz consumirá contratos de API definidos.
- Las validaciones importantes se repetirán en servidor.
- Los módulos deberán evitar acoplamiento innecesario.

### RNF-WEB-040 — Documentación técnica
**Descripción:** El proyecto deberá mantener documentación de arquitectura, APIs, modelo de datos, configuración y despliegue.

**Estado:** Propuesto.

### RNF-WEB-041 — Pruebas automatizadas
**Descripción:** Los componentes críticos deberán contar con pruebas automatizadas.

**Estado:** Propuesto; cobertura objetivo pendiente.

**Ámbitos sugeridos para validar:**
- Autenticación y autorización.
- Aislamiento multiempresa.
- Reglas monetarias y tipo de cambio.
- Facturación y prevención de duplicados.
- Pagos y saldos.
- Auditoría.
- Exportaciones.
- Integraciones externas.

No se establece un porcentaje de cobertura como requisito aprobado hasta que el equipo lo valide.

### RNF-WEB-042 — Control de versiones y despliegues
**Descripción:** El código fuente y los cambios de configuración deberán gestionarse mediante control de versiones y un proceso controlado de despliegue.

**Estado:** Propuesto.

**Pendiente:** política de ramas, revisión de cambios, ambientes y aprobación de despliegues.

---

## RNF-10 — Integraciones externas

### RNF-WEB-043 — Integración controlada con SUNAT
**Descripción:** La consulta del tipo de cambio y las operaciones de facturación que se aprueben deberán utilizar mecanismos de integración controlados.

**Estado:** Condicionado.

**Criterios verificables:**
- Gestionar errores y tiempos de espera.
- Registrar resultado de consultas relevantes.
- No alterar datos históricos ya aplicados.
- No asumir que la consulta de tipo de cambio y la emisión electrónica utilizan el mismo servicio o mecanismo.

### RNF-WEB-044 — Integración con Feasy y APISPERU
**Descripción:** Las integraciones de facturación deberán evaluarse y probarse antes de decidir su adopción productiva.

**Estado:** Condicionado.

**Criterios de prueba:**
- Autenticación y autorización con el proveedor.
- Emisión de comprobantes de prueba.
- Respuesta y estado de la operación.
- Validación de representación/documento.
- Verificación de consulta en SUNAT conforme al flujo aplicable.
- Tratamiento de errores.
- Idempotencia y prevención de doble emisión.
- Registro de trazabilidad.

### RNF-WEB-045 — Contingencia entre proveedores de facturación
**Descripción:** Si se aprueba utilizar un proveedor secundario, el sistema deberá evitar emitir dos veces el mismo comprobante al cambiar de proveedor.

**Estado:** Propuesto y condicionado a las pruebas.

**Criterios verificables:**
- Distinguir indisponibilidad de errores de validación.
- Consultar el estado de una operación cuyo resultado sea incierto antes de reenviarla.
- Utilizar identificadores de operación.
- Registrar proveedor y respuesta.
- No activar failover ciego ante cualquier error.

### RNF-WEB-046 — Integración de mensajería WhatsApp
**Descripción:** Cualquier integración de WhatsApp deberá cumplir las condiciones técnicas, términos de uso y límites del proveedor seleccionado.

**Estado:** Pendiente de investigación.

**Criterios:** no utilizar mecanismos no autorizados ni asumir gratuidad, disponibilidad o envío ilimitado.

---

## RNF-11 — Exportación y documentos

### RNF-WEB-047 — Fidelidad de formatos empresariales
**Descripción:** Los documentos y reportes exportados deberán conservar el diseño de las plantillas empresariales aprobadas.

**Estado:** Confirmado como criterio.

**Criterios verificables:**
- Respetar estructura, campos y presentación de las plantillas.
- No omitir datos requeridos.
- Identificar empresa emisora.
- Mantener consistencia entre pantalla, datos y archivo generado.

### RNF-WEB-048 — Protección de datos en exportaciones
**Descripción:** Las exportaciones deberán respetar los mismos permisos y restricciones de información que las consultas en pantalla.

**Estado:** Propuesto, necesario para el modelo de seguridad.

**Criterios verificables:**
- No exportar empresas no autorizadas.
- No incluir campos sensibles sin permiso.
- Registrar exportaciones relevantes cuando corresponda.
- Validar filtros y alcance en backend.

### RNF-WEB-049 — Integridad de archivos generados
**Descripción:** Los archivos generados deberán contener información consistente con los registros consultados y conservar el formato correspondiente.

**Estado:** Propuesto.

---

## RNF-12 — Privacidad y protección de datos

### RNF-WEB-050 — Acceso limitado a datos personales
**Descripción:** Los datos personales y de contacto de clientes y personal deberán mostrarse únicamente a usuarios autorizados y para funciones pertinentes.

**Estado:** Propuesto, sujeto a revisión legal y de privacidad.

### RNF-WEB-051 — Protección de ubicación del personal
**Descripción:** La información de geolocalización del personal técnico deberá tratarse conforme al horario y finalidad de monitoreo definidos por la empresa.

**Estado:** Confirmado como necesidad; controles de privacidad pendientes.

**Criterios por definir:**
- Frecuencia y precisión.
- Horario laboral 08:00–18:15.
- Acceso por perfiles autorizados.
- Retención histórica.
- Información visible al trabajador.
- Tratamiento de pausas, permisos y falta de señal.

### RNF-WEB-052 — Minimización de datos
**Descripción:** La aplicación web deberá solicitar, consultar y exportar únicamente los datos necesarios para las operaciones autorizadas.

**Estado:** Propuesto.

---

## RNF-13 — Observabilidad y soporte

### RNF-WEB-053 — Registro técnico de errores
**Descripción:** El backend deberá mantener registros técnicos suficientes para investigar fallos.

**Estado:** Propuesto.

**Criterios:**
- Registrar identificador de solicitud y contexto técnico no sensible.
- No registrar contraseñas, tokens ni secretos.
- Permitir correlacionar errores con operaciones.
- Restringir el acceso a los logs.

### RNF-WEB-054 — Monitoreo de componentes
**Descripción:** Los componentes principales deberán poder supervisarse para identificar fallos de aplicación, base de datos e integraciones.

**Estado:** Propuesto; herramientas y métricas pendientes.

### RNF-WEB-055 — Identificación de fallos de integración
**Descripción:** El sistema deberá permitir identificar fallos de comunicación con SUNAT, proveedores de facturación y otros servicios externos.

**Estado:** Propuesto.

**Criterios:**
- Registrar servicio externo involucrado.
- Registrar fecha/hora y resultado.
- Diferenciar timeout, indisponibilidad, error de autenticación y rechazo funcional cuando el proveedor permita identificarlo.
- No mostrar detalles internos sensibles al usuario.

---

# 5. Parámetros no funcionales pendientes de aprobación

Los siguientes valores no aparecen definidos en la documentación disponible. Deben acordarse con el responsable del proyecto y el equipo técnico antes de convertirlos en compromisos verificables.

| Parámetro | Decisión pendiente |
|---|---|
| Disponibilidad | Porcentaje mensual objetivo y ventanas de mantenimiento |
| Rendimiento | Tiempo máximo de respuesta para consultas y operaciones |
| Concurrencia | Usuarios concurrentes y picos esperados |
| Volumen | Cantidad estimada de clientes, servicios, pagos, proveedores y actas |
| Exportaciones | Tamaño máximo y tiempo de generación |
| Respaldos | Frecuencia, retención y ubicación |
| Recuperación | RPO y RTO |
| Seguridad | Política de contraseñas y código de verificación |
| Sesión | Eventos que cuentan como actividad y manejo de formularios al expirar |
| Auditoría | Retención, eventos exactos y nivel de detalle |
| Cifrado | Algoritmos, gestión de claves y rotación |
| Compatibilidad | Navegadores y versiones soportadas |
| Accesibilidad | Nivel o estándar objetivo |
| Pruebas | Cobertura y criterios de aceptación automatizada |
| Geolocalización | Frecuencia, precisión, retención y acceso |
| Integraciones | Timeouts, reintentos, límites y monitoreo |
| Infraestructura | Dimensionamiento, ambientes y estrategia de despliegue |

---

# 6. Matriz de riesgos no funcionales

| Riesgo | Consecuencia | Control requerido |
|---|---|---|
| Permisos aplicados solo en frontend | Acceso no autorizado mediante API | Validación de permisos en backend |
| Fuga entre empresas | Exposición de información empresarial | Aislamiento por empresa y pruebas de autorización |
| Exposición de contraseñas de routers | Compromiso de equipos y servicios | Cifrado, permisos y auditoría |
| Sesiones prolongadas | Uso de cuentas sin supervisión | Expiración por inactividad |
| Doble emisión electrónica | Comprobantes duplicados | Idempotencia y consulta de estado antes de reintentar |
| Pérdida de auditoría | Falta de trazabilidad | Protección y respaldo de registros |
| Tipo de cambio inconsistente | Errores monetarios históricos | Persistir el valor aplicado |
| Reportes con datos no autorizados | Divulgación de información | Aplicar permisos también a exportaciones |
| Indisponibilidad de SUNAT/proveedor | Operaciones bloqueadas o inciertas | Manejo de errores y contingencia aprobada |
| Ausencia de respaldos probados | Pérdida de información | Política y pruebas de restauración |

---

# 7. Criterios de aceptación no funcional

Un requisito no funcional se considerará implementado cuando:
1. Tenga un criterio de verificación medible o una condición de prueba reproducible.
2. Se haya probado en el ambiente correspondiente.
3. La evidencia de prueba quede registrada.
4. No contradiga las reglas funcionales y de permisos.
5. Los valores cuantitativos hayan sido aprobados por el proyecto.
6. Los riesgos relevantes tengan controles definidos.

---

# 8. Relación con los requerimientos funcionales

Este documento complementa `HISP_Requerimientos_Funcionales_Web.md`.

Ejemplos:
- Los requerimientos funcionales RF-WEB-011 a RF-WEB-018 de permisos se complementan con RNF-WEB-006 a RNF-WEB-011.
- La auditoría RF-WEB-133 a RF-WEB-136 se complementa con RNF-WEB-012 a RNF-WEB-015.
- El tipo de cambio RF-WEB-077 a RF-WEB-082 se complementa con RNF-WEB-019 y RNF-WEB-020.
- La facturación RF-WEB-090 y RF-WEB-091 se complementa con RNF-WEB-043 a RNF-WEB-046.
- Los reportes RF-WEB-125 a RF-WEB-132 se complementan con RNF-WEB-047 a RNF-WEB-049.

---

## 9. Criterio de cierre

Este documento constituye una primera especificación de calidad y restricciones para Corporación ISONET. Los requisitos confirmados deberán incorporarse al diseño y las pruebas. Los requisitos propuestos deben ser aprobados por el proyecto; los parámetros pendientes deben cuantificarse antes de establecer compromisos de producción.

**Fin del documento.**
