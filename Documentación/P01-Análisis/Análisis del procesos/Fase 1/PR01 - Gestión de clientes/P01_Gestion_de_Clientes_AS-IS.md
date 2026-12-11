# P01 — Gestión de clientes

**Documento:** Informe técnico-funcional del proceso actual (AS-IS)  
**Organización:** COTAS PERÚ S.A.C. y empresas relacionadas del grupo  
**Código:** P01  
**Versión:** 1.0  
**Estado:** Levantamiento AS-IS documental  
**Base documental:** Formato de Registro de Clientes Corporativo ISONET_COTAS_MEGAS.xlsm y Formato de Registro de Clientes Domésticos.xlsm.

---

## 1. Información general del proceso

| Elemento | Descripción |
|---|---|
| Código | P01 |
| Nombre | Gestión de clientes |
| Tipo | Proceso de negocio de primer nivel |
| Ámbito | Clientes corporativos y domésticos |
| Soporte operativo identificado | Hojas de cálculo de registro de clientes |
| Registros corporativos | Bases separadas por agrupación o empresa: MEGAS, ISONET, COTAS e ISONET CORP |
| Registro doméstico | Hoja BD_26 |

### 1.1 Descripción

La Gestión de clientes comprende el registro y mantenimiento de la información con la que la organización identifica a sus clientes empresariales y domésticos, sus datos de contacto y ubicación, los servicios asociados, información contractual y comercial, datos de activación y estado, y los equipos vinculados al servicio.

La operación documental observada utiliza dos formatos diferenciados: uno para clientes corporativos y otro para clientes domésticos. El formato corporativo contiene varias hojas de base de datos, separadas bajo las denominaciones MEGAS, ISONET, COTAS e ISONET CORP. El formato doméstico concentra sus registros en la hoja BD_26.

El proceso se describe desde la perspectiva de la información que actualmente se registra y mantiene. Los archivos examinados son bases de datos de trabajo; por sí solos no documentan íntegramente quién solicita el alta, qué persona autoriza un registro, qué validaciones se realizan antes de guardarlo ni el orden exacto de las acciones ejecutadas por el personal.

## 2. Objetivo

Disponer de información identificativa, comercial, contractual, geográfica y operativa de los clientes domésticos y corporativos, vinculando cada registro con los servicios que recibe y conservando datos relacionados con su vigencia, estado, equipos entregados y condiciones particulares.

## 3. Alcance

### 3.1 Inicio

El registro disponible comienza con la existencia de una fila asociada a un cliente en una de las bases de datos corporativas o en la base doméstica. Los formatos no especifican el canal por el cual se origina la solicitud de registro ni el evento formal que da inicio al procedimiento.

### 3.2 Finalización

El resultado documental es la existencia de información del cliente y de los datos relacionados con sus servicios en la hoja correspondiente. Los formatos también conservan estados como ACTIVO y DESACTIVADO, fechas de activación y desactivación, y datos sobre el recojo de equipos cuando estos se encuentran registrados.

### 3.3 Operaciones comprendidas

- Registro de identificación y datos generales del cliente.
- Registro de direcciones de facturación e instalación.
- Registro de contactos y medios de comunicación.
- Registro de ubicación geográfica y zona de atención.
- Registro de información del servicio contratado o proporcionado.
- Registro de información comercial y contractual asociada.
- Registro de fechas de activación, estado y desactivación.
- Registro de equipos vinculados al servicio y modalidad de entrega.
- Registro de datos técnicos asociados al acceso o servicio, cuando aparecen en la ficha.
- Conservación de observaciones relacionadas con el cliente o su servicio.

### 3.4 Fuera del alcance documental de este informe

No se describen como procedimientos confirmados la captación comercial, evaluación crediticia, aprobación de clientes, elaboración y firma de contratos, instalación técnica, facturación, cobranza, suspensión por deuda, reconexión ni baja administrativa. Aunque los formatos contienen datos relacionados con algunas de estas materias, sus procedimientos se documentan en los procesos correspondientes o requieren evidencia operativa distinta de las fichas examinadas.

## 4. Descripción general del proceso

La organización mantiene registros diferenciados para clientes corporativos y domésticos.

En el registro corporativo, la información se distribuye en cuatro hojas: `BD- MEGAS`, `BD- ISONET`, `BD- COTAS` y `BD- ISONET CORP`. Cada fila representa un registro de cliente o servicio con un código, razón social o nombre, identificación, direcciones, contactos, características del servicio, datos comerciales, información contractual, fechas, estado, equipos y observaciones. Los encabezados no son completamente idénticos entre todas las hojas; por ejemplo, algunas incorporan coordenadas de instalación o campos específicos para vigencia contractual.

En el registro doméstico, la hoja `BD_26` contiene información equivalente en varias dimensiones, adaptada a clientes residenciales. Incluye, entre otros datos, nodo o caja de conexión, técnico instalador, IPTV y credenciales de acceso o configuración cuando han sido consignadas.

Los registros muestran que un mismo cliente empresarial puede estar asociado a diferentes sedes, ubicaciones, contratos o servicios. Por ello, la información de una fila no debe interpretarse necesariamente como una ficha única y exhaustiva de toda la relación comercial del cliente. Los archivos no definen formalmente la cardinalidad entre cliente, sede, contrato y servicio.

La información se conserva en hojas de cálculo y se complementa mediante el campo de observaciones, donde se consignan anotaciones de diversa naturaleza: condiciones comerciales, cambios de servicio, referencias documentales, indicaciones de envío de documentos y otros antecedentes.

## 5. Entradas

Las entradas identificables en los formatos son datos y referencias que se incorporan a los registros. No se ha encontrado un formulario de solicitud de alta ni un procedimiento que establezca el origen obligatorio de cada dato.

### 5.1 Datos de identificación

- Código de cliente.
- Razón social o nombre del cliente.
- RUC o DNI.
- Tipo de documento, cuando corresponde al registro comercial.
- Nombre o denominación de la empresa asociada al registro.

### 5.2 Datos de ubicación

- Dirección de facturación.
- Dirección de instalación.
- Zona.
- Distrito.
- Provincia.
- Departamento.
- Nodo de atención o conexión.
- Longitud y latitud de la dirección de instalación, en la hoja corporativa de ISONET donde están contempladas.
- Caja o referencia de caja de distribución en el registro doméstico.

### 5.3 Datos de contacto

- Teléfono.
- Celular.
- Correo electrónico.
- Referencias de personas de contacto consignadas en los campos disponibles o en el contenido de estos.

### 5.4 Datos del servicio

- Servicio.
- Tipo de servicio.
- Capacidad o ancho de banda.
- Plan o categoría comercial, cuando se registra.
- Nodo asociado.
- Fecha de activación.
- Estado del servicio o registro.
- Fecha de desactivación.
- IPTV, en el formato doméstico.

### 5.5 Datos comerciales y contractuales

- Convenio.
- Tipo de documento comercial.
- Moneda.
- Precio de instalación.
- Precio de renta.
- Empresa asociada.
- Número de contrato u orden de servicio.
- Fecha del contrato.
- Tiempo o cantidad de meses/días de vigencia, cuando el formato lo contempla.
- Fecha de vencimiento.
- Observaciones comerciales o contractuales.

### 5.6 Datos de equipos y configuración

- Modalidad de entrega de equipos.
- Descripción de equipos.
- Estado de recojo de equipos.
- Referencia IP/WiFi/router.
- Contraseña o dato de acceso, cuando se consigna.
- Técnico instalador, en el formato doméstico.

## 6. Salidas

Las salidas comprobables son los registros y datos almacenados en las hojas de cálculo:

1. Registro corporativo del cliente o servicio en una de las hojas de empresa o agrupación correspondientes.
2. Registro doméstico del cliente en la hoja `BD_26`.
3. Datos de identificación y contacto disponibles para consulta operativa.
4. Datos de ubicación y referencia de instalación.
5. Información del servicio y de sus condiciones comerciales.
6. Referencias de contrato, vigencia y fechas relacionadas.
7. Estado registrado del cliente o servicio, incluyendo ACTIVO o DESACTIVADO cuando se ha consignado.
8. Información de equipos entregados, modalidad de entrega y estado de recojo, cuando se encuentra registrada.
9. Observaciones asociadas al registro.

Los formatos no acreditan que se genere automáticamente una ficha independiente, constancia de alta, expediente digital o notificación al cliente como resultado de este proceso.

## 7. Subprocesos identificados

Para ordenar funcionalmente las operaciones visibles en las fichas, se identifican los siguientes subprocesos documentales. Esta clasificación agrupa campos y operaciones registradas; no implica que los archivos demuestren un flujo secuencial formal o que cada subproceso sea ejecutado por una persona distinta.

| Código | Subproceso | Descripción |
|---|---|---|
| SP01.01 | Registro de identificación del cliente | Consignación del código, nombre o razón social y documento de identidad o registro tributario. |
| SP01.02 | Registro de ubicación y contacto | Consignación de direcciones, ubicación geográfica, zona y datos de comunicación. |
| SP01.03 | Registro de servicios asociados | Consignación de la clase de servicio, tecnología o tipo, capacidad, plan y referencias de conexión. |
| SP01.04 | Registro de información comercial y contractual | Consignación de empresa, convenio, documento, moneda, precios, contrato y vigencia. |
| SP01.05 | Registro de estado y fechas del servicio | Consignación de fechas de activación, estado y fecha de desactivación, cuando corresponde. |
| SP01.06 | Registro de equipos y datos técnicos asociados | Consignación de equipos, modalidad de entrega, referencias técnicas, datos de acceso y estado de recojo. |
| SP01.07 | Registro de observaciones y antecedentes | Consignación de anotaciones relacionadas con las condiciones o antecedentes del cliente y sus servicios. |

## 8. Descripción detallada de los subprocesos

### 8.1 SP01.01 — Registro de identificación del cliente

Este subproceso comprende la consignación de los datos que permiten reconocer al cliente dentro de la base correspondiente.

En el registro corporativo se utilizan los campos `COD` o `CO`, según la hoja, `RAZON SOCIAL/NOMBRE CLIENTE` y `RUC/DNI`. En el registro doméstico se utilizan `COD_CLIENTE`, `RAZON SOCIAL/NOMBRE CLIENTE` y `RUC/DNI`.

El código se registra junto con la denominación del cliente y su documento. Las hojas corporativas mantienen códigos con formatos como `COD_...`, mientras que la base doméstica contiene códigos con formatos como `COD_2025-....`.

Los archivos no describen una regla uniforme de generación del código, una consulta obligatoria previa para evitar duplicados ni un procedimiento formal de validación del RUC o DNI. Por tanto, tales controles no se consideran actividades confirmadas de este subproceso.

### 8.2 SP01.02 — Registro de ubicación y contacto

Este subproceso agrupa la consignación de direcciones y datos de comunicación del cliente.

Se registran separadamente la dirección de facturación y la dirección de instalación. La ubicación se complementa con zona, distrito, provincia y departamento. En la hoja corporativa `BD- ISONET` existen campos de longitud y latitud para la dirección de instalación. En el formato doméstico se registra el nodo o caja asociado a la conexión.

Los datos de contacto comprenden teléfono, celular y correo electrónico. En los registros se observan referencias de personas y cargos dentro de los propios campos de contacto, además de números y correos.

Los formatos permiten conservar más de una referencia de contacto en el contenido de una celda, pero no establecen un procedimiento específico para registrar, verificar o actualizar contactos.

### 8.3 SP01.03 — Registro de servicios asociados

Este subproceso comprende la consignación de las características del servicio relacionado con el cliente.

Los formatos contemplan campos como `SERVICIO`, `TIPO_SERVICIO` y `CAPACIDAD_ANCHO DE BANDA`. Según el registro, se encuentran denominaciones de servicio empresarial, Internet, fibra óptica, FO, Internet satelital, transporte de datos, telefonía u otras descripciones. En la base doméstica aparecen categorías o planes como básico e intermedio, además de referencias a IPTV.

También se registra el nodo y, para clientes domésticos, puede indicarse la caja de distribución. Las denominaciones y unidades de capacidad se conservan tal como aparecen en las fichas.

Los documentos no describen el procedimiento técnico para determinar la factibilidad, asignar capacidad, reservar recursos de red o configurar el servicio. El registro de estos datos no equivale a la ejecución de la instalación.

### 8.4 SP01.04 — Registro de información comercial y contractual

Este subproceso agrupa los datos que vinculan al cliente y al servicio con las condiciones comerciales y referencias contractuales registradas.

Los campos incluyen convenio, tipo de documento, moneda, precio de instalación, precio de renta, empresa, número de contrato, fecha de contrato y fecha o periodo de vencimiento. Algunas hojas incluyen explícitamente tiempo de vigencia o cantidad de meses/días.

En las observaciones pueden consignarse condiciones particulares, referencias a adendas, modificaciones de capacidad, variaciones de precio, instrucciones de facturación o referencias a órdenes de servicio. La presencia de estas anotaciones evidencia que el campo se utiliza para conservar antecedentes relacionados con la relación comercial.

El formato no describe cómo se negocia, aprueba, redacta, firma, renueva o resuelve un contrato. Tampoco establece que todos los campos contractuales deban estar completos para que un registro sea válido.

### 8.5 SP01.05 — Registro de estado y fechas del servicio

Este subproceso comprende la conservación de fechas y estados asociados al servicio.

Los formatos incluyen `FECHA_ACTIVACIÓN`, `ESTADO` y `FECHA_DESACTIVACION` o una denominación equivalente. En los registros se observan valores como ACTIVO y DESACTIVADO. La información permite consultar la situación consignada y las fechas relacionadas cuando estas han sido completadas.

El registro doméstico también incluye la referencia del técnico instalador. Sin embargo, el formato no documenta el flujo de activación técnica, la autorización de una desactivación, las causas admitidas, el procedimiento de corte o el proceso de reconexión.

Por tanto, este subproceso describe el registro de estado y fechas, no el procedimiento operativo que produce el cambio de estado.

### 8.6 SP01.06 — Registro de equipos y datos técnicos asociados

Este subproceso comprende la consignación de información sobre equipos relacionados con el servicio y su entrega.

Los campos incluyen modalidad de entrega, descripción de equipos y estado de recojo. En las fichas corporativas y domésticas se observan modalidades como comodato y equipos propios del cliente, así como descripciones de routers, módulos, transceptores, equipos satelitales y otros componentes.

También existen campos para referencias IP/WiFi/router y contraseña. En el registro doméstico aparece además un campo IPTV. Estos campos contienen información de naturaleza técnica o de acceso vinculada al servicio.

El registro permite conservar la referencia de los equipos y el estado de recojo consignado. No documenta por sí mismo la entrega física, la firma de un cargo, la devolución, la inspección ni el procedimiento de configuración.

### 8.7 SP01.07 — Registro de observaciones y antecedentes

Este subproceso comprende la consignación de información complementaria en el campo `OBSERVACIONES`.

En las hojas revisadas, las observaciones incluyen antecedentes comerciales, cambios de capacidad o plan, condiciones de precio, referencias a contratos y guías de remisión, indicaciones sobre envío de documentos, fechas relevantes y anotaciones sobre el servicio.

El campo se utiliza como texto libre y no representa un catálogo estructurado de eventos. Los archivos no definen una plantilla obligatoria, clasificación, formato de fecha ni procedimiento de aprobación para estas anotaciones.

## 9. Actividades

Las siguientes actividades corresponden a operaciones representadas directamente por los campos y registros de las bases examinadas.

| Código | Actividad | Subproceso |
|---|---|---|
| AC01.01 | Consignar el código del cliente | SP01.01 |
| AC01.02 | Consignar la razón social o nombre | SP01.01 |
| AC01.03 | Consignar el RUC o DNI | SP01.01 |
| AC01.04 | Registrar la dirección de facturación | SP01.02 |
| AC01.05 | Registrar la dirección de instalación | SP01.02 |
| AC01.06 | Registrar zona y ubicación geográfica | SP01.02 |
| AC01.07 | Registrar teléfono, celular y correo electrónico | SP01.02 |
| AC01.08 | Registrar el servicio y tipo de servicio | SP01.03 |
| AC01.09 | Registrar capacidad o ancho de banda | SP01.03 |
| AC01.10 | Registrar nodo o caja de conexión | SP01.03 |
| AC01.11 | Registrar condiciones comerciales | SP01.04 |
| AC01.12 | Registrar contrato y fechas relacionadas | SP01.04 |
| AC01.13 | Registrar fecha de activación y estado | SP01.05 |
| AC01.14 | Registrar fecha de desactivación, cuando corresponde | SP01.05 |
| AC01.15 | Registrar modalidad y descripción de equipos | SP01.06 |
| AC01.16 | Registrar estado de recojo de equipos | SP01.06 |
| AC01.17 | Registrar referencias técnicas o de acceso | SP01.06 |
| AC01.18 | Registrar observaciones y antecedentes | SP01.07 |

## 10. Tareas

Las tareas se expresan como acciones concretas de consignación de datos que pueden identificarse en los formatos. No se agregan pasos de aprobación, validación o autorización que no estén descritos en la documentación.

### 10.1 Tareas de identificación

- Ingresar o consignar el código del cliente en el campo correspondiente.
- Ingresar la razón social o el nombre del cliente.
- Consignar el número de RUC o DNI.
- Ubicar el registro en la hoja corporativa o doméstica correspondiente.

### 10.2 Tareas de ubicación y contacto

- Consignar la dirección de facturación.
- Consignar la dirección donde se instala o recibe el servicio.
- Registrar zona, distrito, provincia y departamento.
- Registrar teléfono y/o celular.
- Registrar correo electrónico.
- Consignar coordenadas geográficas cuando se utilizan los campos de longitud y latitud disponibles.
- Registrar el nodo o caja de conexión cuando corresponda al formato.

### 10.3 Tareas de servicios

- Consignar la denominación del servicio.
- Registrar el tipo o tecnología del servicio.
- Registrar la capacidad o ancho de banda.
- Consignar el plan o categoría comercial cuando el registro lo contempla.
- Registrar el nodo asociado.
- Consignar IPTV cuando corresponda al registro doméstico.

### 10.4 Tareas comerciales y contractuales

- Consignar si existe convenio, según el campo disponible.
- Registrar el tipo de documento asociado.
- Registrar la moneda.
- Consignar el precio de instalación.
- Consignar el precio de renta.
- Registrar la empresa asociada.
- Registrar el número de contrato u orden de servicio.
- Consignar la fecha del contrato.
- Registrar el plazo o cantidad de meses/días, cuando el formato dispone del campo.
- Registrar la fecha de vencimiento.
- Añadir observaciones comerciales o contractuales cuando se consignan antecedentes.

### 10.5 Tareas de estado

- Consignar la fecha de activación.
- Registrar el estado que figura para el servicio o registro.
- Consignar la fecha de desactivación cuando corresponde.
- Registrar el técnico instalador cuando se utiliza el formato doméstico.

### 10.6 Tareas de equipos y datos técnicos

- Seleccionar o consignar la modalidad de entrega de equipos.
- Describir los equipos asociados.
- Registrar el estado de recojo de equipos.
- Consignar referencias IP, WiFi o router cuando se utilizan esos campos.
- Registrar la información de IPTV cuando corresponda.

### 10.7 Tareas de observaciones

- Consignar antecedentes o condiciones particulares en el campo de observaciones.
- Registrar referencias a documentos, fechas o cambios relacionados con el cliente o servicio, cuando se incorporan a la ficha.

## 11. Reglas de negocio observables

Esta sección contiene únicamente criterios que se desprenden directamente de la estructura y los valores de los formatos. No se presentan como reglas obligatorias aquellos controles que los archivos no acreditan.

1. **Separación de registros corporativos y domésticos.** La información corporativa y doméstica se mantiene en formatos distintos.
2. **Separación de bases corporativas.** El formato corporativo distribuye registros en hojas identificadas como MEGAS, ISONET, COTAS e ISONET CORP.
3. **Identificación mediante código.** Los registros disponen de un campo de código de cliente, aunque el patrón no es uniforme entre todos los formatos y hojas.
4. **Identificación documental.** Se contempla un campo RUC/DNI para identificar al cliente.
5. **Direcciones diferenciadas.** El formato contempla por separado dirección de facturación y dirección de instalación.
6. **Asociación empresarial.** Los registros corporativos y domésticos pueden consignar la empresa relacionada con el cliente o servicio.
7. **Información de servicio.** Los registros contemplan servicio, tipo de servicio y capacidad o ancho de banda.
8. **Información económica.** Se registran moneda, precio de instalación y precio de renta cuando se dispone de esos datos.
9. **Referencia contractual.** Se contemplan número de contrato, fecha y datos de vigencia o vencimiento según la hoja utilizada.
10. **Estado registrado.** Los formatos contemplan un campo de estado y en los datos observados aparecen, entre otros, ACTIVO y DESACTIVADO.
11. **Fechas de ciclo del servicio.** Se contemplan fechas de activación y desactivación.
12. **Modalidad de equipos.** Se registra la modalidad de entrega, incluyendo referencias a comodato o equipos propios del cliente.
13. **Control de recojo.** Se contempla un campo para el estado de recojo de equipos.
14. **Datos adicionales domésticos.** El formato doméstico contempla técnico instalador e IPTV.
15. **Observaciones complementarias.** Se utiliza un campo de observaciones para consignar antecedentes y condiciones particulares.

Los formatos no acreditan reglas obligatorias de unicidad de código, validación de identidad, obligatoriedad de campos, autorización de altas o bajas, vigencia mínima contractual, tratamiento de clientes duplicados ni criterios automáticos de cambio de estado. No se incorporan como reglas de negocio confirmadas.

## 12. Flujo operativo

### 12.1 Flujo documental representado

El flujo que puede describirse con certeza es el de registro y consulta de información en las bases de clientes. Los documentos no permiten reconstruir un procedimiento cronológico completo desde la solicitud del cliente hasta su alta operativa.

```text
                 ┌──────────────────────────────┐
                 │ Identificación del tipo      │
                 │ de registro                  │
                 └──────────────┬───────────────┘
                                │
                 ┌──────────────┴───────────────┐
                 │                              │
          Cliente corporativo             Cliente doméstico
                 │                              │
       ┌─────────▼─────────┐          ┌─────────▼─────────┐
       │ Formato de        │          │ Formato de        │
       │ registro          │          │ registro          │
       │ corporativo       │          │ doméstico         │
       └─────────┬─────────┘          └─────────┬─────────┘
                 │                              │
       ┌─────────▼─────────┐          ┌─────────▼─────────┐
       │ Hoja según        │          │ Hoja BD_26       │
       │ agrupación        │          │                  │
       │ MEGAS / ISONET /  │          │                  │
       │ COTAS / ISONET    │          │                  │
       │ CORP              │          │                  │
       └─────────┬─────────┘          └─────────┬─────────┘
                 │                              │
                 └──────────────┬───────────────┘
                                │
                  ┌─────────────▼─────────────┐
                  │ Consignación de datos    │
                  │ del cliente y servicio   │
                  └─────────────┬─────────────┘
                                │
                  ┌─────────────▼─────────────┐
                  │ Conservación de estado,  │
                  │ fechas, equipos y        │
                  │ observaciones, si aplica │
                  └─────────────┬─────────────┘
                                │
                  ┌─────────────▼─────────────┐
                  │ Registro disponible para │
                  │ consulta operativa       │
                  └───────────────────────────┘
```

### 12.2 Secuencia de información

1. Se utiliza el formato corporativo o doméstico, según el tipo de cliente registrado.
2. En el formato corporativo, la información se encuentra distribuida en la hoja correspondiente a MEGAS, ISONET, COTAS o ISONET CORP.
3. En el formato doméstico, la información se consigna en la hoja BD_26.
4. Se consignan los datos de identificación, ubicación y contacto que aparecen en la ficha.
5. Se consignan los datos del servicio, comerciales y contractuales disponibles.
6. Se registran fechas y estado del servicio cuando corresponden.
7. Se consignan equipos, datos técnicos y observaciones cuando se dispone de esa información.
8. El registro queda conservado en la hoja para su consulta y uso operativo.

La secuencia anterior representa una organización lógica de los datos, no una secuencia de pantallas o pasos de usuario demostrada por los archivos.

## 13. Decisiones y condiciones

Las decisiones que pueden identificarse a partir de los formatos son las siguientes:

| Condición observable | Tratamiento reflejado en los documentos |
|---|---|
| El registro corresponde a un cliente corporativo | Se utiliza el formato corporativo y una de sus hojas de base de datos. |
| El registro corresponde a un cliente doméstico | Se utiliza el formato doméstico, hoja BD_26. |
| El cliente o servicio está relacionado con una agrupación corporativa específica | El registro aparece en la hoja identificada como MEGAS, ISONET, COTAS o ISONET CORP. |
| Existe una dirección de instalación distinta de la dirección de facturación | Ambas se conservan en campos separados. |
| El servicio tiene equipos asociados | Se pueden consignar modalidad de entrega y descripción de equipos. |
| El registro dispone de fecha de activación o desactivación | Se utilizan los campos correspondientes para conservar esas fechas. |
| Se registra una situación activa o desactivada | Se consigna el valor correspondiente en el campo de estado. |
| El registro doméstico incluye referencia de IPTV | Se utiliza el campo IPTV disponible en ese formato. |

No se ha identificado en los archivos una matriz de decisiones que determine cuándo aceptar o rechazar un cliente, cuándo asignarlo a una empresa, qué condiciones autorizan una baja o cómo resolver datos incompletos. No se presume la existencia de tales reglas.

## 14. Excepciones

Los formatos no contienen un catálogo formal de excepciones ni procedimientos de tratamiento. Por ello, no se definen flujos de excepción para casos no documentados.

En los registros se observan campos que pueden aparecer sin información consignada y observaciones de texto libre. Esto describe el contenido de las hojas, pero no permite afirmar que exista un procedimiento establecido para gestionar registros incompletos, discrepancias, cambios de titularidad, duplicidad, errores de identificación o pérdida de equipos.

Tampoco se documentan procedimientos de rechazo, corrección, escalamiento o aprobación excepcional. En consecuencia, dichos procedimientos no forman parte del flujo AS-IS descrito.

## 15. Información y documentos utilizados

### 15.1 Formato de Registro de Clientes Corporativo ISONET_COTAS_MEGAS.xlsm

**Hojas examinadas:**

- `BD- MEGAS`.
- `BD- ISONET`.
- `BD- COTAS`.
- `BD- ISONET CORP`.
- `Hoja1` (sin registros de datos identificables en la inspección).

**Información contemplada:**

- Código, razón social/nombre y RUC/DNI.
- Direcciones de facturación e instalación.
- Zona, distrito, provincia y departamento.
- Teléfono, celular y correo electrónico.
- Coordenadas de instalación en la hoja de ISONET.
- Servicio, tipo de servicio y capacidad/ancho de banda.
- Convenio, tipo de documento, moneda y precios.
- Empresa, número de contrato, fecha, vigencia y vencimiento contractual, según la hoja.
- Modalidad y descripción de equipos.
- Nodo, fecha de activación, estado y fecha de desactivación.
- Observaciones, referencias IP/WiFi/router, contraseña y estado de recojo de equipos.

Las hojas presentan diferencias en los encabezados y campos disponibles. La descripción del proceso conserva esas diferencias y no presupone que todos los campos existan en todas las hojas.

### 15.2 Formato de Registro de Clientes Domésticos.xlsm

**Hoja examinada:** `BD_26`.

**Información contemplada:**

- Código de cliente, nombre y RUC/DNI.
- Dirección de facturación e instalación.
- Nodo, caja, distrito, provincia, departamento y zona.
- Teléfono, celular y correo electrónico.
- Servicio, tipo de servicio, capacidad/ancho de banda y convenio.
- Tipo de documento, moneda, precio de instalación y precio de renta.
- Empresa, número de contrato, fecha y vencimiento.
- Modalidad y descripción de equipos.
- Fecha de activación, estado y fecha de desactivación.
- Técnico instalador.
- Observaciones, referencias IP/WiFi/router, contraseña, IPTV y estado de recojo de equipos.

### 15.3 Consideraciones de tratamiento de la información fuente

Los archivos contienen campos de acceso o configuración técnica. Este informe identifica dichos campos por su función, pero no reproduce valores de contraseñas ni credenciales. Esos valores no son necesarios para describir el proceso de gestión de clientes.

Los formatos son archivos de hoja de cálculo con extensión `.xlsm`; la inspección de su estructura y datos no equivale a una auditoría del código de sus macros ni permite afirmar qué automatizaciones ejecutan en todos los escenarios.

---

**Fin del informe — P01 Gestión de clientes (AS-IS).**
