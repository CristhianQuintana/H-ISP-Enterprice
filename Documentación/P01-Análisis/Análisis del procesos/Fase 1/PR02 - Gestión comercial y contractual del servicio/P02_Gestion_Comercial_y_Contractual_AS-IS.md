# P02 — Gestión comercial y contractual del servicio

**Tipo de documento:** Informe técnico-funcional de levantamiento AS-IS  
**Organización:** COTAS PERÚ S.A.C. y empresas relacionadas reflejadas en los registros  
**Código del proceso:** P02  
**Versión:** 1.0  
**Estado:** Documentación del estado actual basada en los formatos disponibles

---

## 1. Información general del proceso

| Campo | Descripción |
|---|---|
| Código | P02 |
| Nombre | Gestión comercial y contractual del servicio |
| Tipo | Proceso de negocio |
| Descripción | Comprende el registro y mantenimiento de la información comercial y contractual asociada a los servicios proporcionados a clientes corporativos y domésticos. Incluye las características del servicio, condiciones económicas, documentos contractuales, vigencia, equipos asociados y anotaciones de modificaciones o cambios de situación. |
| Fuentes principales | Registro corporativo y registro doméstico de clientes. |
| Fuentes relacionadas | Acta de conformidad e instalación del servicio, como documento relacionado con la prestación contratada. |

El proceso se identifica principalmente en los campos comerciales y contractuales de los formatos de registro. Estos formatos reúnen información del cliente, del servicio, de las condiciones económicas, de la documentación contractual y de la situación del servicio.

Los registros corporativos están organizados en hojas correspondientes a MEGAS, ISONET, COTAS e ISONET CORP. El registro doméstico utiliza una hoja denominada `BD_26`. Los campos no son idénticos en todas las hojas: existen variaciones en la denominación y disponibilidad de algunos datos.

## 2. Objetivo

Describir cómo se registra y mantiene actualmente la información comercial y contractual de los servicios de telecomunicaciones proporcionados a los clientes, considerando las condiciones del servicio, precios, documentos contractuales, vigencia, equipos asociados y cambios que quedan anotados en los registros.

## 3. Alcance

### 3.1. Inicio del proceso

Para efectos de este levantamiento documental, el proceso comienza con la disponibilidad de información comercial y contractual de un servicio que debe quedar registrada en los formatos utilizados por la empresa.

Los archivos permiten observar el resultado registrado, pero no describen de manera completa cómo se origina una oportunidad comercial, cómo se recibe una solicitud, cómo se negocia una propuesta ni cómo se prepara y formaliza inicialmente un contrato.

### 3.2. Fin del proceso

El alcance documental llega al registro de la vigencia y situación del servicio, incluyendo datos de activación, vencimiento, desactivación y estado de recojo de equipos cuando estos campos se encuentran consignados.

Los formatos no contienen un procedimiento integral de terminación contractual, liquidación, cierre comercial o devolución física de equipos; únicamente muestran datos y anotaciones relacionadas con algunas de esas situaciones.

### 3.3. Operaciones comprendidas

- Registro de las características comerciales del servicio.
- Registro de capacidad, tipo y tecnología del servicio.
- Registro de precios, moneda y convenio.
- Registro de contratos, órdenes de servicio y referencias documentales.
- Registro de fechas y periodos de vigencia.
- Registro de modalidad y descripción de equipos asociados.
- Registro de modificaciones comerciales o contractuales anotadas.
- Registro de activación, estado y desactivación del servicio.
- Registro del estado de recojo de equipos, cuando corresponde.

### 3.4. Delimitación con otros procesos

| Proceso | Relación con P02 | Delimitación |
|---|---|---|
| P01 — Gestión de clientes | Proporciona la identificación del cliente y sus datos generales. | El mantenimiento de la ficha de identificación del cliente corresponde a P01. |
| P02 — Gestión comercial y contractual | Registra las condiciones comerciales y contractuales del servicio. | Es el objeto de este informe. |
| P04 — Gestión de facturación y emisión de documentos | Utiliza información comercial como cliente, servicio, periodo, moneda y precio. | La emisión de recibos, invoices y facturas se documenta en P04. |
| P05 — Gestión de cobranza | Se relaciona con los importes y condiciones económicas del servicio. | El seguimiento de obligaciones, pagos y saldos se documenta en P05. |
| P06 — Gestión de instalaciones y conformidad | Se relaciona con la instalación, equipos y acta de conformidad. | La ejecución técnica de instalación y la conformidad se documentan en P06. |

## 4. Descripción general del proceso

La información comercial y contractual se conserva en formatos de hoja de cálculo. En el caso corporativo, los registros se distribuyen en hojas identificadas como `BD-MEGAS`, `BD-ISONET`, `BD-COTAS` y `BD-ISONET CORP`. En el caso doméstico, la información se encuentra en `BD_26`.

Cada registro asocia un cliente con un servicio y contiene campos comerciales y contractuales. Entre ellos se encuentran el tipo de servicio, capacidad o ancho de banda, convenio, tipo de documento, moneda, precio de instalación, precio de renta, empresa prestadora, número de contrato, fechas contractuales, modalidad de entrega de equipos, nodo, fecha de activación, estado y fecha de desactivación.

Los registros también incluyen un campo de observaciones donde se consignan anotaciones sobre condiciones particulares, cambios de capacidad, cambios de renta, traslados, instrucciones relacionadas con documentación y otras referencias vinculadas al servicio.

La estructura de las hojas presenta diferencias. Por ejemplo, la hoja de ISONET incorpora campos específicos para longitud y latitud de la dirección de instalación, fecha de contrato y/o OS y tiempo de vigencia en meses. Otras hojas registran la fecha de contrato y la cantidad de meses o días de contrato mediante columnas diferentes.

En los registros domésticos se incluyen, además, campos como técnico-instalador e IPTV. Estos datos se consignan en la misma ficha, aunque la ejecución de la instalación pertenece al proceso P06 y la operación del servicio IPTV no se desarrolla como procedimiento independiente en este informe.

## 5. Entradas

Las entradas identificables en los formatos son las siguientes:

### 5.1. Identificación y vinculación del cliente

- Código de cliente.
- Razón social o nombre del cliente.
- RUC o DNI.
- Empresa prestadora asociada.
- Dirección de facturación.
- Dirección de instalación.
- Zona, distrito, provincia y departamento.
- Datos de contacto consignados en el registro.

Estos datos permiten relacionar la condición comercial y contractual con un cliente y una ubicación. La administración integral de la ficha del cliente corresponde a P01.

### 5.2. Información del servicio

- Servicio contratado o registrado.
- Tipo de servicio.
- Tecnología o medio de prestación consignado.
- Capacidad o ancho de banda.
- Nodo asociado.
- En el registro ISONET, coordenadas de la dirección de instalación cuando están disponibles.

### 5.3. Información comercial y económica

- Convenio.
- Tipo de documento.
- Moneda.
- Precio de instalación.
- Precio de renta.
- Observaciones con condiciones económicas particulares.

### 5.4. Información contractual

- Número de contrato.
- Fecha de contrato.
- Fecha de contrato y/o de orden de servicio, según la hoja.
- Número o referencia de orden de servicio.
- Tiempo de vigencia o cantidad de meses/días.
- Fecha de vencimiento del contrato.
- Referencias a documentos contractuales en observaciones.

### 5.5. Información de equipos

- Modalidad de entrega de equipos.
- Descripción de equipos.
- Referencia a guía de remisión, acta u otro documento, cuando se consigna.
- Estado de recojo de equipos.

### 5.6. Información de situación del servicio

- Fecha de activación.
- Estado.
- Fecha de desactivación.
- Observaciones relacionadas con el estado o cambios del servicio.

## 6. Salidas

Los resultados que pueden identificarse directamente en los formatos son registros y datos mantenidos en las hojas de cálculo:

- Ficha comercial y contractual del servicio asociada al cliente.
- Registro de las características y capacidad del servicio.
- Registro de los precios de instalación y renta, moneda y convenio.
- Registro del contrato, orden de servicio o referencia documental.
- Registro de la vigencia y fecha de vencimiento.
- Registro de equipos asociados y modalidad de entrega.
- Anotaciones de modificaciones comerciales o contractuales.
- Registro de fecha de activación, estado y fecha de desactivación.
- Registro del estado de recojo de equipos.

Los formatos revisados no permiten afirmar que el proceso genere, por sí mismo, un contrato firmado, una propuesta comercial aprobada o una orden de servicio emitida. Esos documentos aparecen como referencias o datos registrados, no como productos cuyo procedimiento de elaboración esté descrito en las fuentes.

## 7. Subprocesos

Para organizar las operaciones que sí aparecen en los documentos, el proceso se estructura en los siguientes subprocesos de levantamiento:

| Código | Nombre del subproceso | Contenido identificado |
|---|---|---|
| SP02.01 | Registro de condiciones comerciales del servicio | Identificación del servicio, tipo, tecnología, capacidad, convenio y empresa prestadora. |
| SP02.02 | Registro de contratación y documentación contractual | Número y fecha de contrato, órdenes de servicio, tipo de documento y vigencia. |
| SP02.03 | Registro de condiciones económicas | Moneda, precio de instalación, precio de renta y anotaciones económicas. |
| SP02.04 | Registro de equipos asociados al servicio | Modalidad de entrega, descripción de equipos y referencias documentales. |
| SP02.05 | Registro de modificaciones comerciales y contractuales | Anotaciones de cambios de capacidad, renta, ubicación y referencias a anexos u otras modificaciones. |
| SP02.06 | Control de vigencia y situación del servicio | Fecha de activación, estado, vencimiento, desactivación y estado de recojo de equipos. |

Esta división es una organización funcional de los datos y operaciones observados. No implica que cada subproceso opere como un procedimiento independiente ni que exista un flujo formal documentado para cada uno.

## 8. Descripción detallada de los subprocesos

### 8.1. SP02.01 — Registro de condiciones comerciales del servicio

Este subproceso comprende el registro de las características comerciales que identifican el servicio asociado a un cliente.

En las hojas corporativas se consignan campos como `SERVICIO`, `TIPO_SERVICIO`, `CAPACIDAD_ANCHO DE BANDA`, `CONVENIO`, `EMPRESA` y `NODO`. En el formato doméstico aparecen campos equivalentes o relacionados, además de la identificación de la empresa prestadora.

Los registros muestran servicios empresariales y domésticos, distintos tipos de conectividad y capacidades específicas. Entre las denominaciones observadas se encuentran fibra óptica (FO), Internet satelital, Internet y telefonía, así como servicios descritos con capacidades simétricas o asimétricas.

La información de este subproceso permite identificar qué servicio y capacidad se encuentran registrados para el cliente. No se documenta aquí el diseño técnico de la solución ni la evaluación de factibilidad de red.

**Información registrada:**

- Cliente y código asociado.
- Empresa prestadora.
- Servicio.
- Tipo de servicio o tecnología.
- Capacidad o ancho de banda.
- Convenio.
- Nodo.
- Ubicación de instalación vinculada al servicio.

### 8.2. SP02.02 — Registro de contratación y documentación contractual

Este subproceso comprende el registro de los datos que identifican el instrumento contractual o documento relacionado con la prestación del servicio.

Los formatos corporativos muestran números de contrato, fechas de contrato, referencias a órdenes de servicio y fechas de vencimiento. En la hoja de ISONET existe un campo denominado `FECHA_CONTRATO Y/O OS` y otro para `TIEMPO DE VIGENCIA (Meses)`. En otras hojas, la fecha de contrato y la cantidad de meses o días de contrato aparecen en columnas separadas.

En los registros se observan distintas denominaciones documentales, entre ellas contratos numerados, contratos civiles, órdenes de servicio y referencias como anexos. Los campos y ejemplos no son uniformes entre todas las hojas.

En el registro doméstico se consignan número de contrato, fecha de contrato y fecha de vencimiento. El tipo de documento comercial también se registra, por ejemplo, como recibo en determinados registros domésticos y factura en registros corporativos.

**Información registrada:**

- Número o identificación del contrato.
- Fecha del contrato.
- Número o referencia de orden de servicio, cuando corresponde.
- Tipo o referencia de documento contractual.
- Tiempo de vigencia o cantidad de meses/días, cuando existe el campo.
- Fecha de vencimiento.
- Empresa prestadora relacionada.
- Observaciones contractuales.

Los documentos revisados no describen quién prepara el contrato, quién lo revisa, quién lo aprueba, cómo se firma ni cómo se archiva el original. Por ello, esas actividades no se incorporan como parte de un flujo actual demostrado.

### 8.3. SP02.03 — Registro de condiciones económicas

Este subproceso comprende el registro de los valores económicos asociados al servicio.

Los formatos incluyen moneda, precio de instalación y precio de renta. También se registran convenios y observaciones que contienen condiciones particulares, importes, referencias a IGV o cambios de renta.

En los registros corporativos aparecen valores en soles y dólares. También existen casos en los que el precio de instalación figura en cero y el precio de renta contiene el importe periódico registrado. En otros casos se consignan importes de instalación y renta.

En el registro doméstico se incluyen los precios de instalación y renta, normalmente asociados al servicio de Internet. La existencia de importes cero o de anotaciones especiales se describe como información encontrada en los registros, sin inferir una regla general de exoneración o gratuidad.

**Información registrada:**

- Moneda.
- Precio de instalación.
- Precio de renta.
- Convenio.
- Condiciones económicas anotadas en observaciones.
- Referencias a importes con o sin IGV cuando están consignadas.

La emisión de comprobantes, cálculo tributario, aplicación de detracciones y cobranza de estos importes pertenecen a P04 y P05, respectivamente.

### 8.4. SP02.04 — Registro de equipos asociados al servicio

Este subproceso comprende el registro de la modalidad de entrega y la descripción de los equipos relacionados con el servicio.

Los formatos incluyen el campo `MODALIDAD DE ENTREGA_EQUIPOS` y un campo de descripción. En los registros se observan modalidades como `COMODATO` y `EQUIPOS PROPIOS DEL CLIENTE`. La descripción puede incluir routers, módulos transceiver, equipos satelitales, módems y otros componentes.

Algunas fichas hacen referencia a guías de remisión o actas mediante las cuales se documenta la entrega o el equipamiento asociado. El registro doméstico también contiene referencias a actas de conformidad mediante identificadores de acta.

El estado de recojo de equipos aparece como un campo separado. Se observan valores como `RECOGIDO` y anotaciones que identifican equipos del cliente o entregas realizadas.

**Información registrada:**

- Modalidad de entrega.
- Descripción de equipos.
- Referencia a guía de remisión, acta u otro documento, si se consigna.
- Estado de recojo de equipos.
- Observaciones relacionadas con los equipos.

La instalación física, configuración, pruebas y aceptación técnica de los equipos se describen en P06, no en este subproceso.

### 8.5. SP02.05 — Registro de modificaciones comerciales y contractuales

Este subproceso comprende las anotaciones que se realizan en los registros cuando se presentan cambios relacionados con las condiciones comerciales o contractuales del servicio.

La evidencia aparece principalmente en el campo `OBSERVACIONES`. Entre los casos registrados se encuentran:

- Cambios de capacidad o ancho de banda.
- Solicitudes de downgrade y referencias a una capacidad nueva.
- Cambios de renta o precio.
- Traslados del servicio.
- Cambios de posición contractual.
- Referencias a anexos y otros documentos relacionados con las condiciones del servicio.
- Anotaciones sobre periodos de contratación o condiciones económicas.

Estas observaciones muestran que las modificaciones quedan consignadas en el registro, pero no describen un procedimiento homogéneo de solicitud, evaluación, autorización, formalización y actualización. Tampoco permiten establecer que todas las modificaciones sigan los mismos pasos.

**Información registrada:**

- Descripción del cambio o solicitud.
- Nueva capacidad o precio, cuando se consigna.
- Fecha asociada al cambio, cuando aparece.
- Referencia a contrato, anexo u otro documento, cuando se incluye.
- Observaciones adicionales.

### 8.6. SP02.06 — Control de vigencia y situación del servicio

Este subproceso comprende el registro de fechas y estados que permiten conocer la situación consignada para el servicio.

Los formatos contienen campos de fecha de activación, estado y fecha de desactivación. También incluyen la fecha de vencimiento del contrato y, en algunas hojas, el tiempo de vigencia contractual.

Los registros muestran estados como `ACTIVO` y `DESACTIVADO`; en el registro doméstico pueden encontrarse otras denominaciones, como `BAJA`. La fecha de vencimiento contractual y la fecha de desactivación del servicio aparecen como datos diferenciados.

El estado de recojo de equipos se mantiene en un campo separado del estado del servicio. Por tanto, el registro puede contener información sobre la situación del servicio y, de forma independiente, sobre el recojo de los equipos asociados.

**Información registrada:**

- Fecha de activación.
- Estado del servicio.
- Fecha de vencimiento del contrato.
- Fecha de desactivación.
- Estado de recojo de equipos.
- Observaciones relacionadas con la situación del servicio.

Los formatos no describen un procedimiento completo de suspensión, corte, reconexión, renovación o terminación contractual. Esas operaciones no se presentan como flujos establecidos en este informe.

## 9. Actividades

Las siguientes actividades se desprenden de los campos y anotaciones presentes en los formatos. Se describen como operaciones de registro observables, no como una secuencia universal que necesariamente se ejecute en todos los casos.

### 9.1. Actividades de SP02.01 — Registro de condiciones comerciales

- Identificar la empresa prestadora asociada al servicio.
- Asociar el servicio con el cliente registrado.
- Registrar el servicio y su tipo.
- Registrar la tecnología o medio de prestación consignado.
- Registrar la capacidad o ancho de banda.
- Registrar el convenio, cuando corresponde.
- Registrar el nodo asociado.

### 9.2. Actividades de SP02.02 — Registro de contratación

- Registrar el número o referencia del contrato.
- Registrar la fecha del contrato.
- Registrar la referencia de orden de servicio, cuando corresponde.
- Registrar el tipo o referencia documental.
- Registrar la duración o tiempo de vigencia, cuando está disponible.
- Registrar la fecha de vencimiento.
- Incorporar observaciones contractuales.

### 9.3. Actividades de SP02.03 — Registro de condiciones económicas

- Registrar la moneda.
- Registrar el precio de instalación.
- Registrar el precio de renta.
- Registrar el convenio o condición comercial asociada.
- Consignar observaciones sobre importes o condiciones económicas particulares.

### 9.4. Actividades de SP02.04 — Registro de equipos

- Registrar la modalidad de entrega de equipos.
- Registrar la descripción de los equipos asociados.
- Consignar referencias de guías de remisión o actas, cuando están disponibles.
- Registrar el estado de recojo de equipos.
- Incorporar observaciones sobre los equipos.

### 9.5. Actividades de SP02.05 — Registro de modificaciones

- Registrar la modificación o solicitud descrita.
- Consignar la nueva capacidad, cuando corresponde.
- Consignar el nuevo precio o renta, cuando corresponde.
- Registrar la fecha o referencia documental asociada, cuando aparece.
- Incorporar observaciones sobre el cambio.

### 9.6. Actividades de SP02.06 — Control de vigencia y situación

- Registrar la fecha de activación.
- Registrar el estado del servicio.
- Registrar o mantener la fecha de vencimiento contractual.
- Registrar la fecha de desactivación, cuando corresponde.
- Registrar el estado de recojo de equipos.
- Incorporar observaciones sobre la situación del servicio.

## 10. Tareas

Este apartado desglosa las actividades anteriores en acciones concretas que corresponden a los datos observados en los formatos.

### 10.1. Tareas para registrar las condiciones comerciales

1. Ubicar el registro del cliente al que se encuentra asociado el servicio.
2. Identificar la empresa prestadora consignada.
3. Ingresar o consignar la denominación del servicio.
4. Ingresar o consignar el tipo de servicio o tecnología.
5. Registrar la capacidad o ancho de banda.
6. Registrar el convenio, si el campo aplica.
7. Registrar el nodo asociado.

### 10.2. Tareas para registrar la contratación

1. Consignar el número de contrato o referencia contractual.
2. Registrar la fecha del contrato.
3. Consignar el número o referencia de la orden de servicio, cuando exista.
4. Registrar el tipo de documento o referencia contractual disponible.
5. Registrar el tiempo de vigencia o cantidad de meses/días, cuando el formato lo contempla.
6. Registrar la fecha de vencimiento del contrato.
7. Consignar las observaciones relacionadas con la contratación.

### 10.3. Tareas para registrar las condiciones económicas

1. Seleccionar o consignar la moneda registrada para el servicio.
2. Registrar el precio de instalación.
3. Registrar el precio de renta.
4. Consignar el convenio relacionado, cuando corresponde.
5. Registrar en observaciones las condiciones económicas particulares que se hayan anotado.

### 10.4. Tareas para registrar equipos asociados

1. Consignar la modalidad de entrega de equipos.
2. Describir los equipos asociados al servicio.
3. Registrar la referencia de guía de remisión o acta, cuando se dispone de ella.
4. Consignar el estado de recojo de equipos.
5. Registrar observaciones relacionadas con la entrega o recojo.

### 10.5. Tareas para registrar modificaciones

1. Incorporar en observaciones la descripción del cambio registrado.
2. Consignar la capacidad modificada, cuando se indica.
3. Consignar el precio o renta modificados, cuando se indica.
4. Registrar la fecha asociada al cambio, cuando se encuentra disponible.
5. Incorporar la referencia a contrato, anexo u otro documento, cuando aparece.

### 10.6. Tareas para mantener la situación del servicio

1. Registrar la fecha de activación.
2. Consignar el estado que figura para el servicio.
3. Mantener la fecha de vencimiento contractual registrada.
4. Consignar la fecha de desactivación, cuando corresponde.
5. Registrar el estado de recojo de equipos, cuando corresponde.
6. Incorporar observaciones relacionadas con la situación del servicio.

Las tareas descritas representan el contenido registral observable. Los documentos no permiten determinar con certeza el orden temporal exacto en que se ejecutan todas estas tareas ni quién las realiza.

## 11. Reglas de negocio

Las siguientes condiciones se limitan a lo que puede observarse en los formatos:

1. La información comercial y contractual se registra asociada a un cliente y a una empresa prestadora.
2. Un registro puede identificar un servicio mediante su denominación, tipo, capacidad o ancho de banda y nodo.
3. Los registros contemplan precios de instalación y precios de renta como datos diferenciados.
4. La moneda del servicio se consigna en el registro; se observan soles y dólares.
5. La contratación puede estar identificada mediante un número de contrato, una orden de servicio o una referencia documental, según el registro.
6. La vigencia contractual puede expresarse mediante una fecha de vencimiento y, en determinadas hojas, mediante una duración en meses o días.
7. La modalidad de entrega de equipos puede consignarse como comodato o equipos propios del cliente, entre otras descripciones que aparezcan en el registro.
8. La descripción de equipos puede incluir referencias a guías de remisión o actas.
9. La fecha de activación, el estado del servicio y la fecha de desactivación son campos diferenciados.
10. El estado de recojo de equipos se registra separadamente del estado del servicio.
11. Las modificaciones comerciales o contractuales identificadas se anotan en observaciones y, en determinados casos, incluyen capacidad, importes, fechas o referencias documentales.
12. Los formatos corporativos y domésticos no utilizan exactamente los mismos campos ni la misma estructura.

No se establece como regla general que todo servicio deba tener un precio de instalación distinto de cero, un convenio, una orden de servicio o una modalidad específica de entrega de equipos, porque los registros muestran variaciones y campos no completados.

## 12. Flujo operativo

### 12.1. Secuencia registral identificable

La documentación permite representar una secuencia lógica de registro de información, pero no un procedimiento comercial completo desde la captación del cliente. La secuencia siguiente representa la organización de los datos observados:

```text
Información del cliente y del servicio
                |
                v
Registro de condiciones comerciales
(servicio, tipo, capacidad, empresa, nodo)
                |
                v
Registro de contratación
(contrato, OS, fecha, vigencia, vencimiento)
                |
                v
Registro de condiciones económicas
(moneda, instalación, renta, convenio)
                |
                v
Registro de equipos asociados
(modalidad, descripción, referencia documental)
                |
                v
Registro de activación y situación del servicio
(fecha, estado, desactivación)
                |
                v
Registro de modificaciones y observaciones
(cambios de capacidad, renta, ubicación u otros)
                |
                v
Actualización del estado de recojo de equipos,
cuando corresponde
```

### 12.2. Consideraciones sobre el flujo

- El diagrama organiza campos y operaciones identificados; no demuestra que todos se ejecuten en ese orden.
- Los documentos no describen el flujo de negociación, elaboración, revisión, aprobación y firma contractual.
- Las modificaciones se encuentran principalmente como anotaciones en observaciones; no se dispone de un flujo completo para cada tipo de cambio.
- La instalación y conformidad técnica se documentan en P06.
- La facturación y cobranza se documentan en P04 y P05.

## 13. Decisiones y condiciones

Las siguientes distinciones aparecen en los registros y deben conservarse como condiciones del proceso:

### 13.1. Tipo de documentación contractual

Los registros pueden contener contrato numerado, contrato civil, orden de servicio o referencias a anexos y otros documentos. La hoja de ISONET contempla expresamente una fecha de contrato y/o OS.

### 13.2. Modalidad de entrega de equipos

Los registros distinguen modalidades como comodato y equipos propios del cliente. La descripción del equipo y la referencia documental pueden variar según el servicio.

### 13.3. Condición económica

El registro contempla diferentes monedas y valores de instalación y renta. Las observaciones pueden contener condiciones económicas particulares.

### 13.4. Situación del servicio

Los registros distinguen estados como activo y desactivado; en el registro doméstico también se observa la denominación baja. La fecha de vencimiento del contrato no es el mismo dato que la fecha de desactivación del servicio.

### 13.5. Recojo de equipos

El estado de recojo se registra en un campo separado. En los datos se observan estados como recogido y referencias a equipos pendientes o entregados.

Estas condiciones describen las alternativas registradas. Los archivos no detallan quién decide cada alternativa ni el mecanismo de autorización correspondiente.

## 14. Excepciones y situaciones particulares registradas

En las observaciones de los formatos se identifican situaciones particulares relacionadas con la gestión comercial y contractual:

- Solicitudes de downgrade o cambios de capacidad.
- Cambios de renta o precio asociados a una fecha.
- Traslados del servicio a otra ubicación.
- Cambios de posición contractual.
- Referencias a anexos u otros documentos relacionados con el contrato.
- Registros en los que la fecha de activación y la fecha de contrato son distintas.
- Registros con fecha de vencimiento contractual y estado del servicio que deben leerse como datos separados.
- Casos con equipos propios del cliente y casos con equipos en comodato.
- Casos con estado de recojo recogido y otros con anotaciones de entrega o recojo.

Estas situaciones se consignan como casos encontrados, no como un catálogo exhaustivo de excepciones ni como procedimientos formalmente definidos.

## 15. Información y documentos utilizados

### 15.1. Formato de registro de clientes corporativos

**Archivo:** `FORMATO_REGISTRO_CLIENTES_COORPORATIVO ISONET_COTAS_MEGAS.xlsm`

Es la fuente principal del proceso. Contiene las siguientes hojas relevantes:

| Hoja | Información que aporta a P02 |
|---|---|
| `BD-MEGAS` | Servicio, tipo, capacidad, convenio, tipo de documento, moneda, precios, empresa, contrato, fechas, modalidad y descripción de equipos, nodo, activación, estado, desactivación y observaciones. |
| `BD-ISONET` | Información comercial y contractual; incorpora campos específicos de longitud y latitud, fecha de contrato y/o OS y tiempo de vigencia en meses. |
| `BD-COTAS` | Servicio, capacidad, convenio, tipo de documento, moneda, precios, empresa, contrato, fecha, duración, vencimiento, equipos, activación, estado y observaciones. |
| `BD-ISONET CORP` | Información comercial y contractual de servicios empresariales, incluyendo contrato, fechas, precios, equipos, estado y observaciones. |

### 15.2. Formato de registro de clientes domésticos

**Archivo:** `FORMATO_REGISTRO_CLIENTES_DOMESTICOS.xlsm`  
**Hoja:** `BD_26`

Aporta información de servicios domésticos, incluyendo:

- Código de cliente y nombre.
- Servicio, tipo y capacidad.
- Convenio, tipo de documento y moneda.
- Precio de instalación y renta.
- Empresa.
- Número y fecha de contrato.
- Fecha de vencimiento.
- Modalidad y descripción de equipos.
- Fecha de activación, estado y fecha de desactivación.
- Técnico-instalador y observaciones.
- IPTV y estado de recojo de equipos.

Los campos de técnico-instalador e IPTV se mencionan como datos presentes en el formato; no se desarrolla aquí un procedimiento técnico de instalación ni de operación IPTV.

### 15.3. Acta de conformidad e instalación del servicio

**Archivo:** `ACTA DE CONFORMIDAD E INSTALACION DEL SERVICIO.pdf`

Documento relacionado con la prestación contratada. Contiene datos del cliente, circuito, instalador, producto, número de acta, fecha, guía de remisión, tipo de trabajo, tipo de servicio, medio físico, equipos, datos de red, declaración de instalación/configuración/puesta en producción y conformidad del cliente.

El acta se considera una referencia relacionada con la contratación porque documenta la conformidad de la prestación y contiene la aceptación de facturación a partir de la fecha indicada. Su ejecución y gestión operativa corresponden a P06.

### 15.4. Documentos no desarrollados como fuentes principales de P02

Los formatos de cobranza, facturas pendientes y documentos de facturación contienen información que puede relacionarse con clientes, servicios, importes y periodos. Sin embargo, sus operaciones principales pertenecen a P04 — Facturación y P05 — Cobranza, por lo que no se utilizan para describir procedimientos comerciales y contractuales que no están representados en ellos.

---

## Anexo A. Campos comerciales y contractuales identificados

La siguiente tabla consolida los campos observados en las hojas corporativas y domésticas. La disponibilidad y denominación exacta varía según la hoja.

| Grupo | Campos observados |
|---|---|
| Identificación relacionada | Código, razón social/nombre, RUC/DNI, empresa |
| Ubicación del servicio | Dirección de facturación, dirección de instalación, zona, distrito, provincia, departamento, nodo, longitud y latitud en la hoja ISONET |
| Características comerciales | Servicio, tipo de servicio, capacidad/ancho de banda, convenio |
| Condiciones económicas | Tipo de documento, moneda, precio de instalación, precio de renta |
| Contratación | Número de contrato, fecha de contrato, fecha de contrato y/o OS, tiempo de vigencia, cantidad de meses/días, fecha de vencimiento |
| Equipos | Modalidad de entrega, descripción de equipos, estado de recojo de equipos |
| Situación del servicio | Fecha de activación, estado, fecha de desactivación |
| Observaciones | Anotaciones sobre condiciones, cambios, documentos y situaciones particulares |
| Campos adicionales domésticos | Técnico-instalador, IPTV, IP/WiFi/router y contraseña |

Los campos que contienen credenciales técnicas no se reproducen en este informe. Su presencia se reconoce únicamente como parte de la estructura del formato doméstico; no forman parte de la descripción funcional de la gestión comercial y contractual.

## Anexo B. Ejemplos de situaciones documentadas

Los registros incluyen, entre otros, ejemplos de:

1. Servicios empresariales con contratos numerados y vigencias de 12, 18, 24 o 36 meses.
2. Servicios asociados a órdenes de servicio.
3. Servicios con importes registrados en soles y dólares.
4. Servicios con equipos bajo modalidad de comodato.
5. Servicios que utilizan equipos propios del cliente.
6. Anotaciones de cambios de capacidad y solicitudes de downgrade.
7. Anotaciones de cambios de renta.
8. Anotaciones de traslados y cambios de posición contractual.
9. Servicios con fecha de activación, estado y fecha de desactivación consignados.
10. Registros de recojo de equipos con estados o anotaciones específicas.

Los ejemplos se incluyen para demostrar los tipos de información existentes, no para establecer reglas universales ni un procedimiento único para todos los clientes.

## Anexo C. Exclusiones de este informe

Este documento es exclusivamente AS-IS. Por tanto, no describe como procedimientos existentes:

- Captación o prospección comercial.
- Recepción y calificación de oportunidades.
- Elaboración de cotizaciones o propuestas comerciales.
- Negociación de precios y condiciones.
- Evaluación de factibilidad técnica previa a la contratación.
- Elaboración, revisión, aprobación o firma de contratos.
- Aprobación de descuentos o condiciones especiales.
- Renovación contractual como flujo formal.
- Terminación contractual como flujo formal.
- Gestión de reclamos o controversias contractuales.
- Automatizaciones, módulos, pantallas o funcionalidades futuras.

Estos procedimientos no se desarrollan porque los documentos revisados no contienen evidencia suficiente para describirlos como parte de la operación actual.

---

**Fin del informe — P02 Gestión comercial y contractual del servicio (AS-IS).**
