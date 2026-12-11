# Estándar de estructura y organización del código
## Proyecto H-ISP — COTAS PERÚ S.A.C.

**Versión:** 1.0  
**Tipo:** Guía técnica para el equipo de desarrollo  
**Estado:** Estándar base sujeto a validación durante el descubrimiento del dominio

---

## 1. Objetivo

Este documento establece cómo organizar el repositorio H-ISP y las reglas que debe seguir el desarrollador para mantener una base de código limpia, modular, escalable y mantenible. La estructura debe ser coherente con la arquitectura seleccionada: **monolito modular, DDD, Arquitectura Hexagonal, EDA selectiva, CQRS selectivo y procesamiento asíncrono con BullMQ**.

La estructura no debe convertirse en una colección arbitraria de carpetas. Cada directorio y archivo debe tener una responsabilidad clara. No se deben crear capas, abstracciones, módulos o tecnologías solo para aparentar sofisticación.

**Principio rector:** organizar el código según responsabilidades y límites de negocio validados; no asumir que cada área empresarial equivale a un módulo o Bounded Context.

## 2. Ubicación y organización raíz

La ruta oficial del proyecto es:

```text
D:\COTAS PERU S.A.C\Software\H-CRM ISP
```

Dentro de esta carpeta se mantendrán los siguientes componentes:

```text
H-CRM ISP/
├── backend/
├── frontend/
└── documentación/
```

La carpeta `documentación/` ya existe. Debe conservarse y no debe renombrarse, eliminarse ni reorganizarse sin revisar previamente su contenido y contar con autorización. Su existencia no afecta la organización técnica del backend o frontend.

| Carpeta | Responsabilidad |
|---|---|
| `backend/` | API, casos de uso, dominio, persistencia, integraciones y workers. |
| `frontend/` | Aplicación web, interfaz, navegación, estado de presentación y consumo de API. |
| `documentación/` | Arquitectura, requisitos, decisiones, procesos, manuales y especificaciones. |

Backend y frontend deben poder instalarse, ejecutarse, probarse y compilarse independientemente, aunque formen parte del mismo producto y repositorio.

## 3. Principios obligatorios

### 3.1 Separación de responsabilidades

No mezclar en un mismo componente reglas de negocio, consultas a base de datos, controladores HTTP, renderizado, validaciones de formulario y llamadas a servicios externos.

### 3.2 Modularidad real

Los módulos deben encapsular responsabilidades coherentes. No basta con colocar archivos dentro de una carpeta llamada `modules`. Deben existir límites y contratos explícitos. Un módulo no debe acceder libremente a las carpetas internas de otro.

### 3.3 Dependencias hacia el núcleo

En el backend, el dominio y los casos de uso no deben depender de NestJS, Prisma, PostgreSQL, Redis, BullMQ ni APIs externas. La infraestructura implementa los puertos definidos por las capas internas.

```text
Adaptadores de entrada -> Aplicación -> Dominio
Adaptadores de salida <- Puertos definidos por el núcleo
```

### 3.4 Reutilización responsable

Antes de crear una utilidad, componente, servicio o tipo, revisar si ya existe uno con la misma responsabilidad. No crear múltiples formateadores, clientes HTTP, validadores o manejadores de errores equivalentes. La reutilización debe ser real; no convertir `shared/` o `common/` en depósitos de código sin relación.

### 3.5 No anticipar dominios

No crear carpetas vacías para todas las áreas futuras. Los Bounded Contexts se definirán mediante descubrimiento DDD y validación con los responsables del negocio. `finance/`, `operations/` o `noc/` no son automáticamente Bounded Contexts por su nombre.

### 3.6 Complejidad proporcional

Crear interfaces, fábricas, repositorios o capas cuando aporten aislamiento, testabilidad o resuelvan una necesidad concreta. No introducir patrones de forma ceremonial.

---

# PARTE I. BACKEND

## 4. Tecnologías

- NestJS.
- Fastify como adaptador HTTP.
- TypeScript.
- PostgreSQL.
- Prisma ORM.
- Redis.
- BullMQ.
- Docker y Docker Compose.

NestJS será el framework de composición y ejecución. No debe convertirse en el lugar donde se implementan directamente todas las reglas empresariales.

## 5. Estructura general del backend

La siguiente es la estructura objetivo inicial. Debe implementarse progresivamente; no es necesario crear carpetas vacías.

```text
backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── bootstrap/
│   │   ├── configure-app.ts
│   │   ├── configure-validation.ts
│   │   └── configure-security.ts
│   ├── config/
│   │   ├── configuration.ts
│   │   ├── env.validation.ts
│   │   └── config.types.ts
│   ├── modules/
│   │   └── [bounded-context-validado]/
│   ├── platform/
│   │   ├── database/
│   │   ├── messaging/
│   │   ├── queue/
│   │   ├── cache/
│   │   ├── logging/
│   │   └── security/
│   ├── shared/
│   │   ├── kernel/
│   │   ├── errors/
│   │   ├── types/
│   │   └── utilities/
│   └── workers/
│       ├── workers.module.ts
│       └── [worker-registration]/
├── test/
│   ├── e2e/
│   ├── integration/
│   ├── fixtures/
│   └── helpers/
├── scripts/
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.build.json
├── nest-cli.json
├── eslint.config.js
├── prettier.config.js
└── README.md
```

Los nombres entre corchetes son marcadores ilustrativos, no carpetas que deban crearse literalmente.

### 5.1 `main.ts` y `app.module.ts`

`main.ts` es el punto de entrada. Debe crear NestJS con Fastify, aplicar configuración global e iniciar el servidor. No debe contener reglas de negocio, consultas Prisma ni el registro manual de todos los casos de uso.

`app.module.ts` es el módulo raíz de composición. Importa módulos funcionales habilitados y componentes de plataforma. No debe acumular lógica empresarial.

### 5.2 `bootstrap/`

Contiene la configuración de arranque: validación global, seguridad HTTP, CORS, prefijo/versionado de API, filtros e interceptores globales. No contiene reglas de dominio.

### 5.3 `config/`

Centraliza lectura y validación de variables de entorno. Las variables obligatorias deben validarse al iniciar. Evitar usar `process.env` indiscriminadamente en cada módulo. Exponer configuración tipada. Nunca guardar secretos reales en el repositorio. Mantener `.env.example` actualizado sin credenciales.

## 6. Organización de los módulos

`src/modules/` contendrá los módulos funcionales del monolito modular. Su organización definitiva depende del Domain Map y de los Bounded Contexts validados. No asumir que cada área empresarial será un módulo ni que cada pantalla requiere uno.

### 6.1 Estructura interna de un módulo

Un contexto que requiera separación hexagonal puede organizarse así:

```text
[bounded-context]/
├── [context].module.ts
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── aggregates/
│   ├── services/
│   ├── events/
│   ├── exceptions/
│   └── repositories/
├── application/
│   ├── use-cases/
│   ├── commands/
│   ├── queries/
│   ├── ports/
│   ├── dto/
│   └── event-handlers/
├── infrastructure/
│   ├── persistence/
│   │   ├── prisma/
│   │   └── mappers/
│   ├── messaging/
│   ├── external-services/
│   └── adapters/
├── presentation/
│   ├── http/
│   │   ├── controllers/
│   │   ├── dto/
│   │   └── presenters/
│   └── validators/
└── tests/
    ├── unit/
    ├── application/
    └── integration/
```

Es una convención, no una estructura obligatoria. Los adaptadores de entrada y salida también pueden agruparse en `adapters/`. Lo obligatorio es respetar límites y dirección de dependencias. Crear solo las carpetas que tengan contenido y propósito.

### 6.2 `domain/`

Contiene entidades, objetos de valor, agregados, reglas, invariantes, servicios y eventos de dominio. Puede contener contratos de repositorio cuando formen parte del modelo.

Reglas:

1. No importar `@nestjs/*`.
2. No importar `PrismaClient` ni tipos generados por Prisma.
3. No ejecutar SQL ni consultas de persistencia.
4. No acceder directamente a Redis o BullMQ.
5. No realizar llamadas HTTP a proveedores externos.
6. No depender de variables de entorno.
7. No colocar controladores, DTO HTTP ni decoradores del framework.

El dominio debe probarse sin levantar NestJS ni conectarse a PostgreSQL.

### 6.3 `application/`

Contiene casos de uso y coordinación de operaciones: por ejemplo, crear cliente, registrar proveedor, registrar obligación, registrar pago, aplicar pago o solicitar emisión de comprobante.

Debe coordinar el dominio, utilizar puertos, definir flujos y límites transaccionales mediante abstracciones, y gestionar los efectos de aplicación. No debe ejecutar consultas Prisma directamente ni contener lógica de presentación HTTP.

Un caso de uso debe representar una operación concreta. Evitar servicios gigantes con decenas de métodos no relacionados.

### 6.4 `infrastructure/`

Contiene implementaciones técnicas: repositorios Prisma, mapeadores, adaptadores de servicios externos, mensajería y almacenamiento.

Prisma permanece en esta capa. Los modelos de persistencia no deben filtrarse al dominio. Traducir errores técnicos a errores apropiados para las capas internas. Las llamadas externas deben tener timeout, manejo de errores y reintentos cuando corresponda.

### 6.5 `presentation/`

Contiene adaptadores de entrada, principalmente HTTP: controllers, DTO de transporte, validadores y presenters.

Los controladores deben ser delgados: reciben, validan y delegan en un caso de uso. No ejecutan reglas empresariales ni acceden directamente a Prisma. No devolver entidades de dominio sin transformación explícita ni exponer campos internos innecesarios.

### 6.6 `tests/`

- `unit/`: entidades, objetos de valor y servicios de dominio.
- `application/`: casos de uso y coordinación.
- `integration/`: repositorios, adaptadores y dependencias.

Las pruebas del servidor completo pueden mantenerse en `backend/test/e2e/`. Elegir una convención única y no alternar ubicaciones arbitrariamente.

## 7. Comunicación entre módulos

Un módulo no debe importar libremente las carpetas internas `domain/`, `application/` o `infrastructure/` de otro módulo. Debe interactuar mediante contratos públicos: casos de uso, interfaces, consultas o eventos publicados.

**No permitido:** acceder directamente al repositorio Prisma interno de otro módulo o escribir en sus tablas saltándose sus reglas.

**Llamadas directas:** cuando el consumidor necesita una respuesta inmediata para continuar.

**Eventos:** cuando se comunica un hecho ocurrido para que otros procesos reaccionen de manera desacoplada. No convertir todas las llamadas en eventos. El módulo propietario controla qué eventos publica y qué información expone.

## 8. `platform/` y `shared/`

`platform/` contiene capacidades técnicas transversales, no reglas de negocio:

| Carpeta | Responsabilidad |
|---|---|
| `database/` | Conexión y configuración PostgreSQL/Prisma. |
| `messaging/` | Infraestructura de publicación y consumo. |
| `queue/` | BullMQ y Redis para jobs. |
| `cache/` | Adaptadores y políticas de caché. |
| `logging/` | Logs estructurados y correlación. |
| `security/` | Componentes técnicos transversales de seguridad. |

Las reglas de permisos específicas de negocio no deben acumularse en `platform/security/`.

`shared/` debe ser pequeño: tipos base, identificadores, errores técnicos y utilidades puras genuinamente compartidas. No colocar aquí entidades financieras, reglas de negocio, repositorios de módulos ni servicios genéricos gigantes. Si algo pertenece claramente a un contexto, debe permanecer allí.

## 9. Prisma y base de datos

El esquema y las migraciones se mantienen en `backend/prisma/`.

Reglas obligatorias:

1. Todo cambio de esquema se realiza mediante migraciones versionadas.
2. No editar migraciones ya aplicadas en ambientes compartidos o productivos.
3. Revisar las migraciones antes de ejecutarlas.
4. No modificar manualmente la base productiva como sustituto de migraciones.
5. Mantener seeds separados de migraciones.
6. No utilizar `prisma db push` como mecanismo normal de evolución productiva.
7. Respetar propiedad de datos y límites de los contextos.
8. Evitar consultas N+1 y seleccionar solo los campos necesarios.
9. Utilizar transacciones para operaciones que requieran atomicidad.
10. No exponer modelos Prisma directamente desde la API.
11. Para importes monetarios, utilizar tipos decimales adecuados, nunca `float` como representación monetaria autoritativa; definir moneda, precisión y redondeo.
12. Definir con cuidado zonas horarias, fechas, claves, restricciones e índices.

Si el esquema crece, podrá dividirse en varios archivos mediante las capacidades de Prisma, manteniendo una única configuración y un proceso reproducible de generación y migración.

## 10. Workers y tareas asíncronas

`workers/` contiene los puntos de registro y ejecución de workers. Las reglas y casos de uso siguen perteneciendo al módulo de negocio. El worker es un adaptador, no el dueño de las reglas.

Un worker debe validar el payload, invocar un caso de uso, manejar errores y reintentos, registrar correlación y resultado, y ser idempotente cuando corresponda. No implementar toda la lógica de negocio directamente en el processor de BullMQ.

Los eventos relevantes deben utilizar contratos versionados e identificadores de deduplicación. Aplicar Transactional Outbox cuando la publicación deba quedar vinculada a una transacción crítica. Redis no es la fuente oficial del estado financiero.

---

# PARTE II. FRONTEND

## 11. Tecnologías

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- Cliente HTTP centralizado.
- Gestión de formularios, validación y estado según necesidades reales.

El frontend se organizará principalmente por funcionalidades (feature-based), no como un directorio indiscriminado de componentes.

## 12. Estructura general del frontend

```text
frontend/
├── public/
│   ├── assets/
│   └── favicon/
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── app/
│   │   ├── providers/
│   │   ├── router/
│   │   ├── layouts/
│   │   └── configuration/
│   ├── features/
│   │   └── [feature-validada]/
│   ├── components/
│   │   ├── ui/
│   │   ├── forms/
│   │   └── feedback/
│   ├── services/
│   │   ├── api/
│   │   ├── auth/
│   │   └── files/
│   ├── hooks/
│   ├── contexts/
│   ├── types/
│   ├── utils/
│   ├── constants/
│   ├── styles/
│   └── assets/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── eslint.config.js
├── prettier.config.js
└── README.md
```

Crear directorios solo cuando sean necesarios.

## 13. Responsabilidades del frontend

### 13.1 `app/`

Contiene composición general: providers, router, layouts y configuración de arranque. No debe contener funcionalidades empresariales completas.

### 13.2 `features/`

Es la ubicación principal de funcionalidades de usuario. Ejemplo:

```text
features/
└── customers/
    ├── components/
    ├── pages/
    ├── hooks/
    ├── services/
    ├── schemas/
    ├── types/
    └── index.ts
```

Los componentes, hooks, servicios, esquemas y tipos específicos permanecen dentro de su feature. No importar archivos internos de otra feature arbitrariamente. Exponer por `index.ts` solo lo que otros módulos de interfaz necesiten. Evitar features gigantes que mezclen responsabilidades diferentes.

Los nombres de features deben alinearse con las capacidades funcionales validadas, pero el frontend no tiene que copiar mecánicamente las carpetas internas del backend.

### 13.3 `components/`

Contiene componentes reutilizables entre funcionalidades:

- `ui/`: botones, inputs, modales, tablas y elementos visuales básicos.
- `forms/`: componentes genéricos de formularios.
- `feedback/`: alertas, loaders, estados vacíos y confirmaciones.

Un componente se vuelve global cuando existe una necesidad real de reutilización o forma parte del sistema de diseño. Los componentes globales no deben contener reglas financieras o comerciales.

### 13.4 `services/`

Contiene servicios técnicos compartidos: cliente HTTP, interceptores, sesión, subida y descarga de archivos. Los servicios específicos de una funcionalidad permanecen dentro de su feature.

### 13.5 `hooks/`, `contexts/`, `types/`, `utils/` y `constants/`

- `hooks/`: hooks transversales. Los específicos viven en su feature.
- `contexts/`: contextos React globales necesarios; no utilizar Context API como almacén universal.
- `types/`: tipos compartidos. Los específicos viven en su feature.
- `utils/`: funciones puras y genéricas.
- `constants/`: constantes compartidas no secretas.

No acumular lógica de negocio en estas carpetas.

### 13.6 `styles/` y recursos

`styles/` contiene estilos globales y tokens visuales. `src/assets/` contiene recursos importados por el código. `public/` contiene archivos servidos directamente sin procesamiento del bundler. No duplicar recursos sin razón.

## 14. Comunicación frontend-backend

El frontend debe consumir la API mediante un cliente HTTP centralizado.

1. No repetir URLs de API en componentes.
2. No dispersar llamadas `fetch` o Axios por toda la aplicación.
3. Centralizar base URL, interceptores, errores y autenticación.
4. Definir tipos de solicitudes y respuestas.
5. No confiar en permisos visuales como mecanismo de seguridad.
6. El backend siempre valida permisos y empresa.
7. No guardar secretos backend en variables `VITE_*`, pues quedan expuestas al cliente.
8. No implementar persistencia empresarial en el navegador.

La interfaz puede ocultar acciones no autorizadas para mejorar la experiencia, pero la API debe rechazar igualmente la operación.

## 15. Contexto multiempresa en el frontend

La selección de empresa activa debe integrarse al contexto de sesión o navegación, según el diseño aprobado. El frontend debe mostrar únicamente empresas disponibles, hacer visible la empresa activa cuando corresponda, enviar el contexto requerido por el contrato API e invalidar o actualizar consultas al cambiar de empresa. Debe evitar mostrar datos almacenados de una empresa después de cambiar a otra.

El backend debe comprobar que el usuario tenga acceso a la empresa solicitada. Un identificador enviado por el navegador nunca es prueba suficiente de autorización.

---

# PARTE III. CONVENCIONES DE DESARROLLO

## 16. Convenciones de nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Carpetas | kebab-case | `payment-applications/` |
| Archivos TypeScript | kebab-case | `register-payment.use-case.ts` |
| Clases | PascalCase | `RegisterPaymentUseCase` |
| Interfaces | PascalCase descriptivo | `PaymentRepository` |
| Variables y funciones | camelCase | `registerPayment` |
| Constantes globales | UPPER_SNAKE_CASE | `DEFAULT_PAGE_SIZE` |
| Tipos | PascalCase | `PaymentStatus` |
| Componentes React | PascalCase | `CustomerTable.tsx` |
| Hooks React | prefijo `use` | `useCustomers.ts` |
| Pruebas | nombre + `.spec` o `.test` | `payment.entity.spec.ts` |

Evitar nombres ambiguos como `data.ts`, `helpers.ts` para cualquier cosa, `common.ts`, `manager.ts`, `service.ts` sin especificidad, `utils2.ts` o `final.ts`. El nombre debe comunicar la responsabilidad.

## 17. Convenciones backend

- Controladores: adaptadores HTTP delgados, por ejemplo `payments.controller.ts`.
- Casos de uso: operaciones concretas, por ejemplo `register-payment.use-case.ts`.
- Repositorios: separar contrato e implementación, por ejemplo `domain/repositories/payment.repository.ts` y `infrastructure/persistence/prisma/prisma-payment.repository.ts`.
- DTO HTTP, entidades de dominio, modelos Prisma y tipos de consulta son conceptos distintos; no reutilizar un único tipo para todas las capas.
- Dominio define errores de reglas; infraestructura traduce errores técnicos; presentación los transforma en respuestas HTTP coherentes.
- No devolver stack traces, SQL ni detalles internos al cliente.

No crear repositorios CRUD genéricos que no representen las necesidades reales del modelo.

## 18. Convenciones frontend

- Componentes pequeños con responsabilidad clara.
- Separar páginas, componentes y lógica de datos.
- Evitar componentes que mezclen consulta, validación, reglas y renderizado complejo.
- Validar formularios mediante esquemas cuando corresponda.
- Centralizar formatos de fecha, moneda y números.
- Manejar estados loading, error, empty y success.
- Evitar estado global innecesario.
- Mantener accesibilidad básica.
- No duplicar componentes visuales equivalentes sin evaluar configuración por props.

## 19. Variables de entorno y secretos

Cada aplicación mantiene su `.env.example`. Los archivos `.env` reales no se suben al repositorio. No incluir claves, tokens, contraseñas o certificados en código. Validar variables al iniciar y diferenciar desarrollo, pruebas y producción.

Ejemplo de nombres, sin valores:

```env
NODE_ENV=
PORT=
DATABASE_URL=
REDIS_URL=
JWT_SECRET=
CORS_ORIGINS=
```

Los nombres definitivos deben coincidir con la configuración real. Las variables `VITE_*` son públicas y nunca deben contener secretos.

## 20. Pruebas

Backend: unitarias para dominio, pruebas de aplicación para casos de uso, integración para repositorios/adaptadores y e2e para flujos completos.

Frontend: pruebas unitarias de componentes/hooks/utilidades, integración de features y pruebas de flujos críticos.

Priorizar:

- Aislamiento entre empresas.
- Membresías y permisos.
- Reglas de facturación.
- Registro y aplicación de pagos.
- Consistencia de saldos.
- Idempotencia de eventos y jobs.
- Manejo de fallos externos.
- Validaciones de formularios y contratos API.

Una prueba debe comprobar reglas y resultados, no solo ejecutar una función sin errores. La cobertura porcentual no es el único indicador de calidad.

## 21. Seguridad y aislamiento multiempresa

El desarrollador debe validar identidad, membresía, empresa y permisos en cada operación protegida. No confiar en `companyId` enviado por frontend. Evitar consultas sin filtro de alcance cuando los datos pertenezcan a una empresa. Probar accesos cruzados entre empresas. Auditar operaciones sensibles y evitar datos sensibles en logs, errores o payloads de jobs.

PostgreSQL RLS puede evaluarse como defensa adicional, pero no sustituye autorización de aplicación. Si se implementa, definir contexto de empresa por transacción y prevenir fugas de contexto en conexiones reutilizadas.

## 22. Eventos y BullMQ

- Eventos representan hechos ocurridos, no solicitudes ambiguas.
- Mantener contratos versionados.
- Incluir identificadores de deduplicación y correlación.
- Aplicar Outbox cuando la publicación deba quedar vinculada a una transacción crítica.
- Consumidores idempotentes.
- Definir reintentos, backoff y tratamiento de jobs fallidos.
- No asumir orden global de ejecución si no está garantizado.
- No incluir datos sensibles innecesarios en payloads.
- No usar Redis como fuente oficial de estado financiero.

---

# PARTE IV. GIT, CALIDAD Y FLUJO DE TRABAJO

## 23. Calidad de código

Configurar TypeScript con opciones estrictas apropiadas, ESLint, Prettier, pruebas automatizadas y scripts de validación. Antes de integrar cambios, ejecutar como mínimo:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Los scripts deben existir realmente en `package.json`. No dejar comandos ficticios. No desactivar reglas globalmente para resolver errores puntuales; las excepciones deben ser específicas y justificadas.

## 24. Git y commits

Se recomienda un único repositorio con backend y frontend separados.

Ramas posibles:

- `main`: versión estable.
- `develop`: integración, si el equipo decide utilizarla.
- `feature/nombre-cambio`: funcionalidad.
- `fix/nombre-problema`: corrección.
- `hotfix/nombre-problema`: corrección urgente.
- `refactor/nombre-cambio`: refactorización.

La estrategia debe ser proporcional al tamaño del equipo. No mantener ramas sin propósito.

Usar mensajes descriptivos, preferentemente Conventional Commits:

```text
feat(finance): add payment registration
fix(auth): validate company membership
refactor(customers): isolate repository adapter
test(billing): cover invoice state transitions
docs(architecture): update context map
```

Evitar mensajes como `cambios`, `avance`, `arreglos`, `final` o `prueba`.

Cada Pull Request debe indicar objetivo, módulos afectados, decisiones relevantes, migraciones, pruebas ejecutadas, riesgos e impacto. Incluir evidencia visual si afecta frontend. No integrar cambios que rompan compilación, pruebas o contratos sin decisión explícita.

## 25. Flujo obligatorio para desarrollar una funcionalidad

1. **Comprender el requerimiento:** actor, empresa, permisos, reglas, estados y resultado esperado.
2. **Identificar contexto responsable:** no elegir carpeta solo por el área solicitante.
3. **Revisar lo existente:** buscar componentes, casos de uso, contratos y utilidades.
4. **Definir contrato:** entradas, salidas, errores, permisos y efectos.
5. **Diseñar caso de uso:** reglas del dominio y límites transaccionales.
6. **Implementar dominio:** reglas e invariantes.
7. **Implementar aplicación:** coordinar mediante puertos.
8. **Implementar adaptadores:** persistencia, HTTP e integraciones.
9. **Implementar frontend:** consumir contratos y mantener lógica de interfaz en su feature.
10. **Agregar pruebas:** reglas, permisos, errores y escenarios críticos.
11. **Validar:** lint, tipos, tests y build.
12. **Documentar:** actualizar contratos, decisiones y manuales.
13. **Revisar impacto:** comprobar que no se alteraron funcionalidades ajenas.

## 26. Modificación de código existente

Antes de modificar, leer el código relacionado, identificar consumidores y dependencias, revisar pruebas y contratos, y determinar impacto en otras empresas o módulos.

Durante el cambio:

- Modificar solo lo necesario.
- No reescribir archivos completos sin justificación.
- No renombrar carpetas o clases ajenas al requerimiento.
- No cambiar estilos globales por una modificación local.
- No introducir dependencias nuevas sin necesidad.
- No alterar contratos sin actualizar consumidores y pruebas.

Después: ejecutar pruebas, compilar, revisar el diff y comprobar que no existan temporales, secretos o artefactos accidentales.

## 27. Dependencias

Instalar solo paquetes necesarios. Revisar mantenimiento, licencia, vulnerabilidades y compatibilidad. Evitar dos librerías para el mismo propósito sin justificación. Mantener lockfiles versionados. No actualizar masivamente dependencias en una tarea funcional pequeña. Documentar dependencias relevantes y su propósito.

## 28. Documentación del proyecto

La carpeta raíz `documentación/` se conserva. Tras inventariar su contenido, puede organizarse —sin mover ni borrar documentos sin autorización— en categorías como:

```text
documentación/
├── arquitectura/
├── requisitos/
├── dominio/
├── api/
├── base-de-datos/
├── seguridad/
├── despliegue/
├── pruebas/
├── manuales/
└── decisiones/
```

Mantener actualizados el informe de arquitectura, estructura y convenciones, Domain Map, Context Map, ADR, contratos API, modelo de datos, catálogo de eventos, matriz de permisos, manual de despliegue y procedimientos de respaldo. Documentar el sistema real; no presentar como implementada una funcionalidad planificada.

---

# PARTE V. CONTROL ARQUITECTÓNICO Y EVOLUCIÓN

## 29. Prácticas que el desarrollador debe evitar

1. Colocar toda la lógica backend en controladores.
2. Consultar Prisma directamente desde controladores o componentes React.
3. Acceder a tablas internas de otro módulo sin contrato.
4. Crear un módulo por pantalla.
5. Crear un módulo por área sin análisis DDD.
6. Crear carpetas vacías para dominios futuros.
7. Colocar cualquier código en `shared/`.
8. Crear servicios genéricos gigantes.
9. Mezclar modelos Prisma, DTO HTTP y entidades de dominio.
10. Utilizar eventos para todos los intercambios.
11. Introducir CQRS completo sin necesidad.
12. Crear microservicios solo para separar carpetas.
13. Usar Redis como base de datos financiera.
14. Omitir pruebas de autorización multiempresa.
15. Guardar secretos en el repositorio.
16. Cambiar contratos o esquemas sin migración y revisión.
17. Modificar funcionalidades ajenas al requerimiento sin autorización.
18. Reorganizar documentación existente sin inventario previo.

## 30. Cuándo crear un módulo backend

Antes de crear uno nuevo, responder:

- ¿Qué responsabilidad empresarial encapsula?
- ¿Qué reglas propias tiene?
- ¿Qué datos administra o consulta?
- ¿Quién es responsable del modelo?
- ¿Qué operaciones ofrece?
- ¿Qué otros contextos necesitan interactuar?
- ¿Por qué no pertenece a un contexto existente?
- ¿Qué límites de transacción y consistencia requiere?

Si estas preguntas no tienen respuesta, no crear todavía un nuevo Bounded Context. La funcionalidad puede permanecer provisionalmente en un contexto existente mientras se completa el descubrimiento.

## 31. Cuándo compartir un componente o utilidad

Compartir cuando exista una responsabilidad genérica y estable, más de un consumidor real, ausencia de pertenencia a un dominio específico y un contrato mantenible. No extraer código prematuramente solo porque podría reutilizarse en el futuro.

## 32. Incorporación de tecnologías

Antes de agregar una tecnología, documentar el problema que resuelve, alternativas, impacto en mantenimiento, costos operativos, compatibilidad, riesgos de seguridad y efecto en despliegue/pruebas. Requiere aprobación del responsable técnico.

## 33. Criterios de aceptación

- [ ] La raíz permanece en la ruta establecida.
- [ ] `backend/`, `frontend/` y `documentación/` están separados.
- [ ] La documentación existente se conserva.
- [ ] Backend y frontend instalan y compilan independientemente.
- [ ] Backend tiene punto de entrada y composición claros.
- [ ] Dominio no depende del framework ni de Prisma.
- [ ] Los módulos tienen límites y contratos definidos.
- [ ] Adaptadores están separados del dominio.
- [ ] Frontend está organizado por funcionalidades.
- [ ] Componentes globales son realmente reutilizables.
- [ ] Configuración y secretos están separados.
- [ ] Migraciones están versionadas.
- [ ] Existen pruebas apropiadas al alcance.
- [ ] Controles multiempresa están implementados en backend.
- [ ] Lint, typecheck, tests y build se ejecutan correctamente.
- [ ] Documentación refleja la estructura implementada.
- [ ] No hay carpetas o abstracciones sin propósito.

## 34. Orden recomendado de implementación

### Paso 1. Inspección

Verificar ruta raíz, inventariar `documentación/` y comprobar archivos o configuraciones existentes. No sobrescribir ni eliminar contenido.

### Paso 2. Separación principal

Crear `backend/` y `frontend/`; conservar `documentación/`.

### Paso 3. Inicializar backend

Crear NestJS con Fastify; configurar TypeScript, ESLint, Prettier, variables de entorno, Prisma, PostgreSQL, pruebas y scripts. Crear solo las carpetas base necesarias.

### Paso 4. Validar primer contexto

Antes de crear módulos empresariales definitivos, validar el proceso inicial, su responsabilidad, modelo, contratos y límites.

### Paso 5. Inicializar frontend

Crear React con Vite y TypeScript; configurar Tailwind, router, providers, cliente HTTP y primera feature validada.

### Paso 6. Calidad y flujo

Configurar lint, formato, typecheck, pruebas, build, Git y CI cuando corresponda.

### Paso 7. Documentar y comprobar

Actualizar el árbol real, documentar variables y comandos, verificar instalación desde cero y ejecutar pruebas y compilación.

## 35. Instrucción final para el desarrollador

Esta estructura debe utilizarse como estándar de organización de H-ISP, implementándose de forma incremental. Primero se establece la base técnica del backend y frontend; después se define e implementa cada contexto según se validen los procesos del negocio. No crear anticipadamente todos los módulos empresariales ni imponer una correspondencia automática entre áreas y Bounded Contexts.

**No modificar ni reorganizar la carpeta `documentación/` existente sin revisar su contenido y contar con autorización. No alterar código o configuraciones ajenas al alcance aprobado.**

El objetivo no es producir la mayor cantidad de carpetas, sino construir una base en la que cada responsabilidad tenga una ubicación clara, las dependencias estén controladas y los cambios futuros puedan realizarse sin comprometer el resto de la plataforma.
