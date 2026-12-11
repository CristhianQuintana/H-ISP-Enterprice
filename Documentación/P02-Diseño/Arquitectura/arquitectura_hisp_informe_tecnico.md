# Informe técnico de arquitectura de software

## Plataforma empresarial H-ISP --- COTAS PERÚ S.A.C.

**Versión:** 1.0\
**Estado:** Propuesta arquitectónica base para validación

## 1. Resumen ejecutivo

H-ISP se plantea como una plataforma empresarial integral para gestionar
procesos, información y operaciones de las empresas del grupo COTAS. No
se limita a un CRM ni a un sistema administrativo aislado: contempla
capacidades comerciales, financieras, operativas, logísticas, de
infraestructura, NOC, analítica y automatización inteligente,
incorporadas progresivamente.

Se propone iniciar con un **monolito modular**, diseñado mediante
**Domain-Driven Design (DDD)** y **Arquitectura Hexagonal (Ports and
Adapters)**. Se incorporará **Event-Driven Architecture (EDA)** para
comunicar hechos del negocio, **CQRS selectivo** para casos con
necesidades de lectura y escritura diferenciadas y procesamiento
asíncrono mediante **BullMQ + Redis**. **SOLID** y **Clean Code** serán
principios transversales.

Cada elemento resuelve un problema distinto:

-   El monolito modular permite construir y desplegar una primera
    solución integrada sin asumir desde el inicio los costos de una
    arquitectura distribuida.
-   DDD ayuda a comprender y delimitar procesos, reglas y modelos de
    negocio.
-   La arquitectura hexagonal protege la lógica empresarial frente a
    frameworks, bases de datos y servicios externos.
-   EDA permite comunicar módulos mediante hechos del negocio y reducir
    dependencias directas.
-   CQRS selectivo optimiza casos de lectura y escritura diferentes, sin
    duplicar toda la plataforma.
-   BullMQ permite ejecutar tareas demoradas o intensivas fuera del
    ciclo de respuesta HTTP.
-   SOLID y Clean Code orientan la mantenibilidad y evolución del
    código.

No se recomienda comenzar con microservicios, Kafka o Kubernetes sin una
necesidad demostrable. La separación lógica permitirá extraer
componentes a servicios independientes si el crecimiento, la autonomía
de despliegue, la carga o la disponibilidad lo justifican.

Esta propuesta es una **base arquitectónica sujeta a validación mediante
descubrimiento del negocio**. Las áreas y capacidades descritas no
constituyen por sí mismas un mapa definitivo de Bounded Contexts.

## 2. Contexto y alcance

### 2.1 Propósito

H-ISP busca centralizar y articular la gestión empresarial de las
compañías del grupo COTAS. La plataforma debe permitir:

1.  Administrar información corporativa y operativa.
2.  Gestionar clientes, proveedores y relaciones comerciales.
3.  Controlar facturación, cobranza, pagos y procesos financieros.
4.  Coordinar instalaciones, mantenimiento y atención en campo.
5.  Gestionar compras, inventario, almacenes y activos.
6.  Integrar información de infraestructura y sistemas de
    telecomunicaciones.
7.  Facilitar la supervisión del NOC y la gestión de incidentes.
8.  Proporcionar reportes para la toma de decisiones.
9.  Incorporar automatizaciones y capacidades de IA de forma controlada.

### 2.2 Modelo multiempresa

La plataforma debe soportar cuatro empresas mediante un modelo
**multiempresa híbrido**: algunas empresas compartirán determinados
datos o procesos, mientras que otras operaciones permanecerán separadas.

Se requiere:

-   Identidades corporativas centralizadas.
-   Membresías que relacionen usuarios con una o varias empresas.
-   Roles y permisos con alcance definido.
-   Datos exclusivos de una empresa.
-   Datos corporativos compartidos cuando exista una regla aprobada.
-   Relaciones explícitas para compartir información.
-   Trazabilidad de la empresa responsable de cada operación.

La autorización debe validarse en el backend en cada operación. Ocultar
opciones en la interfaz no es un control de seguridad suficiente. No
debe asumirse que clientes, proveedores, contratos, servicios, facturas
o pagos pueden compartirse entre empresas sin validar las reglas
legales, contables y operativas.

### 2.3 Primera fase funcional

La primera fase comunicada contempla:

-   Clientes.
-   Proveedores.
-   Cobranza.
-   Emisión de recibos y facturas.

Se debe distinguir entre recibos internos y comprobantes electrónicos
válidos conforme a las reglas tributarias aplicables. También deben
modelarse separadamente:

-   **Facturación:** proceso de generación y emisión del documento
    correspondiente.
-   **Obligación:** importe pendiente exigible conforme a las reglas del
    negocio.
-   **Cobranza:** seguimiento y recuperación de obligaciones.
-   **Pago:** movimiento o confirmación de dinero recibido o entregado.
-   **Aplicación de pago:** asignación de un pago a una o varias
    obligaciones.

Estas operaciones se relacionan, pero no son equivalentes. La
integración con SUNAT y/o PSE/OSE debe definirse según el proceso
tributario aprobado.

## 3. Requerimientos arquitectónicos

### 3.1 Funcionales de alto nivel

  -----------------------------------------------------------------------
  Código                              Requerimiento
  ----------------------------------- -----------------------------------
  RF-01                               Gestionar empresas, configuraciones
                                      y estructura corporativa.

  RF-02                               Gestionar usuarios, membresías,
                                      roles y permisos.

  RF-03                               Administrar clientes y proveedores
                                      según reglas de propiedad y
                                      compartición.

  RF-04                               Gestionar obligaciones, documentos
                                      de cobro y estados de cuenta.

  RF-05                               Emitir y consultar documentos de
                                      facturación e integrar servicios
                                      tributarios.

  RF-06                               Registrar pagos y aplicarlos a
                                      obligaciones.

  RF-07                               Mantener trazabilidad de
                                      operaciones y cambios relevantes.

  RF-08                               Incorporar progresivamente
                                      operaciones, logística, NOC e
                                      infraestructura.

  RF-09                               Generar reportes consolidados según
                                      los permisos del usuario.

  RF-10                               Ejecutar tareas automáticas y
                                      procesos asíncronos.
  -----------------------------------------------------------------------

RF-08 a RF-10 representan capacidades futuras y no implican que deban
completarse en la primera entrega.

### 3.2 No funcionales

-   **Mantenibilidad:** responsabilidades y dependencias claras.
-   **Escalabilidad:** capacidad de incrementar instancias de API y
    workers y optimizar consultas.
-   **Seguridad:** autenticación, autorización por empresa y recurso,
    auditoría y protección de integraciones.
-   **Integridad:** consistencia, trazabilidad e idempotencia en
    operaciones críticas.
-   **Interoperabilidad:** integración con sistemas externos mediante
    adaptadores y contratos.
-   **Disponibilidad:** respaldos, restauración y recuperación ante
    fallos.
-   **Evolución:** incorporar dominios sin reescribir capacidades
    existentes.
-   **Operabilidad:** registros estructurados y mecanismos de
    diagnóstico. La selección de una plataforma específica de monitoreo
    queda fuera de esta propuesta base.

## 4. Arquitectura principal: monolito modular

Se propone implementar H-ISP inicialmente como un **monolito modular**:
una aplicación integrada que se despliega como unidad principal, pero
cuyo código se divide en módulos con responsabilidades, interfaces y
dependencias controladas.

Esto implica que:

-   La API se ejecuta inicialmente como una aplicación integrada.
-   Los módulos comparten el despliegue y pueden compartir la instancia
    de PostgreSQL.
-   Cada módulo conserva sus reglas y responsabilidades.
-   La comunicación interna se realiza mediante casos de uso, interfaces
    o eventos definidos.
-   Se evitan dependencias arbitrarias entre módulos.
-   Los límites se diseñan para permitir una futura separación física
    cuando exista una razón.

**Monolito no significa código mezclado.** La calidad depende de que los
límites sean reales y se respeten en código, transacciones, datos e
integraciones.

### 4.1 ¿Por qué no iniciar con microservicios?

Los microservicios aportan independencia de despliegue, pero también
introducen problemas distribuidos desde el inicio:

-   Comunicación remota y fallos de red.
-   Consistencia entre servicios.
-   Autenticación y autorización entre servicios.
-   Observabilidad distribuida.
-   Versionado de contratos.
-   Reintentos, duplicados e idempotencia.
-   Operación y despliegue de múltiples servicios.
-   Mayor complejidad de pruebas e infraestructura.

Los límites definitivos del negocio aún deben descubrirse y validarse.
Distribuir prematuramente esos límites convertiría decisiones inciertas
en contratos difíciles de modificar. El monolito modular reduce esa
carga inicial y permite validar el modelo antes de asumir los costos de
distribución.

La decisión no descarta microservicios a futuro: la separación física
debe responder a necesidades demostrables, no a una preferencia
tecnológica.

## 5. DDD: modelado del dominio

### 5.1 Función

Domain-Driven Design (DDD) permite modelar procesos, reglas y lenguaje
empresarial antes de consolidar la estructura del código. La complejidad
de H-ISP no depende solo de pantallas o tablas: una operación comercial
puede originar una obligación financiera; un pago puede cancelar
parcialmente varias obligaciones; una instalación puede depender de un
contrato y recursos; un incidente de red puede originar una orden de
trabajo.

DDD ayuda a representar estas reglas explícitamente y evita que todo el
sistema dependa de un modelo genérico y ambiguo.

### 5.2 Conceptos fundamentales

-   **Lenguaje ubicuo:** vocabulario común entre negocio y tecnología.
    Términos como factura, comprobante, obligación, pago y aplicación de
    pago deben tener definiciones acordadas.
-   **Modelo de dominio:** conceptos, reglas, estados y comportamientos
    relevantes para un contexto.
-   **Entidad:** objeto con identidad y ciclo de vida propio.
-   **Objeto de valor:** objeto definido por sus atributos, como un
    importe y su moneda.
-   **Agregado:** conjunto que protege invariantes y se modifica
    mediante una raíz.
-   **Repositorio:** abstracción para recuperar y persistir agregados.
-   **Servicio de dominio:** regla que no pertenece naturalmente a una
    entidad específica.
-   **Evento de dominio:** hecho significativo ocurrido dentro de un
    contexto.
-   **Bounded Context:** límite dentro del cual un modelo y su lenguaje
    tienen significado coherente.
-   **Context Map:** representación de relaciones entre contextos.

### 5.3 Diferenciar área, dominio, contexto y módulo

  -----------------------------------------------------------------------
  Concepto                Significado             Ejemplo orientativo
  ----------------------- ----------------------- -----------------------
  Área empresarial        Unidad organizacional.  Finanzas, Operaciones,
                                                  NOC.

  Dominio                 Esfera de actividad y   Gestión financiera,
                          reglas del negocio.     operación de red.

  Subdominio              Parte especializada de  Cobranza.
                          un dominio.             

  Bounded Context         Frontera donde un       Contexto de
                          modelo es coherente.    facturación.

  Módulo de software      Unidad de               Módulo de facturación.
                          implementación.         

  Capacidad funcional     Función que ofrece el   Consultar deuda,
                          sistema.                registrar pago.
  -----------------------------------------------------------------------

No existe una correspondencia obligatoria uno a uno. Un área puede
participar en varios dominios; un contexto puede involucrar varias
áreas; un módulo puede implementar un contexto o una parte de él. Una
carpeta denominada `finance/` puede ser solo una agrupación
organizativa, no necesariamente un Bounded Context.

### 5.4 Dominios candidatos

La siguiente lista es una hipótesis para el descubrimiento, no un mapa
definitivo:

  -----------------------------------------------------------------------
  Agrupación                          Capacidades candidatas
  ----------------------------------- -----------------------------------
  Comercial                           Clientes, prospectos, contratos,
                                      servicios.

  Finanzas                            Facturación, cobranza, pagos,
                                      cuentas por cobrar, tesorería y
                                      contabilidad.

  Operaciones                         Instalaciones, mantenimiento,
                                      órdenes de trabajo y cuadrillas.

  NOC                                 Incidentes, alertas, disponibilidad
                                      y supervisión de red.

  Logística                           Compras, proveedores, almacenes,
                                      inventario y activos.

  Infraestructura / OSS               Equipos de red, aprovisionamiento e
                                      integraciones técnicas.

  Administración corporativa          Empresas, usuarios, membresías,
                                      roles y políticas.

  Analítica                           Indicadores, reportes y consultas
                                      consolidadas.

  Automatización e IA                 Agentes, reglas y asistencia a
                                      procesos.
  -----------------------------------------------------------------------

Durante el descubrimiento se identificará quién es dueño de cada dato,
qué reglas lo gobiernan, qué procesos lo modifican y qué información se
comparte.

### 5.5 Aporte de DDD

-   Reduce ambigüedades en términos empresariales.
-   Hace explícitas las reglas del negocio.
-   Evita módulos excesivamente acoplados.
-   Permite que cada contexto evolucione con un modelo coherente.
-   Ayuda a definir propiedad y compartición de datos.
-   Proporciona una base para decidir qué módulos podrían separarse en
    el futuro.

## 6. Arquitectura Hexagonal (Ports and Adapters)

### 6.1 Función

La arquitectura hexagonal organiza el interior de los módulos para que
la lógica empresarial no dependa directamente de tecnologías externas.
El dominio y los casos de uso no deben depender de NestJS, Prisma,
PostgreSQL, Redis, BullMQ ni APIs de terceros.

La dirección de las dependencias apunta hacia el núcleo de negocio. Los
adaptadores externos implementan puertos definidos por las capas
internas.

### 6.2 Componentes

-   **Dominio:** entidades, objetos de valor, reglas, invariantes y
    eventos. No importa clases del framework ni componentes de
    persistencia.
-   **Aplicación:** casos de uso que coordinan operaciones y utilizan
    puertos.
-   **Puertos:** contratos de entrada o salida que describen capacidades
    necesarias o expuestas.
-   **Adaptadores:** implementaciones concretas como controladores HTTP,
    repositorios Prisma, clientes de servicios externos y mecanismos de
    mensajería.

### 6.3 Estructura interna ilustrativa

``` text
billing/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── services/
│   ├── events/
│   └── repositories/
├── application/
│   ├── use-cases/
│   ├── ports/
│   └── dto/
├── infrastructure/
│   ├── persistence/
│   ├── external-services/
│   └── messaging/
└── presentation/
    ├── http/
    ├── controllers/
    └── validators/
```

Es una convención posible, no una estructura obligatoria. En otras
implementaciones los adaptadores de entrada y salida se agrupan bajo
`adapters/`. La arquitectura hexagonal define límites y dirección de
dependencias, no una nomenclatura única de carpetas.

### 6.4 Flujo de ejemplo

Para registrar un pago:

1.  Un controlador HTTP recibe la solicitud.
2.  Valida el formato y delega en el caso de uso.
3.  El caso de uso coordina el proceso mediante puertos.
4.  El dominio valida reglas e invariantes.
5.  Un adaptador implementa el repositorio mediante Prisma.
6.  La transacción se confirma en PostgreSQL.
7.  Si corresponde, se registra un evento para publicación posterior.

El controlador no debe ejecutar directamente reglas financieras ni
construir consultas complejas de persistencia.

### 6.5 Aporte

-   Aísla las reglas empresariales de las tecnologías.
-   Facilita pruebas unitarias del dominio y casos de uso.
-   Permite sustituir adaptadores sin reescribir el núcleo.
-   Reduce el acoplamiento con servicios externos.
-   Facilita integrar proveedores tributarios, bancos y plataformas de
    telecomunicaciones.

## 7. Event-Driven Architecture (EDA)

### 7.1 Función

EDA se utilizará para comunicar hechos del negocio cuando el consumidor
no necesite una respuesta inmediata del productor. Un evento expresa
algo que ya ocurrió.

Ejemplos ilustrativos:

-   `CustomerCreated`
-   `InvoiceIssued`
-   `PaymentRegistered`
-   `PaymentApplied`
-   `WorkOrderCreated`
-   `NetworkIncidentDetected`

Los nombres definitivos se establecerán al diseñar cada contexto.

### 7.2 Llamadas directas y eventos

Una **llamada directa** se utiliza cuando el caso de uso necesita una
respuesta para continuar, por ejemplo, validar un permiso.

Un **evento** se utiliza cuando un módulo comunica un hecho para que
otros procesos reaccionen sin que el productor conozca todos sus
consumidores. Por ejemplo, después de registrar un pago, otros procesos
autorizados podrían actualizar una proyección o generar una
notificación.

No todo intercambio debe convertirse en evento. El uso indiscriminado
dificulta rastrear flujos y consistencia.

### 7.3 Eventos de dominio e integración

-   **Evento de dominio:** hecho significativo dentro del modelo de un
    contexto.
-   **Evento de integración:** contrato publicado para que otros módulos
    o sistemas reaccionen.

Un evento interno no debe convertirse automáticamente en público. El
contexto productor controla qué información expone y mantiene estable el
contrato.

### 7.4 Transactional Outbox

Cuando una operación guarda datos en PostgreSQL y publica un evento por
separado, puede ocurrir que la transacción se confirme y la publicación
falle, o que se publique un hecho cuya transacción luego falle.

Para reducir el riesgo se propone **Transactional Outbox** en
operaciones que requieran entrega confiable:

1.  La operación de negocio y el evento pendiente se guardan en la misma
    transacción PostgreSQL.
2.  Un publicador consulta los eventos pendientes.
3.  Publica el evento en el mecanismo definido.
4.  Registra el estado de entrega.
5.  Si falla, reintenta según una política controlada.

Los consumidores deben ser idempotentes: procesar dos veces el mismo
evento no debe duplicar el efecto empresarial.

### 7.5 Contrato de evento

Debe considerar:

-   Identificador único.
-   Tipo y versión.
-   Fecha y hora de ocurrencia.
-   Contexto o sistema emisor.
-   Identificador de correlación.
-   Empresa asociada, cuando corresponda.
-   Referencia al agregado afectado.
-   Datos mínimos necesarios.

No deben publicarse contraseñas, tokens ni datos personales
innecesarios.

### 7.6 Aporte

-   Reduce dependencias directas.
-   Permite reaccionar a hechos del negocio.
-   Facilita automatizaciones y notificaciones.
-   Ejecuta procesos posteriores sin bloquear solicitudes.
-   Prepara integraciones y una eventual distribución de servicios.

## 8. CQRS selectivo

CQRS (Command Query Responsibility Segregation) separa conceptualmente
operaciones que modifican el estado de las consultas:

-   **Command:** solicita una modificación y debe respetar las reglas
    del dominio.
-   **Query:** consulta información sin modificar el estado empresarial.

CQRS no exige dos bases de datos, dos aplicaciones ni microservicios.
Tampoco implica que cada pantalla necesite un modelo de lectura
independiente.

Se aplicará solo cuando exista una razón funcional o técnica, por
ejemplo:

-   Consultas consolidadas de deuda por empresa, cliente y periodo.
-   Tableros que combinan datos de varios contextos.
-   Reportes con filtros complejos y grandes volúmenes.
-   Vistas de seguimiento con necesidades distintas del modelo
    transaccional.

Las escrituras siempre deben pasar por casos de uso que validen las
reglas. Las consultas simples no necesitan infraestructura CQRS
adicional.

Las proyecciones alimentadas por eventos pueden tener retraso respecto
de la escritura: esto es **consistencia eventual**. Solo debe utilizarse
cuando el negocio lo permita. No debe usarse para sustituir una consulta
financiera que requiera un saldo autoritativo e inmediato.

**Aporte:** optimiza consultas complejas sin debilitar las reglas de
escritura y permite construir reportes especializados de manera
selectiva.

## 9. Procesamiento asíncrono: BullMQ + Redis

BullMQ gestionará trabajos que no necesitan ejecutarse dentro del tiempo
de respuesta HTTP. Redis será infraestructura de colas y coordinación,
no fuente oficial de datos transaccionales.

Casos candidatos:

-   Notificaciones.
-   Generación de documentos y reportes.
-   Importaciones y exportaciones.
-   Procesamiento de archivos.
-   Sincronización con servicios externos.
-   Reintentos de integraciones.
-   Tareas programadas.
-   Publicación o consumo de eventos.

Reglas operativas:

-   Diseñar jobs idempotentes cuando sea posible.
-   Definir intentos máximos y backoff.
-   Establecer timeouts.
-   Registrar errores y resultados.
-   No incluir secretos innecesarios en los payloads.
-   Definir recuperación de trabajos fallidos.
-   No considerar completada una operación empresarial solo porque el
    job fue encolado.
-   Mantener el estado autoritativo en PostgreSQL.

La emisión de comprobantes electrónicos requiere especial cuidado para
evitar duplicar emisiones durante reintentos.

**Aporte:** evita bloquear solicitudes HTTP con tareas prolongadas y
permite controlar reintentos y ejecución diferida.

## 10. SOLID y Clean Code

SOLID y Clean Code no son arquitecturas de despliegue ni sustituyen DDD
o hexagonal. Orientan la calidad del diseño interno.

  -----------------------------------------------------------------------
  Principio                           Aplicación
  ----------------------------------- -----------------------------------
  Single Responsibility               Cada componente tiene una
                                      responsabilidad coherente.

  Open/Closed                         Extender comportamientos mediante
                                      abstracciones cuando sea apropiado.

  Liskov Substitution                 Las implementaciones respetan los
                                      contratos de sus abstracciones.

  Interface Segregation               Interfaces pequeñas y orientadas a
                                      los consumidores.

  Dependency Inversion                Dominio y aplicación no dependen de
                                      detalles concretos de
                                      infraestructura.
  -----------------------------------------------------------------------

Prácticas Clean Code:

-   Nombres que expresen intención.
-   Funciones con propósito claro.
-   Evitar duplicación injustificada.
-   Separar validación de formato y reglas de negocio.
-   Manejar errores explícitamente.
-   Mantener convenciones consistentes.
-   Evitar abstracciones prematuras.
-   Documentar reglas complejas.
-   Mantener pruebas automatizadas relevantes.

**Aporte:** reduce el costo de mantenimiento y evita que el monolito
modular se convierta en un monolito rígido y acoplado.

## 11. Cómo se complementan las decisiones

  -----------------------------------------------------------------------
  Elemento                Problema que resuelve   Aporte
  ----------------------- ----------------------- -----------------------
  Monolito modular        Complejidad de          Plataforma integrada
                          despliegue inicial.     con límites internos.

  DDD                     Ambigüedad y            Modelos, lenguaje y
                          complejidad del         límites funcionales.
                          negocio.                

  Hexagonal               Acoplamiento entre      Protege el núcleo y
                          negocio y tecnología.   facilita pruebas.

  EDA                     Dependencias directas   Comunica hechos y
                          entre procesos.         habilita reacciones
                                                  desacopladas.

  CQRS selectivo          Diferencias entre       Optimiza lecturas
                          consultas y escrituras. justificadas.

  BullMQ + Redis          Tareas demoradas o      Procesamiento asíncrono
                          intensivas.             y reintentos.

  SOLID                   Diseño interno difícil  Cohesión, contratos y
                          de mantener.            dependencias
                                                  controladas.

  Clean Code              Código difícil de       Legibilidad y
                          comprender.             consistencia.

  Transactional Outbox    Pérdida o               Vincula transacción y
                          inconsistencia en       entrega confiable.
                          publicación de eventos. 
  -----------------------------------------------------------------------

### 11.1 Flujo integrado: registrar un pago

1.  El usuario solicita registrar un pago.
2.  La API valida identidad, membresía y permisos para la empresa.
3.  El adaptador de entrada invoca el caso de uso.
4.  El caso de uso coordina el proceso financiero.
5.  El dominio valida importe, moneda, estado e invariantes.
6.  El adaptador de persistencia guarda el pago y cambios asociados en
    PostgreSQL.
7.  En la misma transacción se registra el evento Outbox, si
    corresponde.
8.  Un publicador entrega el evento a consumidores autorizados.
9.  BullMQ puede gestionar tareas posteriores, como notificaciones o
    reportes.
10. Las consultas de estado de cuenta utilizan el modelo de lectura
    apropiado.

DDD protege las reglas; hexagonal separa adaptadores; el monolito
modular delimita implementación; Outbox y EDA coordinan hechos; BullMQ
procesa tareas asíncronas.

## 12. Arquitectura lógica de alto nivel

``` text
                    USUARIOS Y SISTEMAS CLIENTE
              Web corporativa / aplicaciones / integraciones
                                  |
                                  v
                         NGINX - PROXY INVERSO
                                  |
                                  v
                      API H-ISP (NestJS + Fastify)
                                  |
             +--------------------+--------------------+
             |                    |                    |
             v                    v                    v
       AUTENTICACIÓN         MÓDULOS DEL          ADAPTADORES
       Y AUTORIZACIÓN        MONOLITO MODULAR     DE ENTRADA
                                  |
          +-----------------------+-------------------------+
          |           |            |          |             |
          v           v            v          v             v
       Comercial   Finanzas   Operaciones    NOC        Logística
          |           |            |          |             |
          +-----------+------------+----------+-------------+
                                  |
                     DDD + ARQUITECTURA HEXAGONAL
                     Dominio / Aplicación / Puertos
                                  |
              +-------------------+-------------------+
              |                   |                   |
              v                   v                   v
         PostgreSQL         Outbox / eventos     Adaptadores
       datos oficiales      de integración       externos
                                  |
                           Publicador eventos
                                  |
                           Consumidores / jobs
                                  |
                            BullMQ + Redis
                                  |
                              WORKERS
                                  |
                   Notificaciones / reportes /
                    tareas / integraciones externas
```

Es una vista lógica, no un despliegue físico definitivo. Los módulos
indicados son agrupaciones de alto nivel que deben refinarse después del
descubrimiento DDD.

### 12.1 Integraciones externas previstas

Según los procesos aprobados, H-ISP podría integrarse con:

-   SUNAT y/o proveedores PSE u OSE.
-   Bancos o pasarelas de pago.
-   Plataformas de infraestructura y gestión de red.
-   MikroTik, OLT, ONT y RADIUS.
-   Servicios de correo, mensajería y notificaciones.

Cada integración debe encapsularse mediante un adaptador. El dominio no
debe depender directamente del SDK o API de un proveedor.

## 13. Stack tecnológico

  -----------------------------------------------------------------------
  Componente              Tecnología              Responsabilidad
  ----------------------- ----------------------- -----------------------
  Frontend                React + TypeScript +    Interfaz web
                          Vite                    corporativa.

  Estilos                 Tailwind CSS            Estilos y componentes
                                                  visuales.

  Backend                 NestJS + Fastify +      API y lógica de
                          TypeScript              aplicación.

  Base de datos           PostgreSQL              Persistencia
                                                  transaccional y fuente
                                                  de verdad.

  ORM                     Prisma                  Acceso a datos y
                                                  migraciones.

  Caché y colas           Redis                   Infraestructura de
                                                  caché y BullMQ.

  Jobs                    BullMQ                  Procesamiento
                                                  asíncrono.

  Proxy inverso           Nginx                   Entrada HTTP/HTTPS y
                                                  enrutamiento.

  Contenedores            Docker                  Empaquetado y ejecución
                                                  consistente.

  Despliegue inicial      Docker Compose          Gestión del despliegue
                                                  inicial.
  -----------------------------------------------------------------------

Justificación:

-   **React + TypeScript:** interfaz por componentes y tipado estático.
-   **NestJS + Fastify:** estructura modular, inyección de dependencias
    y adaptador HTTP eficiente.
-   **PostgreSQL:** integridad referencial, transacciones y control de
    concurrencia.
-   **Prisma:** acceso tipado y migraciones; debe permanecer en
    infraestructura.
-   **Redis + BullMQ:** trabajos asíncronos; Redis no reemplaza
    PostgreSQL.
-   **Nginx:** proxy inverso y gestión de entrada HTTPS.
-   **Docker + Compose:** entornos reproducibles y despliegue inicial
    manejable.

No se recomienda incorporar inicialmente Kubernetes, Kafka, service
mesh, microservicios por área, Event Sourcing generalizado ni dos bases
de datos para CQRS sin un requerimiento demostrado.

## 14. Diseño multiempresa y seguridad

### 14.1 Identidad y acceso

Separar conceptualmente:

-   **Usuario:** identidad de una persona.
-   **Empresa:** entidad del grupo.
-   **Membresía:** relación usuario-empresa.
-   **Rol:** conjunto de permisos.
-   **Permiso:** acción autorizada.
-   **Alcance:** ámbito de autorización, como empresa, área o recurso.

Un usuario puede pertenecer a una o varias empresas. Los permisos
efectivos deben considerar identidad, membresía, rol, alcance y contexto
de la operación.

### 14.2 Clasificación de información

Cada entidad debe clasificarse como:

1.  **Global:** configuración común de la plataforma.
2.  **Propia de empresa:** pertenece a una empresa.
3.  **Compartida:** accesible por varias empresas mediante relación
    explícita.
4.  **Transaccional:** conserva la empresa responsable de la operación.
5.  **Derivada o analítica:** se construye desde otros datos respetando
    permisos.

No se debe agregar `company_id` indiscriminadamente a todas las tablas.
Cada relación debe responder a una regla de propiedad y alcance.

### 14.3 Controles

-   Autenticación robusta y almacenamiento seguro de credenciales.
-   Autorización en backend para cada operación.
-   Validación de membresía y empresa activa.
-   Principio de mínimo privilegio.
-   Protección contra acceso horizontal entre empresas.
-   Validación y normalización de entradas.
-   Protección de secretos y credenciales.
-   TLS en comunicaciones.
-   Auditoría de operaciones críticas.
-   Políticas de retención y protección de datos.
-   Gestión de sesiones, expiración y revocación.
-   Rate limiting en endpoints expuestos.

### 14.4 PostgreSQL RLS

Puede evaluarse Row-Level Security (RLS) como defensa adicional para
tablas que requieran aislamiento por empresa. RLS no sustituye la
autorización de aplicación. Requiere establecer correctamente el
contexto de empresa por transacción, evitar fugas de contexto en
conexiones reutilizadas y probar las políticas. Debe documentarse antes
de activarse en producción.

## 15. Persistencia y consistencia

PostgreSQL será la fuente autoritativa de datos transaccionales. Redis
podrá almacenar caché y estados temporales de colas, pero no será la
fuente definitiva de facturas, obligaciones, pagos, aplicaciones o
saldos.

Las operaciones que requieren consistencia inmediata deben ejecutarse en
transacciones adecuadas. Los procesos entre contextos deben definir
estados intermedios, contratos, compensaciones y reconciliación cuando
corresponda.

Las migraciones deben estar versionadas, revisarse antes de producción,
probarse en un entorno equivalente, contar con respaldo y evitar cambios
destructivos sin transición controlada.

## 16. Pruebas y calidad

  -----------------------------------------------------------------------
  Nivel                   Objetivo                Ejemplo
  ----------------------- ----------------------- -----------------------
  Unitarias               Reglas aisladas.        Cálculo de saldos.

  Aplicación              Casos de uso.           Registrar pago.

  Integración             Adaptadores y           Repositorio
                          persistencia.           Prisma/PostgreSQL.

  Contrato                Compatibilidad entre    Eventos y APIs.
                          módulos.                

  End-to-end              Flujos completos.       Crear obligación y
                                                  aplicar pago.

  Seguridad               Accesos y               Aislamiento
                          vulnerabilidades.       multiempresa.

  Rendimiento             Comportamiento bajo     Consultas de cartera.
                          carga.                  
  -----------------------------------------------------------------------

Se debe priorizar la autorización multiempresa, integridad financiera,
idempotencia, manejo de fallos e integraciones. La cobertura de código
no debe ser el único indicador de calidad: debe complementarse con
escenarios y aserciones significativas.

## 17. Despliegue inicial

El despliegue inicial puede ejecutarse en servidor propio mediante
Docker Compose, sujeto a disponibilidad y aprobación del NOC.

Componentes:

-   Nginx.
-   API H-ISP.
-   Workers BullMQ.
-   PostgreSQL.
-   Redis.

La base de datos debe contar con almacenamiento persistente, respaldos y
controles de acceso; no debe exponerse directamente a Internet.

### 17.1 Dimensionamiento preliminar

Referencia inicial solicitada:

-   8 vCPU.
-   16 GB RAM.
-   300 GB SSD NVMe.
-   Ubuntu Server 24.04 LTS.
-   Red de 1 Gbps.

Es una estimación, no una garantía de capacidad. Debe validarse con
concurrencia, volumen de datos, archivos, retención, reportes, workers y
crecimiento.

### 17.2 Respaldo y recuperación

Definir frecuencia, retención, ubicación y protección de copias; pruebas
de restauración; objetivos RPO/RTO aprobados; y procedimiento ante
pérdida o corrupción. Un respaldo no es confiable hasta que se haya
probado su restauración.

## 18. Estrategia de implementación

### Etapa 0 --- Descubrimiento

-   Entrevistar responsables de las cuatro empresas.
-   Documentar procesos y excepciones.
-   Definir vocabulario.
-   Elaborar mapa de dominios y subdominios.
-   Identificar candidatos a Bounded Contexts.
-   Definir propiedad y compartición de datos.
-   Validar clientes, proveedores, facturación, cobranza y pagos.
-   Definir matriz de permisos.

**Resultado:** modelo de negocio y límites iniciales validados.

### Etapa 1 --- Fundamentos

-   Repositorio y estándares.
-   Estructura inicial del monolito modular.
-   Autenticación y autorización.
-   Empresas y membresías.
-   Persistencia, migraciones y auditoría.
-   Ambientes y despliegue.
-   Pruebas y CI.

**Resultado:** base técnica segura y ejecutable.

### Etapa 2 --- Primera entrega

-   Clientes.
-   Proveedores.
-   Obligaciones y cobranza.
-   Facturación y documentos aplicables.
-   Integración tributaria definida y aprobada.
-   Registro y aplicación de pagos, según alcance.
-   Reportes iniciales.

**Resultado:** procesos iniciales con trazabilidad y aislamiento
multiempresa.

### Etapa 3 --- Incorporación progresiva

Operaciones, NOC, logística, infraestructura/OSS, analítica y
automatización/IA. Cada incorporación depende de procesos validados y
límites definidos.

### Etapa 4 --- Optimización y distribución

Evaluar extracción de servicios solo ante necesidades medibles de escala
independiente, disponibilidad, despliegue autónomo, cargas distintas o
aislamiento operativo.

## 19. Criterios para extraer un microservicio

Un módulo no debe convertirse en microservicio solo porque tenga carpeta
propia o represente un área. Antes de extraerlo debe comprobarse:

1.  Responsabilidad de negocio delimitada.
2.  Modelo y contratos estables.
3.  Necesidad de escalar o desplegar independientemente.
4.  Propiedad de datos sin escrituras directas de otros módulos.
5.  Fallos e integraciones administrables de forma independiente.
6.  Capacidad operativa para mantener otro servicio.
7.  Beneficio superior al costo de distribución.

La extracción requiere contratos versionados, propiedad de datos,
autenticación entre servicios, idempotencia, observabilidad y plan de
migración.

## 20. Riesgos y mitigaciones

  -----------------------------------------------------------------------
  Riesgo                  Consecuencia            Mitigación
  ----------------------- ----------------------- -----------------------
  Límites de dominio      Acoplamiento y cambios  Descubrimiento DDD y
  incorrectos             costosos.               validación.

  Monolito sin límites    Código rígido.          Reglas de dependencia y
  reales                                          pruebas modulares.

  Exceso de eventos       Flujos difíciles de     Publicar solo hechos
                          rastrear.               relevantes.

  Eventos duplicados o    Procesos                Outbox, idempotencia y
  perdidos                inconsistentes.         reconciliación.

  Aislamiento             Exposición de datos.    Autorización, pruebas y
  multiempresa                                    RLS cuando aplique.
  insuficiente                                    

  CQRS prematuro          Complejidad             Aplicarlo
                          innecesaria.            selectivamente.

  Fallos externos         Interrupción de         Adaptadores, timeouts y
                          procesos.               reintentos.

  Procesos financieros    Errores de documentos y Validación con Finanzas
  ambiguos                saldos.                 y responsables
                                                  tributarios.

  Falta de gobierno       Implementaciones        ADR, estándares,
  técnico                 inconsistentes.         revisiones y pruebas.

  Infraestructura         Lentitud o              Pruebas de carga y
  insuficiente            indisponibilidad.       dimensionamiento.
  -----------------------------------------------------------------------

## 21. Gobierno de arquitectura

Mantener como documentación viva:

-   **Architecture Decision Records (ADR):** decisiones, contexto,
    alternativas y consecuencias.
-   **Domain Map:** dominios, subdominios y contextos validados.
-   **Context Map:** relaciones e integraciones.
-   **Catálogo de eventos:** versiones, productores y consumidores.
-   **Contratos API:** endpoints, esquemas, autenticación y errores.
-   **Modelo de permisos:** roles, acciones y alcances.
-   **Modelo de datos:** propiedad, clasificación y relaciones.
-   **Diagramas de despliegue:** componentes, redes y dependencias.
-   **Plan de pruebas:** calidad funcional, seguridad y rendimiento.
-   **Runbooks:** despliegue, respaldo, restauración y fallos.

Las decisiones que afecten límites, propiedad de datos, contratos o
seguridad deben quedar documentadas.

## 22. Decisiones y validaciones pendientes

### Base arquitectónica propuesta

  Decisión                   Propuesta
  -------------------------- ---------------------------------------------
  Arquitectura inicial       Monolito modular.
  Modelado                   DDD.
  Diseño interno             Arquitectura Hexagonal.
  Comunicación desacoplada   EDA selectiva.
  Lecturas y escrituras      CQRS selectivo.
  Procesamiento asíncrono    BullMQ + Redis.
  Persistencia               PostgreSQL.
  ORM                        Prisma.
  Backend                    NestJS + Fastify + TypeScript.
  Frontend                   React + TypeScript + Vite + Tailwind CSS.
  Despliegue                 Docker + Docker Compose + Nginx.
  Calidad                    SOLID, Clean Code y pruebas automatizadas.
  Evolución                  Extracción gradual si existe justificación.

### Pendientes de validación

-   Mapa definitivo de dominios y Bounded Contexts.
-   Reglas para compartir clientes y proveedores.
-   Responsabilidad sobre facturación y comprobantes.
-   Flujo de obligaciones, cobranza, pagos y aplicación.
-   Matriz de permisos y segregación de funciones.
-   Integraciones tributarias y financieras.
-   Auditoría, conservación y protección de datos.
-   Disponibilidad, RPO y RTO.
-   Dimensionamiento definitivo.

La arquitectura puede ofrecer mecanismos para soportar estas
necesidades, pero no debe inventar reglas empresariales no aprobadas.

## 23. Conclusión técnica

La combinación propuesta equilibra estructura, mantenibilidad,
integración y evolución. El monolito modular permite comenzar con una
plataforma integrada y operativamente manejable. DDD representa la
complejidad empresarial y define límites funcionales. La arquitectura
hexagonal protege las reglas frente a cambios tecnológicos. EDA y
Transactional Outbox coordinan procesos desacoplados y confiables. CQRS
selectivo optimiza consultas justificadas. BullMQ procesa trabajos
asíncronos, mientras SOLID y Clean Code mantienen la calidad interna.

La condición principal de éxito no será la cantidad de patrones
implementados, sino la calidad con que se descubran los procesos de las
cuatro empresas, se definan responsabilidades y se respeten los
contratos entre módulos.

**Recomendación:** construir H-ISP como un monolito modular guiado por
DDD, con arquitectura hexagonal en sus módulos, eventos y procesamiento
asíncrono selectivos, y CQRS únicamente donde exista una necesidad
comprobada. Así se evita complejidad distribuida prematura y se conserva
una ruta técnica para escalar la plataforma.

## 24. Referencias técnicas

1.  Evans, Eric. *Domain-Driven Design: Tackling Complexity in the Heart
    of Software*. Addison-Wesley, 2003.
2.  Vernon, Vaughn. *Implementing Domain-Driven Design*. Addison-Wesley,
    2013.
3.  Fowler, Martin. *Patterns of Enterprise Application Architecture*.
    Addison-Wesley, 2002.
4.  Cockburn, Alistair. "Hexagonal Architecture". Artículo sobre Ports
    and Adapters.
5.  Richardson, Chris. *Microservices Patterns*. Manning, 2018.
6.  Kleppmann, Martin. *Designing Data-Intensive Applications*.
    O'Reilly, 2017.
7.  PostgreSQL: https://www.postgresql.org/docs/
8.  NestJS: https://docs.nestjs.com/
9.  Prisma: https://www.prisma.io/docs
10. BullMQ: https://docs.bullmq.io/
11. Redis: https://redis.io/docs/

**Nota:** este informe define una propuesta de arquitectura de software.
No constituye una especificación funcional completa, un diseño físico de
base de datos, una evaluación de cumplimiento tributario ni una
aprobación de infraestructura.
