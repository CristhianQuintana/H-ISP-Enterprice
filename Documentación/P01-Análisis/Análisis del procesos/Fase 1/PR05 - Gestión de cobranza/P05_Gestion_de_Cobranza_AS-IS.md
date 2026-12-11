# P05 — Gestión de cobranza
## Informe técnico-funcional del proceso AS-IS

**Código:** P05  
**Nombre:** Gestión de cobranza  
**Tipo de documento:** Levantamiento técnico-funcional de proceso  
**Enfoque:** AS-IS (situación actual)  
**Versión:** 1.0  
**Base documental:** `DOCUMENTACION PARA SISTEMA.zip`, con revisión de los formatos de cobranza doméstica, recibos y facturas pendientes de pago.

---

## Criterio de elaboración

Este informe describe las operaciones de cobranza que pueden identificarse en los formatos revisados. Se consideran la cobranza doméstica, el seguimiento de pagos de clientes corporativos, el registro de medios y fechas de pago, el control de estados, las referencias a detracciones, los pagos parciales y la rendición de efectivo.

Los formatos contienen datos de facturación y cobranza en algunas de las mismas hojas. Para mantener la separación funcional acordada:

- La emisión de recibos, facturas electrónicas e invoices corresponde a P04 — Gestión de facturación y emisión de documentos.
- El registro y seguimiento de pagos, importes pendientes, cancelaciones, anulaciones, pagos parciales y rendición de recaudación se describe en P05.
- La gestión de detracciones se describe únicamente en función de los registros observados. No se atribuyen procedimientos tributarios que no estén documentados.

No se infieren actividades como llamadas de cobranza, notificaciones de mora, intereses, conciliación bancaria formal o suspensión automática por deuda, porque los documentos revisados no describen esos procedimientos.

## 1. Información general del proceso

| Campo | Descripción |
|---|---|
| Código | P05 |
| Nombre | Gestión de cobranza |
| Tipo | Proceso de negocio de primer nivel |
| Descripción | Comprende el registro y seguimiento de obligaciones de clientes, los pagos recibidos, los medios y fechas de pago, los estados de cancelación, los importes pendientes y el control de la recaudación. |
| Modalidades observadas | Cobranza doméstica y cobranza corporativa. |
| Otros conceptos registrados | Importes por equipos y configuración, además de referencias a detracciones en registros corporativos. |
| Estado del levantamiento | Documentado a partir de formatos de cobranza, recibos y facturas pendientes de pago. |

## 2. Objetivo

Describir cómo se registran y controlan actualmente los pagos y las obligaciones económicas de los clientes domésticos y corporativos, incluyendo la identificación del documento o periodo asociado, el importe, la fecha y el medio de pago, el estado de la obligación y la información relacionada con la recaudación.

El proceso también comprende los controles de entrega de efectivo y los resúmenes de recaudación que aparecen en los formatos domésticos, así como el seguimiento diferenciado de renta y detracción en los registros corporativos.

## 3. Alcance

### 3.1. Inicio

El alcance comienza con la existencia de un importe por cobrar asociado a un cliente, un periodo, un recibo, una factura u otro concepto registrado en los formatos.

En los registros domésticos, la obligación puede estar identificada mediante el código del cliente, periodo y precio. En los corporativos, aparece asociada a una empresa, cliente, tipo y número de documento, descripción, monto y vencimiento.

### 3.2. Finalización

El alcance documentado llega al registro del pago y su estado, y en la cobranza doméstica incluye los controles de recaudación y entrega de efectivo a gerencia que aparecen en los formatos.

Los archivos también muestran resúmenes de montos recaudados, pendientes y total facturado.

### 3.3. Operaciones comprendidas

- Control de obligaciones pendientes de clientes domésticos.
- Registro de fecha, medio e importe de pagos domésticos.
- Seguimiento de recibos y periodos domésticos.
- Control de pagos y estados de facturas corporativas.
- Registro de pagos mediante distintos medios.
- Registro de conceptos adicionales, como venta y configuración de equipos.
- Registro de pagos a cuenta y saldos descritos en observaciones.
- Seguimiento diferenciado de renta y detracción en documentos corporativos.
- Registro de referencias a anulaciones y notas de crédito en el control de facturas.
- Registro de quién realiza el pago en los controles mensuales de recibos.
- Control de entrega de efectivo a gerencia.
- Consolidación de montos recaudados, pendientes y total facturado.

### 3.4. Exclusiones

No forman parte de P05:

- Elaboración y emisión de recibos, facturas electrónicas e invoices: P04.
- Registro maestro de clientes: P01.
- Contratación y condiciones comerciales del servicio: P02.
- Instalación y conformidad técnica: P06.

Los documentos no acreditan procedimientos completos de cobranza prejudicial o judicial, gestión de morosidad, refinanciamiento, conciliación bancaria formal ni suspensión y reconexión por deuda. No se describen como parte del AS-IS.

## 4. Descripción general del proceso

La documentación muestra dos modalidades principales de cobranza.

En la modalidad doméstica, el archivo `FORMATO_COBRANZA DOMESTICA.xlsb`, hoja `2026`, contiene registros por cliente y periodo con código, nombre, ubicación, zona, precio, medio de pago, fecha de pago, monto, estado y observaciones. Se utilizan estados como `PENDIENTE` y `CANCELADO`. Entre los medios registrados aparecen `YAPE` y referencias a Yape recibido por una persona identificada en el propio registro.

El archivo `FORMATO_SISTEMA_RECIBOS_V1.0.xlsm`, hoja `CLIENTES`, también incluye fecha de pago, medio de pago, estado y tipo de pago. Las hojas `OCT 26` y `NOV 26` contienen controles mensuales de recibos con fecha de pago, persona que cancela, firma y visto bueno de entrega de efectivo a gerencia.

El formato doméstico incorpora además una hoja de resumen con monto recaudado, pendiente y total facturado, junto con referencias a personas, efectivo, Caja Huancayo y BCP COTAS.

En la modalidad corporativa, el archivo `FORMATO DE FACTURAS PENDIENTES DE PAGO.xlsb`, hoja `2026`, registra empresa, cliente, documento, monto, moneda, vencimiento, fecha de pago, medio de pago, estado, observaciones y campos relacionados con detracción. Se observan estados `PENDIENTE`, `CANCELADO` y `ANULADO`.

En algunos registros corporativos una misma factura aparece en líneas diferenciadas de `RENTA` y `DETRACCION`, con importes y estados registrados por separado. El archivo también contiene referencias a notas de crédito vinculadas a documentos anulados.

Los formatos evidencian el registro y control de pagos, pero no describen de manera completa cómo se contacta al cliente para cobrar, cómo se realizan recordatorios ni cómo se autoriza una acción frente a una deuda vencida.

## 5. Entradas

### 5.1. Información de clientes domésticos

- Código de cliente.
- Nombre del cliente.
- Plan.
- Ubicación.
- Zona.
- Periodo.
- Precio unitario.

La ubicación puede estar representada mediante una dirección o un enlace de Google Maps.

### 5.2. Información de recibos domésticos

En el formato del sistema de recibos aparecen:

- Número de recibo.
- Nombre y código del cliente.
- Fecha de emisión.
- Periodo.
- Plan.
- Dirección y zona.
- Fecha de vencimiento.
- Código y descripción del servicio.
- Precio.
- Deuda anterior.

La emisión del recibo corresponde a P04; estos datos se utilizan en P05 para identificar la obligación a la que se aplica el pago.

### 5.3. Información de clientes corporativos y documentos

- Empresa.
- Cliente.
- Dirección.
- Contacto.
- Ancho de banda.
- Descripción del concepto.
- Tipo de documento.
- Número de factura.
- Fecha de emisión.
- Periodo.
- Moneda.
- Monto.
- Fecha de vencimiento.

### 5.4. Información del pago

- Fecha de pago.
- Medio de pago.
- Monto recibido.
- Estado.
- Persona que cancela, cuando se registra.
- Observaciones.
- Visto bueno.
- Información de detracción y autodetracción, cuando corresponde.

### 5.5. Información de recaudación

- Periodo.
- Monto recaudado.
- Monto pendiente.
- Total facturado.
- Referencias a responsables o personas asociadas a la recaudación.
- Importes recibidos en efectivo.
- Referencias a Caja Huancayo y BCP COTAS.

## 6. Salidas

Los resultados y registros identificados en el proceso son:

### 6.1. Registro de cobranza doméstica

Registro por cliente y periodo con precio, fecha de pago, medio de pago, monto y estado.

### 6.2. Registro de pago de recibos

Información de pago asociada al número de recibo y al periodo correspondiente, incluyendo fecha, medio, estado y tipo de pago.

### 6.3. Registro de cobranza corporativa

Registro de facturas con sus fechas de vencimiento y pago, medio de pago, moneda, monto y estado.

### 6.4. Registro diferenciado de renta y detracción

Líneas de registro separadas para los conceptos de renta y detracción asociados a una misma factura, cuando así se encuentran consignados.

### 6.5. Registro de pagos parciales y saldos

Observaciones y líneas de cobranza que identifican un importe total, un pago a cuenta y un saldo pendiente para determinados conceptos.

### 6.6. Control de entrega de efectivo

Registro mensual que incluye persona que cancela, firma y visto bueno de entrega de efectivo a gerencia.

### 6.7. Resumen de recaudación

Consolidado con periodo, monto recaudado, pendiente y total facturado, además de referencias a efectivo y destinos o medios de recepción.

## 7. Subprocesos

A partir de las operaciones identificadas, el proceso se organiza en los siguientes subprocesos:

| Código | Nombre del subproceso | Evidencia principal |
|---|---|---|
| SP05.01 | Control de obligaciones pendientes | Hojas `2026` de cobranza doméstica y facturas pendientes. |
| SP05.02 | Registro de pagos de clientes domésticos | Hoja `2026` del formato de cobranza doméstica y hoja `CLIENTES` del sistema de recibos. |
| SP05.03 | Registro de pagos de clientes corporativos | Hoja `2026` del formato de facturas pendientes. |
| SP05.04 | Control de pagos parciales y conceptos adicionales | Registros de venta y configuración de equipos en cobranza doméstica. |
| SP05.05 | Control de detracciones | Líneas `DETRACCION` y campo `AUTO DETRACCION` del formato de facturas pendientes. |
| SP05.06 | Rendición y control de recaudación | Hojas `OCT 26` y `NOV 26` del sistema de recibos. |
| SP05.07 | Resumen de recaudación y caja | Hoja `Hoja1` del formato de cobranza doméstica. |

La agrupación es funcional y se basa en las operaciones observadas. No implica que cada subproceso sea una etapa independiente ni que exista un procedimiento formal completo para cada uno.

## 8. Descripción detallada de cada subproceso

### 8.1. SP05.01 — Control de obligaciones pendientes

Este subproceso comprende el seguimiento de importes que se encuentran registrados como pendientes de pago.

En la hoja `2026` del formato de cobranza doméstica se identifica al cliente mediante código y nombre, se registra el periodo, el precio unitario y el estado. Los registros muestran estados `PENDIENTE` y `CANCELADO`.

En el formato de facturas pendientes, el seguimiento corporativo incluye empresa, cliente, tipo y número de documento, descripción, moneda, monto y fecha de vencimiento. Se utilizan estados `PENDIENTE`, `CANCELADO` y `ANULADO`.

La información permite identificar obligaciones pendientes y distinguirlas de las que figuran canceladas o anuladas en el registro.

### 8.2. SP05.02 — Registro de pagos de clientes domésticos

El formato de cobranza doméstica registra por cliente y periodo:

- Medio de pago.
- Fecha de pago.
- Monto.
- Estado.
- Observaciones.

Entre los medios identificados aparecen `YAPE` y referencias como `YAPE SR. DAVID`. Los registros muestran pagos con distintos importes y fechas.

La hoja `CLIENTES` del sistema de recibos también contiene fecha de pago, medio de pago, estado y tipo de pago. De esta manera, el pago puede relacionarse con el recibo y periodo registrado.

En las hojas mensuales `OCT 26` y `NOV 26` aparecen además el nombre de quien cancela y su firma.

### 8.3. SP05.03 — Registro de pagos de clientes corporativos

La hoja `2026` del formato de facturas pendientes registra los datos de cada obligación corporativa y los datos del pago:

- Número y tipo de documento.
- Fecha de emisión.
- Periodo.
- Moneda.
- Monto.
- Fecha de vencimiento.
- Fecha de pago.
- Medio de pago.
- Estado.
- Observaciones.
- Visto bueno.

Entre los medios de pago registrados aparecen referencias a `BCP`, `BN` y denominaciones asociadas a personas, como `BCP SR. DAVID`.

Los registros muestran estados `PENDIENTE`, `CANCELADO` y `ANULADO`. También existen observaciones que explican determinados casos, como baja del servicio, solicitud de baja o referencia a una nota de crédito.

El formato evidencia el registro de pagos y estados, pero no describe un procedimiento de cobranza telefónica, notificación o escalamiento de deuda.

### 8.4. SP05.04 — Control de pagos parciales y conceptos adicionales

En el formato de cobranza doméstica se observan registros cuyo periodo o concepto figura como `EQUIPO`.

Un caso documentado corresponde a venta y configuración de equipos, con la siguiente información en observaciones:

- Monto total: S/ 246.00.
- Pago a cuenta: S/ 100.00.
- Pendiente: S/ 146.00.

El registro presenta dos líneas asociadas al mismo cliente y concepto, una por S/ 100.00 y otra por S/ 146.00. La segunda línea contiene una fecha de pago posterior y un importe de S/ 146.00.

Este ejemplo permite describir el registro de un importe total dividido en un pago a cuenta y un saldo. No permite establecer una regla general sobre cómo se registran todos los pagos parciales ni concluir, por sí solo, que todos los estados de esas líneas representen correctamente el saldo pendiente. Se conserva la información tal como aparece en el formato.

### 8.5. SP05.05 — Control de detracciones

En el formato de facturas pendientes aparecen registros con descripciones diferenciadas de `RENTA` y `DETRACCION`.

Una misma factura puede tener dos líneas de registro, cada una con su importe, fecha de vencimiento, fecha de pago, medio de pago y estado. También existe el campo `AUTO DETRACCION`.

En algunos registros se observan medios como `BN` para líneas de detracción y estados `CANCELADO`. El formato también contiene observaciones asociadas a importes de detracción.

Este subproceso comprende el registro y seguimiento de esa información. No se describe cómo se calcula, declara o paga tributariamente la detracción, porque el procedimiento no está desarrollado en los archivos revisados.

### 8.6. SP05.06 — Rendición y control de recaudación

Las hojas `OCT 26` y `NOV 26` del sistema de recibos contienen un control mensual que incluye:

- Número de recibo.
- Cliente.
- Dirección.
- Nodo.
- Periodo.
- Precio.
- Fecha de pago.
- Persona que cancela.
- Firma.
- Visto bueno de entrega de efectivo a gerencia.
- Observaciones.

La presencia de los campos de firma y visto bueno evidencia un control de la recaudación y de la entrega de efectivo a gerencia.

El formato no describe todos los pasos físicos de conteo, arqueo, traslado o recepción del dinero. Por ello, el informe se limita al control documental que efectivamente aparece.

### 8.7. SP05.07 — Resumen de recaudación y caja

La hoja `Hoja1` del formato de cobranza doméstica contiene un resumen con columnas:

- Periodo.
- Monto recaudado.
- Pendiente.
- Total facturado.

También presenta referencias a personas y a conceptos o destinos como efectivo, Caja Huancayo y BCP COTAS, además de una columna de total.

Este registro permite identificar una consolidación de importes por periodo y referencias a los medios o destinos de recepción. No se interpreta como evidencia suficiente de una conciliación bancaria formal.

## 9. Actividades

Las actividades identificables en los formatos son las siguientes:

### SP05.01 — Control de obligaciones pendientes
- Identificar al cliente y el periodo de la obligación.
- Identificar el recibo o factura asociado, cuando corresponde.
- Registrar el importe pendiente.
- Registrar el estado de la obligación.
- Consultar observaciones asociadas al registro.

### SP05.02 — Registro de pagos domésticos
- Registrar el medio de pago.
- Registrar la fecha de pago.
- Registrar el monto recibido.
- Registrar o actualizar el estado.
- Registrar observaciones del pago.
- Asociar el pago al cliente y periodo.
- Registrar quién cancela, cuando el formato lo contempla.

### SP05.03 — Registro de pagos corporativos
- Identificar la factura y el concepto.
- Registrar la fecha de pago.
- Registrar el medio de pago.
- Registrar el estado.
- Registrar observaciones.
- Registrar el visto bueno cuando aparece en el formato.

### SP05.04 — Control de pagos parciales y conceptos adicionales
- Registrar el concepto adicional.
- Registrar el importe total indicado.
- Registrar el pago a cuenta.
- Registrar el saldo indicado.
- Mantener las líneas de registro asociadas al concepto.

### SP05.05 — Control de detracciones
- Identificar la línea correspondiente a detracción.
- Registrar el importe.
- Registrar fecha y medio de pago cuando aparecen.
- Registrar el estado.
- Registrar la información de autodetracción cuando corresponde.

### SP05.06 — Rendición y control de recaudación
- Registrar quién realiza el pago.
- Registrar la fecha de pago.
- Consignar la firma en el control mensual.
- Registrar el visto bueno de entrega de efectivo a gerencia.

### SP05.07 — Resumen de recaudación y caja
- Registrar el periodo.
- Consolidar el monto recaudado.
- Registrar el monto pendiente.
- Registrar el total facturado.
- Registrar las referencias de importes por efectivo y destinos o medios de recepción.

## 10. Tareas

Las tareas concretas que pueden identificarse en los formatos son:

### 10.1. Cobranza doméstica
- Ubicar el registro del cliente mediante su código o nombre.
- Identificar el periodo.
- Consultar el precio unitario.
- Registrar el medio de pago.
- Registrar la fecha de pago.
- Registrar el monto recibido.
- Registrar el estado `PENDIENTE` o `CANCELADO`, según el registro.
- Añadir observaciones cuando corresponde.

### 10.2. Pago de recibos
- Identificar el número de recibo.
- Registrar la fecha de pago.
- Registrar el medio de pago.
- Registrar el estado.
- Registrar el tipo de pago.
- Registrar quién cancela en los controles mensuales, cuando corresponde.
- Consignar la firma en el control mensual.

### 10.3. Cobranza corporativa
- Identificar empresa y cliente.
- Identificar tipo y número de factura.
- Identificar si la línea corresponde a renta o detracción.
- Registrar la fecha de pago.
- Registrar el medio de pago.
- Registrar el estado.
- Registrar observaciones y visto bueno cuando corresponde.

### 10.4. Pagos parciales y conceptos adicionales
- Identificar el concepto adicional.
- Registrar el importe total.
- Registrar el pago a cuenta.
- Registrar el saldo indicado.
- Registrar los importes en las líneas correspondientes.

### 10.5. Rendición y resumen
- Registrar la persona que cancela.
- Registrar el visto bueno de entrega de efectivo a gerencia.
- Registrar el periodo del resumen.
- Consignar monto recaudado, pendiente y total facturado.
- Consignar los importes agrupados en las columnas disponibles.

No se agregan tareas de llamadas, envío de mensajes de cobranza, depósitos bancarios, arqueos o conciliaciones porque no están descritas en las fuentes.

## 11. Reglas de negocio

Las siguientes condiciones están respaldadas por los formatos revisados:

1. La cobranza doméstica se registra asociando cliente, periodo e importe.
2. En el formato de cobranza doméstica se utilizan los estados `PENDIENTE` y `CANCELADO`.
3. En el control corporativo de facturas se utilizan los estados `PENDIENTE`, `CANCELADO` y `ANULADO`.
4. El registro de pagos puede incluir fecha, medio e importe.
5. Los medios de pago se consignan mediante denominaciones como `YAPE`, `BCP` y `BN`, además de referencias a personas o cuentas.
6. El control mensual de recibos identifica a la persona que cancela y contiene un campo de firma.
7. El control mensual de recibos contiene un campo de visto bueno de entrega de efectivo a gerencia.
8. El formato de cobranza doméstica contempla importes y conceptos adicionales a la renta periódica, como equipos y configuración.
9. En un caso documentado, un concepto de equipos presenta monto total, pago a cuenta y saldo pendiente en observaciones.
10. En el registro corporativo, renta y detracción pueden figurar en líneas separadas asociadas a una misma factura.
11. El formato corporativo incluye el campo `AUTO DETRACCION`.
12. El resumen doméstico distingue monto recaudado, pendiente y total facturado.
13. Los registros de cobranza pueden incluir observaciones para explicar situaciones particulares.
14. La existencia de un estado `ANULADO` en el control corporativo distingue esos registros de los que figuran como pendientes o cancelados.

Estas reglas describen el uso observado de los formatos. No se extienden a procedimientos que no aparecen documentados.

## 12. Flujo operativo

Los formatos permiten reconstruir flujos parciales de registro. No describen un único flujo completo aplicable a todos los clientes.

### 12.1. Flujo de cobranza doméstica

1. Se identifica al cliente mediante su código o nombre.
2. Se identifica el periodo y el importe registrado.
3. Se consulta o registra el estado de la obligación.
4. Cuando se recibe el pago, se registra el medio de pago.
5. Se registra la fecha de pago.
6. Se registra el monto recibido.
7. Se consigna el estado correspondiente en el formato.
8. Cuando el control mensual lo contempla, se registra quién cancela y se consigna la firma.
9. El control mensual incluye el visto bueno de entrega de efectivo a gerencia.
10. La información puede reflejarse en el resumen de recaudación, pendiente y total facturado.

### 12.2. Flujo de cobranza corporativa

1. Se identifica la empresa y el cliente.
2. Se identifica el tipo y número de documento.
3. Se identifica el periodo, moneda, monto y vencimiento.
4. Se registra el concepto, que puede corresponder a renta o detracción.
5. Cuando se registra el pago, se consigna la fecha.
6. Se registra el medio de pago.
7. Se registra el estado correspondiente.
8. Se añaden observaciones y visto bueno cuando corresponde.

### 12.3. Flujo de pago parcial de concepto adicional

En el caso documentado de venta y configuración de equipos:

1. Se registra el concepto `EQUIPO`.
2. Se indica un monto total de S/ 246.00.
3. Se registra un pago a cuenta de S/ 100.00.
4. Se indica un saldo pendiente de S/ 146.00.
5. El formato contiene dos líneas asociadas al mismo concepto y cliente, por S/ 100.00 y S/ 146.00.

Este flujo describe el caso observado y no establece una regla general para todos los pagos parciales.

### 12.4. Flujo de rendición de efectivo

1. Se registra el pago en el control mensual.
2. Se consigna quién cancela.
3. Se registra la firma correspondiente.
4. El formato contempla un visto bueno de entrega de efectivo a gerencia.

No se cuenta con evidencia para detallar pasos adicionales de conteo, arqueo, depósito o conciliación.

## 13. Decisiones y condiciones

Las condiciones que aparecen en los registros son:

### 13.1. Estado de la obligación

En cobranza doméstica se observan `PENDIENTE` y `CANCELADO`. En el registro corporativo también aparece `ANULADO`.

### 13.2. Tipo de cliente y documento asociado

Los registros distinguen cobranza doméstica vinculada a periodos y recibos, y cobranza corporativa vinculada a facturas y documentos.

### 13.3. Medio de pago

El medio se registra mediante denominaciones específicas, como Yape, BCP o BN, y referencias a personas asociadas a la recepción del pago.

### 13.4. Concepto de cobranza

El importe puede corresponder a renta u otro concepto, como venta y configuración de equipos. En corporativos, renta y detracción pueden registrarse por separado.

### 13.5. Pago parcial

Existe un caso donde se distingue monto total, pago a cuenta y saldo pendiente. No se documenta un criterio general adicional para todos los casos.

### 13.6. Rendición de efectivo

El control mensual contiene campos para identificar quién cancela, su firma y el visto bueno de entrega de efectivo a gerencia.

### 13.7. Anulación de documentos corporativos

El registro corporativo contempla el estado `ANULADO` y observaciones que hacen referencia a notas de crédito y situaciones de baja del servicio o no renovación contractual.

## 14. Excepciones

Las situaciones particulares respaldadas por los registros son:

1. **Pagos pendientes:** registros domésticos y corporativos que permanecen con estado `PENDIENTE`.
2. **Documentos anulados:** registros corporativos con estado `ANULADO` y observaciones relacionadas con notas de crédito.
3. **Pagos parciales:** caso de venta y configuración de equipos con monto total, pago a cuenta y saldo pendiente.
4. **Conceptos extraordinarios:** cobranza de equipos y configuración, además de los importes periódicos.
5. **Detracción separada:** una factura puede tener líneas independientes para renta y detracción.
6. **Medios de pago identificados por persona:** aparecen referencias como `YAPE SR. DAVID` y `BCP SR. DAVID`.
7. **Observaciones de baja o no renovación:** existen registros corporativos donde se asocia la anulación con baja del servicio o falta de renovación del contrato.

No se incorporan como excepciones actuales los reclamos, promesas de pago, refinanciamientos, devoluciones, incobrabilidad o disputas, porque no están documentados en las fuentes revisadas.

## 15. Información y documentos utilizados

### 15.1. Formato de cobranza doméstica

**Archivo:** `FORMATO_COBRANZA DOMESTICA.xlsb`

| Hoja | Información identificada | Uso en P05 |
|---|---|---|
| `2026` | Código, cliente, plan, ubicación, zona, periodo, precio unitario, medio de pago, fecha de pago, monto, estado y observaciones. | Registro y seguimiento de cobranza doméstica. |
| `Hoja1` | Periodo, monto recaudado, pendiente, total facturado y referencias a personas, efectivo, Caja Huancayo, BCP COTAS y total. | Resumen de recaudación y caja. |
| `INSTALACION` | Cliente, servicio, fecha de instalación, precio de instalación, prorrateo, renta y observaciones. | Registro relacionado con conceptos de instalación; no contiene suficiente información para describir un flujo de cobranza independiente. |
| `CORTE` | Cliente, servicio, fecha de corte, renta y descripción. | Registro relacionado con cortes; no describe un procedimiento completo de cobranza. |
| `IPTV` | Cliente, cantidad de TV, fecha de activación, estado y descripción. | Registro de servicios IPTV; no demuestra por sí solo una operación de cobranza. |

### 15.2. Sistema de recibos

**Archivo:** `FORMATO_SISTEMA_RECIBOS_V1.0.xlsm`

| Hoja | Información identificada | Uso en P05 |
|---|---|---|
| `CLIENTES` | Número de recibo, cliente, código, emisión, periodo, plan, dirección, zona, vencimiento, concepto, precio, deuda anterior, fecha de pago, medio de pago, estado y tipo de pago. | Relaciona pagos con recibos y periodos. |
| `OCT 26` | Número de recibo, cliente, dirección, nodo, periodo, precio, fecha de pago, persona que cancela, firma, visto bueno de entrega de efectivo a gerencia y observaciones. | Control mensual de pagos y rendición. |
| `NOV 26` | Campos equivalentes al control mensual de octubre. | Control mensual de pagos y rendición. |
| `DESCRIPCION` | Código de servicio y precio unitario. | Referencia de conceptos; la administración del catálogo corresponde a P04. |
| `Recibo` | Plantilla de recibo interno. | Documento emitido; su generación corresponde a P04. |
| `CONVENIOS` | Cliente, activación, plan, dirección, zona, precio, estado y observaciones. | Información comercial relacionada; su gestión corresponde a P02/P04 según la operación. |

### 15.3. Formato de facturas pendientes de pago

**Archivo:** `FORMATO DE FACTURAS PENDIENTES DE PAGO.xlsb`

| Hoja | Información identificada | Uso en P05 |
|---|---|---|
| `2026` | Empresa, cliente, dirección, contacto, ancho de banda, descripción, tipo de documento, factura, emisión, periodo, moneda, monto, vencimiento, fecha de pago, medio de pago, estado, observación, visto bueno y autodetracción. | Seguimiento de pagos y estados de obligaciones corporativas. |
| `PROCESO DE FACTURACION` | Empresa, cliente, RUC, monto, instrucciones y estados mensuales de emisión y envío. | Seguimiento de emisión documental; corresponde principalmente a P04, no a cobranza. |

### 15.4. Relación con otros procesos

| Proceso | Relación con P05 |
|---|---|
| P01 — Gestión de clientes | Proporciona la identificación del cliente asociada a la obligación. |
| P02 — Gestión comercial y contractual del servicio | Proporciona condiciones comerciales y referencias de los servicios contratados. |
| P04 — Gestión de facturación y emisión de documentos | Genera recibos, facturas e invoices que sirven como documentos asociados a la cobranza. |
| P06 — Gestión de instalaciones y conformidad del servicio | Puede originar conceptos económicos asociados a instalaciones, según los registros correspondientes. |

---

## Delimitación final del proceso

P05 comprende el control de obligaciones pendientes, el registro de pagos domésticos y corporativos, el seguimiento de estados, los pagos parciales identificados, el control de detracciones registrado en los formatos, la rendición de efectivo y los resúmenes de recaudación.

La emisión de recibos, facturas electrónicas e invoices permanece en P04. En P05 se documenta el seguimiento económico posterior: fechas y medios de pago, importes recibidos, estados, pendientes y controles de recaudación.

El informe se limita a los campos, registros y casos observados. No incorpora procedimientos de cobranza telefónica, notificaciones, intereses, conciliación bancaria formal, refinanciamiento, gestión judicial ni suspensión automática por deuda, porque no se encuentran descritos en los documentos revisados.
