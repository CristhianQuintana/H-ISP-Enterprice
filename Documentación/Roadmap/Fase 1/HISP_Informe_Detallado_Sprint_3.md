# H-ISP --- Informe detallado del Sprint 3

## Facturación, cobranza, aseguramiento de calidad y liberación del MVP web

**Organización:** COTAS PERÚ S.A.C.\
**Sistema:** Corporación ISONET --- plataforma web H-ISP\
**Fase:** Fase 1 --- MVP web\
**Sprint:** 3 de 3\
**Duración planificada:** 5 días laborables\
**Versión:** 1.0\
**Estado:** Plan de trabajo propuesto, sujeto a validación funcional,
tributaria y técnica

------------------------------------------------------------------------

## 1. Propósito del Sprint

Implementar los módulos de facturación y cobranza de Corporación ISONET,
integrarlos con los datos maestros construidos en los Sprints 1 y 2 y
ejecutar el aseguramiento de calidad necesario para obtener una versión
integrada del MVP web.

Este sprint debe permitir preparar y emitir los documentos que
correspondan al alcance aprobado, registrar las obligaciones económicas
generadas, controlar pagos completos y parciales, calcular saldos
pendientes y consultar el estado de las obligaciones por cliente,
empresa, documento y periodo.

También debe consolidar las pruebas de seguridad, integridad, regresión
y aceptación de los tres sprints, preparar el despliegue y verificar los
mecanismos básicos de respaldo y monitoreo.

### Resultado principal esperado

Una versión integrada de Corporación ISONET que permita:

1.  Gestionar la información necesaria para facturar.
2.  Generar recibos internos domésticos.
3.  Gestionar invoices o documentos comerciales.
4.  Preparar y, si se valida la compatibilidad tributaria y técnica,
    emitir documentos electrónicos mediante el proveedor seleccionado.
5.  Registrar obligaciones y pagos domésticos y corporativos.
6.  Controlar pagos completos, pagos parciales y saldos.
7.  Registrar medios y fechas de pago, estados, detracciones y
    rendiciones dentro del alcance confirmado.
8.  Consultar reportes operativos básicos.
9.  Superar pruebas integrales y quedar listo para su liberación en el
    entorno que se haya aprobado.

------------------------------------------------------------------------

## 2. Dependencias de los Sprints 1 y 2

El Sprint 3 depende de que los siguientes componentes estén operativos:

### Del Sprint 1

-   Autenticación y sesiones.
-   Usuarios, empresas, roles y permisos.
-   Aislamiento multiempresa.
-   PostgreSQL y Prisma.
-   Auditoría.
-   Layout, Home y navegación.
-   API y frontend integrados.

### Del Sprint 2

-   Clientes domésticos y corporativos.
-   Datos identificativos y tributarios de clientes.
-   Servicios asociados.
-   Empresa prestadora.
-   Moneda y condiciones económicas.
-   Precios de instalación y renta.
-   Referencias contractuales y vigencia.
-   Conceptos y datos necesarios para emitir documentos.
-   Proveedores, si se requieren en consultas o reportes del alcance
    aprobado.

**Condición de entrada:** no se debe desarrollar facturación sobre
registros de clientes o servicios inconsistentes. Antes de iniciar la
emisión, se deben verificar los datos mínimos que exige cada tipo de
documento y corregir los defectos de integridad que bloqueen el proceso.

------------------------------------------------------------------------

## 3. Objetivos específicos

1.  Implementar la configuración de emisores, documentos, series y
    correlativos según las reglas confirmadas.
2.  Implementar el catálogo de conceptos y servicios facturables.
3.  Registrar convenios y condiciones particulares de facturación cuando
    correspondan.
4.  Generar recibos internos domésticos conservando la estructura
    aprobada.
5.  Generar invoices comerciales conservando los formatos aprobados.
6.  Integrar la emisión electrónica únicamente después de verificar que
    el proveedor soporte el tipo de documento requerido y que el flujo
    haya superado pruebas.
7.  Registrar el seguimiento de emisión y envío de documentos.
8.  Crear obligaciones de cobranza a partir de documentos emitidos o de
    conceptos registrados válidamente.
9.  Registrar pagos completos y parciales.
10. Calcular saldos pendientes de forma consistente.
11. Registrar medios, fechas, importes, estados y observaciones de pago.
12. Gestionar los registros de renta y detracción dentro de las reglas
    confirmadas.
13. Implementar rendiciones y resúmenes de recaudación respaldados por
    los formatos.
14. Implementar reportes operativos básicos.
15. Ejecutar pruebas funcionales, de seguridad, integridad, rendimiento
    y regresión.
16. Preparar despliegue, respaldos y monitoreo básico.

------------------------------------------------------------------------

## 4. Alcance del Sprint

### 4.1 Incluido

**P04 --- Facturación y emisión de documentos** - Configuración de
empresas emisoras. - Configuración de tipos de documentos y sus
formatos. - Configuración de series y correlativos según reglas
aprobadas. - Catálogo de conceptos y códigos de servicio. - Registro de
condiciones particulares o convenios de facturación. - Preparación y
emisión de recibos internos domésticos. - Generación de invoices
comerciales. - Registro de facturas electrónicas y su respuesta de
emisión, si la integración supera las validaciones. - Registro de
moneda, importes, tributos, vencimientos y conceptos. - Seguimiento de
emisión y envío. - Control de estados documentales. - Conservación de
referencias y respuestas del proveedor.

**P05 --- Cobranza** - Registro de obligaciones por cliente, empresa,
documento y periodo. - Consulta de obligaciones pendientes. - Registro
de pagos completos. - Registro de pagos parciales. - Cálculo de saldo
pendiente. - Registro de fecha, medio, monto, persona que paga y
observaciones, según corresponda. - Estados de obligación respaldados
por los formatos. - Registro diferenciado de renta y detracción cuando
corresponda. - Rendición de efectivo y visto bueno según el proceso
confirmado. - Resumen de recaudación, pendientes y total facturado.

**Reportes y liberación** - Reportes básicos de documentos emitidos. -
Reportes básicos de obligaciones y pagos. - Reportes de saldos
pendientes y recaudación. - Pruebas integrales. - Corrección de defectos
bloqueantes. - Preparación de despliegue. - Configuración de backups y
monitoreo básico. - Documentación y capacitación operativa mínima, si
está prevista.

### 4.2 Fuera del alcance

-   App móvil Flutter y su roadmap independiente.
-   Instalaciones técnicas, actas, firmas manuscritas y evidencias desde
    la app.
-   Integraciones bancarias automáticas.
-   Pasarelas de pago.
-   Conciliación bancaria formal automatizada.
-   Cobranza telefónica o campañas automáticas de recordatorios no
    levantadas.
-   Intereses moratorios, refinanciamiento o cobranza judicial.
-   Suspensión y reconexión automática por deuda.
-   Automatización de compras o pagos a proveedores.
-   Contabilidad general o libro mayor.
-   Declaraciones tributarias automáticas que no hayan sido
    especificadas y validadas.
-   Firma digital certificada, salvo requerimiento y alcance aprobados.
-   Garantizar emisión electrónica en producción sin pruebas de
    compatibilidad y aceptación del proveedor y del flujo tributario.
-   Cualquier funcionalidad que dependa de una API o credencial no
    disponible y aprobada.

------------------------------------------------------------------------

## 5. Separación funcional entre P04 y P05

La separación debe ser explícita en el diseño y en el código.

  -----------------------------------------------------------------------
  Proceso                 Responsabilidad         Resultado
  ----------------------- ----------------------- -----------------------
  P04 --- Facturación     Preparar, generar y     Recibo, invoice o
                          emitir el documento.    documento electrónico y
                                                  su registro de emisión.

  P05 --- Cobranza        Registrar obligaciones, Historial de pagos,
                          pagos, cancelaciones y  estado de obligación y
                          saldos.                 saldo pendiente.
  -----------------------------------------------------------------------

La emisión de un documento puede generar o actualizar una obligación de
cobranza, pero la emisión no debe registrar automáticamente un pago.

Los datos de fecha de pago, medio de pago, monto recibido y cancelación
pertenecen a P05, aunque algunos formatos actuales los ubiquen en hojas
utilizadas también para facturación.

------------------------------------------------------------------------

## 6. Desglose de trabajo por módulos

### 6.1 Configuración de facturación

**Objetivo:** mantener los parámetros necesarios para generar documentos
por empresa y tipo documental.

#### Tareas

1.  Identificar las empresas que emitirán documentos en la plataforma.
2.  Configurar los datos del emisor que correspondan a cada empresa.
3.  Definir los tipos documentales habilitados por empresa.
4.  Configurar series y correlativos únicamente con las reglas
    confirmadas.
5.  Definir el mecanismo de reserva y asignación de correlativos para
    evitar duplicados.
6.  Definir estados del documento: borrador, pendiente de emisión,
    emitido, rechazado, anulado u otros que se aprueben.
7.  Definir los datos mínimos obligatorios por tipo de documento.
8.  Configurar moneda y precisión decimal.
9.  Configurar catálogos de conceptos y códigos de servicio.
10. Configurar convenios y condiciones particulares que intervienen en
    la facturación.
11. Aplicar permisos para administrar parámetros.
12. Auditar cambios de series, correlativos y configuración tributaria.

#### Criterios de aceptación

-   Cada documento se asocia a la empresa emisora correcta.
-   Los tipos documentales habilitados se encuentran diferenciados.
-   La asignación de correlativos evita duplicidades bajo concurrencia.
-   Los parámetros sensibles solo pueden ser modificados por perfiles
    autorizados.
-   Los cambios de configuración quedan auditados.

### 6.2 Catálogo de conceptos y convenios

**Objetivo:** centralizar los códigos, descripciones y precios de
referencia utilizados en la preparación de documentos.

#### Tareas

1.  Implementar listado y mantenimiento de conceptos.
2.  Registrar código de servicio.
3.  Registrar descripción del concepto.
4.  Registrar precio unitario o referencia de precio cuando corresponda.
5.  Relacionar conceptos con tipos de servicio cuando se haya definido.
6.  Implementar consulta de convenios.
7.  Registrar cliente, fecha de activación, plan, dirección, zona,
    precio, estado y observaciones, según los campos confirmados.
8.  Definir vigencia de precios y convenios si el negocio confirma cómo
    se administran.
9.  Mantener trazabilidad de cambios de precios.
10. Evitar que una modificación de precio altere documentos históricos
    ya emitidos.

#### Criterios de aceptación

-   Los conceptos pueden consultarse al preparar un documento.
-   Los precios utilizados quedan conservados en el detalle del
    documento.
-   Los cambios posteriores del catálogo no modifican importes
    históricos.
-   Los convenios se aplican únicamente a los clientes y condiciones
    autorizados.

### 6.3 Emisión de recibos internos domésticos

**Objetivo:** generar recibos internos a partir de la información de
clientes, servicios, conceptos y periodos.

El formato actual contiene número de recibo, cliente, código, fecha de
emisión, periodo, plan, dirección, zona, vencimiento, código de
servicio, descripción, precio y observaciones. La plantilla de
referencia muestra los datos del recibo y el total en letras. El ejemplo
revisado indica que el recibo interno no es válido para efectos
tributarios.

#### Tareas

1.  Implementar formulario o flujo de preparación del recibo.
2.  Seleccionar cliente doméstico autorizado.
3.  Seleccionar servicio y periodo.
4.  Recuperar los datos del cliente y del servicio.
5.  Recuperar el concepto y precio aplicable.
6.  Registrar fecha de emisión.
7.  Registrar fecha de vencimiento.
8.  Registrar deuda anterior únicamente si la regla de cálculo y origen
    están definidos.
9.  Calcular el importe del recibo.
10. Generar número de recibo según la regla aprobada.
11. Generar documento imprimible o PDF.
12. Conservar el formato visual aprobado.
13. Registrar el documento emitido.
14. Permitir consulta y reimpresión según permisos.
15. Enviar o descargar el documento por los medios que se confirmen.
16. Crear la obligación correspondiente en P05 sin marcarla como pagada.

#### Criterios de aceptación

-   El recibo muestra datos correctos del cliente, servicio, periodo,
    conceptos e importes.
-   La numeración no se duplica.
-   El formato conserva la indicación de documento interno no válido
    para efectos tributarios, conforme al modelo aprobado.
-   La emisión crea el registro documental y la obligación asociada.
-   La emisión no registra un pago.
-   La reimpresión no genera un nuevo recibo ni consume otro
    correlativo.

### 6.4 Emisión de invoices comerciales

**Objetivo:** generar los documentos comerciales tipo invoice
identificados en los ejemplos aprobados.

Los ejemplos revisados muestran invoices emitidas por MEGAS MAYORISTAS
S.A.C. con servicios de Internet, y un caso con más de un concepto, como
Internet dedicado y transporte. Los ejemplos indican que estos
documentos no son válidos para efectos tributarios y que los precios no
incluyen IGV.

#### Tareas

1.  Revisar y aprobar los dos formatos de invoice identificados.
2.  Configurar el emisor comercial correspondiente.
3.  Seleccionar cliente corporativo.
4.  Registrar o seleccionar uno o varios conceptos.
5.  Registrar descripción, cantidad, precio unitario e importe.
6.  Registrar moneda.
7.  Registrar periodo del servicio.
8.  Registrar fecha de emisión y vencimiento cuando corresponda.
9.  Calcular subtotal y total de acuerdo con el formato aprobado.
10. Generar PDF o documento imprimible.
11. Registrar el invoice emitido.
12. Permitir consulta y reimpresión.
13. Registrar seguimiento de envío cuando se confirme el mecanismo.
14. Crear obligación de cobranza vinculada al invoice.

#### Criterios de aceptación

-   Se pueden generar invoices con uno o varios conceptos.
-   Se conserva el formato aprobado para cada variante.
-   Se identifica claramente como documento comercial no tributario,
    según el ejemplo aprobado.
-   La moneda y los importes se muestran correctamente.
-   El invoice genera una obligación en P05, pero no un pago.

### 6.5 Facturación electrónica e integración con proveedor

**Objetivo:** habilitar la emisión electrónica solo si el proveedor y el
flujo técnico-tributario soportan el documento requerido por COTAS y
superan las pruebas de aceptación.

**Condición crítica:** la existencia de una API de facturación no
demuestra que soporte todos los documentos tributarios que necesita la
empresa. Antes de liberar esta funcionalidad se debe confirmar
expresamente el soporte del tipo de recibo o comprobante aplicable a los
servicios de telecomunicaciones, además de los documentos electrónicos
requeridos para las otras empresas.

#### Tareas de análisis y validación

1.  Confirmar la razón social y RUC de cada emisor.
2.  Confirmar el tipo de documento que corresponde emitir por empresa y
    operación.
3.  Verificar el régimen y modalidad de emisión aplicables.
4.  Confirmar con el proveedor seleccionado el soporte del documento
    específico requerido, no solo factura y boleta estándar.
5.  Confirmar el soporte de moneda PEN y USD cuando corresponda.
6.  Confirmar el manejo de IGV, detracción, notas de crédito y notas de
    débito, si forman parte del alcance.
7.  Confirmar series y correlativos.
8.  Confirmar ambientes de prueba y producción.
9.  Obtener credenciales de prueba mediante un canal seguro.
10. Revisar documentación técnica, límites, errores, reintentos y
    mecanismos de consulta de estado.
11. Ejecutar pruebas con documentos representativos.
12. Verificar la respuesta de aceptación, rechazo u observación.
13. Confirmar el mecanismo de consulta y recuperación de comprobantes.
14. Documentar evidencia de pruebas y aprobación.

#### Tareas de implementación, condicionadas a la validación

1.  Crear un adaptador de integración para el proveedor.
2.  Mantener la lógica tributaria y documental separada del proveedor
    específico.
3.  Preparar el documento desde los datos validados del cliente y
    servicio.
4.  Enviar la solicitud de emisión.
5.  Registrar solicitud, respuesta, identificadores y estado.
6.  Gestionar errores técnicos sin duplicar emisiones.
7.  Implementar reintentos seguros e idempotencia según las capacidades
    de la API.
8.  Consultar estado cuando la respuesta sea asíncrona.
9.  Almacenar el XML, CDR, PDF u otros artefactos solo si el proveedor
    los entrega y la política de almacenamiento aprobada lo permite.
10. Registrar el resultado y permitir consulta por usuarios autorizados.
11. Registrar notas de crédito o anulación únicamente si el flujo y
    alcance se encuentran definidos.
12. Mantener logs técnicos sin credenciales ni datos secretos.

#### Criterios de aceptación

-   El proveedor confirma por escrito o documentación técnica que
    soporta el documento específico requerido.
-   Las pruebas se realizan en el ambiente autorizado.
-   Se conserva evidencia del resultado de emisión.
-   Los errores y rechazos se presentan de forma controlada.
-   Los reintentos no generan documentos duplicados.
-   El documento emitido puede consultarse y relacionarse con su
    obligación de cobranza.
-   No se anuncia ni libera como funcionalidad productiva una emisión
    que no haya sido validada.

**Si la compatibilidad no se confirma dentro del sprint:** entregar la
preparación documental, el adaptador o la integración de prueba que sea
técnicamente posible, documentar el bloqueo y mantener la emisión
electrónica productiva deshabilitada. No sustituir el tipo documental
requerido por otro que no corresponda.

### 6.6 Seguimiento de emisión y envío

**Objetivo:** conservar el estado de los documentos emitidos y las
instrucciones específicas de envío identificadas en los formatos.

#### Tareas

1.  Implementar listado de documentos por empresa, cliente, periodo y
    tipo.
2.  Registrar fecha de emisión.
3.  Registrar estado de emisión.
4.  Registrar estado de envío.
5.  Registrar fecha de envío cuando se conozca.
6.  Registrar instrucciones específicas por cliente.
7.  Permitir registrar referencias a orden de servicio o documentación
    requerida para emitir.
8.  Representar casos observados como envío por WhatsApp o presentación
    por mesa de partes, si el negocio confirma que deben mantenerse.
9.  Registrar usuario responsable de la actualización.
10. Auditar cambios de estado.

#### Criterios de aceptación

-   Se puede consultar qué documentos se encuentran preparados, emitidos
    o enviados.
-   Se conservan las instrucciones particulares registradas.
-   El seguimiento de envío no se confunde con el pago.
-   Los estados y cambios quedan auditados.

------------------------------------------------------------------------

## 7. Módulo de cobranza --- P05

### 7.1 Registro de obligaciones

**Objetivo:** centralizar los importes que los clientes deben pagar y
relacionarlos con el documento, periodo o concepto que los origina.

#### Tareas

1.  Crear la entidad de obligación o cuenta por cobrar.
2.  Relacionar la obligación con empresa, cliente y servicio cuando
    corresponda.
3.  Relacionar la obligación con el recibo, invoice o factura de origen.
4.  Registrar periodo.
5.  Registrar moneda.
6.  Registrar importe original.
7.  Registrar fecha de emisión y vencimiento cuando corresponda.
8.  Registrar concepto, como renta, instalación, equipo u otro concepto
    aprobado.
9.  Registrar estado inicial.
10. Impedir que un mismo documento origine obligaciones duplicadas por
    reintentos de emisión.
11. Permitir consultar obligaciones por empresa, cliente, documento,
    periodo y estado.

#### Criterios de aceptación

-   Cada obligación se identifica de forma única.
-   La obligación conserva su moneda e importe original.
-   La obligación está vinculada al documento o concepto de origen.
-   El documento emitido no se considera pagado automáticamente.
-   Las consultas respetan el aislamiento multiempresa.

### 7.2 Registro de pagos completos y parciales

**Objetivo:** registrar los importes recibidos y aplicarlos a una o
varias obligaciones de acuerdo con las reglas aprobadas.

#### Tareas

1.  Implementar registro de pago.
2.  Registrar fecha de pago.
3.  Registrar monto recibido.
4.  Registrar moneda del pago.
5.  Registrar medio de pago.
6.  Registrar persona que realiza el pago cuando corresponda.
7.  Registrar observaciones.
8.  Relacionar el pago con una obligación.
9.  Permitir pagos parciales.
10. Permitir más de un pago asociado a una obligación.
11. Calcular total aplicado.
12. Calcular saldo pendiente.
13. Actualizar el estado de la obligación de acuerdo con el saldo.
14. Evitar aplicar importes superiores al saldo sin una regla expresa de
    anticipos o saldos a favor.
15. Registrar auditoría de creación y modificación.
16. Permitir consulta del historial de pagos.

#### Ejemplo de cálculo

Para una obligación de S/ 246.00:

  Movimiento                          Importe
  ------------------------------- -----------
  Importe original                  S/ 246.00
  Primer pago                       S/ 100.00
  Saldo después del primer pago     S/ 146.00
  Segundo pago                      S/ 146.00
  Saldo final                         S/ 0.00

El ejemplo representa el comportamiento esperado de un registro de pago
parcial. La suma de pagos aplicados no debe exceder el importe
pendiente, salvo que se apruebe un tratamiento explícito para anticipos
o saldos a favor.

#### Criterios de aceptación

-   Se puede registrar un pago total.
-   Se puede registrar un pago parcial.
-   El saldo se calcula correctamente.
-   El historial permite identificar cada movimiento.
-   Un pago no se duplica por doble envío o reintento.
-   Los importes y monedas se conservan correctamente.

### 7.3 Estados de obligaciones y documentos

**Objetivo:** mantener estados claros y separados para documentos y
obligaciones.

Los formatos revisados muestran estados de cobranza como:

-   `PENDIENTE`
-   `CANCELADO`
-   `ANULADO`

El sistema debe evitar utilizar el mismo estado para representar
situaciones distintas.

#### Propuesta funcional a validar

  -----------------------------------------------------------------------
  Estado                              Uso propuesto
  ----------------------------------- -----------------------------------
  Pendiente                           Existe saldo por cobrar.

  Parcial                             Se aplicó uno o más pagos, pero
                                      existe saldo pendiente.

  Cancelado                           El saldo pendiente es cero.

  Anulado                             La obligación o documento fue
                                      anulado conforme al procedimiento
                                      autorizado.
  -----------------------------------------------------------------------

La incorporación del estado `PARCIAL` es una propuesta para representar
el caso de pagos parciales; debe validarse con el responsable del
negocio antes de fijarlo como catálogo definitivo.

#### Criterios de aceptación

-   El estado refleja el saldo y la condición real de la obligación.
-   Los documentos anulados no se confunden con obligaciones pendientes.
-   Las transiciones de estado están validadas en backend.
-   La anulación no elimina el historial de pagos ni de auditoría.

### 7.4 Medios de pago

**Objetivo:** registrar los medios que aparecen en los formatos y
permitir su administración conforme a las decisiones del negocio.

Los formatos revisados contienen referencias a Yape, efectivo, Caja
Huancayo, BCP y BN, además de referencias a personas que reciben o
gestionan pagos.

#### Tareas

1.  Definir catálogo de medios de pago.
2.  Incorporar los medios confirmados por la empresa.
3.  Permitir registrar referencias o cuentas receptoras cuando
    corresponda.
4.  Registrar medio utilizado en cada pago.
5.  Registrar persona que recibe o reporta el pago, si el proceso lo
    requiere.
6.  Aplicar permisos de consulta y modificación.
7.  Evitar almacenar credenciales bancarias o datos de acceso.

No se implementará conexión automática con bancos, Yape ni otras
entidades en este sprint.

### 7.5 Detracciones

**Objetivo:** registrar y consultar las líneas de renta y detracción que
aparecen diferenciadas en los controles corporativos.

#### Tareas

1.  Permitir identificar una línea de renta y otra de detracción
    asociadas a un documento cuando corresponda.
2.  Registrar importe de detracción informado.
3.  Registrar fecha, medio y estado cuando se encuentren disponibles.
4.  Incorporar el indicador de autodetracción si se confirma su uso.
5.  Mantener la relación con el documento de origen.
6.  Evitar calcular porcentajes o importes automáticamente hasta que se
    confirmen las reglas aplicables.
7.  Documentar las reglas tributarias pendientes.

#### Criterios de aceptación

-   Renta y detracción pueden consultarse diferenciadamente.
-   Los importes se conservan en la moneda correspondiente.
-   El sistema no inventa porcentajes ni fórmulas.
-   Los registros quedan vinculados al documento correcto.

### 7.6 Rendición y resumen de recaudación

**Objetivo:** digitalizar el control documental de pagos y entrega de
efectivo que aparece en los formatos domésticos.

#### Tareas

1.  Implementar registro de persona que cancela cuando corresponda.
2.  Registrar fecha de pago.
3.  Registrar medio y monto.
4.  Incorporar firma o visto bueno solo si el flujo web y el mecanismo
    de evidencia son aprobados.
5.  Registrar el visto bueno de entrega de efectivo a gerencia.
6.  Registrar responsable de la rendición.
7.  Consultar movimientos por periodo.
8.  Generar resumen de monto recaudado, pendiente y total facturado.
9.  Permitir filtrar por empresa y periodo.
10. Restringir el acceso a perfiles autorizados.

El formato actual contiene campos de firma y visto bueno de entrega de
efectivo. La forma de capturar una firma en el sistema web y quién debe
aprobarla requiere confirmación. No se debe interpretar el campo como
una firma digital certificada.

#### Criterios de aceptación

-   Se pueden consultar los registros de rendición.
-   Se puede obtener el resumen por periodo.
-   Los montos se calculan a partir de pagos registrados, no de valores
    digitados manualmente sin trazabilidad.
-   La información queda restringida por empresa y permiso.

------------------------------------------------------------------------

## 8. Reportes operativos básicos

Los reportes deben derivarse de los datos registrados, no de cálculos
independientes que puedan contradecir las obligaciones y pagos.

### Reportes incluidos

1.  Documentos emitidos por empresa y periodo.
2.  Documentos pendientes de emisión o envío.
3.  Obligaciones pendientes por empresa.
4.  Obligaciones por cliente.
5.  Obligaciones por periodo y vencimiento.
6.  Pagos registrados por fecha y medio.
7.  Pagos parciales y saldos pendientes.
8.  Recaudación por periodo.
9.  Resumen de total facturado, recaudado y pendiente.
10. Registros de renta y detracción.

### Tareas

-   Implementar filtros por empresa, periodo, cliente, estado y tipo
    documental.
-   Definir consultas agregadas en backend.
-   Validar cálculos contra los movimientos de origen.
-   Mostrar moneda de forma explícita.
-   Permitir exportación solo si el formato y permisos están aprobados.
-   Evitar mezclar PEN y USD en un total sin conversión y tipo de cambio
    documentados.

### Criterios de aceptación

-   Los totales coinciden con los registros de origen.
-   Los reportes respetan el filtro multiempresa.
-   Los importes se agrupan por moneda.
-   Los usuarios solo acceden a reportes autorizados.

------------------------------------------------------------------------

## 9. Reglas económicas y monetarias

### 9.1 Monedas

El sistema debe manejar soles (PEN) y dólares estadounidenses (USD) en
los registros donde corresponda.

-   Cada documento y obligación conserva su moneda.
-   Cada pago conserva la moneda en la que fue recibido.
-   No sumar directamente importes en monedas diferentes.
-   La conversión a una moneda de reporte requiere una regla y tipo de
    cambio identificados.

### 9.2 Tipo de cambio

La actualización automática del tipo de cambio se ha considerado como
requerimiento del proyecto, pero debe definirse la fuente, frecuencia,
fecha de aplicación, manejo de indisponibilidad y regla de conservación
histórica.

**Tareas condicionadas:**

1.  Confirmar fuente de tipo de cambio.
2.  Confirmar si se utiliza tipo de cambio SUNAT y qué valor se aplica.
3.  Definir fecha de referencia para cada operación.
4.  Registrar el tipo de cambio utilizado en la operación.
5.  Conservar el valor histórico aplicado.
6.  Definir procedimiento manual de contingencia.
7.  Probar que una actualización posterior no modifique documentos ya
    emitidos.

No utilizar el tipo de cambio vigente para recalcular documentos
históricos.

### 9.3 Tributos y detracciones

-   Los ejemplos de facturas electrónicas revisados muestran IGV y, en
    algunos casos, detracción.
-   Los invoices comerciales de ejemplo indican que no son válidos para
    efectos tributarios y que los precios no incluyen IGV.
-   El recibo interno doméstico de ejemplo indica que no es válido para
    efectos tributarios.
-   El tratamiento tributario debe configurarse según el tipo de
    documento, emisor y operación confirmados.
-   No asumir que todos los documentos tienen el mismo tratamiento
    tributario.

------------------------------------------------------------------------

## 10. Plan de ejecución por día

La planificación de cinco días es exigente. Para mantenerla viable, se
debe priorizar el circuito de emisión documental y cobranza, limitar los
reportes a los necesarios y tratar la integración electrónica como una
línea condicionada a la validación temprana del proveedor.

### Día 1 --- Diseño de facturación, obligaciones y validación de integración

**Actividades:**

-   Revisar los formatos de recibos, facturas pendientes e invoices.
-   Validar los dos formatos de invoice.
-   Definir tipos de documentos por empresa.
-   Confirmar series y correlativos.
-   Definir catálogo inicial de conceptos.
-   Definir modelo de documentos y detalle de conceptos.
-   Definir modelo de obligaciones, pagos y aplicaciones de pago.
-   Confirmar estados y reglas de pago parcial.
-   Verificar soporte del proveedor de facturación para el documento
    requerido por COTAS.
-   Confirmar disponibilidad de credenciales y ambiente de pruebas.
-   Definir criterios de aceptación tributarios y técnicos.

**Entregables:**

-   Modelo de datos de facturación y cobranza.
-   Matriz de documentos por empresa.
-   Catálogo inicial de conceptos.
-   Reglas de numeración.
-   Resultado de validación del proveedor.
-   Lista de bloqueos y decisiones pendientes.

### Día 2 --- Recibos, invoices y registro documental

**Actividades:**

-   Implementar configuración documental.
-   Implementar catálogo de conceptos.
-   Implementar convenios que estén confirmados.
-   Implementar generación de recibos internos.
-   Implementar generación de invoices.
-   Implementar formatos imprimibles/PDF.
-   Implementar numeración y correlativos.
-   Implementar listado y detalle de documentos.
-   Implementar seguimiento de emisión y envío.
-   Integrar documentos con clientes y servicios del Sprint 2.
-   Crear obligaciones asociadas a los documentos.

**Entregables:**

-   Recibos internos generables.
-   Invoices generables.
-   Registro de documentos emitidos.
-   Obligaciones creadas desde documentos.

### Día 3 --- Integración electrónica y cobranza

**Actividades:**

-   Implementar adaptador del proveedor si superó la validación.
-   Ejecutar pruebas de emisión en ambiente autorizado.
-   Registrar respuestas y estados.
-   Implementar registro de obligaciones.
-   Implementar registro de pagos completos y parciales.
-   Implementar cálculo de saldos.
-   Implementar medios de pago.
-   Implementar estados de obligaciones.
-   Implementar registros de renta y detracción dentro de las reglas
    confirmadas.
-   Ejecutar pruebas de consistencia de importes.

**Entregables:**

-   Integración electrónica probada o bloqueo documentado.
-   Registro de pagos funcional.
-   Cálculo de saldos.
-   Seguimiento de obligaciones.

### Día 4 --- Rendición, reportes, seguridad y pruebas integrales

**Actividades:**

-   Implementar rendición de recaudación.
-   Implementar resumen de total facturado, recaudado y pendiente.
-   Implementar reportes básicos.
-   Probar permisos por empresa y rol.
-   Probar que documentos y pagos no se mezclen entre empresas.
-   Probar idempotencia y duplicidad de emisión/pago.
-   Probar consistencia de moneda y cálculos.
-   Ejecutar pruebas de integración entre P01--P05.
-   Ejecutar pruebas de regresión de autenticación y módulos maestros.
-   Corregir defectos críticos.

**Entregables:**

-   Reportes básicos.
-   Rendición y resumen de recaudación.
-   Evidencias de pruebas integrales.
-   Lista de defectos y correcciones.

### Día 5 --- UAT, despliegue y cierre de Fase 1

**Actividades:**

-   Ejecutar pruebas de aceptación con responsables del negocio.
-   Validar formatos de recibos e invoices.
-   Validar cálculos de obligaciones, pagos y saldos.
-   Validar resultados de emisión electrónica si aplica.
-   Ejecutar pruebas finales de seguridad y regresión.
-   Revisar configuración de producción.
-   Configurar backups y verificar restauración en entorno controlado.
-   Configurar monitoreo y logs.
-   Preparar despliegue y rollback.
-   Desplegar a producción solo si se cumplen criterios de liberación;
    de lo contrario, desplegar a staging validado.
-   Documentar incidencias, limitaciones y backlog posterior.
-   Realizar demostración y aceptación del MVP web.

**Entregables:**

-   Versión integrada de Fase 1.
-   Evidencias de UAT.
-   Informe de QA.
-   Procedimiento de despliegue y rollback.
-   Evidencia de backup y restauración.
-   Documentación de operación.
-   Acta de aceptación o lista de bloqueos para producción.

------------------------------------------------------------------------

## 11. Historias de usuario y tareas sugeridas

  -----------------------------------------------------------------------
  ID                Historia / tarea  Prioridad         Resultado
                                                        verificable
  ----------------- ----------------- ----------------- -----------------
  S3-001            Como usuario      Alta              Configuración por
                    autorizado,                         empresa
                    necesito                            persistida.
                    configurar los                      
                    datos de                            
                    facturación de                      
                    cada empresa                        
                    emisora.                            

  S3-002            Como usuario      Alta              Catálogo
                    autorizado,                         consultable y
                    necesito                            auditable.
                    administrar                         
                    conceptos y                         
                    códigos de                          
                    servicio.                           

  S3-003            Como usuario      Alta              Recibo generado
                    autorizado,                         con formato
                    necesito preparar                   aprobado.
                    recibos internos                    
                    domésticos.                         

  S3-004            Como usuario      Alta              Invoice con uno o
                    autorizado,                         varios conceptos.
                    necesito generar                    
                    invoices                            
                    comerciales.                        

  S3-005            Como usuario      Alta              Listado y detalle
                    autorizado,                         por empresa y
                    necesito                            periodo.
                    consultar                           
                    documentos                          
                    emitidos.                           

  S3-006            Como usuario      Alta              Estados y fechas
                    autorizado,                         registrables.
                    necesito hacer                      
                    seguimiento de                      
                    emisión y envío.                    

  S3-007            Como sistema,     Crítica           Pruebas de
                    necesito evitar                     concurrencia
                    duplicidad de                       superadas.
                    series y                            
                    correlativos.                       

  S3-008            Como sistema,     Alta condicionada Emisión de prueba
                    necesito integrar                   validada.
                    un proveedor de                     
                    emisión cuando                      
                    sea compatible.                     

  S3-009            Como usuario      Alta              Listado por
                    autorizado,                         cliente, empresa
                    necesito                            y periodo.
                    consultar                           
                    obligaciones                        
                    pendientes.                         

  S3-010            Como usuario      Alta              Obligación
                    autorizado,                         cancelada
                    necesito                            correctamente.
                    registrar pagos                     
                    completos.                          

  S3-011            Como usuario      Alta              Saldo pendiente
                    autorizado,                         calculado
                    necesito                            correctamente.
                    registrar pagos                     
                    parciales.                          

  S3-012            Como sistema,     Crítica           Operación
                    necesito impedir                    idempotente.
                    pagos duplicados                    
                    por reintentos.                     

  S3-013            Como usuario      Alta              Historial de
                    autorizado,                         pagos completo.
                    necesito                            
                    registrar medios                    
                    y fechas de pago.                   

  S3-014            Como usuario      Media             Conceptos
                    autorizado,                         diferenciados.
                    necesito                            
                    consultar renta y                   
                    detracción por                      
                    separado.                           

  S3-015            Como usuario      Media             Rendición
                    autorizado,                         persistida y
                    necesito                            auditada.
                    registrar                           
                    rendiciones de                      
                    recaudación.                        

  S3-016            Como gerente      Alta              Resumen por
                    autorizado,                         periodo y
                    necesito                            empresa.
                    consultar                           
                    resúmenes de                        
                    recaudación.                        

  S3-017            Como usuario      Alta              Reportes con
                    autorizado,                         filtros y moneda.
                    necesito                            
                    consultar                           
                    reportes de                         
                    facturación y                       
                    cobranza.                           

  S3-018            Como equipo,      Crítica           UAT y regresión
                    necesitamos                         aprobadas.
                    validar el MVP                      
                    completo antes de                   
                    liberarlo.                          
  -----------------------------------------------------------------------

Las historias deben vincularse con los identificadores definitivos de la
matriz funcional antes de incorporarse al backlog oficial.

------------------------------------------------------------------------

## 12. Estrategia mínima de pruebas

### 12.1 Facturación

  -----------------------------------------------------------------------
  Código                  Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  T-S3-001                Generar recibo interno  Documento correcto y
                          con datos válidos.      obligación creada.

  T-S3-002                Reimprimir un recibo    Mismo documento y mismo
                          existente.              correlativo.

  T-S3-003                Generar invoice con un  Documento con importes
                          concepto.               correctos.

  T-S3-004                Generar invoice con     Subtotales y total
                          varios conceptos.       correctos.

  T-S3-005                Intentar emitir sin     Validación bloquea
                          datos obligatorios.     emisión.

  T-S3-006                Emitir simultáneamente  No se duplican
                          documentos de una misma correlativos.
                          serie.                  

  T-S3-007                Cambiar el precio del   Documento histórico
                          catálogo después de     conserva el precio
                          emitir.                 original.

  T-S3-008                Reintentar una          No se genera documento
                          solicitud de emisión.   duplicado.

  T-S3-009                Proveedor rechaza       Rechazo registrado y
                          documento de prueba.    visible.

  T-S3-010                Proveedor acepta        Respuesta y estado
                          documento de prueba.    quedan registrados.

  T-S3-011                Proveedor no responde.  Estado controlado;
                                                  reintento seguro.

  T-S3-012                Usuario intenta emitir  Acceso denegado.
                          por empresa no          
                          autorizada.             
  -----------------------------------------------------------------------

### 12.2 Cobranza

  -----------------------------------------------------------------------
  Código                  Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  T-S3-013                Registrar pago por el   Saldo cero y estado
                          importe total.          cancelado.

  T-S3-014                Registrar pago parcial. Saldo actualizado
                                                  correctamente.

  T-S3-015                Registrar segundo pago  Saldo cero sin perder
                          para completar saldo.   historial.

  T-S3-016                Intentar aplicar pago   Operación bloqueada
                          superior al saldo.      salvo regla aprobada.

  T-S3-017                Registrar pago en       Validación según regla
                          moneda distinta a la    de moneda aprobada.
                          obligación.             

  T-S3-018                Registrar pago          No se duplica el
                          duplicado por doble     movimiento.
                          envío.                  

  T-S3-019                Consultar obligaciones  Resultados correctos
                          pendientes.             por empresa y cliente.

  T-S3-020                Consultar renta y       Líneas diferenciadas.
                          detracción.             

  T-S3-021                Anular una obligación   Historial conservado y
                          con historial de pagos. operación controlada.

  T-S3-022                Generar resumen de      Totales coinciden con
                          recaudación.            pagos y obligaciones.
  -----------------------------------------------------------------------

### 12.3 Seguridad y regresión

  -----------------------------------------------------------------------
  Código                  Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  T-S3-023                Usuario de una empresa  Acceso denegado.
                          consulta documentos de  
                          otra.                   

  T-S3-024                Usuario sin permiso     Acceso denegado.
                          registra un pago por    
                          API directa.            

  T-S3-025                Usuario sin permiso     Acceso denegado.
                          modifica una serie      
                          documental.             

  T-S3-026                Revisar logs de         No contienen tokens ni
                          integración.            secretos.

  T-S3-027                Ejecutar regresión de   Sprint 1 continúa
                          login y sesión.         operativo.

  T-S3-028                Ejecutar regresión de   Sprint 2 continúa
                          clientes y servicios.   operativo.

  T-S3-029                Restaurar backup en     Datos recuperables.
                          entorno de prueba.      

  T-S3-030                Ejecutar pruebas de     Resultados dentro de
                          carga acordadas.        umbrales aprobados.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 13. Seguridad e integridad específicas de facturación y cobranza

1.  No permitir que el frontend determine importes finales sin
    validación del backend.
2.  Calcular subtotales, impuestos y totales en backend a partir de
    datos validados.
3.  Utilizar precisión decimal adecuada para importes monetarios; evitar
    cálculos financieros con coma flotante binaria.
4.  Conservar moneda en documentos, obligaciones y pagos.
5.  Conservar el detalle histórico de conceptos, precios y tributos
    aplicados.
6.  Evitar que la edición de un catálogo modifique documentos emitidos.
7.  Aplicar transacciones para emisión, correlativos y creación de
    obligaciones.
8.  Implementar idempotencia en operaciones que puedan repetirse por
    reintentos.
9.  Restringir anulaciones y cambios de configuración a perfiles
    autorizados.
10. Conservar trazabilidad de emisión, pago, anulación y modificación.
11. No eliminar físicamente documentos emitidos ni movimientos de pago.
12. Proteger credenciales y secretos de integración.
13. No almacenar información de autenticación del proveedor en el
    repositorio.
14. Filtrar todos los documentos y pagos por empresa autorizada.
15. Evitar exponer datos financieros en logs o mensajes de error.

------------------------------------------------------------------------

## 14. Entregables obligatorios

1.  Modelo de datos validado para documentos, conceptos, obligaciones,
    pagos y aplicaciones de pago.
2.  Migraciones Prisma del Sprint 3.
3.  Configuración documental por empresa.
4.  Catálogo de conceptos y convenios, según alcance confirmado.
5.  Módulo de recibos internos.
6.  Módulo de invoices comerciales.
7.  Integración electrónica probada o informe documentado del bloqueo de
    compatibilidad.
8.  Registro y seguimiento de emisión y envío.
9.  Módulo de obligaciones de cobranza.
10. Registro de pagos completos y parciales.
11. Cálculo de saldos.
12. Registro de medios, fechas y observaciones.
13. Registro diferenciado de renta y detracción, cuando corresponda.
14. Rendición y resumen de recaudación dentro del alcance aprobado.
15. Reportes operativos básicos.
16. Pruebas unitarias, integración, seguridad y regresión.
17. Evidencias de UAT.
18. Procedimiento de despliegue y rollback.
19. Configuración y evidencia de backup y restauración.
20. Documentación técnica y funcional de operación.

------------------------------------------------------------------------

## 15. Definición de terminado (Definition of Done)

Una tarea se considera terminada cuando:

-   Cumple los criterios de aceptación.
-   Está integrada con los módulos de los Sprints 1 y 2.
-   Valida los datos en backend.
-   Respeta los permisos y el aislamiento multiempresa.
-   Cuenta con pruebas pertinentes.
-   Conserva auditoría de operaciones relevantes.
-   No duplica documentos, correlativos ni pagos ante reintentos.
-   Conserva correctamente importes, moneda y datos históricos.
-   No expone credenciales ni secretos.
-   Tiene documentación actualizada.
-   Cuenta con evidencia verificable.

Una integración electrónica no se considera terminada solo porque la API
responda técnicamente. Debe superar los casos de aceptación documental y
tributaria aplicables.

------------------------------------------------------------------------

## 16. Criterios de aceptación del Sprint 3

El Sprint 3 será aceptado si:

1.  Se puede preparar y generar el recibo interno con el formato
    aprobado.
2.  Se pueden generar invoices comerciales con uno o varios conceptos.
3.  Las series y correlativos no presentan duplicidad.
4.  Los documentos se relacionan correctamente con cliente, empresa y
    servicio.
5.  La emisión genera una obligación de cobranza sin marcarla como
    pagada.
6.  La emisión electrónica se encuentra validada y operativa si el
    proveedor soporta el documento requerido; si no, el bloqueo está
    documentado y la funcionalidad productiva permanece deshabilitada.
7.  Se pueden consultar obligaciones pendientes.
8.  Se pueden registrar pagos completos y parciales.
9.  Los saldos se calculan correctamente.
10. Los pagos conservan fecha, medio, importe y relación con la
    obligación.
11. Los registros de renta y detracción se distinguen cuando
    corresponda.
12. Los reportes presentan totales consistentes y separados por moneda.
13. Los módulos respetan los permisos y el aislamiento multiempresa.
14. Las pruebas de seguridad, integración y regresión están aprobadas.
15. Existe procedimiento probado de despliegue y rollback.
16. Se ha verificado un respaldo y su restauración en un entorno
    controlado.
17. No quedan defectos críticos o bloqueantes abiertos.

------------------------------------------------------------------------

## 17. Criterios para producción frente a staging

La decisión sobre el objetivo del día 15 debe quedar confirmada antes
del cierre del Sprint 1. En cualquier caso, no se debe forzar una
liberación productiva si existen bloqueos de seguridad, integridad o
validación tributaria.

### Para liberar a producción

Como mínimo:

-   UAT aprobada por responsables del negocio.
-   Pruebas críticas de seguridad aprobadas.
-   Aislamiento multiempresa verificado.
-   Backups y restauración probados.
-   Credenciales productivas protegidas.
-   Configuración de dominio, TLS y acceso validada.
-   Logs y monitoreo disponibles.
-   Procedimiento de rollback documentado.
-   Usuarios y permisos iniciales revisados.
-   Facturación electrónica habilitada solo si pasó la validación
    requerida.
-   Aceptación de limitaciones conocidas por el responsable del negocio.

### Para liberar a staging validado

Como mínimo:

-   Aplicación desplegada y accesible en ambiente de pruebas.
-   Datos de prueba no productivos.
-   Pruebas funcionales e integrales ejecutadas.
-   Integraciones en ambiente de prueba.
-   Defectos y limitaciones documentados.
-   Procedimiento de despliegue reproducible.

Staging validado no equivale a autorización para operar con documentos
tributarios reales.

------------------------------------------------------------------------

## 18. Riesgos y medidas de control

  -----------------------------------------------------------------------
  Riesgo                  Impacto                 Medida de control
  ----------------------- ----------------------- -----------------------
  El proveedor no soporta No se puede liberar     Validar soporte antes
  el documento tributario emisión electrónica.    de desarrollar la
  específico requerido.                           integración completa.

  Series o correlativos   Documentos inválidos o  Asignación
  duplicados.             inconsistentes.         transaccional y pruebas
                                                  concurrentes.

  Cálculo incorrecto de   Error tributario y      Validación de reglas y
  IGV o detracción.       financiero.             casos con responsable
                                                  competente.

  Mezcla de PEN y USD.    Reportes y saldos       Moneda explícita y
                          incorrectos.            reportes separados.

  Pago duplicado por      Saldo incorrecto.       Idempotencia y
  reintento.                                      restricciones.

  Pago parcial mal        Saldos inconsistentes.  Historial de
  aplicado.                                       aplicaciones y cálculo
                                                  backend.

  Documento y obligación  Cobranza duplicada.     Relación única e
  se duplican.                                    idempotencia en
                                                  emisión.

  Anulación elimina       Pérdida de              Estados y registros
  historial.              trazabilidad.           históricos, sin borrado
                                                  físico.

  Reglas de detracción no Cálculo erróneo.        Registrar datos
  confirmadas.                                    confirmados; no inferir
                                                  fórmula.

  Intentar liberar todo   MVP incompleto o        Priorizar circuito
  en cinco días.          inseguro.               principal y bloquear
                                                  funciones
                                                  condicionadas.

  Despliegue sin          Riesgo de pérdida de    Prueba de
  restauración probada.   datos.                  backup/restore antes de
                                                  producción.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 19. Validaciones pendientes del responsable del negocio

### Facturación

-   Empresas que emitirán cada tipo documental.
-   Tipo de documento requerido por cada empresa y operación.
-   Formato final de recibos internos.
-   Aprobación de los dos formatos de invoice.
-   Series y correlativos por emisor y documento.
-   Campos obligatorios por documento.
-   Tratamiento de IGV y detracción.
-   Reglas para notas de crédito y anulación.
-   Reglas de vencimiento.
-   Instrucciones particulares por cliente.
-   Mecanismo de envío y evidencia de envío.
-   Confirmación de proveedor, API, credenciales y ambiente.
-   Compatibilidad con el tipo documental específico requerido para
    telecomunicaciones.
-   Condiciones para pasar de pruebas a producción.

### Cobranza

-   Catálogo definitivo de medios de pago.
-   Si un pago puede aplicarse a más de una obligación.
-   Si se permiten anticipos o saldos a favor.
-   Regla para pagos en moneda distinta de la obligación.
-   Estados definitivos de obligación.
-   Tratamiento de pagos parciales.
-   Reglas de detracción y autodetracción.
-   Responsables y permisos de rendición.
-   Mecanismo de firma o visto bueno en el sistema web.
-   Campos y formato de los reportes de recaudación.

### Liberación

-   Objetivo del día 15: producción o staging validado.
-   Responsables de UAT.
-   Horario de despliegue.
-   Ventana de mantenimiento.
-   Responsable de restauración y contingencia.
-   Usuarios iniciales.
-   Procedimiento de soporte posterior a la liberación.

------------------------------------------------------------------------

## 20. Resumen ejecutivo del resultado esperado

Al finalizar el Sprint 3, Corporación ISONET debe contar con un circuito
integrado que conecte la información de clientes y servicios con la
generación de documentos y el posterior control de obligaciones y pagos.

El sistema debe generar recibos internos e invoices según formatos
aprobados, y habilitar facturación electrónica únicamente cuando el
proveedor soporte el documento requerido y las pruebas técnicas y
tributarias hayan sido aprobadas. Cada documento debe quedar relacionado
con su obligación de cobranza. Los pagos completos y parciales deben
actualizar los saldos sin perder el historial de movimientos.

El sprint también debe concluir con pruebas integrales de los módulos
desarrollados durante los tres sprints, controles de seguridad
multiempresa, respaldos verificados y un procedimiento de despliegue.

**El Sprint 3 no se considera exitoso por generar documentos visualmente
correctos o registrar pagos aislados. Se considera exitoso cuando el
ciclo documental y económico funciona de extremo a extremo, los importes
son consistentes, los movimientos son trazables, los permisos se
respetan y la versión supera los criterios de aceptación definidos para
producción o staging.**

------------------------------------------------------------------------

**Fin del informe --- Sprint 3: Facturación, cobranza, QA y liberación
del MVP web.**
