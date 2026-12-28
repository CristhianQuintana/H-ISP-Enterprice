# INFORME TÉCNICO DE BASE DE DATOS

## Modelo de datos del registro de personal — H-ISP

**Organización:** COTAS PERÚ S.A.C.  
**Plataforma web:** Corporación ISONET  
**Aplicación móvil:** H-ISP App  
**Backend:** NestJS  
**Motor de base de datos:** PostgreSQL  
**ORM:** Prisma  
**Versión:** 1.0  
**Estado:** Propuesta técnica para revisión e implementación controlada  
**Alcance:** Registro y consulta de personal, incluida fotografía de perfil.

---

## 1. Objetivo

Definir cómo incorporar el registro de personal a la base de datos central actual de H-ISP, sin crear una base de datos independiente ni duplicar las entidades generales que ya existen.

El alcance de esta entrega es únicamente mantener un directorio de personas vinculadas laboralmente a cada empresa del grupo. Permitirá registrar sus datos de identificación, contacto e información laboral básica, así como cargar desde la plataforma web una fotografía del personal.

**No se está diseñando un sistema integral de Recursos Humanos.** Quedan fuera de este alcance las planillas, remuneraciones, asistencia, vacaciones, contratos laborales, beneficios, descuentos, evaluaciones y otros procesos que todavía no han sido levantados ni aprobados.

## 2. Revisión de la base de datos actual

El documento `HISP_Diseno_Preliminar_Base_de_Datos_V1` describe un modelo central PostgreSQL compartido por Corporación ISONET y H-ISP App. La arquitectura utiliza un backend NestJS y Prisma. La modularidad se organiza en el backend, no mediante bases de datos separadas por módulo.

Para diseñar el registro de personal se identifican estas entidades existentes en el modelo actual:

| Tabla existente | Responsabilidad actual | Relación con personal |
|---|---|---|
| `companies` | Empresas que operan en H-ISP | Cada registro de personal pertenece a una empresa. |
| `users` | Cuentas que pueden autenticarse en el sistema | Una persona registrada puede tener una cuenta de usuario, pero no es obligatorio. |
| `user_company_memberships` | Empresas a las que un usuario tiene acceso | Controla el acceso de una cuenta a una empresa; no sustituye la relación laboral. |
| `user_role_assignments` | Roles asignados a usuarios | Los permisos de acceso se asignan a usuarios, no directamente al registro laboral. |
| `work_task_assignees` | Usuarios asignados a tareas | Actualmente referencia `user_id`; la asignación de tareas debe continuar usando la identidad de usuario que el backend espera. |
| `intervention_assignees` | Usuarios asignados a intervenciones | Mantiene la asignación técnica con las cuentas de usuario existentes. |
| `audit_logs` | Auditoría de acciones | Debe registrar creación, modificación, baja lógica y cambios de fotografía. |
| `intervention_evidences` | Metadatos y referencias de archivos de evidencias técnicas | Demuestra que el modelo ya contempla guardar referencias de almacenamiento en PostgreSQL, no el archivo binario. No debe reutilizarse como tabla de fotografías de personal. |

### 2.1 Conclusión de la revisión

En el modelo preliminar revisado no se identifica una tabla específica `employees` o `personnel` para el directorio de personal. Sí existe `users`, pero esa tabla representa cuentas de acceso y no debe utilizarse como padrón laboral obligatorio.

Por tanto, se propone agregar una tabla nueva `employees`, relacionada con `companies` y opcionalmente con `users`.

Esta propuesta debe contrastarse con el esquema Prisma real y las migraciones que ya están aplicadas antes de implementarse. El documento preliminar es un diseño lógico; no garantiza que todos sus objetos ya existan físicamente en el servidor.

## 3. Decisión de arquitectura

### 3.1 Una sola base de datos central

No se creará una base de datos exclusiva para empleados. La nueva tabla se incorporará a la base PostgreSQL actual de H-ISP.

La conexión será:

```text
Corporación ISONET (Web)
          |
          | HTTPS / API REST
          v
Backend central NestJS
          |
          | Prisma ORM
          v
PostgreSQL central H-ISP
          |
          +---- companies
          +---- users
          +---- user_company_memberships
          +---- employees       (nueva tabla)
          |
          +---- demás módulos existentes

H-ISP App (Flutter) ---- HTTPS / API REST ----> Backend NestJS
```

La web y la aplicación móvil consultan el mismo registro central a través de la API. Ningún cliente debe conectarse directamente a PostgreSQL.

### 3.2 Separación entre empleado y usuario

Se deben mantener diferenciados estos conceptos:

- **Empleado (`employees`):** registro de una persona vinculada laboralmente a una empresa. Puede existir aunque la persona no tenga credenciales para ingresar a H-ISP.
- **Usuario (`users`):** cuenta de autenticación que permite ingresar a la plataforma y operar según sus permisos.
- **Membresía (`user_company_memberships`):** autorización de una cuenta para operar en una empresa determinada.

La creación de un empleado no debe crear automáticamente un usuario, asignar roles ni habilitar acceso al sistema.

Cuando la persona necesite ingresar a H-ISP, se podrá vincular su registro de empleado con una cuenta existente de `users`. La cuenta, sus credenciales, membresías y permisos seguirán administrándose mediante los mecanismos actuales.

### 3.3 Relación propuesta

- `companies` 1:N `employees`.
- `users` 0..1:0..1 `employees` mediante `employees.user_id` opcional y único.
- Un empleado pertenece a una empresa en este modelo inicial.
- Una cuenta de usuario puede estar vinculada como máximo a un registro de empleado mediante esta relación.

Si posteriormente se confirma que una misma persona puede mantener relaciones laborales simultáneas con varias empresas del grupo, deberá evaluarse un modelo separado de persona y vínculo laboral por empresa. No se debe asumir ese escenario sin validación.

## 4. Nueva tabla `employees`

### 4.1 Propósito

Almacenar la información básica del personal de cada empresa y la referencia a su fotografía de perfil.

### 4.2 Estructura propuesta

| Campo | Tipo PostgreSQL | Nulo | Descripción |
|---|---|---:|---|
| `id` | UUID | No | Identificador único del registro de empleado. PK. |
| `company_id` | UUID | No | Empresa a la que pertenece el registro. FK a `companies.id`. |
| `user_id` | UUID | Sí | Cuenta de H-ISP vinculada, si existe. FK a `users.id`; único cuando no sea nulo. |
| `document_type` | VARCHAR(20) | No | Tipo de documento. Catálogo inicial a validar; por ejemplo, DNI o CE. |
| `document_number` | VARCHAR(30) | No | Número de documento, almacenado como texto para conservar ceros iniciales y admitir distintos documentos. |
| `first_name` | VARCHAR(100) | No | Nombres de la persona. |
| `last_name` | VARCHAR(150) | No | Apellidos de la persona. |
| `birth_date` | DATE | Sí | Fecha de nacimiento, solo si la empresa confirma que la necesita. |
| `personal_email` | VARCHAR(254) | Sí | Correo personal. |
| `corporate_email` | VARCHAR(254) | Sí | Correo institucional asignado por la empresa. |
| `personal_phone` | VARCHAR(30) | Sí | Teléfono personal. |
| `corporate_phone` | VARCHAR(30) | Sí | Teléfono proporcionado por la empresa, si corresponde. |
| `address` | TEXT | Sí | Dirección declarada de la persona. |
| `job_title` | VARCHAR(120) | No | Cargo o puesto que desempeña. |
| `department` | VARCHAR(120) | Sí | Área o departamento. Texto inicial; puede convertirse en catálogo cuando exista una estructura organizacional aprobada. |
| `employment_start_date` | DATE | Sí | Fecha de ingreso. Se deja nullable hasta confirmar si será obligatoria para todos los registros históricos. |
| `employment_type` | VARCHAR(40) | Sí | Tipo de vínculo laboral, pendiente de catálogo aprobado. No utilizar valores inventados como definitivos. |
| `work_modality` | VARCHAR(40) | Sí | Modalidad de trabajo, si la empresa desea registrarla. |
| `work_schedule` | TEXT | Sí | Horario referencial, si se confirma su utilidad. No representa un control de asistencia. |
| `employment_status` | VARCHAR(30) | No | Estado del registro laboral. Valores iniciales propuestos: `ACTIVE`, `INACTIVE`, `ON_LEAVE`; validar con la empresa cuáles se utilizarán. |
| `photo_path` | TEXT | Sí | Ruta relativa o clave interna del archivo de fotografía almacenado fuera de PostgreSQL. |
| `photo_file_name` | VARCHAR(255) | Sí | Nombre original del archivo, solo como metadato. |
| `photo_mime_type` | VARCHAR(100) | Sí | Tipo MIME validado, por ejemplo `image/jpeg` o `image/png`. |
| `photo_size_bytes` | BIGINT | Sí | Tamaño del archivo en bytes. |
| `photo_updated_at` | TIMESTAMPTZ | Sí | Fecha y hora de la última carga o sustitución de fotografía. |
| `notes` | TEXT | Sí | Observaciones generales no sensibles. |
| `created_by_user_id` | UUID | Sí | Usuario que creó el registro. FK a `users.id`. Puede ser nulo para cargas controladas de migración, si se autoriza. |
| `updated_by_user_id` | UUID | Sí | Usuario que realizó la última modificación. FK a `users.id`. |
| `created_at` | TIMESTAMPTZ | No | Fecha y hora de creación. |
| `updated_at` | TIMESTAMPTZ | No | Fecha y hora de última modificación. |
| `deleted_at` | TIMESTAMPTZ | Sí | Marca de eliminación lógica. No borrar físicamente registros que tengan referencias operativas. |

**Nota de alcance:** los campos opcionales deben mostrarse como opcionales en el formulario. Los campos `birth_date`, `employment_type`, `work_modality` y `work_schedule` pueden excluirse de la primera interfaz si la empresa no confirma su uso. Los campos mínimos para identificar el registro son empresa, tipo y número de documento, nombres, apellidos, cargo y estado.

### 4.3 Claves y relaciones

- PK: `employees.id`.
- FK: `employees.company_id` → `companies.id`.
- FK nullable: `employees.user_id` → `users.id`.
- FK nullable: `employees.created_by_user_id` → `users.id`.
- FK nullable: `employees.updated_by_user_id` → `users.id`.

La relación con `users` es opcional. No se debe duplicar el sistema de autenticación ni crear una tabla paralela de credenciales.

## 5. Restricciones e índices

Se proponen las siguientes reglas iniciales:

1. `employees.company_id` es obligatorio.
2. El documento debe ser único dentro de la empresa: `UNIQUE (company_id, document_type, document_number)`. La empresa debe confirmar si una persona puede aparecer en más de una empresa con el mismo documento.
3. `employees.user_id` debe tener índice único parcial para impedir que una cuenta se vincule a más de un empleado.
4. Índice por `(company_id, employment_status)` para filtrar el directorio por empresa y estado.
5. Índice por `(company_id, last_name, first_name)` para búsquedas y ordenamiento.
6. Validar que `photo_size_bytes` sea positivo cuando tenga valor.
7. Validar que los campos de fotografía estén coherentes: si `photo_path` es nulo, los metadatos de fotografía también deberían ser nulos; si existe ruta, MIME y tamaño deben haberse validado.
8. Los campos de texto deben normalizar espacios al inicio y final. El documento debe normalizarse antes de validar duplicados.
9. `deleted_at` implementa baja lógica; el directorio ordinario excluye registros dados de baja, pero las referencias históricas se conservan.

La unicidad por documento se propone por empresa, no global, para respetar el contexto multiempresa. Esta regla debe validarse con la organización antes de cerrar la migración.

## 6. Fotografía del personal: almacenamiento y ruta

### 6.1 Dónde se almacena el archivo

La fotografía no se debe guardar como `BYTEA` dentro de PostgreSQL ni como Base64 en una columna. El archivo se almacenará en el sistema de archivos persistente del servidor o en un almacenamiento de objetos compatible, según la infraestructura que se defina.

PostgreSQL almacenará únicamente la referencia y los metadatos del archivo en `employees`.

### 6.2 Campo principal

`photo_path TEXT NULL` será la referencia principal del archivo.

Debe contener una ruta relativa o clave lógica, por ejemplo:

```text
employees/{company_id}/{employee_id}/profile/{generated_file_name}.webp
```

La ruta es ilustrativa. El desarrollador debe definir el directorio raíz real mediante configuración del backend. No guardar rutas absolutas dependientes del entorno, como `C:\...` o `/home/usuario/...`, dentro de la base de datos.

La API no debe devolver una ruta física del servidor. Debe devolver una URL controlada por el backend o una URL temporal firmada, de acuerdo con el mecanismo de almacenamiento elegido.

### 6.3 Flujo de carga desde Corporación ISONET

1. El usuario autorizado abre el formulario de registro o edición de personal.
2. Selecciona una fotografía desde su equipo.
3. La web muestra una vista previa local antes de guardar.
4. Al confirmar, la web envía los datos y el archivo al backend NestJS mediante `multipart/form-data`.
5. El backend valida autenticación, permiso, empresa, extensión real, MIME, tamaño y contenido de la imagen.
6. El backend genera un nombre aleatorio/UUID; no debe confiar en el nombre enviado por el navegador.
7. El backend procesa la imagen si se define una política de dimensiones y formato, y la guarda en almacenamiento persistente.
8. El backend registra `photo_path`, `photo_file_name`, `photo_mime_type`, `photo_size_bytes` y `photo_updated_at` en `employees`.
9. La API devuelve el registro actualizado y la referencia de imagen accesible de forma autorizada.
10. La web actualiza la fotografía visible en el directorio y en la ficha del empleado.

La escritura del archivo y la actualización de PostgreSQL deben manejar fallos parciales. Si falla la transacción de base de datos después de subir el archivo, el backend debe eliminar el archivo huérfano o registrarlo para limpieza controlada. Si se reemplaza una foto, no borrar la anterior hasta que la nueva se haya guardado y la referencia en base de datos se haya actualizado correctamente.

### 6.4 Seguridad de archivos

- Permitir únicamente formatos de imagen aprobados, inicialmente JPEG, PNG y WebP.
- Validar el contenido real del archivo, no solo la extensión o el encabezado enviado por el navegador.
- Definir un límite de tamaño; propuesta inicial: 5 MB, sujeto a aprobación.
- Generar el nombre físico del archivo en el servidor.
- Evitar que el directorio de archivos permita ejecución de código.
- Mantener los archivos fuera del directorio público de despliegue cuando sea posible.
- Entregar imágenes mediante endpoint protegido o URL temporal, respetando la empresa y los permisos del usuario.
- No aceptar rutas de archivo enviadas libremente por el frontend.
- No registrar imágenes en `audit_logs.old_values` o `new_values`; registrar solo que la fotografía fue cargada o reemplazada.
- Incluir el almacenamiento de fotografías en la política de backup y restauración.

### 6.5 ¿Se necesita una tabla adicional para fotografías?

No para el alcance actual. Como cada empleado tendrá una sola fotografía de perfil vigente, los metadatos pueden permanecer en `employees`.

Si posteriormente se requiere historial de fotografías, múltiples documentos o galería de archivos por persona, se deberá evaluar una tabla específica, por ejemplo `employee_files`. No crearla ahora sin ese requisito.

## 7. Conexión con la base de datos actual

### 7.1 No crear otra conexión ni otra base de datos

El módulo de personal debe utilizar el mismo cliente Prisma y la misma variable de conexión `DATABASE_URL` que ya utiliza el backend H-ISP. No configurar una base de datos separada para empleados.

El frontend web no conoce ni utiliza `DATABASE_URL`. La conexión es responsabilidad exclusiva del backend.

### 7.2 Integración lógica en Prisma

Agregar el modelo `Employee` al `schema.prisma` existente, respetando los nombres y convenciones reales de los modelos `Company` y `User` que estén en el repositorio.

Esquema Prisma orientativo (el desarrollador debe adaptar los nombres de relaciones y tipos exactos al esquema vigente):

```prisma
model Employee {
  id                 String    @id @default(uuid()) @db.Uuid
  companyId          String    @map("company_id") @db.Uuid
  userId             String?   @unique @map("user_id") @db.Uuid
  documentType       String    @map("document_type") @db.VarChar(20)
  documentNumber     String    @map("document_number") @db.VarChar(30)
  firstName          String    @map("first_name") @db.VarChar(100)
  lastName           String    @map("last_name") @db.VarChar(150)
  birthDate          DateTime? @map("birth_date") @db.Date
  personalEmail      String?   @map("personal_email") @db.VarChar(254)
  corporateEmail     String?   @map("corporate_email") @db.VarChar(254)
  personalPhone      String?   @map("personal_phone") @db.VarChar(30)
  corporatePhone     String?   @map("corporate_phone") @db.VarChar(30)
  address            String?   @db.Text
  jobTitle           String    @map("job_title") @db.VarChar(120)
  department         String?   @db.VarChar(120)
  employmentStartDate DateTime? @map("employment_start_date") @db.Date
  employmentType     String?   @map("employment_type") @db.VarChar(40)
  workModality       String?   @map("work_modality") @db.VarChar(40)
  workSchedule       String?   @map("work_schedule") @db.Text
  employmentStatus   String    @default("ACTIVE") @map("employment_status") @db.VarChar(30)
  photoPath          String?   @map("photo_path") @db.Text
  photoFileName      String?   @map("photo_file_name") @db.VarChar(255)
  photoMimeType      String?   @map("photo_mime_type") @db.VarChar(100)
  photoSizeBytes     BigInt?   @map("photo_size_bytes")
  photoUpdatedAt     DateTime? @map("photo_updated_at") @db.Timestamptz(6)
  notes              String?   @db.Text
  createdByUserId    String?   @map("created_by_user_id") @db.Uuid
  updatedByUserId    String?   @map("updated_by_user_id") @db.Uuid
  createdAt          DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)
  deletedAt          DateTime? @map("deleted_at") @db.Timestamptz(6)

  company Company @relation(fields: [companyId], references: [id])
  user    User?   @relation(fields: [userId], references: [id])

  @@unique([companyId, documentType, documentNumber])
  @@index([companyId, employmentStatus])
  @@index([companyId, lastName, firstName])
  @@map("employees")
}
```

Este fragmento es una guía de diseño, no debe pegarse sin adaptar. En particular:

- Añadir el lado inverso de la relación en los modelos `Company` y `User` existentes.
- Confirmar si el proyecto usa `String @db.Uuid` o `Uuid` según su versión y convención Prisma.
- Revisar si `@unique` sobre `userId` permite el comportamiento deseado para valores nulos en PostgreSQL; PostgreSQL admite múltiples NULL en una restricción UNIQUE ordinaria.
- Si el esquema actual tiene nombres diferentes, conservar los existentes y ajustar la relación, no duplicar modelos `Company` o `User`.
- Añadir la FK de `createdByUserId` y `updatedByUserId` a `User` si se desea imponer integridad referencial; en ese caso definir relaciones Prisma con nombres explícitos para evitar ambigüedad.

### 7.3 Migración de base de datos

La incorporación se debe realizar mediante una migración aditiva de Prisma:

1. Revisar el `schema.prisma` actual y las migraciones aplicadas en cada entorno.
2. Confirmar que `companies` y `users` existen con los tipos y nombres reales.
3. Agregar el modelo `Employee` y las relaciones inversas necesarias.
4. Generar una migración nueva con nombre descriptivo, por ejemplo `add_employees`.
5. Revisar el SQL generado antes de aplicarlo.
6. Probar la migración en desarrollo y staging.
7. Ejecutar `prisma generate` y pruebas de integración.
8. Desplegar el backend compatible con la nueva tabla.
9. Aplicar la migración en producción mediante el procedimiento de despliegue vigente.
10. Verificar relaciones, índices, permisos y operaciones CRUD.

No editar migraciones que ya fueron aplicadas en producción o en entornos compartidos. No recrear la base de datos ni ejecutar comandos destructivos como `migrate reset` sobre datos reales.

## 8. Integración con usuarios y operaciones existentes

La tabla `employees` no reemplaza a `users`.

- Para una persona sin acceso al sistema: crear solo `employees`.
- Para una persona que ya tiene cuenta: vincular `employees.user_id` con el `users.id` correspondiente, después de validar que se trata de la misma persona.
- Para una persona que necesita una cuenta nueva: crear o invitar al usuario mediante el flujo de autenticación existente y luego vincularlo al empleado.
- No copiar contraseñas, hashes, sesiones ni roles a `employees`.
- No asignar permisos por el solo hecho de registrar al empleado.

**Compatibilidad con tareas e intervenciones:** el modelo actual utiliza `user_id` en `work_task_assignees` y en asignaciones de intervenciones. Por tanto, mientras esos procesos sigan diseñados para usuarios autenticables, un empleado sin cuenta no podrá ser asignado directamente a esas tablas. Si la empresa necesita asignar tareas a personal sin cuenta, será necesario revisar ese diseño funcional y sus relaciones en una etapa posterior; no cambiarlo silenciosamente en esta implementación.

## 9. API del módulo de personal

Los siguientes endpoints son una propuesta de contrato para implementar en el backend NestJS. Deben adaptarse al prefijo, versionado, autenticación y convenciones que ya utilice el proyecto.

| Método | Ruta propuesta | Función |
|---|---|---|
| `GET` | `/api/v1/employees` | Listar personal de la empresa activa, con paginación, búsqueda y filtros. |
| `GET` | `/api/v1/employees/:id` | Consultar ficha de una persona. |
| `POST` | `/api/v1/employees` | Registrar personal. Puede recibir datos y fotografía en `multipart/form-data`, o crear primero el registro y cargar la fotografía en una segunda petición. |
| `PATCH` | `/api/v1/employees/:id` | Modificar datos permitidos. |
| `POST` | `/api/v1/employees/:id/photo` | Cargar o reemplazar la fotografía. |
| `DELETE` | `/api/v1/employees/:id/photo` | Retirar la fotografía vigente, sin eliminar el registro del empleado. |
| `DELETE` | `/api/v1/employees/:id` | Aplicar baja lógica, sujeto a permiso y validación de referencias. |

### 9.1 Reglas de API

- Todas las rutas requieren autenticación.
- El backend determina la empresa activa y valida la membresía del usuario; no debe confiar ciegamente en un `company_id` enviado por la web.
- Aplicar permisos independientes, como `employees.read`, `employees.create`, `employees.update`, `employees.deactivate` y `employees.photo.upload`.
- Validar que el usuario solo consulte o modifique empleados de empresas autorizadas.
- Listar con paginación; no descargar todo el directorio en una sola respuesta.
- La búsqueda puede considerar nombres, apellidos y documento, respetando permisos y evitando exponer documentos completos a perfiles no autorizados.
- La respuesta debe incluir datos de la ficha y una referencia segura de fotografía, no una ruta física del servidor.
- Las operaciones deben registrar auditoría.

## 10. Formulario web de registro

La web Corporación ISONET debe ofrecer una vista independiente para registrar y editar personal.

### 10.1 Sección: datos personales

- Tipo de documento.
- Número de documento.
- Nombres.
- Apellidos.
- Fecha de nacimiento (opcional, pendiente de confirmar).
- Dirección (opcional).

### 10.2 Sección: contacto

- Correo personal.
- Correo corporativo.
- Teléfono personal.
- Teléfono corporativo.

### 10.3 Sección: información laboral

- Empresa (obligatoria; si el usuario tiene acceso a una sola empresa, puede preseleccionarse desde el contexto autorizado).
- Cargo (obligatorio).
- Área o departamento (opcional).
- Fecha de ingreso (pendiente de confirmar obligatoriedad).
- Tipo de vínculo laboral (opcional hasta aprobar catálogo).
- Modalidad de trabajo (opcional).
- Horario (opcional; informativo, no control de asistencia).
- Estado (inicial `ACTIVE`).

### 10.4 Sección: fotografía

- Selector de imagen desde el equipo.
- Vista previa antes de guardar.
- Opción para reemplazar o quitar la fotografía.
- Mensaje claro si el formato o tamaño no es válido.

### 10.5 Sección: observaciones

- Campo de texto opcional.
- No utilizarlo para guardar remuneraciones, números de cuenta, contraseñas ni información sensible no contemplada.

## 11. Seguridad, privacidad y auditoría

Los datos personales y la fotografía requieren controles de acceso. Aplicar el principio de mínimo privilegio y limitar la exposición de información en listados y exportaciones.

Registrar en `audit_logs` al menos:

- `employee.created`
- `employee.updated`
- `employee.deactivated`
- `employee.photo.uploaded`
- `employee.photo.deleted`
- `employee.user_linked` y `employee.user_unlinked`, si se habilita la vinculación.

La auditoría debe guardar actor, empresa, entidad, identificador y fecha. No debe almacenar el contenido binario de la fotografía ni duplicar innecesariamente todos los datos personales.

Definir quién puede visualizar y descargar fotografías. La URL de imagen no debe permitir acceso público permanente si el directorio es privado.

## 12. Baja y conservación

No se recomienda eliminar físicamente a una persona cuando ya tenga asignaciones, tareas, intervenciones u otros registros relacionados. Se utilizará `deleted_at` para baja lógica y `employment_status` para reflejar el estado laboral actual.

La baja del empleado no debe desactivar automáticamente su cuenta `users` ni revocar todas sus membresías sin una regla de negocio aprobada. Son procesos relacionados, pero distintos. La desvinculación de una cuenta debe ejecutarse mediante el flujo de administración de usuarios y permisos.

La política de conservación de los datos y de las fotografías debe ser definida por la empresa. El desarrollador no debe borrar archivos antiguos sin comprobar primero que ya no están referenciados y que la política de retención lo permite.

## 13. Pruebas y criterios de aceptación

1. Se crea `employees` en la base central existente mediante migración no destructiva.
2. No se crea una segunda base de datos ni un segundo cliente Prisma para este módulo.
3. Se puede registrar una persona sin crear una cuenta `users`.
4. Se puede vincular un empleado a una cuenta existente, respetando la unicidad.
5. Se impide duplicar el documento dentro de la misma empresa según la regla aprobada.
6. Un usuario no puede consultar ni modificar personal de una empresa a la que no tiene acceso.
7. Se puede cargar una fotografía desde la web.
8. El archivo queda almacenado fuera de PostgreSQL y la tabla conserva su referencia y metadatos.
9. La fotografía puede visualizarse mediante un mecanismo autorizado.
10. La sustitución de fotografía no deja archivos huérfanos ni elimina la imagen vigente antes de confirmar la nueva.
11. La baja lógica conserva las relaciones históricas.
12. Se registran las acciones relevantes en auditoría.
13. Los datos se consultan desde la misma API y PostgreSQL que utiliza H-ISP App; no se crea una fuente paralela.

## 14. Orden de implementación recomendado

1. Inspeccionar el `schema.prisma`, migraciones y tablas reales del entorno actual.
2. Confirmar los campos obligatorios del formulario y las reglas de documento/empresa.
3. Incorporar `Employee` y sus relaciones con `Company` y `User`.
4. Crear y probar la migración aditiva.
5. Implementar el servicio de almacenamiento de fotografías y su configuración persistente.
6. Implementar DTO, validaciones, permisos y endpoints NestJS.
7. Implementar el formulario web, vista previa y carga de fotografía.
8. Implementar listado, búsqueda, ficha y edición.
9. Ejecutar pruebas de aislamiento multiempresa, integridad, carga de archivos y auditoría.
10. Documentar el contrato API para que H-ISP App pueda consumir la información que necesite en una etapa posterior.

## 15. Decisiones pendientes de validación empresarial

Antes de cerrar el modelo físico, confirmar:

1. Si el documento será DNI exclusivamente o también CE/otro documento.
2. Si la unicidad del documento será por empresa o global para todo el grupo.
3. Si fecha de nacimiento y fecha de ingreso serán obligatorias.
4. Qué valores reales tendrá el catálogo de tipo de vínculo laboral.
5. Si se registrarán área, modalidad y horario desde la primera versión.
6. Qué estados de personal se utilizarán y quién puede modificarlos.
7. Si una persona puede estar registrada en más de una de las empresas del grupo al mismo tiempo.
8. Si la fotografía será obligatoria o voluntaria.
9. Límite máximo y dimensiones de imagen; se propone inicialmente 5 MB.
10. Dónde se alojarán físicamente los archivos: volumen persistente del servidor o almacenamiento de objetos.
11. Qué perfiles podrán visualizar, cargar, reemplazar y eliminar fotografías.
12. Si el directorio de personal se compartirá entre las cuatro empresas o estará aislado por empresa, manteniendo los permisos multiempresa.

---

## 16. Decisión técnica resumida

Se propone agregar una sola tabla nueva `employees` a la base PostgreSQL central existente. Esta tabla tendrá una FK obligatoria a `companies`, una FK opcional y única a `users`, los datos básicos del personal y los campos `photo_path`, `photo_file_name`, `photo_mime_type`, `photo_size_bytes` y `photo_updated_at` para administrar la fotografía.

La imagen se cargará desde Corporación ISONET hacia el backend NestJS y se almacenará en un volumen persistente o almacenamiento de objetos. PostgreSQL guardará únicamente su ruta o clave y metadatos. La web y H-ISP App consumirán los datos mediante la API central.

**No implementar planillas, remuneraciones, asistencia ni un módulo completo de Recursos Humanos en esta etapa.** La migración debe adaptarse al esquema Prisma y a las migraciones realmente existentes, sin recrear ni reemplazar la base de datos actual.
