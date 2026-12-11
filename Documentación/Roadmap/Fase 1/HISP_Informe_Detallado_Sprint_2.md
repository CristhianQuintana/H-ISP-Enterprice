# H-ISP --- Informe detallado del Sprint 2

## Gestión empresarial: clientes, servicios y proveedores

**Organización:** COTAS PERÚ S.A.C.\
**Sistema:** Corporación ISONET --- plataforma web H-ISP\
**Fase:** Fase 1 --- MVP web\
**Sprint:** 2 de 3\
**Duración planificada:** 5 días laborables\
**Versión:** 1.0\
**Estado:** Plan de trabajo propuesto, sujeto a validación del backlog y
reglas del negocio

------------------------------------------------------------------------

## 1. Propósito del Sprint

Implementar los módulos empresariales que permiten registrar y mantener
la información maestra de clientes, sus servicios asociados y los
proveedores de la organización, reutilizando la arquitectura,
autenticación, autorización, persistencia y aislamiento multiempresa
construidos en el Sprint 1.

El Sprint 2 transforma la base técnica en funcionalidades de negocio
utilizables. El resultado debe permitir que personal autorizado
registre, consulte y actualice información de clientes y proveedores, y
mantenga los datos comerciales, contractuales y técnicos vinculados a
los servicios.

El sprint debe respetar la información que se encuentra documentada en
los formatos actuales. Cuando los formatos no acrediten un
procedimiento, una regla o una autorización, el sistema no debe
presentarlos como prácticas confirmadas de COTAS.

### Resultado principal esperado

Una versión integrada de Corporación ISONET con módulos operativos para:

1.  Gestión de clientes domésticos y corporativos.
2.  Gestión de servicios asociados a clientes.
3.  Registro y mantenimiento de información comercial y contractual
    asociada a los servicios.
4.  Gestión de proveedores limitada a la información y operaciones
    respaldadas por los formatos revisados.

------------------------------------------------------------------------

## 2. Relación con el Sprint 1

El Sprint 2 presupone que se encuentran disponibles y operativos:

-   Backend NestJS y frontend web.
-   PostgreSQL y Prisma.
-   Autenticación y gestión de sesiones.
-   Usuarios, empresas, roles y permisos.
-   Contexto de empresa y aislamiento de información.
-   Guards y autorización en el backend.
-   Layout, Home, menú lateral y barra superior.
-   Auditoría inicial.
-   Migraciones y entorno reproducible.

No se debe duplicar ni reconstruir estos componentes. Los módulos del
Sprint 2 deben integrarse con ellos.

Si el Sprint 1 no entrega aislamiento multiempresa y autorización
funcionales, la implementación de datos de clientes y servicios debe
considerarse bloqueada para uso real, porque podría exponer información
de una empresa a otra.

------------------------------------------------------------------------

## 3. Objetivos específicos

1.  Implementar el registro y mantenimiento de clientes domésticos y
    corporativos.
2.  Permitir que un cliente tenga uno o varios servicios asociados.
3.  Diferenciar los datos generales del cliente de los datos
    particulares de cada servicio.
4.  Registrar ubicaciones, contactos y coordenadas cuando correspondan.
5.  Registrar las características comerciales, técnicas y contractuales
    que aparecen en los formatos.
6.  Mantener estados y fechas asociados al servicio sin inventar flujos
    de activación, suspensión o baja.
7.  Implementar el registro y mantenimiento de proveedores según los
    campos confirmados en los formatos disponibles.
8.  Incorporar la información de servicios contratados a proveedores y
    alquileres de nodos cuando esté respaldada por los registros
    revisados.
9.  Aplicar permisos por empresa, módulo y acción.
10. Mantener trazabilidad de altas, modificaciones y desactivaciones.
11. Probar integridad de datos y relaciones entre clientes, servicios,
    empresas y proveedores.

------------------------------------------------------------------------

## 4. Alcance del Sprint

### 4.1 Incluido

**Clientes (P01):** - Registro de clientes domésticos y corporativos. -
Identificación por razón social o nombre y RUC/DNI. - Código de
cliente. - Datos de contacto. - Dirección de facturación y dirección de
instalación. - Ubicación geográfica: zona, distrito, provincia y
departamento. - Latitud y longitud cuando correspondan. - Relación del
cliente con la empresa prestadora. - Consulta, edición y mantenimiento
de la ficha. - Búsqueda y filtros de registros. - Protección de datos
sensibles.

**Servicios asociados (P01/P02):** - Registro de uno o varios servicios
por cliente. - Tipo y denominación del servicio. - Tecnología o medio de
prestación consignado. - Capacidad o ancho de banda. - Plan, cuando
corresponda. - Nodo y caja de distribución cuando aplique. - Empresa
prestadora. - Convenio. - Moneda, precio de instalación y precio de
renta. - Datos de contrato y orden de servicio como referencias
registrales. - Vigencia, vencimiento, activación, estado y
desactivación, cuando los datos estén disponibles. - Equipos asociados,
modalidad de entrega y referencias registrales. - Observaciones y
antecedentes del servicio. - Modificaciones de información comercial o
contractual con trazabilidad.

**Proveedores (P03):** - Registro y mantenimiento de la ficha de
proveedor, según los campos de los formatos aprobados. - Consulta y
búsqueda de proveedores. - Registro de servicios de proveedores cuando
el formato lo respalde. - Registro de alquiler de nodos según la
estructura del formato correspondiente. - Consulta de información y
antecedentes registrados. - Auditoría de cambios.

**Transversal:** - Multiempresa y permisos del Sprint 1. - Validaciones
de formularios. - Búsqueda, filtros y paginación. - Auditoría. - Pruebas
unitarias, integración y autorización. - Documentación técnica y
funcional.

### 4.2 Fuera del alcance

No implementar en este sprint, salvo aprobación y levantamiento
adicional:

-   Captación o prospección comercial.
-   Gestión de oportunidades y embudo comercial.
-   Elaboración, negociación, aprobación o firma de contratos.
-   Gestión integral de licitaciones.
-   Cotizaciones de compra o comparativos de proveedores.
-   Solicitudes de compra.
-   Órdenes de compra u órdenes de servicio a proveedores.
-   Recepción de bienes y control de almacén.
-   Cuentas por pagar a proveedores.
-   Programación, autorización o ejecución de pagos a proveedores.
-   Evaluación o calificación de proveedores.
-   Facturación y emisión de recibos, invoices o comprobantes
    electrónicos.
-   Cobranza y aplicación de pagos.
-   Integración con SUNAT o proveedores de facturación.
-   Instalación técnica, mantenimiento y retiro ejecutados desde la app
    móvil.
-   Actas, firmas manuscritas y evidencias fotográficas de la aplicación
    móvil.
-   Automatización de activación, suspensión, corte, reconexión o baja
    de servicios.
-   Validación automática de factibilidad de red, asignación de recursos
    o configuración de equipos.
-   Repositorio de contratos o almacenamiento de archivos contractuales
    no aprobado.

**Delimitación importante:** los formatos de clientes y servicios
contienen datos comerciales, contractuales y de estado. Registrar esos
datos no equivale a implementar los procedimientos de contratación,
instalación, facturación o cobranza.

------------------------------------------------------------------------

## 5. Fuentes funcionales y criterios de interpretación

El diseño funcional del sprint debe tomar como referencia los
levantamientos:

-   P01 --- Gestión de clientes.
-   P02 --- Gestión comercial y contractual del servicio.
-   P03 --- Gestión de proveedores.

### 5.1 P01 --- Gestión de clientes

Los formatos revisados diferencian registros corporativos y domésticos.
En los registros corporativos existen hojas asociadas a MEGAS, ISONET,
COTAS e ISONET CORP; en el registro doméstico se utiliza una hoja
denominada `BD_26`.

Los campos observados incluyen código, razón social o nombre, RUC/DNI,
direcciones, zona, distrito, provincia, departamento, contactos,
servicios, capacidad, datos comerciales y contractuales, fechas, estado,
equipos y observaciones.

Los formatos no establecen de manera uniforme el procedimiento de alta,
la autorización de un registro, la regla de generación de códigos, la
validación de identidad ni el flujo formal de modificación. Esas reglas
deben confirmarse antes de convertirlas en restricciones obligatorias.

### 5.2 P02 --- Gestión comercial y contractual del servicio

Los registros incluyen características del servicio, tipo, tecnología,
capacidad, convenio, empresa prestadora, moneda, precios de instalación
y renta, número y fecha de contrato, referencias a órdenes de servicio,
vigencia, vencimiento, equipos, activación, estado, desactivación y
observaciones.

Los formatos presentan diferencias entre hojas. El sistema debe ofrecer
un modelo consistente sin perder la capacidad de representar campos que
solo aplican a ciertos tipos de servicio o empresas.

No se debe interpretar que el sistema elaborará o firmará contratos ni
emitirá órdenes de servicio por el solo hecho de almacenar sus números,
fechas o referencias.

### 5.3 P03 --- Gestión de proveedores

La revisión documental disponible no acredita un procedimiento integral
de gestión de proveedores. No se identificó evidencia suficiente para
reconstruir de principio a fin el registro, selección, compra,
recepción, obligación y pago a proveedores.

Por tanto, el alcance del sprint debe limitarse a los campos y registros
que estén contenidos en los formatos de proveedores, pago a proveedores,
servicios 2026 y alquiler de nodos que hayan sido efectivamente
revisados y validados por el responsable del negocio.

No implementar compras, cotizaciones, órdenes de compra, recepción de
bienes ni pagos como procesos completos sin evidencia y aprobación
funcional.

------------------------------------------------------------------------

## 6. Desglose de trabajo por módulos

### 6.1 Módulo de clientes --- P01

**Objetivo:** centralizar la ficha de clientes domésticos y
corporativos, manteniendo la relación con la empresa prestadora y
evitando duplicidad de datos.

#### Tareas funcionales

1.  Crear la vista de listado de clientes.
2.  Implementar búsqueda por código, nombre/razón social y documento,
    según los campos disponibles.
3.  Incorporar filtros por empresa, tipo de cliente y estado, siempre
    que los valores estén definidos.
4.  Crear formulario de registro de cliente.
5.  Crear formulario de edición de cliente.
6.  Mostrar detalle del cliente.
7.  Diferenciar cliente doméstico y corporativo mediante un tipo de
    registro o clasificación acordada.
8.  Registrar código de cliente.
9.  Registrar razón social o nombre.
10. Registrar RUC o DNI.
11. Registrar correo electrónico y teléfonos/contactos.
12. Registrar dirección de facturación.
13. Registrar dirección de instalación.
14. Registrar zona, distrito, provincia y departamento.
15. Registrar coordenadas de instalación cuando correspondan.
16. Asociar el cliente con la empresa prestadora.
17. Incorporar observaciones.
18. Registrar estado del cliente solo si el catálogo y sus reglas están
    confirmados.
19. Implementar consulta de servicios vinculados desde la ficha del
    cliente.
20. Aplicar permisos para consultar, crear, editar y desactivar
    clientes.
21. Registrar auditoría de las operaciones realizadas.

#### Validaciones y controles

-   Validar campos obligatorios de acuerdo con la matriz funcional
    confirmada.
-   Validar formato de correo electrónico cuando se consigne.
-   Validar formato y longitud de RUC/DNI según el tipo de documento.
-   Evitar duplicados mediante reglas que deben ser confirmadas (por
    ejemplo, documento + empresa); no asumir unicidad global si un
    cliente puede estar registrado en distintas empresas.
-   Validar que la empresa seleccionada pertenezca al alcance del
    usuario.
-   No permitir que el frontend determine por sí solo el `company_id`
    autorizado.
-   Validar coordenadas como valores numéricos dentro de rangos
    geográficos válidos.
-   No almacenar contraseñas de equipos en texto plano.
-   Restringir la visualización de datos sensibles según permisos.

#### Criterios de aceptación

-   Se puede registrar un cliente doméstico y uno corporativo.
-   Se puede consultar, buscar y editar la ficha.
-   La ficha conserva los datos identificativos, de contacto y ubicación
    confirmados.
-   La ficha se asocia a la empresa correspondiente.
-   Un usuario de una empresa no puede consultar o modificar clientes de
    otra empresa sin autorización.
-   Las operaciones quedan auditadas.
-   Los servicios se consultan desde la ficha sin duplicar los datos
    generales del cliente.

### 6.2 Módulo de servicios asociados --- P01/P02

**Objetivo:** permitir que un cliente mantenga uno o varios servicios,
cada uno con sus propios datos técnicos, comerciales y contractuales.

#### Tareas funcionales

1.  Definir la entidad de servicio relacionada con el cliente.
2.  Crear la sección de servicios dentro del detalle del cliente.
3.  Implementar listado de servicios del cliente.
4.  Implementar registro de servicio.
5.  Implementar edición de servicio.
6.  Registrar denominación del servicio.
7.  Registrar tipo de servicio y tecnología o medio de prestación.
8.  Registrar capacidad o ancho de banda y unidad.
9.  Registrar plan cuando aplique; los planes domésticos identificados
    incluyen básico e intermedio, sujetos a validación de catálogo.
10. Registrar nodo y caja de distribución cuando corresponda.
11. Registrar empresa prestadora.
12. Registrar convenio cuando aplique.
13. Registrar modalidad de entrega de equipos.
14. Registrar descripción de equipos asociados.
15. Registrar referencias a guía de remisión o acta cuando existan.
16. Registrar moneda.
17. Registrar precio de instalación.
18. Registrar precio de renta.
19. Registrar tipo de documento contractual.
20. Registrar número y fecha de contrato.
21. Registrar referencia y fecha de orden de servicio cuando
    corresponda.
22. Registrar periodo de vigencia y fecha de vencimiento.
23. Registrar fecha de activación, estado y fecha de desactivación
    cuando se disponga de esos datos.
24. Registrar observaciones y antecedentes.
25. Mostrar historial de modificaciones de los datos relevantes.
26. Registrar auditoría de cambios.

#### Reglas de modelado

-   Un cliente puede tener múltiples servicios.
-   Cada servicio debe pertenecer a un cliente y a una empresa dentro
    del alcance autorizado.
-   La información del servicio no debe duplicar innecesariamente la
    ficha del cliente.
-   La información contractual debe asociarse al servicio al que
    corresponde.
-   Los campos que no aplican a todos los servicios deben ser opcionales
    o condicionales.
-   Las denominaciones y unidades de capacidad deben conservar su
    significado; no convertir unidades sin una regla aprobada.
-   No asumir que todo servicio tiene contrato, orden de servicio,
    coordenadas o equipo entregado.
-   Los estados observados en hojas no deben convertirse automáticamente
    en un flujo de transición formal.
-   Los cambios deben conservar trazabilidad; el modelo de historial
    detallado se debe acordar con el equipo técnico.

#### Criterios de aceptación

-   Un cliente puede tener varios servicios.
-   Cada servicio conserva su información propia.
-   La consulta del cliente permite identificar todos sus servicios.
-   Los datos comerciales y contractuales quedan vinculados al servicio
    correcto.
-   Se puede actualizar la información sin perder trazabilidad.
-   Los permisos y el aislamiento multiempresa se aplican también a los
    servicios.
-   No se ejecutan operaciones técnicas de red ni instalaciones desde
    este módulo.

### 6.3 Ubicación y datos técnicos asociados

**Objetivo:** almacenar los datos geográficos y técnicos que los
formatos relacionan con el cliente o servicio, sin convertir el módulo
en una herramienta de operación de red.

#### Tareas

1.  Registrar dirección de instalación y ubicación administrativa.
2.  Registrar latitud y longitud cuando el formato y el tipo de registro
    lo contemplen.
3.  Mostrar coordenadas en un componente de mapa si esa funcionalidad
    está confirmada para el Sprint 2.
4.  Registrar nodo asociado.
5.  Registrar caja de distribución para los registros que la utilicen.
6.  Registrar datos técnicos asociados al servicio que estén confirmados
    en el levantamiento.
7.  Registrar modalidad de entrega y descripción de equipos.
8.  Restringir datos de acceso de equipos, como IP y contraseña, a
    perfiles autorizados.
9.  Proteger credenciales de equipos mediante cifrado o un mecanismo de
    gestión de secretos apropiado; nunca mostrarlas en listados
    generales ni registrarlas en logs.
10. Documentar qué campos son obligatorios por tipo de servicio.

#### Criterios de aceptación

-   La ubicación se conserva asociada al registro correcto.
-   Las coordenadas pueden consultarse cuando existan.
-   Los datos técnicos no se confunden con las tareas de instalación o
    configuración de red.
-   Los datos sensibles tienen acceso restringido y almacenamiento
    protegido.

### 6.4 Módulo de proveedores --- P03

**Objetivo:** centralizar la información de proveedores que la
organización decida registrar en el sistema, dentro del alcance
respaldado por los formatos disponibles.

#### Tareas funcionales

1.  Revisar y confirmar los campos de los formatos de registro de
    proveedores.
2.  Definir la ficha de proveedor a partir de esos campos.
3.  Implementar listado y búsqueda de proveedores.
4.  Implementar registro y edición de proveedores.
5.  Implementar consulta del detalle.
6.  Asociar los registros con la empresa correspondiente cuando aplique.
7.  Incorporar los datos de contacto y tributarios únicamente si
    aparecen en el formato confirmado.
8.  Implementar los campos de estado solo si el negocio define sus
    valores y reglas.
9.  Incorporar registro de servicios de proveedores conforme al formato
    `REGISTRO DE SERVICIOS 2026`.
10. Incorporar el registro de alquiler de nodos conforme al formato
    `REGISTRO DE ALQUILER DE NODOS`.
11. Mostrar la información relacionada desde la ficha del proveedor.
12. Aplicar permisos por empresa y acción.
13. Registrar auditoría de altas y modificaciones.

#### Delimitación obligatoria

El módulo no debe incluir por defecto:

-   Flujo de cotizaciones.
-   Comparación de propuestas.
-   Solicitudes de compra.
-   Órdenes de compra.
-   Recepción de bienes.
-   Cuentas por pagar.
-   Aprobación de pagos.
-   Ejecución de pagos.

La existencia de un formato denominado `FORMATO PAGO A PROVEEDORES.xlsx`
no es suficiente, por sí sola, para inferir el procedimiento completo de
autorización, programación y ejecución de pagos. Antes de incluir
funciones de pagos, se requiere levantar y aprobar el proceso
correspondiente.

#### Criterios de aceptación

-   La ficha del proveedor refleja los campos efectivamente confirmados.
-   Se puede buscar, consultar y actualizar la información.
-   Los registros de servicios y alquiler de nodos se ajustan a sus
    formatos aprobados.
-   La información se encuentra separada por empresa cuando corresponda.
-   Las acciones quedan auditadas.
-   No se presentan funcionalidades de compras o pagos como procesos ya
    definidos.

------------------------------------------------------------------------

## 7. Modelo de datos que debe diseñarse o ampliarse

El modelo definitivo debe validarse mediante ERD antes de crear
migraciones. Como mínimo, el Sprint 2 debe analizar las siguientes
entidades lógicas:

  -----------------------------------------------------------------------
  Entidad lógica                      Responsabilidad
  ----------------------------------- -----------------------------------
  Cliente                             Datos identificativos y generales
                                      del cliente.

  ContactoCliente                     Uno o varios datos de contacto, si
                                      el levantamiento y diseño lo
                                      requieren.

  DireccionCliente                    Direcciones de facturación e
                                      instalación, si se decide
                                      separarlas.

  Servicio                            Servicio asociado al cliente.

  TipoServicio                        Catálogo de tipos de servicio
                                      confirmados.

  PlanServicio                        Catálogo de planes aplicables,
                                      sujeto a validación.

  Nodo                                Referencia al nodo asociado, si
                                      existe catálogo maestro aprobado.

  EquipoServicio                      Equipos vinculados al servicio y
                                      modalidad de entrega.

  CondicionComercialServicio          Moneda, precio de instalación,
                                      precio de renta y convenio.

  ReferenciaContractual               Datos registrales de contrato,
                                      orden de servicio, vigencia y
                                      vencimiento.

  Proveedor                           Datos de identificación y contacto
                                      confirmados.

  ServicioProveedor                   Registro de servicios de
                                      proveedores según formato.

  AlquilerNodo                        Registro de alquileres de nodos
                                      según formato.

  Auditoria                           Trazabilidad de operaciones
                                      relevantes.
  -----------------------------------------------------------------------

Estas entidades son una propuesta lógica, no una obligación de crear una
tabla por cada fila. El equipo puede normalizar o agrupar entidades si
mantiene integridad, claridad y capacidad de evolución.

### Reglas de persistencia

-   Utilizar claves primarias estables.
-   Definir claves foráneas e índices según consultas reales.
-   Mantener `company_id` o una relación equivalente donde sea necesario
    para el aislamiento.
-   Definir restricciones de unicidad con alcance correcto (global o por
    empresa).
-   Usar transacciones en operaciones que creen o actualicen varias
    relaciones.
-   Evitar borrado físico de información empresarial sin regla aprobada.
-   Definir campos de creación y actualización.
-   Evitar duplicar información de cliente en cada servicio.
-   Proteger campos sensibles.
-   Versionar todos los cambios mediante migraciones Prisma.
-   No convertir el modelo preliminar en esquema definitivo sin revisión
    del ERD.

------------------------------------------------------------------------

## 8. Interfaz de usuario y navegación

### 8.1 Clientes

La pantalla de clientes debe contemplar:

-   Título y descripción del módulo.
-   Acción para registrar cliente, visible según permiso.
-   Buscador.
-   Filtros por empresa y clasificación del cliente.
-   Tabla con columnas acordadas.
-   Paginación.
-   Acciones de consulta y edición condicionadas por permisos.
-   Estado vacío y mensajes de error.
-   Formulario organizado por secciones: identificación, contacto,
    ubicación y datos generales.

### 8.2 Detalle del cliente

La ficha de detalle debe organizar la información sin mezclarla en un
único formulario extenso:

-   Datos generales.
-   Contactos.
-   Direcciones y ubicación.
-   Servicios asociados.
-   Información comercial y contractual por servicio.
-   Equipos y datos técnicos permitidos.
-   Observaciones e historial disponible.

### 8.3 Servicios

La sección de servicios debe permitir:

-   Consultar los servicios del cliente.
-   Registrar un servicio nuevo.
-   Editar los datos autorizados.
-   Visualizar condiciones comerciales y contractuales.
-   Consultar estado y fechas registradas.
-   Consultar equipos asociados.

### 8.4 Proveedores

La pantalla debe contemplar:

-   Listado y búsqueda.
-   Registro y edición.
-   Detalle del proveedor.
-   Servicios registrados.
-   Alquileres de nodos, cuando corresponda.
-   Historial de cambios.

### 8.5 Reglas visuales

Mantener la identidad visual del proyecto:

-   Azul marino `#142B50`.
-   Azul tecnológico `#087DB5`.
-   Azul claro `#EAF4FA`.
-   Naranja `#F47B27`.
-   Blanco `#FFFFFF`.
-   Fondo `#F4F6F9`.
-   Texto principal `#263445`.
-   Texto secundario `#64748B`.
-   Tipografía Inter.

No rediseñar el layout global aprobado en el Sprint 1. Los cambios deben
limitarse a las pantallas y componentes de los módulos incluidos.

------------------------------------------------------------------------

## 9. Plan de ejecución por día

La planificación asume cinco días laborables. Para cumplirla, el equipo
debe priorizar el circuito de registro, consulta y mantenimiento de
datos. Las reglas pendientes no deben resolverse mediante supuestos.

### Día 1 --- Diseño funcional y modelo de datos

**Actividades:**

-   Revisar los levantamientos P01, P02 y P03.
-   Revisar los formatos de clientes corporativos y domésticos.
-   Confirmar campos obligatorios y opcionales.
-   Confirmar qué datos pertenecen al cliente y cuáles al servicio.
-   Revisar formatos de proveedores, servicios 2026 y alquiler de nodos.
-   Identificar campos pendientes de validación.
-   Diseñar ERD ampliado.
-   Definir relaciones y restricciones.
-   Preparar DTO y contratos de API.
-   Definir permisos por acción para los módulos.

**Entregables:**

-   ERD del Sprint 2 revisado.
-   Diccionario de datos de clientes, servicios y proveedores.
-   Matriz de campos confirmados y pendientes.
-   Contratos iniciales de API.
-   Backlog técnico actualizado.

### Día 2 --- Desarrollo de clientes

**Actividades:**

-   Implementar entidades y migraciones de clientes.
-   Implementar endpoints de registro, consulta, actualización y
    búsqueda.
-   Implementar validaciones.
-   Aplicar aislamiento por empresa.
-   Construir listado de clientes.
-   Construir formulario de alta y edición.
-   Construir vista de detalle.
-   Integrar permisos y auditoría.
-   Ejecutar pruebas de persistencia y autorización.

**Entregables:**

-   Módulo de clientes funcional en backend.
-   Pantallas de listado, registro, edición y detalle.
-   Pruebas básicas de clientes.

### Día 3 --- Servicios asociados y datos comerciales/contractuales

**Actividades:**

-   Implementar entidades y relaciones de servicios.
-   Implementar endpoints de servicios asociados.
-   Implementar formularios de registro y edición.
-   Incorporar tipo, tecnología, capacidad, plan y nodo según
    corresponda.
-   Incorporar condiciones comerciales: moneda, instalación, renta y
    convenio.
-   Incorporar referencias contractuales y vigencia.
-   Incorporar estado, fechas y equipos registrados.
-   Incorporar observaciones e historial de modificaciones según diseño
    aprobado.
-   Integrar servicios en la ficha del cliente.
-   Ejecutar pruebas de integridad y aislamiento.

**Entregables:**

-   Servicios asociados funcionales.
-   Datos comerciales y contractuales registrables.
-   Ficha del cliente con sección de servicios.

### Día 4 --- Desarrollo de proveedores

**Actividades:**

-   Confirmar campos definitivos de los formatos de proveedores.
-   Implementar entidades y migraciones correspondientes.
-   Implementar endpoints de registro, consulta y actualización.
-   Construir listado, formulario y detalle de proveedores.
-   Implementar registro de servicios de proveedores conforme al
    formato.
-   Implementar registro de alquiler de nodos conforme al formato.
-   Aplicar permisos multiempresa.
-   Integrar auditoría.
-   Ejecutar pruebas.

**Entregables:**

-   Módulo de proveedores funcional dentro del alcance confirmado.
-   Registro de servicios y alquileres de nodos, si los campos y reglas
    fueron validados.
-   Evidencias de pruebas.

### Día 5 --- Integración, QA y aceptación

**Actividades:**

-   Integrar clientes, servicios y proveedores con el sistema base.
-   Probar flujos completos de registro y consulta.
-   Probar modificaciones y auditoría.
-   Probar permisos y acceso cruzado entre empresas.
-   Revisar validaciones de datos.
-   Revisar protección de credenciales y datos sensibles.
-   Ejecutar pruebas de regresión del Sprint 1.
-   Corregir defectos críticos.
-   Actualizar documentación técnica y funcional.
-   Realizar demostración y aceptación del sprint.

**Entregables:**

-   Versión integrada del Sprint 2.
-   Evidencias de pruebas.
-   Registro de defectos y pendientes.
-   Documentación actualizada.
-   Acta de revisión y aceptación.

------------------------------------------------------------------------

## 10. Historias de usuario y tareas sugeridas

  ------------------------------------------------------------------------
  ID                Historia / tarea   Prioridad         Resultado
                                                         verificable
  ----------------- ------------------ ----------------- -----------------
  S2-001            Como usuario       Alta              Listado filtrado
                    autorizado,                          por alcance
                    necesito consultar                   autorizado.
                    clientes de mi                       
                    empresa.                             

  S2-002            Como usuario       Alta              Alta de cliente
                    autorizado,                          doméstico
                    necesito registrar                   persistida.
                    clientes                             
                    domésticos.                          

  S2-003            Como usuario       Alta              Alta de cliente
                    autorizado,                          corporativo
                    necesito registrar                   persistida.
                    clientes                             
                    corporativos.                        

  S2-004            Como usuario       Alta              Búsqueda
                    autorizado,                          funcional.
                    necesito buscar                      
                    clientes por datos                   
                    identificativos.                     

  S2-005            Como usuario       Alta              Edición validada
                    autorizado,                          y auditada.
                    necesito                             
                    actualizar datos                     
                    del cliente.                         

  S2-006            Como usuario       Alta              Datos de
                    autorizado,                          ubicación y
                    necesito mantener                    contacto
                    direcciones y                        persistidos.
                    contactos.                           

  S2-007            Como usuario       Alta              Servicios
                    autorizado,                          visibles desde la
                    necesito consultar                   ficha.
                    los servicios de                     
                    un cliente.                          

  S2-008            Como usuario       Alta              Relación uno a
                    autorizado,                          muchos operativa.
                    necesito registrar                   
                    varios servicios                     
                    para un cliente.                     

  S2-009            Como usuario       Alta              Tipo, tecnología,
                    autorizado,                          capacidad y nodo
                    necesito registrar                   registrados.
                    características                      
                    técnicas del                         
                    servicio.                            

  S2-010            Como usuario       Alta              Moneda, precios y
                    autorizado,                          convenio
                    necesito registrar                   persistidos.
                    condiciones                          
                    comerciales del                      
                    servicio.                            

  S2-011            Como usuario       Alta              Datos
                    autorizado,                          contractuales
                    necesito registrar                   vinculados al
                    referencias                          servicio.
                    contractuales y                      
                    vigencia.                            

  S2-012            Como usuario       Media             Equipos y
                    autorizado,                          modalidad de
                    necesito mantener                    entrega
                    equipos asociados                    registrados.
                    al servicio.                         

  S2-013            Como usuario       Alta              Listado y
                    autorizado,                          búsqueda
                    necesito consultar                   funcionales.
                    proveedores.                         

  S2-014            Como usuario       Alta              Ficha de
                    autorizado,                          proveedor
                    necesito registrar                   persistida.
                    y actualizar                         
                    proveedores.                         

  S2-015            Como usuario       Media             Registro alineado
                    autorizado,                          al formato
                    necesito registrar                   aprobado.
                    servicios de                         
                    proveedores                          
                    conforme al                          
                    formato.                             

  S2-016            Como usuario       Media             Registro alineado
                    autorizado,                          al formato
                    necesito registrar                   aprobado.
                    alquileres de                        
                    nodos conforme al                    
                    formato.                             

  S2-017            Como sistema,      Crítica           Pruebas de acceso
                    necesito aplicar                     cruzado
                    permisos y                           superadas.
                    aislamiento a                        
                    todos los                            
                    registros.                           

  S2-018            Como sistema,      Alta              Eventos de
                    necesito auditar                     modificación
                    cambios en                           persistidos.
                    clientes,                            
                    servicios y                          
                    proveedores.                         
  ------------------------------------------------------------------------

Las historias son una propuesta de descomposición. Deben vincularse con
los identificadores definitivos de la matriz funcional antes de
incorporarse al backlog oficial.

------------------------------------------------------------------------

## 11. Estrategia mínima de pruebas

  -----------------------------------------------------------------------
  Código                  Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  T-S2-001                Registrar cliente       Registro creado
                          doméstico con datos     correctamente.
                          válidos.                

  T-S2-002                Registrar cliente       Registro creado
                          corporativo con datos   correctamente.
                          válidos.                

  T-S2-003                Registrar cliente sin   Validación rechaza el
                          un campo obligatorio    registro.
                          confirmado.             

  T-S2-004                Buscar cliente por      Se muestran
                          código o documento.     coincidencias
                                                  autorizadas.

  T-S2-005                Intentar registrar un   Se aplica la
                          duplicado según regla   restricción
                          de unicidad aprobada.   correspondiente.

  T-S2-006                Modificar datos de un   Cambios persistidos y
                          cliente.                auditados.

  T-S2-007                Registrar dos servicios Ambos quedan asociados
                          para un mismo cliente.  correctamente.

  T-S2-008                Consultar servicios de  Se muestran solo sus
                          un cliente.             servicios.

  T-S2-009                Registrar servicio con  Datos asociados al
                          datos comerciales y     servicio correcto.
                          contractuales.          

  T-S2-010                Modificar precio o      Cambio registrado y
                          capacidad de un         trazable.
                          servicio.               

  T-S2-011                Registrar coordenadas   Validación rechaza los
                          inválidas.              valores.

  T-S2-012                Usuario intenta acceder Acceso denegado.
                          a cliente de otra       
                          empresa.                

  T-S2-013                Usuario sin permiso     Acceso denegado por
                          intenta editar un       backend.
                          servicio por API        
                          directa.                

  T-S2-014                Registrar proveedor con Registro creado.
                          campos válidos.         

  T-S2-015                Consultar y modificar   Operación permitida y
                          proveedor.              auditada.

  T-S2-016                Registrar servicio de   Registro persistido
                          proveedor con datos del correctamente.
                          formato aprobado.       

  T-S2-017                Registrar alquiler de   Registro persistido
                          nodo con datos del      correctamente.
                          formato aprobado.       

  T-S2-018                Usuario intenta         Acceso denegado.
                          consultar proveedor     
                          fuera de su alcance.    

  T-S2-019                Revisar logs después de No se exponen
                          consultar datos         contraseñas ni
                          sensibles.              secretos.

  T-S2-020                Ejecutar regresión de   Funcionalidades
                          autenticación y         anteriores continúan
                          permisos del Sprint 1.  operativas.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 12. Entregables obligatorios

1.  ERD ampliado y validado para clientes, servicios y proveedores.
2.  Diccionario de datos actualizado.
3.  Migraciones Prisma del Sprint 2.
4.  Módulo de clientes en backend.
5.  Interfaces de clientes: listado, registro, edición y detalle.
6.  Módulo de servicios asociados en backend.
7.  Interfaces de servicios integradas en la ficha del cliente.
8.  Registro de información comercial y contractual asociada al
    servicio.
9.  Módulo de proveedores en backend.
10. Interfaces de proveedores.
11. Registro de servicios de proveedores y alquileres de nodos, si se
    confirmaron sus campos.
12. Permisos integrados con el sistema del Sprint 1.
13. Auditoría de operaciones relevantes.
14. Pruebas automatizadas y evidencias.
15. Documentación técnica y funcional.
16. Lista de decisiones pendientes y funcionalidades excluidas.

------------------------------------------------------------------------

## 13. Definición de terminado (Definition of Done)

Una tarea se considera terminada cuando:

-   Cumple sus criterios de aceptación.
-   Está integrada con la arquitectura del Sprint 1.
-   Cuenta con validaciones en backend.
-   Respeta los permisos y el aislamiento multiempresa.
-   Tiene pruebas pertinentes.
-   No introduce errores críticos de compilación.
-   No expone información sensible.
-   Registra auditoría cuando corresponde.
-   La documentación relacionada está actualizada.
-   Se adjunta evidencia verificable.

El sprint completo se considera terminado cuando los módulos incluidos
funcionan integrados y los criterios de salida se cumplen.

------------------------------------------------------------------------

## 14. Criterios de aceptación del Sprint 2

El Sprint 2 será aceptado si:

1.  Se pueden registrar, consultar y actualizar clientes domésticos y
    corporativos.
2.  Los datos de identificación, contacto y ubicación se almacenan
    correctamente.
3.  Un cliente puede tener varios servicios asociados.
4.  Los servicios conservan sus características técnicas y comerciales.
5.  Se pueden registrar las referencias contractuales y fechas
    disponibles.
6.  Los equipos asociados se registran sin ejecutar operaciones técnicas
    no incluidas.
7.  Se pueden registrar y consultar proveedores con los campos
    confirmados.
8.  Los servicios de proveedores y alquileres de nodos se implementan
    únicamente si sus formatos y reglas fueron validados.
9.  Los módulos respetan los permisos del usuario.
10. No existe acceso cruzado no autorizado entre empresas.
11. Las operaciones relevantes quedan auditadas.
12. Las pruebas de integración y regresión están aprobadas.
13. No quedan defectos críticos o bloqueantes abiertos.

------------------------------------------------------------------------

## 15. Riesgos y medidas de control

  -----------------------------------------------------------------------
  Riesgo                  Impacto                 Medida de control
  ----------------------- ----------------------- -----------------------
  Diferencias entre       Modelo incompleto o     Normalizar el modelo
  formatos corporativos y formularios confusos.   sin eliminar atributos
  domésticos.                                     específicos por tipo.

  No distinguir cliente   Duplicidad y            Separar entidades y
  de servicio.            dificultades para       relaciones desde el
                          mantener varios         ERD.
                          servicios.              

  Reglas de duplicidad no Bloqueo de registros    Aprobar alcance de
  confirmadas.            válidos o duplicados.   unicidad antes de crear
                                                  restricciones.

  Campos contractuales    Datos incorrectos o     Permitir campos
  incompletos o           pérdida de información. condicionales y
  variables.                                      documentar pendientes.

  P03 sin procedimiento   Construcción de         Limitarse a campos y
  integral documentado.   procesos inexistentes.  registros respaldados
                                                  por formatos.

  Datos sensibles de      Riesgo de seguridad.    Cifrado, permisos
  equipos expuestos.                              específicos y exclusión
                                                  de logs.

  Cambios en el modelo de Retrabajo en            Validar ERD antes de
  datos.                  migraciones y           implementar.
                          endpoints.              

  Intentar abarcar        Incumplimiento de plazo Mantener P04 y P05 para
  facturación y cobranza  y mezcla de             el Sprint 3.
  en este sprint.         responsabilidades.      

  Aislamiento             Exposición de           Pruebas negativas por
  multiempresa            información             cada módulo y endpoint.
  incompleto.             empresarial.            
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Dependencias para el Sprint 3

El Sprint 3 --- Facturación, cobranza y liberación --- utilizará los
datos que se construyan en este sprint:

-   Ficha del cliente.
-   Empresa prestadora.
-   Servicios asociados.
-   Moneda y condiciones económicas.
-   Precio de instalación y renta.
-   Referencias contractuales y vigencia.
-   Estado y fechas del servicio.
-   Proveedores y registros relacionados, si se requieren en reportes o
    consultas.

La facturación y cobranza no deben iniciar con datos maestros
incompletos o inconsistentes. Los campos que el Sprint 3 necesite y que
no estén confirmados deberán resolverse mediante validación funcional
antes de desarrollar sus reglas.

------------------------------------------------------------------------

## 17. Validaciones pendientes del responsable del negocio

Antes o durante el Sprint 2 deben confirmarse:

### Clientes

-   Campos obligatorios distintos para clientes domésticos y
    corporativos.
-   Regla de generación del código de cliente.
-   Regla de duplicidad: global o por empresa.
-   Si un mismo cliente puede estar registrado en varias empresas y cómo
    se relacionan esas fichas.
-   Catálogos oficiales de tipo de cliente, zona, distrito, provincia y
    departamento.
-   Catálogos de servicios, tecnologías, capacidades y planes.
-   Regla de obligatoriedad del correo electrónico.
-   Datos sensibles que pueden visualizar cada rol.
-   Catálogo y reglas de estado del cliente.

### Servicios

-   Si cada cliente puede tener varios servicios dentro de una misma
    empresa.
-   Campos obligatorios por tipo de servicio.
-   Catálogos oficiales de nodo y caja.
-   Unidades de capacidad permitidas.
-   Campos contractuales obligatorios.
-   Valores permitidos para modalidad de entrega de equipos.
-   Reglas de cambio de estado y fechas, si se desea implementar un
    flujo y no solo registrar datos.
-   Qué datos técnicos, como IP y credenciales de router, se almacenarán
    en esta fase y quién podrá consultarlos.

### Proveedores

-   Confirmación del formato vigente de registro de proveedores.
-   Campos que deben trasladarse al sistema.
-   Alcance multiempresa de cada proveedor.
-   Campos de `REGISTRO DE SERVICIOS 2026`.
-   Campos y reglas del `REGISTRO DE ALQUILER DE NODOS`.
-   Si el registro de pagos a proveedores forma parte de otro proceso y
    requiere levantamiento independiente.
-   Roles que pueden consultar y modificar proveedores.

------------------------------------------------------------------------

## 18. Resumen ejecutivo del resultado esperado

Al finalizar los cinco días, Corporación ISONET debe contar con módulos
de gestión empresarial que permitan mantener de forma centralizada la
información de clientes domésticos y corporativos, asociar múltiples
servicios a cada cliente y registrar las características técnicas,
comerciales y contractuales disponibles. También debe disponer de un
módulo de proveedores ajustado estrictamente a los datos y registros que
hayan sido confirmados.

El sistema debe conservar la separación multiempresa, los permisos y la
auditoría implementados en el Sprint 1. Los datos deben quedar
organizados para que el Sprint 3 pueda utilizarlos en facturación y
cobranza.

**El Sprint 2 no se considera exitoso por mostrar formularios aislados.
Se considera exitoso cuando clientes, servicios y proveedores están
relacionados correctamente, persisten de forma íntegra, respetan el
alcance de cada empresa y permiten consultar y mantener la información
sin inventar procesos no documentados.**

------------------------------------------------------------------------

**Fin del informe --- Sprint 2: Gestión empresarial de clientes,
servicios y proveedores.**
