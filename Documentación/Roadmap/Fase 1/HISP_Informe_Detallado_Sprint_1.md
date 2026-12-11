# H-ISP --- Informe detallado del Sprint 1

## Fundamentos de arquitectura, seguridad e identidad de la plataforma web

**Organización:** COTAS PERÚ S.A.C.\
**Sistema:** Corporación ISONET (plataforma web H-ISP)\
**Fase:** Fase 1 --- MVP web\
**Sprint:** 1 de 3\
**Duración planificada:** 5 días laborables\
**Versión:** 1.0\
**Estado del documento:** Plan de trabajo propuesto, sujeto a validación
técnica y funcional

------------------------------------------------------------------------

## 1. Propósito del Sprint

Construir la base técnica y funcional sobre la que se desarrollarán los
módulos empresariales de H-ISP. Al finalizar este sprint, el equipo debe
contar con una aplicación web ejecutable, una arquitectura modular
organizada, una conexión segura con PostgreSQL, un mecanismo de
autenticación, una estructura inicial de usuarios y empresas, y un
sistema de autorización que permita controlar el acceso por empresa,
módulo y acción.

El Sprint 1 no busca implementar todavía los procesos completos de
clientes, proveedores, facturación ni cobranza. Su propósito es dejar
resueltos los cimientos que esos módulos necesitan para funcionar de
forma segura y consistente.

### Resultado principal esperado

Una versión base de Corporación ISONET en la que un usuario autorizado
pueda iniciar sesión, acceder únicamente a las empresas y opciones que
le correspondan, navegar por la estructura principal del sistema y
ejecutar operaciones administrativas iniciales con trazabilidad.

------------------------------------------------------------------------

## 2. Objetivos específicos

1.  Definir y preparar la arquitectura técnica del backend y frontend.
2.  Configurar los entornos de desarrollo, variables de entorno y
    ejecución local mediante contenedores.
3.  Establecer la conexión con PostgreSQL y la estrategia inicial de
    migraciones.
4.  Implementar el modelo inicial multiempresa para soportar las cuatro
    empresas del grupo dentro de una plataforma y base de datos
    centralizadas.
5.  Implementar autenticación y gestión básica de sesiones.
6.  Implementar usuarios, roles, permisos y asignaciones de acceso.
7.  Aplicar autorización en el backend, no solamente ocultamiento de
    opciones en la interfaz.
8.  Construir el layout general: menú lateral, barra superior, Home y
    estructura de navegación.
9.  Incorporar auditoría para eventos relevantes de seguridad y
    administración.
10. Ejecutar pruebas técnicas y funcionales que permitan aceptar la base
    del sistema.

------------------------------------------------------------------------

## 3. Alcance del Sprint

### 3.1 Incluido

-   Repositorio y estructura inicial del proyecto.
-   Backend NestJS con organización modular y separación por capas.
-   Frontend web con TypeScript, según el framework que se confirme
    antes de iniciar.
-   PostgreSQL y ORM Prisma.
-   Docker y Docker Compose para el entorno de desarrollo.
-   Configuración de variables de entorno y secretos fuera del código
    fuente.
-   Entidades iniciales de empresa, usuario, rol, permiso, asignación y
    sesión, según el diseño aprobado.
-   Login, logout y validación de credenciales.
-   Hash seguro de contraseñas.
-   Autorización por permisos en endpoints.
-   Separación de datos por empresa.
-   Selección o contexto de empresa activa, si el usuario tiene más de
    una asignada.
-   Home inicial como centro de navegación.
-   Menú lateral y barra superior.
-   Registro de auditoría de eventos críticos.
-   Pruebas unitarias, de integración y de autorización para los
    componentes desarrollados.
-   Documentación técnica mínima para levantar y probar el sistema.

### 3.2 Fuera del alcance

-   CRUD completo de clientes y servicios.
-   Gestión funcional completa de proveedores.
-   Emisión de recibos, invoices o comprobantes electrónicos.
-   Integración operativa con SUNAT o proveedores de facturación.
-   Registro y aplicación de pagos, saldos y detracciones.
-   App móvil Flutter.
-   Funcionalidad offline y sincronización móvil.
-   Instalaciones técnicas, actas, firmas manuscritas y evidencias
    fotográficas.
-   Integraciones bancarias o pasarelas de pago.
-   Automatización de compras, cotizaciones u órdenes de compra no
    acreditadas en el levantamiento.
-   Dashboard analítico completo. El Dashboard será una opción
    independiente; la Home será el punto de entrada y navegación.
-   Despliegue definitivo a producción, salvo que la infraestructura y
    las condiciones de liberación estén aprobadas. El sprint debe dejar
    el procedimiento de despliegue preparado y probado en un entorno
    controlado.

------------------------------------------------------------------------

## 4. Decisiones técnicas que deben cerrarse antes de desarrollar

Estas decisiones no deben resolverse mediante supuestos silenciosos.
Deben registrarse en el acta de inicio del sprint.

  -----------------------------------------------------------------------
  Decisión                            Criterio de trabajo
  ----------------------------------- -----------------------------------
  Framework frontend                  Confirmar una sola alternativa:
                                      Next.js + TypeScript o React +
                                      Vite + TypeScript. No iniciar dos
                                      implementaciones paralelas.

  Backend                             NestJS + TypeScript.

  Arquitectura                        Monolito modular; cada módulo con
                                      separación de dominio, aplicación,
                                      infraestructura y presentación
                                      cuando corresponda.

  Base de datos                       PostgreSQL centralizada.

  ORM                                 Prisma.

  Contenedores                        Docker y Docker Compose para
                                      desarrollo y pruebas.

  Multiempresa                        Una plataforma y una base de datos,
                                      con aislamiento lógico por
                                      `company_id` y validación
                                      obligatoria en backend.

  Autorización                        RBAC como base, complementado con
                                      alcance por empresa y recurso
                                      cuando sea necesario.

  Sesiones                            Definir estrategia de sesión,
                                      expiración, renovación, revocación
                                      y almacenamiento seguro antes de
                                      implementar.

  Segundo factor                      Confirmar el mecanismo de
                                      verificación, canal, vigencia del
                                      código, reintentos y recuperación.

  Auditoría                           Definir eventos obligatorios, datos
                                      registrados, retención y acceso a
                                      los registros.
  -----------------------------------------------------------------------

**Importante:** la duración de sesión, el método de segundo factor y las
reglas detalladas de recuperación deben respetar las decisiones
funcionales confirmadas. No se deben inventar valores de seguridad ni
flujos de negocio.

------------------------------------------------------------------------

## 5. Desglose de trabajo por componentes

### 5.1 Preparación del proyecto y repositorio

**Objetivo:** dejar un proyecto reproducible, versionado y preparado
para que el equipo trabaje sin depender de configuraciones manuales no
documentadas.

**Tareas:**

1.  Crear o preparar el repositorio principal del sistema.
2.  Definir estrategia de ramas y convenciones de commits.
3.  Establecer estructura de carpetas para backend, frontend,
    documentación e infraestructura.
4.  Configurar TypeScript y reglas de calidad de código.
5.  Configurar archivos de ejemplo de variables de entorno
    (`.env.example`).
6.  Excluir secretos, credenciales y archivos locales del control de
    versiones.
7.  Configurar scripts de desarrollo, compilación, pruebas y lint.
8.  Documentar requisitos de instalación y comandos para iniciar el
    proyecto.
9.  Verificar que un integrante distinto del autor pueda clonar e
    iniciar el proyecto siguiendo la documentación.

**Criterios de aceptación:**

-   El repositorio contiene la estructura acordada.
-   No existen contraseñas, tokens ni claves reales versionadas.
-   El proyecto puede instalarse y ejecutarse siguiendo instrucciones
    documentadas.
-   Los comandos básicos de lint, build y test están disponibles.
-   Las ramas y convenciones de trabajo están documentadas.

### 5.2 Arquitectura del backend

**Objetivo:** construir una base NestJS modular que permita incorporar
los procesos P01--P06 sin mezclar responsabilidades.

**Tareas:**

1.  Crear la aplicación NestJS.
2.  Configurar módulos transversales iniciales: configuración, base de
    datos, autenticación, autorización, usuarios, empresas y auditoría.
3.  Definir las capas de cada módulo:
    -   `domain`: entidades, objetos de valor, reglas e interfaces del
        dominio.
    -   `application`: casos de uso y orquestación.
    -   `infrastructure`: Prisma, persistencia, servicios externos y
        adaptadores.
    -   `presentation`: controladores, DTO, guards y validación HTTP.
4.  Definir convenciones de nombres, DTO, excepciones y respuestas de
    API.
5.  Configurar validación de entrada y transformación de datos.
6.  Centralizar el manejo de errores.
7.  Configurar documentación de API, preferentemente OpenAPI/Swagger
    para el entorno de desarrollo.
8.  Establecer versionado inicial de rutas, por ejemplo `/api/v1`.
9.  Separar configuración por ambiente.
10. Verificar que los módulos no accedan directamente a detalles de
    infraestructura de otros módulos sin contratos definidos.

**Estructura de referencia:**

``` text
backend/
  src/
    modules/
      auth/
        domain/
        application/
        infrastructure/
        presentation/
      users/
        domain/
        application/
        infrastructure/
        presentation/
      companies/
        domain/
        application/
        infrastructure/
        presentation/
      access-control/
        domain/
        application/
        infrastructure/
        presentation/
      audit/
        domain/
        application/
        infrastructure/
        presentation/
    shared/
      config/
      database/
      errors/
      guards/
      decorators/
      logging/
    main.ts
```

La estructura es una referencia de organización. El equipo puede ajustar
nombres y distribución si mantiene la separación de responsabilidades y
documenta el motivo.

**Criterios de aceptación:**

-   La aplicación backend inicia correctamente.
-   Los módulos transversales están separados.
-   Los endpoints aplican validación de entrada.
-   Los errores se gestionan de forma consistente.
-   La documentación técnica de la API está disponible en desarrollo.
-   No se implementa lógica de negocio de todos los procesos dentro de
    un único módulo genérico.

### 5.3 Arquitectura del frontend

**Objetivo:** establecer una interfaz consistente, mantenible y
conectada con la API central.

**Tareas:**

1.  Crear la aplicación frontend con el framework confirmado.
2.  Configurar TypeScript y estructura por funcionalidades.
3.  Definir sistema de rutas y protección de rutas privadas.
4.  Crear cliente centralizado para consumir la API.
5.  Implementar manejo uniforme de errores, estados de carga y
    respuestas no autorizadas.
6.  Definir gestión segura del estado de autenticación conforme a la
    estrategia de sesión aprobada.
7.  Crear componentes reutilizables para botones, campos, tablas,
    modales, alertas y estados vacíos.
8.  Configurar tipografía, espaciado, colores y tokens visuales.
9.  Adaptar la interfaz a resoluciones de escritorio y tablet; el
    comportamiento móvil web debe ser usable, aunque no sustituye a la
    app Flutter.
10. Evitar duplicar reglas de autorización en el frontend: la interfaz
    puede ocultar opciones, pero la API debe validar cada operación.

**Identidad visual de referencia:**

  Elemento           Valor
  ------------------ -----------
  Azul marino        `#142B50`
  Azul tecnológico   `#087DB5`
  Azul claro         `#EAF4FA`
  Naranja            `#F47B27`
  Blanco             `#FFFFFF`
  Fondo              `#F4F6F9`
  Texto principal    `#263445`
  Texto secundario   `#64748B`
  Tipografía         Inter

**Criterios de aceptación:**

-   El frontend compila y se ejecuta.
-   La navegación funciona mediante rutas definidas.
-   Los componentes visuales básicos son reutilizables.
-   Los errores de API se presentan de manera controlada.
-   Las rutas privadas no se muestran como accesibles a usuarios sin
    sesión.
-   La seguridad real permanece aplicada en el backend.

### 5.4 Base de datos y persistencia

**Objetivo:** disponer de un esquema inicial coherente y versionado para
identidad, empresas, permisos y auditoría.

**Tareas:**

1.  Configurar PostgreSQL en el entorno de desarrollo.
2.  Configurar Prisma y su conexión mediante variables de entorno.
3.  Revisar el diseño preliminar de base de datos V1 antes de
    convertirlo en migraciones.
4.  Identificar entidades imprescindibles del Sprint 1.
5.  Definir claves primarias, claves foráneas, restricciones, índices y
    campos de auditoría.
6.  Implementar migraciones versionadas.
7.  Definir estrategia de datos iniciales (seed) para empresas, roles y
    permisos de prueba.
8.  Evitar datos reales de clientes o credenciales en ambientes de
    desarrollo.
9.  Probar integridad referencial y restricciones de unicidad.
10. Documentar cómo crear, migrar y reiniciar la base de datos en
    desarrollo.

**Entidades iniciales esperadas:**

-   Empresa.
-   Usuario.
-   Rol.
-   Permiso.
-   Asignación usuario--empresa.
-   Asignación de rol--usuario o rol--empresa, según el modelo aprobado.
-   Relación rol--permiso.
-   Sesión o mecanismo equivalente, si la estrategia elegida lo
    requiere.
-   Registro de auditoría.

Los nombres físicos y cardinalidades definitivas deben salir del modelo
ERD validado. No crear tablas duplicadas ni fijar prematuramente
entidades que aún estén en revisión.

**Criterios de aceptación:**

-   Prisma se conecta a PostgreSQL.
-   Las migraciones se ejecutan desde una base vacía.
-   Las restricciones críticas están implementadas.
-   Los datos semilla son reproducibles y no contienen información
    sensible real.
-   El modelo soporta usuarios relacionados con una o más empresas,
    conforme a las asignaciones aprobadas.

### 5.5 Modelo multiempresa y aislamiento de información

**Objetivo:** permitir que las empresas del grupo operen desde una misma
plataforma sin que un usuario consulte o modifique información de una
empresa a la que no tiene acceso.

**Tareas:**

1.  Registrar las empresas que deben existir en la plataforma, previa
    validación de sus denominaciones legales y comerciales.
2.  Relacionar usuarios con una o varias empresas mediante asignaciones
    explícitas.
3.  Definir cómo se determina la empresa activa durante una operación.
4.  Incorporar el contexto de empresa en las solicitudes autenticadas.
5.  Validar en backend que el usuario tenga acceso a la empresa
    solicitada.
6.  Diseñar un patrón común para filtrar consultas por empresa.
7.  Aplicar el filtro de empresa en lectura, creación, actualización y
    eliminación lógica cuando corresponda.
8.  Evitar confiar en un `company_id` enviado por el navegador sin
    verificar autorización.
9.  Probar intentos de consultar registros de otra empresa modificando
    identificadores o parámetros.
10. Documentar excepciones administrativas, si se aprueba que
    determinados perfiles tengan alcance corporativo.

**Reglas de implementación:**

-   La existencia de una base de datos única no significa que todos los
    usuarios puedan acceder a todos los registros.
-   El aislamiento debe aplicarse en backend y en las consultas de
    persistencia.
-   La empresa activa no debe ampliar los permisos del usuario.
-   Las operaciones administrativas de alcance global deben estar
    explícitamente autorizadas y auditadas.
-   No asumir que un usuario pertenece a una sola empresa.

**Criterios de aceptación:**

-   Un usuario solo puede operar sobre empresas asignadas.
-   La API rechaza operaciones fuera del alcance autorizado.
-   Las consultas no exponen datos de otra empresa.
-   Los casos de prueba cubren lectura y modificación cruzada entre
    empresas.
-   Las acciones globales, si existen, tienen permisos específicos y
    trazabilidad.

### 5.6 Autenticación y gestión de sesiones

**Objetivo:** permitir el acceso de usuarios registrados mediante un
flujo controlado y seguro.

**Tareas:**

1.  Definir el identificador de inicio de sesión conforme a la decisión
    funcional.
2.  Implementar validación de credenciales.
3.  Almacenar contraseñas mediante un algoritmo de hash adecuado para
    contraseñas; nunca en texto plano ni mediante cifrado reversible.
4.  Implementar endpoint de login.
5.  Implementar endpoint de logout y revocación de sesión o token según
    la estrategia seleccionada.
6.  Definir expiración, renovación y revocación de sesiones.
7.  Implementar protección ante intentos repetidos de autenticación.
8.  Evitar revelar si un usuario existe cuando la política de seguridad
    determine respuestas genéricas.
9.  Registrar eventos de autenticación relevantes en auditoría.
10. Implementar la verificación de segundo factor únicamente con el
    mecanismo confirmado.
11. Implementar recuperación de acceso solo cuando el flujo y canal
    hayan sido definidos.
12. Proteger endpoints privados mediante guards o middleware de
    autenticación.

**Puntos que deben validarse:**

-   Método de segundo factor y canal de entrega.
-   Duración y caducidad del código de verificación.
-   Número máximo de intentos y periodo de bloqueo.
-   Política de cierre de sesión.
-   Duración de inactividad y expiración absoluta.
-   Recuperación de contraseña y verificación de identidad.

Si se mantiene la regla funcional registrada de cierre de sesión después
de tres minutos sin actividad, debe implementarse y probarse de manera
explícita. No debe confundirse el tiempo de inactividad con la
expiración absoluta de la sesión.

**Criterios de aceptación:**

-   Un usuario válido puede autenticarse.
-   Un usuario inválido no obtiene acceso.
-   Las contraseñas no se almacenan en texto plano.
-   Los endpoints privados rechazan solicitudes sin autenticación
    válida.
-   El cierre de sesión invalida la sesión conforme al mecanismo
    elegido.
-   Los eventos críticos quedan registrados sin almacenar contraseñas,
    códigos ni tokens completos.
-   Los casos de expiración y revocación están probados.

### 5.7 Usuarios, roles y permisos

**Objetivo:** habilitar el control de acceso de los perfiles que
utilizarán la plataforma.

**Tareas:**

1.  Definir el modelo de usuario y su estado (activo, inactivo o los
    estados aprobados).
2.  Implementar consulta y registro administrativo de usuarios, limitado
    a los campos confirmados.
3.  Implementar asignación de usuarios a empresas.
4.  Implementar roles y permisos configurables según el modelo aprobado.
5.  Definir permisos por módulo y acción: consultar, crear, editar,
    eliminar o las acciones específicas que se confirmen.
6.  Incorporar alcance por empresa y, cuando corresponda, por recurso.
7.  Implementar guards/decoradores de autorización en endpoints.
8.  Definir comportamiento ante permisos insuficientes.
9.  Registrar cambios de roles, permisos y asignaciones en auditoría.
10. Crear pruebas que demuestren que los permisos se aplican realmente
    en el servidor.

**Criterio de diseño:** RBAC constituye la base (usuario--rol--permiso).
El alcance por empresa y recurso complementa el modelo para evitar que
un rol válido en una empresa habilite acceso a otra. No se deben
codificar permisos fijos dentro de componentes visuales ni depender
exclusivamente del nombre del rol.

**Criterios de aceptación:**

-   Se pueden asignar roles y permisos de acuerdo con el alcance
    aprobado.
-   Un usuario sin permiso recibe una respuesta de acceso denegado.
-   Un usuario no puede ejecutar acciones restringidas llamando
    directamente a la API.
-   Los cambios de permisos y asignaciones quedan auditados.
-   Las pruebas cubren al menos un caso permitido y uno denegado por
    módulo/acción/empresa.

### 5.8 Home, navegación y estructura visual

**Objetivo:** entregar el marco de navegación principal de Corporación
ISONET.

**Tareas:**

1.  Construir el layout autenticado.
2.  Implementar menú lateral con secciones y opciones autorizadas.
3.  Implementar barra superior.
4.  Construir la Home como centro de navegación y acceso a las áreas del
    sistema.
5.  Mantener Dashboard como opción independiente del menú, sin
    convertirlo en la pantalla inicial automática.
6.  Implementar estado activo de la opción seleccionada.
7.  Soportar submenús y niveles de navegación cuando la estructura
    funcional lo requiera.
8.  Incorporar nombre o identificación del usuario autenticado y empresa
    activa, si está confirmado en el diseño.
9.  Implementar menú de perfil con las opciones confirmadas.
10. Implementar estados de carga, ausencia de permisos y errores de
    navegación.
11. Mantener consistencia de iconografía, tamaños, jerarquía tipográfica
    y espaciado.
12. Verificar comportamiento responsive.

**Criterios de aceptación:**

-   Después del login, el usuario llega a la Home.
-   Dashboard aparece como opción independiente.
-   El menú muestra únicamente las opciones que corresponden a los
    permisos.
-   La navegación entre secciones funciona sin recargar incorrectamente
    el estado de sesión.
-   La interfaz conserva la identidad visual aprobada.
-   La ausencia de permisos se representa de forma clara, sin conceder
    acceso.

### 5.9 Auditoría y trazabilidad

**Objetivo:** conservar evidencia de operaciones sensibles y
administrativas.

**Tareas:**

1.  Definir catálogo inicial de eventos auditables.
2.  Registrar eventos de login exitoso y fallido.
3.  Registrar cierre de sesión y revocación cuando corresponda.
4.  Registrar altas, modificaciones y desactivaciones de usuarios.
5.  Registrar cambios de roles, permisos y asignaciones a empresas.
6.  Registrar cambios de configuración de seguridad.
7.  Asociar cada evento con usuario, empresa cuando aplique, fecha/hora
    y resultado.
8.  Registrar identificador de correlación de solicitud cuando esté
    disponible.
9.  Evitar almacenar contraseñas, tokens, códigos de verificación o
    datos secretos en logs.
10. Restringir la consulta de auditoría a perfiles autorizados.
11. Probar que los eventos se generan y persisten correctamente.

**Criterios de aceptación:**

-   Los eventos definidos se almacenan de forma consistente.
-   Los registros identifican actor, acción, fecha/hora y resultado.
-   Los logs no contienen secretos.
-   Los usuarios ordinarios no pueden modificar ni eliminar registros de
    auditoría.
-   La consulta de auditoría está protegida por permisos.

------------------------------------------------------------------------

## 6. Plan de ejecución por día

La distribución siguiente es una secuencia de trabajo propuesta. Puede
haber tareas en paralelo, pero no se debe iniciar la construcción de
módulos funcionales sobre un modelo de identidad o multiempresa no
validado.

### Día 1 --- Preparación, arquitectura y decisiones base

**Actividades:**

-   Reunión de inicio y confirmación de alcance.
-   Cierre de framework frontend y estrategia de sesión.
-   Revisión del diseño preliminar de base de datos.
-   Definición de estructura del repositorio.
-   Configuración inicial de backend, frontend y TypeScript.
-   Configuración de Docker, Docker Compose y PostgreSQL.
-   Definición de convenciones de código, ramas y migraciones.
-   Elaboración del diagrama de arquitectura inicial.

**Entregables del día:**

-   Repositorio inicial.
-   Aplicaciones backend y frontend creadas.
-   Entorno local reproducible.
-   Decisiones técnicas registradas.
-   Diagrama de arquitectura de alto nivel.

### Día 2 --- Persistencia, empresas y estructura de identidad

**Actividades:**

-   Configuración de Prisma.
-   Diseño y validación del ERD inicial del Sprint 1.
-   Creación de migraciones iniciales.
-   Implementación de entidades de empresa y usuario.
-   Implementación de relaciones usuario--empresa.
-   Datos semilla de prueba.
-   Pruebas de conexión y persistencia.
-   Definición del contexto de empresa para solicitudes.

**Entregables del día:**

-   PostgreSQL operativo.
-   Migraciones iniciales ejecutables.
-   Modelo inicial de empresas y usuarios.
-   Datos de prueba reproducibles.

### Día 3 --- Autenticación, sesiones y autorización

**Actividades:**

-   Implementación de login y logout.
-   Hash y verificación de contraseñas.
-   Protección de endpoints.
-   Definición e implementación inicial de sesiones.
-   Implementación de roles y permisos.
-   Guards/decoradores de autorización.
-   Validación de empresa asignada.
-   Pruebas de autenticación y acceso denegado.

**Entregables del día:**

-   Flujo de autenticación funcional.
-   Endpoints privados protegidos.
-   Primer control de roles y permisos.
-   Pruebas básicas de acceso.

### Día 4 --- Interfaz, navegación y auditoría

**Actividades:**

-   Construcción del layout general.
-   Implementación de Home.
-   Implementación de menú lateral y barra superior.
-   Integración de navegación con permisos.
-   Integración frontend--backend.
-   Implementación del registro de auditoría.
-   Registro de eventos críticos.
-   Pruebas de navegación y trazabilidad.

**Entregables del día:**

-   Interfaz autenticada navegable.
-   Home operativa.
-   Menú condicionado por permisos.
-   Auditoría inicial integrada.

### Día 5 --- Integración, seguridad, pruebas y cierre

**Actividades:**

-   Pruebas integrales de login, sesión y logout.
-   Pruebas de aislamiento multiempresa.
-   Pruebas de autorización por rol, permiso y empresa.
-   Pruebas de validación de entradas y manejo de errores.
-   Revisión de logs para descartar exposición de secretos.
-   Corrección de defectos críticos.
-   Ejecución de build y pruebas automatizadas.
-   Documentación de instalación, configuración y despliegue de prueba.
-   Demostración y aceptación del sprint.

**Entregables del día:**

-   Versión integrada del Sprint 1.
-   Evidencias de pruebas.
-   Lista de defectos conocidos y pendientes.
-   Documentación técnica actualizada.
-   Acta de revisión y aceptación del sprint.

------------------------------------------------------------------------

## 7. Historias de usuario y tareas técnicas sugeridas

  -----------------------------------------------------------------------
  ID                Historia / tarea  Prioridad         Resultado
                                                        verificable
  ----------------- ----------------- ----------------- -----------------
  S1-001            Como equipo,      Alta              Repositorio y
                    necesitamos un                      convenciones
                    repositorio                         disponibles.
                    estructurado para                   
                    desarrollar de                      
                    forma controlada.                   

  S1-002            Como              Alta              Backend, frontend
                    desarrollador,                      y PostgreSQL
                    necesito levantar                   ejecutan
                    el entorno                          localmente.
                    mediante                            
                    instrucciones                       
                    reproducibles.                      

  S1-003            Como sistema,     Alta              Migraciones
                    necesito                            ejecutables y
                    persistir la                        conexión estable.
                    información                         
                    inicial en                          
                    PostgreSQL                          
                    mediante Prisma.                    

  S1-004            Como              Alta              Entidades y
                    administrador                       operaciones
                    autorizado,                         iniciales de
                    necesito                            empresa.
                    registrar y                         
                    mantener                            
                    empresas.                           

  S1-005            Como              Alta              Modelo y
                    administrador                       operaciones
                    autorizado,                         iniciales de
                    necesito                            usuario.
                    gestionar                           
                    usuarios.                           

  S1-006            Como              Alta              Asignaciones
                    administrador,                      persistidas y
                    necesito asignar                    validadas.
                    usuarios a                          
                    empresas.                           

  S1-007            Como usuario,     Alta              Login/logout
                    necesito iniciar                    funcionales y
                    y cerrar sesión.                    protegidos.

  S1-008            Como sistema,     Alta              Hash de
                    necesito                            contraseña
                    almacenar                           verificado.
                    contraseñas de                      
                    forma segura.                       

  S1-009            Como              Alta              Modelo de
                    administrador,                      autorización
                    necesito asignar                    operativo.
                    roles y permisos.                   

  S1-010            Como sistema,     Crítica           Pruebas de acceso
                    necesito impedir                    permitido y
                    accesos no                          denegado.
                    autorizados a                       
                    endpoints.                          

  S1-011            Como sistema,     Crítica           Pruebas negativas
                    necesito aislar                     de acceso cruzado
                    datos por                           superadas.
                    empresa.                            

  S1-012            Como usuario,     Alta              Home integrada y
                    necesito una Home                   navegable.
                    para acceder a                      
                    las áreas                           
                    habilitadas.                        

  S1-013            Como usuario,     Alta              Opciones
                    necesito un menú                    condicionadas por
                    que refleje mis                     autorización.
                    permisos.                           

  S1-014            Como              Alta              Eventos
                    administrador,                      auditables
                    necesito                            persistidos.
                    trazabilidad de                     
                    cambios                             
                    sensibles.                          

  S1-015            Como equipo,      Alta              Evidencias y guía
                    necesitamos                         de ejecución.
                    pruebas y                           
                    documentación de                    
                    instalación.                        
  -----------------------------------------------------------------------

Estas historias son una descomposición técnica del alcance propuesto;
deben vincularse con los identificadores definitivos de requerimientos
funcionales y no funcionales de la matriz del proyecto antes de
incorporarse al backlog oficial.

------------------------------------------------------------------------

## 8. Requisitos no funcionales que deben atenderse desde el Sprint 1

### Seguridad

-   Contraseñas protegidas mediante hash.
-   Secretos fuera del repositorio.
-   Validación de entrada en backend.
-   Autenticación y autorización en endpoints.
-   Protección contra acceso cruzado entre empresas.
-   Control de intentos de autenticación.
-   No registrar secretos en logs.
-   Auditoría de operaciones administrativas y de seguridad.

### Integridad

-   Claves foráneas y restricciones de unicidad donde correspondan.
-   Transacciones para operaciones que actualicen varias relaciones.
-   Migraciones versionadas y reproducibles.
-   Validación de relaciones usuario--empresa--rol--permiso.

### Mantenibilidad

-   Módulos con responsabilidades delimitadas.
-   Separación de capas.
-   Convenciones de código.
-   Configuración centralizada.
-   Pruebas automatizadas para lógica crítica.
-   Documentación de decisiones técnicas.

### Rendimiento y disponibilidad

-   Evitar consultas innecesarias en autenticación y autorización.
-   Crear índices para claves y relaciones utilizadas frecuentemente.
-   Manejar errores de conexión y respuestas de API.
-   Incorporar logs técnicos útiles para diagnóstico.
-   No establecer objetivos numéricos de disponibilidad o rendimiento
    sin aprobación de los responsables.

------------------------------------------------------------------------

## 9. Estrategia mínima de pruebas del Sprint 1

  -----------------------------------------------------------------------
  Código                  Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  T-S1-001                Iniciar sesión con      Acceso concedido y
                          credenciales válidas.   sesión establecida.

  T-S1-002                Iniciar sesión con      Acceso rechazado sin
                          contraseña incorrecta.  revelar información
                                                  sensible.

  T-S1-003                Consultar endpoint      Solicitud rechazada.
                          privado sin sesión.     

  T-S1-004                Cerrar sesión e         Acceso rechazado.
                          intentar reutilizar la  
                          sesión revocada.        

  T-S1-005                Usuario asignado a una  Acceso permitido.
                          empresa consulta sus    
                          recursos autorizados.   

  T-S1-006                Usuario intenta         Acceso rechazado.
                          consultar recursos de   
                          otra empresa.           

  T-S1-007                Usuario sin permiso     Acceso denegado por
                          intenta ejecutar una    backend.
                          acción por API directa. 

  T-S1-008                Usuario con permiso     Operación permitida.
                          consulta una opción     
                          habilitada.             

  T-S1-009                Administrador modifica  Cambio persistido y
                          un rol o asignación.    auditado.

  T-S1-010                Revisar logs de         No se exponen
                          autenticación.          contraseñas, tokens ni
                                                  códigos.

  T-S1-011                Ejecutar migraciones    Esquema creado sin
                          desde una base vacía.   errores.

  T-S1-012                Ejecutar build del      Compilación exitosa.
                          backend y frontend.     

  T-S1-013                Navegar por Home y menú Rutas y estados
                          lateral.                visuales funcionan.

  T-S1-014                Usuario sin permisos    Ruta bloqueada y API
                          intenta abrir una ruta  protegida.
                          privada.                

  T-S1-015                Sesión supera el límite Sesión expirada según
                          de inactividad          la política definida.
                          aprobado.               
  -----------------------------------------------------------------------

**Condición crítica:** las pruebas de aislamiento multiempresa y
autorización del backend son bloqueantes. No se acepta el sprint si solo
se ocultan botones o menús en el frontend sin protección equivalente en
la API.

------------------------------------------------------------------------

## 10. Entregables obligatorios

Al cierre del Sprint 1, el equipo debe entregar:

1.  Repositorio del proyecto con estructura y convenciones.
2.  Backend NestJS ejecutable.
3.  Frontend web ejecutable con el framework confirmado.
4.  Configuración Docker y Docker Compose de desarrollo.
5.  Conexión PostgreSQL y configuración Prisma.
6.  ERD inicial validado para identidad, empresas, roles, permisos y
    auditoría.
7.  Migraciones iniciales y datos semilla.
8.  Flujo de autenticación implementado.
9.  Modelo de usuarios, empresas, roles y permisos.
10. Protección de endpoints y aislamiento multiempresa.
11. Layout autenticado con Home, menú lateral y barra superior.
12. Registro inicial de auditoría.
13. Pruebas automatizadas y evidencias de ejecución.
14. Documentación de instalación, configuración y ejecución.
15. Registro de decisiones técnicas, riesgos y pendientes.

------------------------------------------------------------------------

## 11. Definición de terminado (Definition of Done)

Una tarea se considera terminada únicamente cuando:

-   Cumple los criterios de aceptación definidos.
-   El código está integrado en la rama acordada.
-   Supera revisión de código.
-   No introduce errores críticos de compilación.
-   Cuenta con pruebas pertinentes.
-   No expone secretos ni datos sensibles.
-   La autorización se valida en backend.
-   La funcionalidad respeta el aislamiento multiempresa.
-   La documentación se actualizó cuando corresponde.
-   Se adjuntó evidencia verificable de funcionamiento.

El sprint completo se considera terminado cuando todos los entregables
obligatorios están disponibles y los criterios de salida se cumplen.

------------------------------------------------------------------------

## 12. Criterios de aceptación del Sprint 1

El Sprint 1 será aceptado si se cumplen, como mínimo, las siguientes
condiciones:

1.  El entorno puede levantarse desde cero siguiendo la documentación.
2.  Backend, frontend y PostgreSQL se comunican correctamente.
3.  Las migraciones iniciales se ejecutan sin errores.
4.  Un usuario válido puede autenticarse y cerrar sesión.
5.  Las contraseñas se almacenan mediante hash.
6.  Los endpoints privados exigen autenticación.
7.  Los permisos se verifican en el backend.
8.  Un usuario no puede acceder a empresas no asignadas.
9.  Los cambios administrativos definidos generan auditoría.
10. La Home y la navegación principal funcionan.
11. El Dashboard permanece como opción independiente de la Home.
12. Las pruebas críticas de seguridad e integración están aprobadas.
13. No quedan defectos críticos o bloqueantes abiertos.

Los defectos menores pueden pasar al backlog siguiente únicamente si
están documentados, tienen responsable y no comprometen seguridad,
integridad ni el uso de los entregables.

------------------------------------------------------------------------

## 13. Riesgos y medidas de control

  -----------------------------------------------------------------------
  Riesgo                  Impacto                 Medida de control
  ----------------------- ----------------------- -----------------------
  No decidir el framework Retraso y retrabajo.    Cerrar la decisión
  frontend al inicio.                             antes de implementar
                                                  componentes.

  Modelo de datos cambia  Migraciones y código    Validar ERD mínimo y
  durante el sprint.      inestables.             versionar cambios.

  Permisos implementados  Exposición de           Guards y validaciones
  solo en frontend.       información.            obligatorias en API.

  Aislamiento             Acceso cruzado a datos. Pruebas negativas de
  multiempresa                                    acceso cruzado desde el
  incompleto.                                     Sprint 1.

  Alcance de              Reimplementación de     Acordar flujo,
  autenticación no        sesiones o MFA.         caducidad y
  definido.                                       recuperación antes del
                                                  desarrollo.

  Intentar construir      Sprint inconcluso.      Mantener el alcance en
  todos los módulos en                            fundamentos
  cinco días.                                     transversales.

  Falta de datos de       Pruebas poco            Seeds sintéticos y
  prueba controlados.     confiables.             escenarios
                                                  reproducibles.

  Falta de revisión de    Defectos críticos       Revisiones y pruebas de
  seguridad.              tempranos.              autorización durante
                                                  todo el sprint.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 14. Dependencias para el Sprint 2

El Sprint 2 --- Gestión empresarial --- depende de que el Sprint 1
entregue:

-   Autenticación estable.
-   Usuarios y empresas.
-   Roles y permisos.
-   Contexto de empresa y aislamiento.
-   Persistencia y migraciones.
-   Componentes visuales y navegación.
-   Auditoría funcional básica.
-   API y frontend integrados.

Con estos componentes disponibles, el Sprint 2 podrá concentrarse en los
módulos de clientes, servicios asociados y proveedores, sin reconstruir
la infraestructura transversal.

------------------------------------------------------------------------

## 15. Actividades que requieren validación del responsable del negocio

Antes de cerrar el sprint, deben confirmarse o documentarse como
pendientes:

-   Denominación y datos oficiales de las empresas que estarán
    habilitadas.
-   Usuarios iniciales y responsables de administrar accesos.
-   Roles iniciales y alcance de cada rol.
-   Si una persona puede tener varios roles y en varias empresas.
-   Acciones exactas permitidas por módulo.
-   Mecanismo de segundo factor.
-   Regla de expiración por inactividad y expiración absoluta.
-   Flujo de recuperación de contraseña.
-   Quién puede ejecutar acciones de alcance corporativo.
-   Quién puede consultar auditoría.
-   Datos mínimos que deben mostrarse en Home y perfil.

No se debe bloquear la arquitectura por decisiones visuales menores,
pero sí deben cerrarse las reglas que afectan autenticación,
autorización y aislamiento de datos.

------------------------------------------------------------------------

## 16. Resumen ejecutivo del resultado esperado

Al finalizar los cinco días, Corporación ISONET debe contar con una base
web funcional y técnicamente preparada para crecer. El usuario podrá
autenticarse, el sistema reconocerá su relación con una o varias
empresas, aplicará roles y permisos desde el backend y mostrará una
navegación acorde con sus autorizaciones. La información inicial estará
persistida en PostgreSQL mediante migraciones controladas y los eventos
administrativos relevantes tendrán trazabilidad.

**El Sprint 1 no se considera exitoso por tener únicamente una pantalla
de login o un diseño visual. Se considera exitoso cuando la identidad,
la autorización, el aislamiento multiempresa, la persistencia y la
estructura de navegación funcionan de manera integrada y verificable.**

------------------------------------------------------------------------

**Fin del informe --- Sprint 1: Fundamentos de arquitectura, seguridad e
identidad.**
