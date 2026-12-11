# P04 — Gestión de facturación y emisión de documentos
## Informe técnico-funcional del proceso AS-IS

**Código:** P04  
**Nombre:** Gestión de facturación y emisión de documentos  
**Tipo de documento:** Levantamiento técnico-funcional de proceso  
**Enfoque:** AS-IS (situación actual)  
**Versión:** 1.0  
**Base documental:** Archivos de `DOCUMENTACION PARA SISTEMA.zip` revisados durante el levantamiento.

---

## Criterio de elaboración

Este informe describe las operaciones de facturación y emisión de documentos que pueden identificarse en los formatos y ejemplos documentales disponibles. Se distinguen tres tipos de documentos observados: recibos internos domésticos, facturas electrónicas e invoices o documentos comerciales que indican que no son válidos para efectos tributarios.

El documento también describe el registro de conceptos y convenios, así como el seguimiento mensual de emisión y envío de documentos. No se incorporan procedimientos, autorizaciones, integraciones ni reglas que no estén respaldados por las fuentes.

La información de fecha de pago, medio de pago y estado de cancelación aparece en algunos formatos relacionados con facturación, pero corresponde funcionalmente al proceso P05 — Gestión de cobranza. En P04 se describe únicamente cuando es necesario explicar los campos del formato, sin atribuir a facturación la gestión de cobranza.

## 1. Información general del proceso

| Campo | Descripción |
|---|---|
| Código | P04 |
| Nombre | Gestión de facturación y emisión de documentos |
| Tipo | Proceso de negocio de primer nivel |
| Descripción | Comprende las operaciones identificadas de registro de información para facturación, emisión de recibos internos, facturas electrónicas e invoices comerciales, así como el seguimiento de la emisión y envío de dichos documentos. |
| Tipos de clientes observados | Domésticos y corporativos. |
| Empresas emisoras observadas | COTAS PERÚ S.A.C., ISONET PERÚ S.A.C. y MEGAS MAYORISTAS S.A.C., según los documentos de ejemplo. |
| Estado del levantamiento | Documentado a partir de formatos operativos y documentos emitidos de ejemplo. |

## 2. Objetivo

Describir cómo se registra la información relacionada con la facturación de los servicios y cómo se emiten y controlan los documentos identificados en la operación actual: recibos internos para clientes domésticos, facturas electrónicas y documentos comerciales tipo invoice.

El proceso también comprende el registro de conceptos y condiciones de facturación, así como el seguimiento mensual de la emisión y envío de documentos cuando este se encuentra registrado en los formatos disponibles.

## 3. Alcance

### 3.1. Inicio

El alcance documentado comienza con la disponibilidad y registro de la información necesaria para identificar al cliente, el servicio, el periodo, los conceptos y los importes que se consignan en los documentos emitidos.

En el caso del seguimiento corporativo, también se observan instrucciones y referencias a órdenes de servicio y actividades previas a la emisión.

### 3.2. Finalización

Para los documentos revisados, el alcance llega hasta la generación del documento y, cuando está registrado, el seguimiento de su envío al cliente.

El pago, la aplicación del pago y el control de saldos pendientes corresponden a P05 — Gestión de cobranza.

### 3.3. Operaciones comprendidas

- Registro de información utilizada para facturación.
- Consulta y utilización del catálogo de códigos de servicio y precios.
- Registro de convenios relacionados con clientes y condiciones de facturación.
- Registro y emisión de recibos internos domésticos.
- Emisión de facturas electrónicas.
- Emisión de invoices o documentos comerciales no válidos para efectos tributarios.
- Registro de periodos, conceptos, importes, moneda, tributos y vencimientos.
- Seguimiento mensual de la emisión y envío de documentos.
- Registro de referencias a órdenes de servicio y documentación requerida para determinados clientes.

### 3.4. Exclusiones

No forman parte de P04, aunque algunos de sus datos aparezcan en los mismos formatos:

- Registro maestro e identificación general del cliente: P01.
- Negociación y contratación del servicio: P02.
- Ejecución técnica de instalaciones y conformidad: P06.
- Registro y aplicación de pagos, control de cancelaciones, saldos pendientes y recaudación: P05.

No se describe un procedimiento de integración con SUNAT ni de aprobación tributaria porque los documentos revisados no acreditan esos procedimientos.

## 4. Descripción general del proceso

La documentación evidencia diferentes modalidades de emisión según el tipo de cliente y documento utilizado.

Para clientes domésticos, el archivo `FORMATO_SISTEMA_RECIBOS_V1.0.xlsm` contiene un registro de clientes y recibos, un catálogo de conceptos y una plantilla denominada `Recibo`. La información registrada en la hoja `CLIENTES` se utiliza en la plantilla para mostrar los datos del recibo. El ejemplo `898.pdf` muestra un recibo interno por un servicio de Internet correspondiente a un periodo mensual. El documento indica expresamente que no es válido para efectos tributarios.

Para clientes corporativos, los ejemplos disponibles muestran facturas electrónicas emitidas por COTAS PERÚ S.A.C. e ISONET PERÚ S.A.C., así como invoices comerciales emitidos por MEGAS MAYORISTAS S.A.C. Los documentos contienen información del emisor y receptor, descripción del servicio, periodo, importes, moneda y fechas de emisión y vencimiento. Las facturas electrónicas muestran además el IGV y la información de detracción cuando corresponde. Los invoices revisados indican que no son válidos para efectos tributarios y que sus precios no incluyen IGV.

El archivo `FORMATO DE FACTURAS PENDIENTES DE PAGO.xlsb` contiene un registro de documentos y una hoja denominada `PROCESO DE FACTURACION`, donde se realiza seguimiento mensual de la facturación y se consignan instrucciones específicas por cliente, tales como solicitar una orden de servicio, presentar documentación por mesa de partes o enviar el documento por WhatsApp.

Los formatos también incluyen datos de pago y estados de cancelación. Esos datos se reconocen como información relacionada con el ciclo de facturación, pero su gestión operativa se documenta en P05.

## 5. Entradas

### 5.1. Información del cliente

En los formatos y documentos aparecen:

- Nombre o razón social.
- Código de cliente.
- RUC o DNI, según el documento.
- Dirección.
- Zona o ubicación.
- Contacto.
- Empresa emisora del documento.

La gestión del registro maestro del cliente pertenece a P01. En P04 se utiliza la información necesaria para identificar al receptor del documento.

### 5.2. Información del servicio

- Plan o servicio contratado.
- Código del servicio.
- Descripción del concepto.
- Capacidad o ancho de banda, cuando corresponde.
- Dirección de prestación.
- Periodo del servicio.
- Cantidad.
- Precio unitario.
- Importe del concepto.

### 5.3. Información económica y tributaria

- Moneda.
- Valor de venta.
- IGV, cuando corresponde.
- Importe total.
- Información de detracción, cuando corresponde.
- Importe neto indicado en el documento.
- Fecha de emisión.
- Fecha de vencimiento.

### 5.4. Información y documentos asociados

- Catálogo de códigos de servicio y precios.
- Registro de convenios.
- Contrato u orden de servicio, cuando se hace referencia a ellos.
- Instrucciones específicas de facturación por cliente.
- Periodo mensual que se debe facturar.

No todos los documentos de entrada se utilizan en todas las modalidades de emisión.

## 6. Salidas

Los resultados documentales identificados son:

### 6.1. Recibo interno doméstico

Documento interno que consigna los datos del cliente, periodo, servicio, importe y vencimiento. El ejemplo revisado indica que no es válido para efectos tributarios.

### 6.2. Factura electrónica

Documento tributario emitido a un cliente. Los ejemplos incluyen datos del emisor y receptor, conceptos, valor de venta, IGV, total, moneda, vencimiento y detracción cuando corresponde.

### 6.3. Invoice o documento comercial

Documento comercial emitido al cliente, distinto de la factura electrónica. Los ejemplos revisados indican que no son válidos para efectos tributarios y que los precios no incluyen IGV.

### 6.4. Registro de seguimiento de facturación

Registro mensual donde se consignan referencias al proceso de facturación y estados de emisión y envío, como `FACTURADO Y ENVIADO`, `INVOICE ENVIADO` y `FACTURADO Y ENVIADO PRORRATEO`.

## 7. Subprocesos

A partir de las operaciones identificadas, el proceso se organiza en los siguientes subprocesos:

| Código | Nombre del subproceso | Evidencia principal |
|---|---|---|
| SP04.01 | Gestión de información para la facturación | Hojas `CLIENTES`, `DESCRIPCION`, `CONVENIOS` y formatos corporativos. |
| SP04.02 | Emisión de recibos internos | Hojas `CLIENTES` y `Recibo`; ejemplo `898.pdf`. |
| SP04.03 | Emisión de facturas electrónicas | Ejemplos `E001-1740 SATH AGOSTO.pdf` y `E001-1801 IESA - PORVENIR.pdf`. |
| SP04.04 | Emisión de invoices y documentos comerciales | Ejemplos `INVOICE NRO.045-2026...pdf` y `INVOICE NRO.046-2026...pdf`. |
| SP04.05 | Gestión de conceptos y convenios de facturación | Hojas `DESCRIPCION` y `CONVENIOS`. |
| SP04.06 | Seguimiento de emisión y envío de documentos | Hojas `2026` y `PROCESO DE FACTURACION` del archivo de facturas pendientes. |

La agrupación es funcional y se basa en las operaciones observadas. No implica que cada subproceso se ejecute como una etapa independiente ni que exista un único flujo común para todos los tipos de documentos.

## 8. Descripción detallada de cada subproceso

### 8.1. SP04.01 — Gestión de información para la facturación

Este subproceso comprende la información que se registra y utiliza para preparar los documentos emitidos.

En el formato de recibos domésticos, la hoja `CLIENTES` reúne datos del cliente, número de recibo, emisión, periodo, plan, dirección, zona, vencimiento, código de servicio, descripción y precio.

En el formato corporativo de facturas pendientes se registran empresa, cliente, dirección, contacto, ancho de banda, descripción, tipo de documento, número de factura, fecha de emisión, periodo, moneda, monto y vencimiento.

La información de identificación del cliente se origina en los registros de P01 y las condiciones del servicio se relacionan con P02. Este subproceso describe su utilización para la emisión documental, no el proceso original de registro del cliente o contratación.

### 8.2. SP04.02 — Emisión de recibos internos

La hoja `CLIENTES` del archivo `FORMATO_SISTEMA_RECIBOS_V1.0.xlsm` contiene los registros asociados a los recibos. La hoja `Recibo` funciona como plantilla y utiliza búsquedas sobre la información registrada en `CLIENTES` para mostrar los datos correspondientes.

El recibo presenta la identificación del cliente, periodo, vencimiento, servicio, descripción, precio e importe total. El ejemplo PDF `898.pdf` confirma el formato de recibo interno utilizado para un servicio doméstico.

El documento indica que no es válido para efectos tributarios. Por ello, el recibo se describe como documento interno de cobro y no como comprobante tributario.

En el archivo también aparecen campos de fecha de pago, medio de pago, estado y tipo de pago. Su actualización y control corresponden a P05 y no se consideran actividades propias de emisión.

### 8.3. SP04.03 — Emisión de facturas electrónicas

Los ejemplos de facturas electrónicas permiten identificar la información que se consigna en estos documentos:

- Identificación del emisor y receptor.
- Serie y número.
- Fecha de emisión.
- Moneda.
- Descripción del servicio.
- Periodo facturado.
- Valor de venta.
- IGV.
- Importe total.
- Condición de crédito y vencimiento.
- Información de detracción, cuando corresponde.

La factura E001-1740 de ISONET PERÚ S.A.C. documenta un servicio de Internet dedicado simétrico de 400/400 Mbps, facturado en soles por el periodo agosto de 2026.

La factura E001-1801 de COTAS PERÚ S.A.C. documenta un servicio de contingencia de Internet satelital para IESA S.A., facturado en dólares y con un periodo de servicio que comprende fechas de diciembre de 2025 y enero de 2026.

Los documentos permiten describir el contenido de las facturas emitidas, pero no muestran el procedimiento técnico utilizado para generarlas, transmitirlas o validarlas ante SUNAT.

### 8.4. SP04.04 — Emisión de invoices y documentos comerciales

Los ejemplos de MEGAS MAYORISTAS S.A.C. muestran documentos comerciales denominados `INVOICE`.

El Invoice 045-2026 presenta un servicio de Internet por fibra óptica de 100 Mbps, un periodo mensual, un importe de S/ 600 y fechas de emisión y vencimiento.

El Invoice 046-2026 presenta dos conceptos: Internet dedicado por fibra óptica y transporte, con un total de S/ 4,500.

Ambos documentos indican que no son válidos para efectos tributarios y que los precios no incluyen IGV.

Estos documentos se describen de manera diferenciada de las facturas electrónicas y de los recibos internos.

### 8.5. SP04.05 — Gestión de conceptos y convenios de facturación

La hoja `DESCRIPCION` contiene códigos de servicio y precios unitarios que sirven como referencia para los conceptos de los recibos.

La hoja `CONVENIOS` contiene nombre y código de cliente, fecha de activación, plan, dirección, zona, precio unitario, estado y observaciones.

Estos registros permiten identificar condiciones particulares asociadas a determinados clientes y su relación con la información de facturación. Los archivos no describen un procedimiento de negociación, aprobación o modificación de convenios; por tanto, no se incorpora uno.

### 8.6. SP04.06 — Seguimiento de emisión y envío de documentos

La hoja `PROCESO DE FACTURACION` contiene información de empresa, cliente, RUC, tipo de documento, monto y seguimiento en columnas mensuales desde junio de 2025 hasta noviembre de 2026.

En las observaciones se registran instrucciones operativas específicas por cliente. Entre las evidencias se encuentran:

- Solicitar una orden de servicio a Logística el día 26 del mes.
- Una vez firmada, presentar carta, factura y carta de autorización por mesa de partes.
- Facturar el día 1 del mes y enviar el documento por WhatsApp.
- Facturar el día 20 del mes y enviar por WhatsApp.

En el seguimiento mensual se utilizan estados como `FACTURADO Y ENVIADO`, `INVOICE ENVIADO` y `FACTURADO Y ENVIADO PRORRATEO`.

La hoja `2026` registra también número de factura, fecha de emisión, periodo, moneda, monto, vencimiento y otros datos asociados. La fecha de pago, medio de pago y estado de cancelación que aparecen allí se relacionan con P05.

## 9. Actividades

Las actividades identificables a partir de los formatos y documentos son:

### SP04.01 — Gestión de información para la facturación
- Registrar o disponer de la información del cliente que se consigna en el documento.
- Identificar la empresa emisora.
- Identificar el servicio y periodo.
- Registrar los conceptos e importes correspondientes.
- Consignar moneda y fechas del documento.

### SP04.02 — Emisión de recibos internos
- Registrar los datos del recibo en la hoja `CLIENTES`.
- Asociar el código y descripción del servicio.
- Consignar el precio y periodo.
- Utilizar la plantilla `Recibo` para presentar el documento.

### SP04.03 — Emisión de facturas electrónicas
- Consignar la información del emisor y receptor.
- Consignar serie, número y fecha.
- Registrar los conceptos y periodos facturados.
- Consignar valor de venta, IGV y total.
- Consignar moneda y vencimiento.
- Mostrar información de detracción cuando corresponda.

### SP04.04 — Emisión de invoices y documentos comerciales
- Consignar la información del cliente y del servicio.
- Registrar uno o varios conceptos.
- Consignar los importes y el periodo.
- Registrar las fechas de emisión y vencimiento.
- Identificar el documento como no válido para efectos tributarios, según los ejemplos.

### SP04.05 — Gestión de conceptos y convenios de facturación
- Registrar códigos y descripciones de conceptos.
- Registrar precios unitarios de referencia.
- Registrar la información de convenios asociada a clientes.

### SP04.06 — Seguimiento de emisión y envío
- Registrar las instrucciones de facturación por cliente.
- Registrar el seguimiento por periodo mensual.
- Registrar el estado de emisión y envío.
- Registrar referencias a la documentación requerida para determinados clientes.

Las actividades anteriores describen operaciones observadas en los formatos. No establecen una secuencia universal ni asignan responsables definitivos.

## 10. Tareas

Las tareas que pueden identificarse en los registros son las siguientes:

### 10.1. Información para facturación
- Identificar al cliente.
- Identificar la empresa emisora.
- Consignar el código de cliente cuando corresponda.
- Registrar el periodo del servicio.
- Identificar el plan o servicio.
- Seleccionar o consignar el código de servicio.
- Registrar la descripción del concepto.
- Consignar cantidad y precio, cuando corresponda.
- Registrar moneda, fecha de emisión y vencimiento.

### 10.2. Recibos internos
- Asignar o registrar el número de recibo.
- Registrar nombre y código del cliente.
- Registrar fecha de emisión.
- Registrar periodo.
- Registrar plan y dirección.
- Registrar fecha de vencimiento.
- Registrar código y descripción del servicio.
- Consignar precio e importe.
- Presentar el recibo mediante la plantilla correspondiente.

### 10.3. Facturas electrónicas
- Consignar razón social y datos del receptor.
- Registrar serie y número de factura.
- Registrar fecha de emisión.
- Consignar descripción del servicio y periodo.
- Registrar valor de venta.
- Consignar IGV y total.
- Registrar moneda y vencimiento.
- Consignar la información de detracción que aparece en el documento.

### 10.4. Invoices comerciales
- Identificar al cliente.
- Registrar el periodo facturado.
- Describir cada concepto.
- Registrar el importe de cada concepto.
- Consignar el total.
- Registrar fecha de emisión y vencimiento.
- Consignar la indicación de que el documento no es válido para efectos tributarios y que el precio no incluye IGV, según los ejemplos.

### 10.5. Seguimiento de emisión y envío
- Registrar la instrucción particular del cliente.
- Registrar el periodo mensual correspondiente.
- Consignar el estado de emisión.
- Consignar el estado de envío.
- Registrar referencias a la orden de servicio y documentación requerida, cuando corresponda.

No se incorporan tareas de autorización, firma, transmisión electrónica o validación tributaria que no estén descritas por las fuentes.

## 11. Reglas de negocio

Las siguientes condiciones se encuentran respaldadas por los formatos o documentos revisados:

1. Se utilizan distintos tipos de documentos: recibos internos, facturas electrónicas e invoices comerciales.
2. El recibo doméstico de ejemplo indica expresamente que no es válido para efectos tributarios.
3. Los invoices comerciales revisados indican que no son válidos para efectos tributarios y que sus precios no incluyen IGV.
4. Las facturas electrónicas de ejemplo consignan valor de venta, IGV y total.
5. Los documentos pueden expresarse en distintas monedas; los ejemplos incluyen soles y dólares estadounidenses.
6. Los documentos corresponden a periodos de prestación de servicios que se identifican en el propio documento.
7. En las facturas electrónicas revisadas se consigna información de detracción cuando corresponde.
8. Los recibos utilizan códigos de servicio y precios que se encuentran registrados en la hoja `DESCRIPCION`.
9. Existen condiciones particulares de clientes registradas en la hoja `CONVENIOS`.
10. El seguimiento mensual de facturación registra estados de emisión y envío.
11. Las instrucciones de facturación pueden variar por cliente, según las anotaciones de `PROCESO DE FACTURACION`.
12. Una factura puede aparecer en más de una línea del registro, por ejemplo, con conceptos de renta y detracción diferenciados. Cada línea presenta su propio importe y estado en el formato.

Estas reglas describen lo que se observa en los documentos. No se extrapolan a todos los clientes o empresas cuando la evidencia solo corresponde a ejemplos específicos.

## 12. Flujo operativo

La documentación permite representar los siguientes flujos parciales. No existe evidencia suficiente para afirmar que todos los documentos siguen una única secuencia.

### 12.1. Flujo documentado de recibos internos

1. Se dispone de la información del cliente y del servicio.
2. Se registra la información del recibo en la hoja `CLIENTES`.
3. Se consignan periodo, vencimiento, concepto y precio.
4. La plantilla `Recibo` utiliza la información registrada para presentar el documento.
5. Se obtiene el recibo interno para el cliente.

### 12.2. Flujo documentado de facturación corporativa y seguimiento

1. Se identifica la empresa, cliente, tipo de documento, monto y periodo.
2. Se consideran las instrucciones particulares registradas para el cliente.
3. Cuando corresponde, se solicita una orden de servicio.
4. En los casos documentados, una vez firmada la orden, se presenta la documentación indicada por mesa de partes.
5. Se emite el documento correspondiente según el registro o ejemplo disponible.
6. Se envía el documento por el medio indicado en las instrucciones, como WhatsApp.
7. Se registra el estado de emisión y envío en el seguimiento mensual.

La secuencia anterior consolida instrucciones observadas en la hoja `PROCESO DE FACTURACION`; no implica que todos los clientes sigan exactamente los mismos pasos.

### 12.3. Flujo de emisión de facturas electrónicas e invoices

Los PDF permiten identificar el resultado documental y los datos que se consignan, pero no muestran de manera suficiente los pasos internos utilizados para generar cada documento. Por ello, no se representa un flujo técnico de emisión o transmisión que no esté acreditado.

## 13. Decisiones y condiciones

Las distinciones documentadas en el proceso son:

### 13.1. Tipo de documento
En los ejemplos se distinguen:
- Recibo interno.
- Factura electrónica.
- Invoice comercial.

Cada tipo presenta características y contenido diferentes.

### 13.2. Moneda
Los documentos revisados muestran importes en soles y dólares estadounidenses. La moneda se consigna en el documento correspondiente.

### 13.3. Conceptos facturados
Los documentos pueden presentar uno o varios conceptos. El Invoice 046-2026, por ejemplo, presenta Internet dedicado y transporte como conceptos separados.

### 13.4. Detracción
Las facturas electrónicas de ejemplo contienen información de detracción. El registro de facturas también incluye descripciones como `RENTA` y `DETRACCION`.

### 13.5. Instrucciones particulares de emisión y envío
La hoja `PROCESO DE FACTURACION` contiene instrucciones que varían según el cliente, incluyendo fechas de facturación, solicitud de orden de servicio, presentación por mesa de partes y envío por WhatsApp.

### 13.6. Estado de emisión y envío
El seguimiento utiliza diferentes estados, entre ellos `FACTURADO Y ENVIADO`, `INVOICE ENVIADO` y `FACTURADO Y ENVIADO PRORRATEO`.

## 14. Excepciones

Las situaciones particulares que aparecen en los documentos son:

1. **Facturación con varios conceptos:** el Invoice 046-2026 contiene Internet dedicado y transporte como líneas diferenciadas.
2. **Facturación en moneda extranjera:** la factura E001-1801 está emitida en dólares estadounidenses.
3. **Detracción:** las facturas electrónicas y el registro de facturas contienen información relacionada con detracciones.
4. **Prorrateo:** el seguimiento mensual incluye el estado `FACTURADO Y ENVIADO PRORRATEO`.
5. **Requisito de orden de servicio:** para determinados clientes se registra la solicitud de una orden de servicio antes de continuar con la presentación documental.
6. **Presentación por mesa de partes:** existen instrucciones de presentar carta, factura y carta de autorización por este medio.
7. **Envío por WhatsApp:** se registran instrucciones de envío de documentos mediante este canal.

Estas situaciones se documentan como casos observados, no como un catálogo exhaustivo de excepciones aplicable a todos los clientes.

## 15. Información y documentos utilizados

### 15.1. Formato del sistema de recibos

**Archivo:** `FORMATO_SISTEMA_RECIBOS_V1.0.xlsm`

| Hoja | Información identificada | Uso en P04 |
|---|---|---|
| `DESCRIPCION` | Códigos de servicio y precios unitarios. | Catálogo de conceptos y precios de referencia. |
| `CLIENTES` | Número de recibo, cliente, código, emisión, periodo, plan, dirección, zona, vencimiento, código de servicio, descripción, precio y observaciones. | Registro de información para los recibos. |
| `Recibo` | Plantilla que utiliza búsquedas sobre la hoja `CLIENTES`; muestra datos del recibo y total en letras. | Presentación del recibo interno. |
| `CONVENIOS` | Cliente, fecha de activación, plan, dirección, zona, precio, estado y observaciones. | Registro de condiciones particulares relacionadas con la facturación. |
| `OCT 26` y `NOV 26` | Control mensual de recibos, periodo, precio, fecha de pago, persona que cancela, firma, visto bueno y observaciones. | Contienen información de emisión y también de cobranza; los datos de recaudación corresponden a P05. |

### 15.2. Formato de facturas pendientes de pago

**Archivo:** `FORMATO DE FACTURAS PENDIENTES DE PAGO.xlsb`

| Hoja | Información identificada | Uso en P04 |
|---|---|---|
| `2026` | Empresa, cliente, dirección, contacto, ancho de banda, descripción, tipo de documento, factura, emisión, periodo, moneda, monto, vencimiento, pago, medio de pago, estado, observación, visto bueno y autodetracción. | Registro de información de facturación. Los datos de pago y cancelación se relacionan con P05. |
| `PROCESO DE FACTURACION` | Empresa, cliente, RUC, tipo de documento, monto, instrucciones y columnas mensuales desde junio de 2025 hasta noviembre de 2026. | Seguimiento de emisión y envío de documentos. |

### 15.3. Documentos de ejemplo

| Archivo | Información que aporta |
|---|---|
| `898.pdf` | Ejemplo de recibo interno doméstico, con identificación del cliente, periodo, concepto, importe y vencimiento. |
| `E001-1740 SATH AGOSTO.pdf` | Ejemplo de factura electrónica emitida por ISONET PERÚ S.A.C., en soles, con IGV y detracción. |
| `E001-1801 IESA - PORVENIR.pdf` | Ejemplo de factura electrónica emitida por COTAS PERÚ S.A.C., en dólares, con IGV y detracción. |
| `INVOICE NRO.045-2026 CLEVER SANABRIA BALBIN - NOVIEMBRE.pdf` | Ejemplo de invoice comercial por servicio de Internet de 100 Mbps. |
| `INVOICE NRO.046-2026 WII MAXX - NOVIEMBRE.pdf` | Ejemplo de invoice comercial con dos conceptos: Internet dedicado y transporte. |

### 15.4. Relación con otros procesos

| Proceso | Relación con P04 |
|---|---|
| P01 — Gestión de clientes | Proporciona la información de identificación del cliente utilizada en los documentos. |
| P02 — Gestión comercial y contractual del servicio | Proporciona las condiciones del servicio y referencias contractuales utilizadas para facturar. |
| P05 — Gestión de cobranza | Recibe la información del documento emitido para registrar y controlar pagos, detracciones pagadas, cancelaciones y saldos. |
| P06 — Gestión de instalaciones y conformidad del servicio | El acta de conformidad puede relacionarse con el inicio de facturación según la fecha indicada en el documento. |

---

## Delimitación final del proceso

P04 comprende las operaciones documentadas de preparación de información, emisión de recibos internos, emisión de facturas electrónicas, emisión de invoices comerciales y seguimiento de emisión y envío.

Los recibos internos, las facturas electrónicas y los invoices comerciales se mantienen diferenciados porque los documentos revisados muestran características y finalidades distintas.

El registro de pagos, la aplicación de pagos, la recaudación y el control de saldos corresponden a P05 — Gestión de cobranza, aunque algunos de esos campos aparezcan en los formatos utilizados para facturación.

El informe no incorpora procedimientos técnicos de emisión electrónica, integración con SUNAT, autorizaciones, anulaciones, notas de crédito o débito ni otros procedimientos que no se encuentren descritos en la documentación revisada.
