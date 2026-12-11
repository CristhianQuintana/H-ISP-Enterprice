# H-ISP --- Política y Plan Integral de Seguridad de la Información

## Arquitectura de seguridad, controles preventivos, detección y respuesta

**Organización:** COTAS PERÚ S.A.C.\
**Plataforma web:** Corporación ISONET\
**Aplicación móvil:** H-ISP App\
**Backend:** API central H-ISP --- NestJS\
**Frontend web:** Next.js\
**Base de datos:** PostgreSQL\
**ORM:** Prisma\
**Versión:** 1.0\
**Estado:** Diseño de seguridad propuesto para aprobación e
implementación\
**Clasificación:** Documento interno --- información sensible

------------------------------------------------------------------------

# 1. Objetivo

Definir las medidas técnicas, arquitectónicas y operativas necesarias
para proteger H-ISP frente a accesos no autorizados, suplantación de
identidad, elevación de privilegios, manipulación del navegador,
vulneración del segundo factor de autenticación, exposición de
información sensible, ataques a la API, abuso de la base de datos,
compromiso de dispositivos móviles y alteración de operaciones
comerciales, técnicas y financieras.

El nivel de protección debe considerar que H-ISP manejará información
empresarial y personal, datos de clientes, direcciones, coordenadas,
contratos, información financiera, datos técnicos de redes y
credenciales de acceso a equipos.

Este documento debe utilizarse como línea base de seguridad durante el
diseño, desarrollo, pruebas, despliegue y operación.

## 1.1 Principio de seguridad fundamental

**Ninguna decisión de seguridad puede depender del navegador o de la
aplicación móvil.**

El frontend puede mostrar u ocultar opciones para mejorar la
experiencia, pero no tiene autoridad para conceder permisos. El backend
debe verificar cada solicitud protegida utilizando la identidad
autenticada, la sesión vigente, la empresa autorizada, los roles, los
permisos, el alcance del registro y los campos que el usuario puede
consultar o modificar.

Modificar HTML, JavaScript, CSS, `localStorage`, `sessionStorage`,
variables del navegador, parámetros HTTP o el contenido de una solicitud
no debe permitir obtener privilegios.

## 1.2 Alcance de protección

Este plan cubre:

-   Corporación ISONET (web).
-   Backend y API.
-   PostgreSQL y migraciones.
-   H-ISP App y almacenamiento local.
-   Autenticación de uno y dos pasos.
-   Usuarios, roles, permisos y multiempresa.
-   Información de clientes y proveedores.
-   Contratos, documentos, facturación y cobranza.
-   Equipos, IP y credenciales de routers.
-   Actas, firmas, fotografías, mediciones y geolocalización.
-   Integraciones externas, colas y servicios de infraestructura.
-   CI/CD, código fuente, dependencias y secretos.
-   Registros de auditoría, alertas y respuesta a incidentes.

------------------------------------------------------------------------

# 2. Alcance, supuestos y límites

## 2.1 Arquitectura de referencia

La arquitectura considerada es:

1.  **Frontend:** Next.js, ejecutado en el navegador.
2.  **Backend:** NestJS, responsable de autenticación, autorización y
    reglas de negocio.
3.  **Persistencia:** PostgreSQL, accedido por el backend mediante
    Prisma.
4.  **Servicios auxiliares:** Redis/BullMQ cuando se utilicen para
    colas, caché o trabajos.
5.  **Aplicación móvil:** Flutter, consumiendo la misma API y con
    almacenamiento local cifrado para operaciones offline.
6.  **Infraestructura:** servicios desplegados en ambientes separados,
    detrás de HTTPS y controles perimetrales.

Esta arquitectura es la base de diseño, no una afirmación de que todos
los componentes estén actualmente desplegados.

## 2.2 Modelo multiempresa

La plataforma utiliza una base de datos centralizada para las cuatro
empresas. La separación se implementa por autorización y alcance de
datos, no mediante confianza en filtros enviados por el cliente.

Los usuarios pueden tener: - Acceso a una empresa. - Acceso a varias
empresas. - Acceso consolidado a las empresas autorizadas. - Permisos
distintos por módulo, acción, registro y campo.

El backend debe aplicar estos límites en cada consulta y operación.

## 2.3 Datos sensibles identificados

  -----------------------------------------------------------------------
  Categoría               Ejemplos                Nivel de protección
                                                  propuesto
  ----------------------- ----------------------- -----------------------
  Identidad               Nombres, DNI/RUC,       Alto
                          correos, teléfonos      

  Ubicación               Direcciones,            Alto
                          coordenadas de clientes 
                          y técnicos              

  Acceso                  Contraseñas, códigos de Crítico
                          verificación, tokens y  
                          sesiones                

  Red                     IP, usuario y           Crítico
                          contraseña de routers,  
                          MAC, datos técnicos     

  Financiero              Facturas, pagos,        Alto
                          saldos, detracciones y  
                          datos de proveedores    

  Contractual             Condiciones, vigencias, Alto
                          precios y acuerdos      

  Operativo               Intervenciones, actas,  Alto
                          fotografías y firmas    

  Administrativo          Roles, permisos,        Crítico
                          configuración y         
                          auditoría               
  -----------------------------------------------------------------------

La clasificación debe formalizarse con el responsable de COTAS. La tabla
es una clasificación técnica inicial.

## 2.4 Límite de garantía

No existe una aplicación que pueda garantizar protección absoluta frente
a todos los ataques. El objetivo es reducir la superficie de ataque,
impedir las rutas de compromiso conocidas, limitar el impacto de una
intrusión, detectar anomalías y disponer de procedimientos de contención
y recuperación.

La seguridad debe verificarse mediante pruebas técnicas independientes y
continuas. Una configuración recomendada no equivale a una
implementación comprobada.

------------------------------------------------------------------------

# 3. Estándares y referencias

Se propone utilizar como referencias técnicas:

  -----------------------------------------------------------------------
  Referencia                          Aplicación en H-ISP
  ----------------------------------- -----------------------------------
  OWASP ASVS 5.0                      Requisitos verificables de
                                      seguridad para aplicaciones web y
                                      backend

  OWASP Top 10                        Riesgos generales de aplicaciones
                                      web

  OWASP API Security Top 10 2023      Autorización por objeto,
                                      autenticación, propiedades,
                                      funciones, consumo de recursos e
                                      integraciones API

  OWASP Cheat Sheet Series            Controles concretos de
                                      autenticación, sesiones,
                                      contraseñas, autorización,
                                      criptografía y logging

  OWASP MASVS / MASTG                 Seguridad de H-ISP App,
                                      almacenamiento, autenticación, red,
                                      plataforma y resistencia

  NIST SP 800-63B-4                   Gestión de autenticadores y
                                      autenticación digital

  NIST SP 800-57                      Gestión del ciclo de vida de claves
                                      criptográficas

  NIST SSDF SP 800-218                Desarrollo seguro de software

  CIS Benchmarks                      Endurecimiento de sistemas
                                      operativos, bases de datos,
                                      contenedores y servicios, según
                                      plataforma

  ISO/IEC 27001 y 27002               Sistema de gestión y controles de
                                      seguridad de la información
  -----------------------------------------------------------------------

La adopción de estas referencias no implica certificación ni conformidad
automática. Deben convertirse en controles, pruebas y evidencias del
proyecto.

------------------------------------------------------------------------

# 4. Modelo de amenazas

Se deben considerar atacantes externos, usuarios internos maliciosos,
cuentas comprometidas, dispositivos perdidos y errores de configuración.

## 4.1 Actores de amenaza

-   Persona externa que intenta ingresar sin credenciales.
-   Atacante que roba una contraseña o código de verificación.
-   Usuario interno que intenta elevar sus privilegios.
-   Personal que intenta consultar información de otra empresa.
-   Usuario que manipula solicitudes desde DevTools o herramientas HTTP.
-   Atacante que explota una vulnerabilidad del frontend, backend o
    dependencia.
-   Atacante que roba una sesión o token.
-   Persona que obtiene acceso físico a un dispositivo móvil.
-   Desarrollador o administrador con acceso excesivo.
-   Proveedor externo comprometido.
-   Malware o extensión maliciosa en el equipo del usuario.

## 4.2 Amenazas principales

  --------------------------------------------------------------------------------
  ID                Amenaza              Ejemplo           Impacto
  ----------------- -------------------- ----------------- -----------------------
  TH-01             Bypass de            Entrar a una ruta Acceso no autorizado
                    autenticación        o API sin iniciar 
                                         sesión            

  TH-02             Fuerza bruta         Probar            Toma de cuenta
                                         contraseñas o     
                                         códigos OTP       
                                         repetidamente     

  TH-03             Robo/reutilización   Reutilizar un     Bypass del segundo
                    de OTP               código o usar uno factor
                                         vencido           

  TH-04             Elevación de         Modificar `role`  Acceso administrativo
                    privilegios          desde DevTools o  
                                         API               

  TH-05             Manipulación de      Robar, fijar o    Suplantación
                    sesión               reutilizar un     
                                         token             

  TH-06             BOLA/IDOR            Cambiar un ID     Exposición de datos
                                         para consultar    
                                         otro cliente      

  TH-07             Mass assignment      Enviar            Cambio de privilegios
                                         `isAdmin=true` o  
                                         `roleId` en un    
                                         DTO               

  TH-08             Aislamiento          Cambiar           Acceso cruzado
                    multiempresa         `company_id` en   
                    defectuoso           una solicitud     

  TH-09             XSS                  Inyectar script   Robo de sesión/acciones
                                         para actuar en    
                                         nombre del        
                                         usuario           

  TH-10             CSRF                 Forzar una        Operación no autorizada
                                         operación usando  
                                         sesión del        
                                         usuario           

  TH-11             Inyección            Manipular filtros Acceso o alteración de
                                         o consultas       datos

  TH-12             Exposición de        Filtrar claves,   Compromiso de sistemas
                    secretos             tokens o          
                                         credenciales      

  TH-13             Abuso de archivos    Subir archivos    Compromiso/exposición
                                         maliciosos o      
                                         acceder a         
                                         evidencias ajenas 

  TH-14             Robo de dispositivo  Acceder a datos   Exposición de datos
                                         offline de H-ISP  
                                         App               

  TH-15             Manipulación offline Alterar datos     Integridad comprometida
                                         locales antes de  
                                         sincronizar       

  TH-16             Abuso de API         Automatizar       Denegación de servicio
                                         consultas o       
                                         consumir recursos 
                                         excesivos         

  TH-17             Compromiso de        Usar librería     Ejecución/filtración
                    dependencias         vulnerable o      
                                         paquete malicioso 

  TH-18             Abuso interno        Consultar o       Fraude o fuga
                                         modificar datos   
                                         fuera de          
                                         funciones         
                                         laborales         

  TH-19             Alteración de        Borrar o          Pérdida de evidencia
                    auditoría            modificar rastros 

  TH-20             Ransomware o         Cifrar o borrar   Interrupción y pérdida
                    destrucción          datos y respaldos 
  --------------------------------------------------------------------------------

## 4.3 Metodología de análisis

Antes de implementar cada módulo, identificar: - Activos que protege. -
Puntos de entrada. - Identidades involucradas. - Límites de confianza. -
Datos que entran y salen. - Operaciones críticas. - Posibles abusos. -
Controles preventivos. - Controles detectivos. - Pruebas de
verificación.

Se recomienda aplicar STRIDE y análisis de abuso por flujo,
complementados con revisión de riesgos de negocio.

------------------------------------------------------------------------

# 5. Arquitectura de seguridad y límites de confianza

## 5.1 El backend es la autoridad

El backend debe ser el único componente que determine: - Si el usuario
está autenticado. - Si la sesión está activa. - Si el segundo factor fue
completado. - Qué empresas puede utilizar. - Qué roles posee. - Qué
acciones puede realizar. - Qué registros puede consultar. - Qué campos
puede leer o modificar. - Si una operación está permitida por reglas de
negocio.

El frontend solo representa el resultado de las autorizaciones del
servidor.

## 5.2 Flujo seguro de una solicitud

Cada solicitud protegida debe pasar por estas verificaciones:

1.  Validar transporte HTTPS.
2.  Validar token o cookie de sesión.
3.  Validar que la sesión no esté expirada ni revocada.
4.  Identificar al usuario desde el contexto autenticado del servidor.
5.  Comprobar que la cuenta esté activa.
6.  Resolver la empresa solicitada y comprobar la membresía.
7.  Comprobar el permiso de módulo y acción.
8.  Comprobar el alcance sobre el registro concreto.
9.  Comprobar permisos de campos sensibles.
10. Validar datos de entrada y reglas de negocio.
11. Ejecutar la operación dentro de una transacción cuando corresponda.
12. Registrar evento de auditoría sin secretos.
13. Devolver únicamente los campos autorizados.

No se debe aceptar que el cliente declare su propia identidad, rol o
nivel de privilegio.

## 5.3 Arquitectura recomendada

``` text
┌───────────────────────────────┐
│ Navegador / H-ISP App         │
│ No es autoridad de permisos  │
└──────────────┬────────────────┘
               │ HTTPS
               ▼
┌───────────────────────────────┐
│ Proxy / WAF / Rate Limiting   │
│ TLS, límites y filtros        │
└──────────────┬────────────────┘
               ▼
┌───────────────────────────────┐
│ API NestJS                   │
│ 1. Authentication Guard      │
│ 2. Session Validation        │
│ 3. MFA State Validation      │
│ 4. Company Scope Guard       │
│ 5. Permission Guard          │
│ 6. Record/Field Authorization│
│ 7. DTO Validation            │
│ 8. Business Rules            │
└──────────────┬────────────────┘
               │
       ┌───────┼─────────┐
       ▼       ▼         ▼
   PostgreSQL Redis   Storage
   RLS opcional       cifrado
       │
       ▼
┌───────────────────────────────┐
│ Auditoría, alertas y SIEM     │
└───────────────────────────────┘
```

Los controles de proxy/WAF son complementarios. No sustituyen la
seguridad implementada en la API.

------------------------------------------------------------------------

# 6. Autenticación y protección del login

## 6.1 Login exclusivamente por backend

-   El formulario de login no debe validar credenciales de forma
    definitiva en JavaScript.
-   El navegador envía las credenciales por HTTPS al endpoint de
    autenticación.
-   El backend valida la cuenta y el hash de contraseña.
-   Las respuestas de error deben evitar revelar si el correo existe,
    está desactivado o tiene una contraseña incorrecta.
-   No exponer endpoints alternativos, rutas ocultas o mecanismos de
    acceso de emergencia sin autenticación y autorización.
-   Las páginas privadas no deben entregar información protegida antes
    de validar la sesión.
-   La API debe proteger todos los endpoints, aunque el frontend oculte
    las pantallas.

### 6.1.1 Protección de rutas Next.js

-   Middleware o layouts protegidos pueden redirigir a login para
    experiencia de usuario.
-   Esta protección del frontend no se considera una barrera de
    seguridad suficiente.
-   Cada endpoint NestJS debe aplicar guards y políticas de
    autorización.
-   Los datos privados no deben incluirse en HTML prerenderizado,
    payloads iniciales, metadatos o archivos públicos.
-   No se deben publicar rutas API internas ni secretos en bundles de
    JavaScript.
-   El backend debe rechazar solicitudes sin una sesión válida incluso
    si el usuario navega directamente a la URL.

## 6.2 Almacenamiento de contraseñas

-   Nunca almacenar contraseñas en texto plano.
-   Utilizar Argon2id con parámetros calibrados para la infraestructura,
    o algoritmo de hash de contraseñas aprobado y mantenido.
-   Usar salt único generado criptográficamente por cada contraseña.
-   Considerar pepper gestionado fuera de la base de datos, si el diseño
    operativo lo permite.
-   No cifrar contraseñas para poder recuperarlas; almacenar hashes no
    reversibles.
-   Evitar enviar contraseñas a logs, analítica, herramientas de
    monitoreo o reportes.
-   Verificar credenciales mediante funciones seguras de la librería.
-   Actualizar parámetros de hash mediante rehash controlado al iniciar
    sesión, cuando corresponda.
-   No obligar a cambios periódicos arbitrarios; forzar cambio cuando
    exista sospecha o evidencia de compromiso.
-   Bloquear contraseñas comunes o conocidas como comprometidas.
-   Permitir frases de contraseña largas y gestores de contraseñas.

## 6.3 Protección contra fuerza bruta y credential stuffing

Implementar límites combinados: - Por cuenta. - Por IP o rango,
considerando NAT y redes compartidas. - Por dispositivo o señales de
riesgo. - Por endpoint. - Por ventana temporal.

Controles: - Retardo progresivo ante fallos. - Rate limiting. -
Detección de intentos distribuidos. - Bloqueo temporal o desafío
adicional según riesgo. - Alertas ante patrones anómalos. - Respuesta
uniforme que no revele existencia de cuentas. - Protección frente a
enumeración de usuarios.

No se debe implementar un bloqueo permanente fácil de activar por
terceros, porque puede convertirse en un ataque de denegación de
servicio contra usuarios legítimos.

## 6.4 Segundo factor de autenticación (MFA)

El segundo factor debe implementarse como una fase obligatoria del flujo
de autenticación, no como una pantalla visual que pueda omitirse.

### 6.4.1 Flujo obligatorio

``` text
Usuario
  │
  ▼
Introduce identificador y contraseña
  │
  ▼
Backend valida credenciales
  │
  ├── Incorrectas ──► Rechazar y registrar intento
  │
  ▼
Credenciales correctas
  │
  ▼
Crear desafío PRE-AUTH limitado
  │
  ▼
Enviar/solicitar segundo factor
  │
  ▼
Usuario presenta código o autenticador
  │
  ▼
Backend valida desafío, código, vigencia y límites
  │
  ├── Inválido ──► Rechazar; incrementar intentos
  │
  ├── Vencido ───► Rechazar
  │
  ├── Reutilizado ► Rechazar
  │
  ▼
Marcar desafío como consumido
  │
  ▼
Crear sesión autenticada nueva
  │
  ▼
Emitir cookie/token seguro
  │
  ▼
Acceso a recursos según permisos del servidor
```

### 6.4.2 Reglas obligatorias del código de verificación

Si se utiliza OTP:

1.  El código debe generarse con un generador criptográficamente seguro.
2.  Debe estar vinculado al usuario y al desafío de preautenticación
    concreto.
3.  Debe tener una vigencia corta, definida y aprobada.
4.  Debe tener un número máximo de intentos.
5.  Debe invalidarse después de un uso correcto.
6.  No debe poder reutilizarse en otra sesión o desafío.
7.  Al solicitar uno nuevo, los anteriores deben invalidarse según la
    política definida.
8.  Debe limitarse la cantidad de reenvíos.
9.  Deben aplicarse límites por cuenta, IP y desafío.
10. El backend debe validar el código; nunca el frontend.
11. El código no debe aparecer en logs, URL, parámetros de analítica ni
    mensajes de error.
12. La comparación y consumo deben ejecutarse de forma atómica para
    evitar dos validaciones simultáneas.
13. El desafío de preautenticación debe expirar y no debe permitir
    acceder a recursos de negocio.
14. Una respuesta de validación fallida no debe revelar si el código era
    correcto para otro usuario.
15. El código debe almacenarse de forma protegida, preferiblemente como
    hash/verificador no reversible, con diseño apropiado para el espacio
    de búsqueda reducido de OTP.

**No emitir una sesión completa después de validar solo la contraseña.**
La sesión autenticada solo se crea cuando el segundo factor se valida
correctamente.

### 6.4.3 Protección contra bypass de MFA

El backend debe rechazar: - Llamadas a endpoints protegidos con un
desafío `PRE_AUTH`. - Tokens emitidos antes de completar MFA. -
Solicitudes que manipulen `mfa_verified`, `is_verified` o campos
equivalentes. - Códigos vencidos. - Códigos ya consumidos. - Códigos
asociados a otro usuario. - Códigos asociados a otro desafío. -
Reintentos fuera del límite. - Cambios de identificador de usuario
durante el desafío. - Reutilización de un código en sesiones paralelas.

La condición de MFA completado debe derivarse de un estado de
autenticación generado y controlado por el servidor, no de un booleano
enviado por el navegador.

### 6.4.4 Elección del segundo factor

Orden recomendado: 1. **Passkeys/WebAuthn** como alternativa preferente
resistente al phishing, si la plataforma y operación lo permiten. 2.
Aplicación autenticadora TOTP, con enrolamiento protegido y recuperación
controlada. 3. Código por correo como mecanismo de menor garantía, si se
aprueba y se protege adecuadamente. 4. SMS solo como alternativa
evaluada, no como factor preferente para información crítica.

El canal de verificación actualmente no está confirmado. Debe definirse
antes de cerrar el diseño del login. Un código enviado por correo no
equivale a una autenticación resistente al phishing y depende de la
seguridad de la cuenta de correo.

### 6.4.5 Recuperación del segundo factor

-   No permitir que soporte desactive MFA sin proceso de autorización.
-   Exigir verificación reforzada de identidad.
-   Registrar quién solicitó, aprobó y ejecutó la recuperación.
-   Notificar al usuario por un canal independiente cuando sea posible.
-   Revocar autenticadores anteriores.
-   Invalidar sesiones activas cuando el riesgo lo amerite.
-   No utilizar preguntas de seguridad basadas en información pública.
-   Mantener códigos de recuperación aleatorios, de un solo uso,
    almacenados como hashes y protegidos.

## 6.5 Reautenticación para acciones críticas

Solicitar autenticación reciente o MFA reforzado para: - Cambiar
contraseña o correo. - Cambiar factores de autenticación. - Recuperar
una cuenta. - Asignar o retirar roles. - Modificar permisos. - Acceder a
credenciales de routers. - Exportar información masiva. - Desvincular
dispositivos. - Realizar acciones financieras sensibles. - Modificar
configuración de seguridad. - Revocar sesiones de otros usuarios.

------------------------------------------------------------------------

# 7. Gestión segura de sesiones y tokens

## 7.1 Reglas de sesión

-   Generar identificadores impredecibles con CSPRNG.
-   No incluir información personal, rol, empresa o permisos dentro del
    identificador visible.
-   Regenerar el identificador después del login y de cambios de
    privilegio.
-   Invalidar la sesión en logout.
-   Invalidar sesiones revocadas en el servidor.
-   Aplicar timeout de inactividad en el servidor.
-   Aplicar timeout absoluto.
-   Registrar creación, renovación, expiración y revocación.
-   Detectar patrones de uso anómalos.
-   Permitir revocación remota de sesiones y dispositivos.

La matriz de requisitos menciona una expiración de tres minutos de
inactividad. Debe mantenerse como requisito a validar con el negocio,
pero la aplicación debe medirlo y aplicarlo en el servidor, no con un
temporizador JavaScript manipulable. También debe definirse un timeout
absoluto.

## 7.2 Cookies web

Si se usa sesión mediante cookie: - `HttpOnly`. - `Secure`. -
`SameSite=Lax` o `Strict`, según flujos aprobados. - `Path=/`. - Sin
atributo `Domain` cuando se pueda mantener cookie host-only. - Prefijo
`__Host-` cuando las condiciones técnicas se cumplan. - No almacenar
tokens de sesión en `localStorage` o `sessionStorage`. - No exponer el
identificador de sesión a JavaScript. - No incluir tokens en URLs.

## 7.3 CSRF

Si la autenticación se basa en cookies: - Implementar token anti-CSRF
para operaciones que cambian estado. - Validar `Origin`/`Referer` de
forma apropiada. - Usar `SameSite` como defensa adicional, no como
sustituto universal del token. - Rechazar métodos y tipos de contenido
inesperados. - No ejecutar operaciones de escritura mediante GET.

## 7.4 JWT, si se adopta

Si el diseño decide utilizar JWT: - Firmar con algoritmos aprobados y
configuración fija. - Rechazar `alg=none` y algoritmos inesperados. -
Validar firma, `iss`, `aud`, `exp`, `nbf` y demás claims requeridos. -
Mantener claves fuera del repositorio. - Rotar claves con estrategia de
transición. - Usar access tokens de vida corta. - Diseñar revocación
mediante sesión, token versionado o lista de revocación según
necesidad. - No incluir datos sensibles. - No confiar ciegamente en
roles/empresa incluidos en un token de larga duración. - Revalidar
autorización contra el estado vigente del servidor para operaciones
sensibles.

No se debe seleccionar JWT únicamente por popularidad. Una sesión opaca
revocable del lado servidor puede ser más sencilla de controlar para
este sistema.

------------------------------------------------------------------------

# 8. Roles, permisos y protección contra manipulación de DevTools

Esta sección responde directamente al riesgo de que un empleado cambie
su rol mediante «Inspeccionar».

## 8.1 Regla no negociable

**Los roles y permisos no se asignan desde el frontend.**

El navegador no puede modificar el rol real de una cuenta cambiando: -
HTML. - Componentes React. - Estado de la aplicación. -
`localStorage`. - `sessionStorage`. - Cookies no autenticadas. -
Parámetros de URL. - Cuerpos JSON. - Headers personalizados. - Variables
de JavaScript.

La única fuente válida de autorización es el estado de permisos
almacenado y validado por el backend.

## 8.2 No enviar roles editables en solicitudes ordinarias

Los DTO de actualización de perfil no deben aceptar: - `role`. -
`role_id`. - `permissions`. - `is_admin`. - `is_superuser`. -
`company_id` sin validación. - `is_active` para autoactivación. -
`mfa_verified`. - `is_verified`. - `access_level`.

Los campos administrativos solo pueden modificarse mediante endpoints
separados, protegidos por permisos específicos y reautenticación.

## 8.3 Protección contra Mass Assignment

-   Definir DTO explícitos para cada operación.
-   Usar validación estricta y rechazo de propiedades desconocidas.
-   No aceptar entidades Prisma completas desde el cliente.
-   No propagar automáticamente `...request.body` a `prisma.update`.
-   Construir el objeto de actualización campo por campo.
-   Aplicar allowlists de propiedades editables.
-   Probar que atributos sensibles enviados por el usuario se rechacen o
    ignoren de forma segura.
-   Separar DTO de perfil, DTO administrativo y DTO de asignación de
    roles.

## 8.4 Modelo RBAC + ABAC

Se recomienda: - **RBAC:** roles agrupan permisos funcionales. -
**ABAC:** atributos del usuario, empresa, recurso, estado y contexto
determinan el alcance real.

La autorización debe comprobar:

``` text
¿La sesión es válida?
AND ¿el usuario está activo?
AND ¿la empresa está autorizada?
AND ¿el rol tiene el permiso requerido?
AND ¿el recurso pertenece al alcance autorizado?
AND ¿los campos solicitados están permitidos?
AND ¿la operación cumple las reglas del negocio?
```

No basta con comprobar si el usuario tiene un rol llamado `ADMIN`.

## 8.5 Separación de funciones administrativas

-   Un usuario ordinario no puede asignarse roles.
-   Un administrador de empresa solo puede administrar usuarios dentro
    de su alcance autorizado.
-   Un administrador no debe poder elevarse a administrador general.
-   La creación o modificación de roles críticos debe requerir
    autorización específica.
-   Los cambios de permisos deben generar auditoría inmutable.
-   Se recomienda doble aprobación para cambios de privilegios de máximo
    impacto, sujeto a aprobación de negocio.
-   No permitir que una misma operación cambie permisos del actor y los
    aplique sin una validación independiente.
-   Los cambios de rol deben invalidar o refrescar las sesiones y
    permisos afectados.

## 8.6 Permisos por campo

Además del permiso de acción, deben controlarse campos sensibles: -
Contraseña de router. - IP de administración de equipo. - Datos
bancarios si se incorporan. - Información financiera. - Datos
personales. - Ubicación del técnico.

El backend debe filtrar campos de respuesta y validar campos de
escritura. Ocultar una columna en la tabla web no es control de
seguridad.

## 8.7 Prueba obligatoria de manipulación

Un usuario operador debe intentar: 1. Modificar su rol en el DOM. 2.
Cambiar valores en `localStorage`. 3. Cambiar un campo `role_id` en una
solicitud. 4. Enviar `is_admin=true`. 5. Llamar directamente al endpoint
administrativo. 6. Cambiar `company_id`. 7. Alterar el ID de otro
usuario. 8. Reutilizar un token emitido antes de una revocación.

**Resultado requerido:** el backend rechaza todas las acciones no
autorizadas y genera un evento de seguridad. La apariencia de la
interfaz no se considera evidencia suficiente.

------------------------------------------------------------------------

# 9. Autorización de objetos y aislamiento multiempresa

## 9.1 Validación por registro

Cada endpoint que recibe un identificador debe comprobar: - Existencia
del registro. - Empresa propietaria. - Alcance del usuario. - Permiso
sobre el módulo y acción. - Relación válida con los registros asociados.

No consultar primero un registro global y confiar en que el frontend
haya enviado un ID correcto.

## 9.2 Consultas multiempresa

-   Incluir filtros empresariales derivados del contexto autorizado del
    servidor.
-   No construir consultas únicamente con `company_id` recibido del
    cliente.
-   Validar la empresa de cada FK relacionada.
-   Evitar asociaciones entre registros de distintas empresas si no
    están permitidas.
-   Restringir reportes, exportaciones, búsquedas y descargas de
    archivos con la misma política.
-   Las consultas consolidadas requieren permiso explícito y deben
    identificar el origen empresarial.

## 9.3 PostgreSQL Row-Level Security

Evaluar Row-Level Security (RLS) como defensa adicional: - Activar
políticas por empresa para tablas sensibles. - Establecer el contexto de
empresa de forma segura por transacción. - Usar un rol de base de datos
de aplicación sin privilegios de bypass de RLS. - No permitir que un
usuario de aplicación altere libremente el contexto empresarial. -
Revisar cuidadosamente conexiones agrupadas (connection pooling) para
evitar fuga de contexto entre transacciones. - Probar acceso directo con
consultas que intenten cambiar el contexto. - Mantener autorización en
NestJS incluso si RLS está activo.

RLS no sustituye RBAC/ABAC de la aplicación. Su adopción requiere
pruebas de integración específicas.

## 9.4 Acceso consolidado

Un usuario con permiso de consulta global puede consultar varias
empresas, pero: - No adquiere automáticamente permiso de edición. - No
adquiere automáticamente acceso a secretos. - No puede ejecutar acciones
en una empresa no asignada. - Toda consulta y exportación consolidada
debe registrar alcance y actor. - La vista consolidada debe conservar el
identificador de empresa de cada registro.

------------------------------------------------------------------------

# 10. Seguridad de API y backend NestJS

## 10.1 Guards y políticas

Implementar guards o políticas centrales para: - Autenticación. - Estado
de sesión. - MFA completado. - Estado de cuenta. - Empresa activa y
membresía. - Permiso de módulo/acción. - Alcance por recurso. - Acceso a
campos sensibles.

No duplicar verificaciones de forma inconsistente en cada controlador.
Las políticas deben ser reutilizables y probadas.

## 10.2 Validación de entrada

-   DTO explícitos.
-   Esquemas de validación estrictos.
-   Rechazar propiedades desconocidas en endpoints sensibles.
-   Validar tipos, longitudes, formatos, rangos y enumeraciones.
-   Normalizar datos cuando corresponda.
-   Limitar tamaño del body.
-   Evitar confiar en datos calculados por frontend.
-   Parametrizar consultas.
-   No construir SQL mediante concatenación de entradas.
-   Validar archivos, URLs, IDs y filtros.

## 10.3 Protección contra inyección

-   Prisma con parámetros seguros.
-   Evitar `$queryRawUnsafe` y `$executeRawUnsafe` con entradas no
    confiables.
-   Si se requiere SQL dinámico, usar listas permitidas para
    identificadores y parámetros.
-   Validar ordenamiento y filtros.
-   Evitar comandos del sistema construidos con datos del usuario.
-   No interpretar plantillas o expresiones arbitrarias suministradas
    por el cliente.

## 10.4 Rate limiting y consumo de recursos

Definir límites por endpoint: - Login. - Verificación OTP. - Reenvío de
código. - Recuperación de cuenta. - Búsquedas. - Exportaciones. -
Generación de documentos. - Carga de archivos. - Sincronización móvil. -
Endpoints administrativos.

Usar límites diferenciados según el coste y el riesgo. El rate limiting
debe considerar IP y usuario, sin depender exclusivamente de una sola
dimensión.

## 10.5 CORS

-   Permitir solo orígenes conocidos.
-   No utilizar `*` junto con credenciales.
-   Limitar métodos y headers.
-   Evitar reflejar dinámicamente cualquier `Origin`.
-   Separar configuración por ambiente.
-   Revisar subdominios y entornos de prueba.

## 10.6 Errores

-   No enviar stack traces al cliente en producción.
-   No revelar consultas SQL, rutas internas, secretos o configuración.
-   Utilizar códigos de error consistentes.
-   Registrar detalle técnico en logs protegidos.
-   Evitar diferencias de respuesta que faciliten enumeración de cuentas
    o recursos.

## 10.7 Endpoints administrativos

-   No confiar en que una ruta sea secreta o difícil de adivinar.
-   Exigir autenticación reforzada.
-   Aplicar permisos específicos.
-   Limitar por red cuando sea viable, sin usarlo como único control.
-   Registrar cada cambio.
-   Alertar cambios de roles, permisos, configuración, claves y
    sesiones.
-   Evitar endpoints de impersonación; si se requieren para soporte,
    diseñarlos con autorización, justificación, duración limitada y
    auditoría visible.

------------------------------------------------------------------------

# 11. Protección del frontend Next.js y navegador

## 11.1 El frontend no es una frontera de seguridad

-   No colocar secretos de backend en variables `NEXT_PUBLIC_*`.
-   No incluir credenciales de base de datos en el bundle.
-   No confiar en roles almacenados localmente.
-   No confiar en rutas protegidas solo por middleware.
-   No usar componentes visuales como control de autorización.
-   No incluir datos sensibles en HTML inicial, SSR, cache público o
    metadata.
-   Evitar almacenar datos sensibles en cachés compartidas.
-   No utilizar `dangerouslySetInnerHTML` con contenido no confiable.
-   Escapar y sanitizar contenido conforme al contexto.

## 11.2 Content Security Policy (CSP)

Definir una CSP restrictiva y probarla: - `default-src 'self'`. -
Restringir `script-src`, evitando `unsafe-inline` y `unsafe-eval`
siempre que la arquitectura lo permita. - Definir `connect-src` para API
autorizadas. - Definir `img-src`, `font-src`, `style-src` y
`frame-ancestors`. - Usar nonces o hashes para scripts cuando
corresponda. - Bloquear embedding no autorizado mediante
`frame-ancestors`. - Revisar reportes de violaciones antes de aplicar
políticas bloqueantes.

La política final debe adaptarse a Next.js y a recursos externos
legítimos. No copiar una CSP genérica sin probar el funcionamiento.

## 11.3 Cabeceras HTTP

Configurar y validar: - HSTS con parámetros adecuados al dominio. -
`X-Content-Type-Options: nosniff`. - `Referrer-Policy`. -
`Content-Security-Policy`. - `frame-ancestors` para evitar
clickjacking. - `Permissions-Policy`. - `Cache-Control: no-store` para
respuestas sensibles. - Deshabilitar información de versión innecesaria
del servidor.

## 11.4 Inspeccionar elemento

No se debe intentar impedir DevTools como mecanismo de seguridad. Un
usuario con control del navegador puede inspeccionar y modificar el
cliente.

La protección correcta consiste en: - No exponer secretos en el
cliente. - No confiar en datos locales. - Validar permisos en
servidor. - Firmar/verificar tokens. - Controlar sesiones. - Validar
cada operación. - Detectar y registrar solicitudes no autorizadas.

Deshabilitar clic derecho, bloquear F12 o minificar JavaScript no evita
la manipulación y no debe presentarse como control de seguridad.

------------------------------------------------------------------------

# 12. Seguridad de base de datos PostgreSQL

## 12.1 Privilegios mínimos

-   La aplicación no debe conectarse como `postgres` ni como
    superusuario.
-   Crear roles separados para migraciones, aplicación y lectura de
    reportes, según necesidad.
-   El usuario runtime no debe tener permisos DDL.
-   Limitar `SELECT`, `INSERT`, `UPDATE` y `DELETE` por esquema y tabla.
-   Restringir extensiones y funciones privilegiadas.
-   Revocar privilegios públicos innecesarios.
-   Separar credenciales de desarrollo, QA y producción.

## 12.2 Acceso de red

-   PostgreSQL no debe estar expuesto directamente a Internet.
-   Permitir conexiones solo desde hosts o redes autorizadas.
-   Exigir TLS en conexiones que atraviesen redes no confiables.
-   Restringir puertos mediante firewall.
-   Deshabilitar accesos remotos no necesarios.
-   Auditar conexiones administrativas.

## 12.3 Cifrado y secretos

-   Cifrado de disco/volumen y respaldos.
-   Cifrado a nivel de aplicación para campos altamente sensibles.
-   Claves almacenadas fuera de la base de datos.
-   Rotación y control de acceso a claves.
-   No guardar claves junto al ciphertext.
-   Registrar accesos a secretos.
-   Separar claves por ambiente.

## 12.4 Datos de routers

Los registros actuales contemplan referencias IP/WiFi/router y
contraseñas. Las contraseñas de routers son secretos recuperables, por
lo que no se deben almacenar como hash si el sistema necesita
recuperarlas para operaciones autorizadas; deben cifrarse con cifrado
autenticado.

Diseño recomendado: - Tabla separada `service_network_credentials`. -
Campo de contraseña cifrada, no texto plano. - Algoritmo autenticado
moderno, como AES-256-GCM o equivalente aprobado. - Nonce/IV único por
cifrado. - Etiqueta de autenticación. - Identificador/versionado de
clave. - Clave maestra fuera de PostgreSQL. - Descifrado solo en backend
y solo tras autorización explícita. - No devolver contraseña en
consultas normales. - No incluirla en logs, auditoría, reportes ni
exports generales. - Registrar quién accedió al secreto y por qué. -
Reautenticar antes de revelar el valor. - Evaluar si es imprescindible
permitir su visualización o si basta con actualizarla.

## 12.5 Auditoría de base de datos

Registrar operaciones administrativas y accesos sensibles: - Cambios de
roles y permisos. - Acceso a credenciales. - Cambios financieros. -
Modificaciones de contratos. - Anulaciones de documentos. - Cambios de
configuración. - Cambios de estructura. - Accesos privilegiados.

Los logs deben enviarse a un destino protegido. Un administrador de
aplicación no debe poder borrar la evidencia de sus propias acciones.

## 12.6 Respaldos

-   Backups cifrados.
-   Acceso restringido.
-   Copias fuera del servidor principal.
-   Protección contra borrado o cifrado por ransomware.
-   Pruebas de restauración.
-   Registro de restauraciones.
-   Separación de credenciales.
-   Retención aprobada.
-   RPO/RTO definidos por negocio e infraestructura.

Un backup que nunca se ha restaurado en una prueba no debe considerarse
un mecanismo de recuperación validado.

------------------------------------------------------------------------

# 13. Cifrado y gestión criptográfica

## 13.1 En tránsito

-   HTTPS obligatorio en web y API.
-   TLS moderno y configurado de forma segura.
-   Redirección HTTP a HTTPS.
-   HSTS.
-   Validación estricta de certificados.
-   TLS para conexiones a PostgreSQL, Redis y servicios externos cuando
    corresponda.
-   No permitir downgrade a HTTP.
-   No desactivar validación de certificados en móvil.

## 13.2 En reposo

-   Cifrado de volúmenes de base de datos y almacenamiento.
-   Cifrado de backups.
-   Cifrado de secretos recuperables.
-   Protección de almacenamiento local móvil.
-   Control de acceso a claves.

## 13.3 Gestión de claves

-   Generación con CSPRNG.
-   Claves separadas por propósito y ambiente.
-   Acceso por mínimo privilegio.
-   Rotación controlada.
-   Revocación ante sospecha de compromiso.
-   Registro de uso.
-   Copias seguras de recuperación de claves.
-   No hardcodear claves en código o repositorios.
-   No utilizar la misma clave para cifrar datos, firmar tokens y otros
    propósitos.

Se recomienda un KMS o gestor de secretos cuando la infraestructura lo
permita. La selección de producto queda pendiente.

------------------------------------------------------------------------

# 14. Protección de información y privacidad

## 14.1 Minimización

-   Recopilar únicamente datos necesarios para los procesos.
-   No copiar información sensible en observaciones libres.
-   Evitar mostrar datos completos si bastan valores enmascarados.
-   Restringir exportaciones masivas.
-   Definir retención y eliminación conforme a obligaciones legales y
    operativas.

## 14.2 Enmascaramiento

-   Enmascarar DNI/RUC cuando la vista no requiera el valor completo.
-   Enmascarar credenciales técnicas.
-   Mostrar solo parte de números de cuenta, si se incorporan.
-   No mostrar secretos en listados.
-   Evitar incluir datos sensibles en notificaciones.

## 14.3 Exportaciones

-   Revalidar permisos al generar el archivo.
-   Aplicar filtro empresarial en backend.
-   Registrar quién exportó, qué módulo y alcance.
-   Limitar cantidad de registros.
-   Proteger archivos generados.
-   Establecer caducidad de enlaces.
-   No usar URLs públicas permanentes para información privada.
-   Evitar fórmulas maliciosas en exportaciones CSV/XLSX (CSV
    injection).

## 14.4 Datos de ubicación

-   Recopilar ubicación del técnico solo con finalidad y alcance
    definidos.
-   Restringir consulta a roles autorizados.
-   Registrar accesos.
-   Definir retención.
-   Evitar ubicación continua fuera de horario o finalidad autorizada.
-   Informar a los trabajadores sobre el tratamiento.
-   Evaluar las obligaciones de protección de datos personales
    aplicables en Perú.

------------------------------------------------------------------------

# 15. Seguridad de H-ISP App (Flutter)

La aplicación móvil debe considerarse un entorno no confiable: el
usuario controla físicamente el dispositivo y puede inspeccionar,
modificar o extraer datos de la aplicación.

## 15.1 Almacenamiento local

-   No guardar contraseñas de usuario.
-   Guardar tokens únicamente en almacenamiento seguro del sistema
    operativo.
-   Utilizar Android Keystore y almacenamiento cifrado compatible.
-   Cifrar base de datos local si contiene información sensible.
-   No guardar credenciales de router en texto plano.
-   No almacenar datos sensibles en logs, preferencias comunes o
    archivos temporales.
-   Proteger backups locales cuando corresponda.
-   Limpiar datos de sesión al cerrar sesión o desvincular dispositivo.

## 15.2 Offline

-   Descargar solo los datos necesarios para tareas asignadas.
-   Limitar el alcance por técnico y empresa.
-   Cifrar datos locales.
-   Aplicar expiración a datos descargados.
-   Revalidar permisos al sincronizar.
-   No confiar en el rol o empresa almacenados localmente.
-   Firmar o autenticar cada operación mediante el canal seguro.
-   Aplicar idempotencia en el backend.
-   Detectar cambios locales anómalos.
-   No permitir que el dispositivo decida qué versión de datos
    prevalece.

Los datos registrados offline deben considerarse no confiables hasta su
validación en backend.

## 15.3 Dispositivos vinculados

La matriz contempla vinculación de dispositivo y referencia a MAC. No se
debe tratar una MAC como autenticador fuerte: Android puede restringir o
aleatorizar su disponibilidad y un identificador local puede
falsificarse.

Se recomienda: - Identificador de instalación generado por la app. -
Vinculación explícita a cuenta. - Revocación remota. - Token por
dispositivo. - Rotación y revocación de credenciales. - Registro de
versión de app. - Alertas de dispositivos nuevos o anómalos. -
Reautenticación para volver a vincular.

## 15.4 Cámara, archivos y firmas

-   Validar permisos del sistema operativo.
-   Limitar tipo y tamaño de archivos.
-   Verificar MIME y contenido real en backend.
-   Generar nombres internos no controlados por el usuario.
-   Analizar archivos cuando la infraestructura lo permita.
-   Guardar evidencias en almacenamiento privado.
-   No servir archivos sin autorización.
-   No confiar en metadatos EXIF como prueba de ubicación o fecha.
-   Proteger firmas manuscritas como datos sensibles.

## 15.5 Resistencia a manipulación

-   No incluir secretos dentro del APK.
-   No confiar en validaciones locales.
-   Ofuscar código cuando corresponda, entendiendo que no evita
    ingeniería inversa.
-   Detectar versiones antiguas o no soportadas.
-   Evaluar detección de root/emulador/tampering como señal de riesgo,
    no como único control.
-   Aplicar autenticación y autorización en servidor en todas las
    operaciones.
-   Mantener dependencias móviles actualizadas.

------------------------------------------------------------------------

# 16. Seguridad de archivos y almacenamiento de evidencias

Aplica a fotografías, PDFs, firmas y documentos generados.

-   Almacenamiento privado, no directorio público.
-   Acceso mediante backend autorizado o URL temporal firmada.
-   URLs con vencimiento corto y alcance mínimo.
-   Validación de permisos al descargar.
-   Validar extensión, MIME y contenido.
-   Límites de tamaño.
-   Nombres internos aleatorios.
-   Rechazar ejecutables y formatos no permitidos.
-   Escaneo antimalware cuando sea viable.
-   Evitar ejecución de archivos subidos.
-   Separar almacenamiento por ambiente.
-   Cifrar en reposo.
-   Registrar carga, descarga, eliminación y acceso.
-   Aplicar políticas de retención.

No almacenar archivos en rutas públicas de Next.js si contienen datos
personales o técnicos sensibles.

------------------------------------------------------------------------

# 17. Seguridad de infraestructura, red y despliegue

## 17.1 Servidores

-   Sistema operativo soportado y actualizado.
-   Deshabilitar servicios y puertos innecesarios.
-   Firewall por defecto restrictivo.
-   SSH con claves, sin acceso root directo.
-   Restringir usuarios administrativos.
-   MFA para paneles de infraestructura cuando esté disponible.
-   Parches de seguridad.
-   Sin servicios de base de datos expuestos públicamente.
-   Sin credenciales por defecto.
-   Monitoreo de cambios y accesos.

## 17.2 Contenedores Docker

-   Imágenes oficiales y versiones fijadas.
-   Evitar `latest` en producción.
-   Ejecutar como usuario no root.
-   Sistema de archivos de solo lectura cuando sea viable.
-   Eliminar capacidades Linux innecesarias.
-   No montar socket Docker en contenedores de aplicación.
-   Limitar CPU y memoria.
-   Escanear imágenes.
-   Firmar/verificar imágenes cuando el flujo lo permita.
-   Separar redes internas.
-   No exponer puertos internos al exterior.
-   Mantener secretos fuera de imágenes y variables visibles.

## 17.3 Redis y BullMQ

-   Redis no expuesto a Internet.
-   Autenticación y ACL.
-   Red privada.
-   TLS cuando corresponda.
-   No almacenar secretos innecesarios en jobs.
-   Limitar acceso de workers.
-   Validar payloads.
-   Evitar que usuarios creen jobs arbitrarios.
-   Limitar reintentos y tamaño de colas.
-   Proteger colas con datos financieros o personales.
-   No usar Redis como autoridad permanente de permisos sin estrategia
    de consistencia.

## 17.4 Nginx / proxy inverso

-   HTTPS obligatorio.
-   TLS y certificados correctamente configurados.
-   Cabeceras de seguridad.
-   Límites de tamaño y tiempo.
-   Rate limiting en endpoints expuestos.
-   Ocultar versiones.
-   Logs sin tokens ni credenciales.
-   Reglas explícitas para rutas públicas y privadas.
-   No permitir acceso directo a servicios internos.

## 17.5 CI/CD y repositorios

-   MFA para GitHub y herramientas de despliegue.
-   Protección de ramas.
-   Pull request obligatorio.
-   Revisión de código por otra persona para cambios críticos.
-   Escaneo de secretos.
-   SAST.
-   SCA de dependencias.
-   Escaneo de contenedores.
-   Pruebas automáticas.
-   Aprobación de despliegues a producción.
-   Credenciales de pipeline con mínimo privilegio.
-   Tokens de corta duración cuando sea posible.
-   Separación entre CI y credenciales productivas.
-   Auditoría de cambios de workflows.

------------------------------------------------------------------------

# 18. Registro, monitoreo y detección

## 18.1 Eventos que deben registrarse

-   Login correcto e incorrecto.
-   MFA correcto, incorrecto, vencido y bloqueado.
-   Recuperación de cuenta.
-   Creación, renovación y revocación de sesión.
-   Cambios de rol y permisos.
-   Cambios de empresa asignada.
-   Acceso denegado.
-   Acceso a credenciales de router.
-   Exportaciones.
-   Operaciones financieras.
-   Anulaciones y correcciones.
-   Cambios contractuales.
-   Carga/descarga de archivos.
-   Vinculación/desvinculación de dispositivos.
-   Conflictos de sincronización.
-   Cambios de configuración.
-   Acciones administrativas.
-   Errores de integración.

## 18.2 Información mínima del evento

-   Fecha y hora UTC.
-   Usuario o identidad técnica.
-   Empresa.
-   Acción.
-   Recurso.
-   Resultado.
-   IP de origen.
-   Identificador de sesión seudonimizado o hash de correlación.
-   Correlation ID.
-   Motivo del rechazo cuando corresponda.

## 18.3 Información que nunca debe registrarse

-   Contraseñas.
-   OTP.
-   Tokens de acceso completos.
-   Cookies de sesión.
-   Claves criptográficas.
-   Secretos de routers.
-   Credenciales de base de datos.
-   Datos personales completos innecesarios.
-   Contenido completo de archivos sensibles.

## 18.4 Alertas de seguridad

Generar alertas ante: - Muchos intentos fallidos de login. - Muchos
intentos OTP. - Solicitudes MFA anómalas. - Elevación de privilegios. -
Cambios de roles administrativos. - Accesos a varias empresas sin patrón
habitual. - Exportaciones masivas. - Acceso repetido a credenciales
técnicas. - Dispositivo nuevo o revocado que intenta operar. - Uso de
sesión después de logout. - Errores de autorización repetidos. -
Actividad fuera de patrones definidos. - Cambios de configuración de
seguridad. - Fallos de backup o restauración.

Las alertas deben tener responsables, severidad, procedimiento de
atención y registro de cierre.

------------------------------------------------------------------------

# 19. Respuesta a incidentes

Debe existir un procedimiento documentado antes de producción.

## 19.1 Fases

1.  **Preparación:** responsables, contactos, herramientas y
    procedimientos.
2.  **Detección:** alertas, reportes y análisis de eventos.
3.  **Contención:** revocar sesiones, bloquear cuentas, aislar sistemas
    o detener integraciones.
4.  **Erradicación:** corregir vulnerabilidad, eliminar persistencia y
    rotar secretos.
5.  **Recuperación:** restaurar servicio y verificar integridad.
6.  **Lecciones aprendidas:** causa raíz, impacto, medidas correctivas y
    nuevas pruebas.

## 19.2 Escenarios y acciones iniciales

  -----------------------------------------------------------------------
  Incidente                           Contención inicial
  ----------------------------------- -----------------------------------
  Cuenta comprometida                 Desactivar temporalmente, revocar
                                      sesiones y factores afectados,
                                      restablecer credenciales

  OTP comprometido                    Invalidar desafíos, revisar
                                      sesiones emitidas y reforzar
                                      recuperación

  Rol elevado sin autorización        Revertir asignación, revocar
                                      sesiones, preservar logs y revisar
                                      cambios realizados

  Credencial de router expuesta       Restringir acceso, rotar credencial
                                      en el equipo y revisar accesos

  Token de API expuesto               Revocar token y emitir uno nuevo

  Acceso entre empresas               Bloquear endpoint o función,
                                      preservar evidencia y revisar
                                      consultas

  Fuga de base de datos               Aislar acceso, activar plan de
                                      incidente, evaluar exposición y
                                      obligaciones de notificación

  Ransomware                          Aislar sistemas afectados y
                                      preservar respaldos protegidos

  Dependencia comprometida            Detener despliegues afectados,
                                      identificar versiones y rotar
                                      secretos potencialmente expuestos
  -----------------------------------------------------------------------

## 19.3 Evidencia

-   Preservar logs y marcas de tiempo.
-   Evitar alterar el sistema afectado sin registrar acciones.
-   Mantener cadena de custodia cuando sea necesario.
-   Identificar cuentas, empresas y datos afectados.
-   Documentar decisiones y responsables.
-   Evaluar obligaciones legales de notificación.

------------------------------------------------------------------------

# 20. Matriz de controles prioritarios

  ------------------------------------------------------------------------------
  ID                Control            Prioridad         Verificación
  ----------------- ------------------ ----------------- -----------------------
  SEC-001           Todas las rutas    Crítica           API sin token
                    privadas exigen                      
                    autenticación                        
                    backend                              

  SEC-002           MFA obligatorio    Crítica           Intentar saltar segundo
                    antes de crear                       paso
                    sesión autenticada                   

  SEC-003           OTP de un solo     Crítica           Reutilización,
                    uso, vencimiento y                   expiración y fuerza
                    límites                              bruta

  SEC-004           Roles no           Crítica           Mass assignment y
                    modificables desde                   DevTools
                    perfil ordinario                     

  SEC-005           Autorización por   Crítica           IDOR/BOLA entre
                    empresa y registro                   empresas

  SEC-006           Permisos de campos Crítica           Exposición de router y
                    sensibles en                         finanzas
                    backend                              

  SEC-007           Sesiones           Crítica           Reutilización y
                    revocables y                         expiración
                    timeout                              
                    server-side                          

  SEC-008           Hash robusto de    Crítica           Inspección de base de
                    contraseñas                          datos

  SEC-009           TLS obligatorio    Crítica           Inspección de
                                                         tráfico/configuración

  SEC-010           Secretos fuera del Crítica           Escaneo de secretos
                    repositorio y                        
                    bundles                              

  SEC-011           Cifrado de         Crítica           Inspección de DB y
                    credenciales                         pruebas de acceso
                    técnicas                             

  SEC-012           Privilegios        Crítica           Pruebas con usuario
                    mínimos PostgreSQL                   runtime

  SEC-013           Auditoría          Alta              Intento de
                    protegida                            modificación/borrado

  SEC-014           Rate limiting      Alta              Pruebas de abuso
                    login y MFA                          

  SEC-015           Protección CSRF    Alta              Pruebas CSRF
                    cuando se usan                       
                    cookies                              

  SEC-016           CSP y prevención   Alta              Pruebas de inyección
                    XSS                                  

  SEC-017           Cifrado de         Alta              Inspección del
                    almacenamiento                       dispositivo
                    móvil                                

  SEC-018           Sincronización     Crítica           Manipulación de payload
                    móvil validada en                    local
                    backend                              

  SEC-019           Backups cifrados y Crítica           Simulacro de
                    restauración                         recuperación
                    probada                              

  SEC-020           SAST/SCA/secrets   Alta              Pipeline
                    scanning en CI                       

  SEC-021           Restricción de     Alta              Acceso no autorizado
                    archivos privados                    

  SEC-022           Alertas de         Alta              Simulación de eventos
                    privilegios y                        
                    exportación                          

  SEC-023           Hardening de       Alta              Revisión de
                    infraestructura                      configuración

  SEC-024           Pruebas de         Crítica           Informe independiente
                    penetración antes                    
                    de producción                        
  ------------------------------------------------------------------------------

------------------------------------------------------------------------

# 21. Plan de pruebas de seguridad

Las medidas anteriores deben convertirse en pruebas reproducibles. Se
propone el siguiente catálogo inicial.

## 21.1 Autenticación y MFA

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-001                  Acceder a endpoint      Rechazo
                          privado sin login       

  ST-002                  Acceder con contraseña  Rechazo sin revelar
                          incorrecta              existencia de cuenta

  ST-003                  Usar token de sesión    Rechazo
                          manipulado              

  ST-004                  Saltar pantalla de      Rechazo
                          segundo factor y llamar 
                          API                     

  ST-005                  Usar token PRE-AUTH en  Rechazo
                          endpoint de negocio     

  ST-006                  Reutilizar OTP ya       Rechazo
                          consumido               

  ST-007                  Usar OTP vencido        Rechazo

  ST-008                  Usar OTP de otra cuenta Rechazo

  ST-009                  Enviar muchos códigos   Limitación y alerta
                          incorrectos             

  ST-010                  Solicitar múltiples     Límite y política de
                          códigos                 invalidación

  ST-011                  Completar dos veces el  Solo una finalización
                          mismo desafío en        
                          paralelo                

  ST-012                  Reutilizar sesión       Rechazo
                          anterior al login       

  ST-013                  Utilizar sesión         Rechazo
                          revocada                

  ST-014                  Cambiar contraseña con  Rechazo
                          sesión robada sin       
                          reautenticación         

  ST-015                  Recuperar MFA por flujo Rechazo
                          no autorizado           
  -----------------------------------------------------------------------

## 21.2 Roles y permisos

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-016                  Cambiar `role` desde    Sin efecto en permisos
                          DevTools                reales

  ST-017                  Enviar `role_id` en     Rechazo o propiedad no
                          actualización de perfil admitida

  ST-018                  Enviar `is_admin=true`  Rechazo

  ST-019                  Invocar endpoint de     Rechazo
                          asignación de roles     
                          como operador           

  ST-020                  Administrador de        Rechazo
                          empresa intenta crear   
                          administrador general   

  ST-021                  Modificar permiso       Rechazo
                          directamente en API     

  ST-022                  Cambiar empresa en el   Rechazo si no está
                          body                    autorizada

  ST-023                  Mantener sesión tras    Permisos actualizados o
                          revocación de rol       sesión revocada

  ST-024                  Consultar campo         Campo no expuesto
                          sensible sin permiso    
  -----------------------------------------------------------------------

## 21.3 Multiempresa y API

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-025                  Cambiar ID de cliente   Sin acceso
                          de otra empresa         

  ST-026                  Cambiar ID de factura   Sin acceso
                          de otra empresa         

  ST-027                  Exportar datos de       Sin acceso
                          empresa ajena           

  ST-028                  Asociar servicio de     Rechazo
                          empresa A con cuenta de 
                          empresa B               

  ST-029                  Consultar datos         Rechazo
                          consolidados sin        
                          permiso                 

  ST-030                  Acceder a archivo       Rechazo
                          privado de otra empresa 

  ST-031                  Manipular filtros y     No ampliar alcance
                          paginación              

  ST-032                  Enviar propiedades      Rechazo
                          adicionales no          
                          permitidas              

  ST-033                  Inyección en filtros y  Sin ejecución de
                          ordenamiento            código/SQL
  -----------------------------------------------------------------------

## 21.4 Frontend y navegador

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-034                  Modificar               Sin elevación
                          `localStorage` con rol  
                          administrador           

  ST-035                  Cambiar estado React    Sin elevación
                          desde DevTools          

  ST-036                  Abrir ruta privada      API protege datos
                          directamente            

  ST-037                  Inspeccionar bundle de  Sin secretos
                          producción              

  ST-038                  Inyectar XSS en         Script no ejecutado
                          observaciones           

  ST-039                  Intentar CSRF sobre     Solicitud rechazada
                          operación financiera    

  ST-040                  Incrustar aplicación en Bloqueado por política
                          iframe no autorizado    
  -----------------------------------------------------------------------

## 21.5 Base de datos e infraestructura

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-041                  Conectar PostgreSQL     Conexión bloqueada
                          desde Internet          

  ST-042                  Aplicación intenta      Rechazo
                          ejecutar DDL            

  ST-043                  Usuario runtime intenta Rechazo
                          leer tabla no           
                          autorizada              

  ST-044                  Inspeccionar DB para    No existen
                          encontrar contraseñas   
                          de router en claro      

  ST-045                  Buscar secretos en      Sin secretos válidos
                          repositorio e imágenes  

  ST-046                  Acceder a Redis desde   Rechazo
                          red no autorizada       

  ST-047                  Restaurar backup        Restauración íntegra
                          cifrado en ambiente     
                          aislado                 

  ST-048                  Intentar alterar logs   Rechazo o evidencia
                          de auditoría            protegida
  -----------------------------------------------------------------------

## 21.6 Móvil y offline

  -----------------------------------------------------------------------
  ID                      Escenario               Resultado esperado
  ----------------------- ----------------------- -----------------------
  ST-049                  Extraer almacenamiento  Datos sensibles
                          local del dispositivo   protegidos

  ST-050                  Alterar rol local del   Backend mantiene
                          técnico                 autorización real

  ST-051                  Modificar empresa en    Backend rechaza alcance
                          operación offline       no autorizado

  ST-052                  Repetir sincronización  Sin duplicados

  ST-053                  Sincronizar desde       Rechazo
                          dispositivo revocado    

  ST-054                  Manipular evidencia o   Validación y rechazo si
                          referencia de archivo   no corresponde

  ST-055                  Utilizar certificado    Aplicación rechaza
                          TLS inválido            conexión

  ST-056                  Intentar consultar      Rechazo
                          datos de otro técnico   
  -----------------------------------------------------------------------

## 21.7 Criterios de aprobación

-   Todos los casos críticos deben aprobarse antes de producción.
-   Cualquier elevación de privilegios no autorizada es bloqueante.
-   Cualquier acceso entre empresas no autorizado es bloqueante.
-   Cualquier bypass de MFA es bloqueante.
-   Cualquier exposición de credenciales recuperables es bloqueante.
-   Cualquier vulnerabilidad crítica explotable debe corregirse y
    verificarse.
-   Los casos fallidos deben generar defectos y repetirse tras la
    corrección.
-   La revisión debe incluir API y backend, no solo pruebas de interfaz.

------------------------------------------------------------------------

# 22. Análisis de riesgos residuales

Algunos riesgos requieren decisiones de negocio o infraestructura y no
pueden cerrarse solo con código.

  -----------------------------------------------------------------------
  Riesgo                              Decisión requerida
  ----------------------------------- -----------------------------------
  Canal MFA                           Definir passkeys, TOTP, correo u
                                      otro mecanismo

  Recuperación de cuenta              Aprobar proceso de verificación y
                                      responsables

  Tiempo de sesión                    Confirmar timeout de tres minutos,
                                      timeout absoluto y excepciones

  Dispositivos simultáneos            Definir si se permiten múltiples
                                      sesiones

  Datos offline                       Definir qué datos puede descargar
                                      cada perfil y por cuánto tiempo

  Credenciales de router              Definir quién puede consultarlas,
                                      si se pueden revelar y cómo
                                      rotarlas

  RLS                                 Decidir adopción y diseño de
                                      contexto multiempresa

  KMS/Secret Manager                  Elegir mecanismo de gestión de
                                      claves

  WAF                                 Definir proveedor o controles
                                      perimetrales disponibles

  SIEM/alertas                        Definir herramienta, retención y
                                      responsables

  Ubicación de técnicos               Definir finalidad, horario, acceso
                                      y retención

  Respaldo                            Definir frecuencia, RPO, RTO y
                                      pruebas

  Prueba de penetración               Definir alcance, tercero evaluador
                                      y periodicidad

  Requisitos legales                  Validar obligaciones peruanas de
                                      protección de datos y conservación
                                      documental
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 23. Requisitos mínimos antes de producción

No se recomienda liberar H-ISP a producción hasta verificar:

-   [ ] Todas las rutas privadas están protegidas en backend.
-   [ ] MFA no puede omitirse mediante solicitudes directas.
-   [ ] OTP tiene expiración, uso único, límites y vinculación a
    desafío.
-   [ ] Ningún usuario puede modificar su propio rol.
-   [ ] Los endpoints administrativos tienen permisos específicos.
-   [ ] El aislamiento multiempresa fue probado con pruebas negativas.
-   [ ] Los permisos de campos sensibles están implementados.
-   [ ] Las sesiones pueden revocarse en servidor.
-   [ ] Contraseñas se almacenan mediante hash robusto.
-   [ ] Tokens y secretos no aparecen en el navegador ni repositorio.
-   [ ] Credenciales de router están cifradas y con acceso restringido.
-   [ ] PostgreSQL no está expuesto públicamente.
-   [ ] Usuario runtime tiene privilegios mínimos.
-   [ ] Auditoría de seguridad está activa y protegida.
-   [ ] HTTPS/TLS y cabeceras están configurados.
-   [ ] Protección CSRF está validada si se usan cookies.
-   [ ] XSS, inyección y mass assignment fueron probados.
-   [ ] La aplicación móvil protege datos offline.
-   [ ] Sincronización revalida permisos en backend.
-   [ ] Backups cifrados y restauración probada.
-   [ ] CI ejecuta análisis de código, dependencias y secretos.
-   [ ] Se ejecutó una prueba de penetración independiente.
-   [ ] No existen vulnerabilidades críticas o altas sin tratamiento
    aprobado.
-   [ ] Existe un procedimiento de respuesta a incidentes.

------------------------------------------------------------------------

# 24. Organización y responsabilidades

Las responsabilidades deben asignarse formalmente.

  -----------------------------------------------------------------------
  Rol                                 Responsabilidad de seguridad
  ----------------------------------- -----------------------------------
  Responsable del proyecto            Aprobar riesgos, prioridades y
                                      criterios de liberación

  Arquitecto / líder técnico          Definir arquitectura, límites de
                                      confianza y controles

  Backend                             Implementar autenticación,
                                      autorización, validación y
                                      auditoría

  Frontend                            Evitar exposición de secretos, XSS
                                      y almacenamiento inseguro

  Móvil                               Proteger datos locales, tokens,
                                      archivos y sincronización

  DevOps / infraestructura            Hardening, red, TLS, secretos,
                                      backups y monitoreo

  QA / seguridad                      Ejecutar pruebas, registrar
                                      defectos y verificar correcciones

  Administrador funcional             Asignar roles y permisos dentro de
                                      su alcance

  Responsable de datos                Clasificación, acceso, retención y
                                      tratamiento de datos
  -----------------------------------------------------------------------

La persona que desarrolla una función crítica no debería ser la única
que apruebe su seguridad para producción.

------------------------------------------------------------------------

# 25. Secuencia recomendada de implementación

## Fase A --- Fundamentos de seguridad

1.  Modelo de amenazas.
2.  Clasificación de datos.
3.  Arquitectura de autenticación.
4.  Modelo RBAC + ABAC.
5.  Matriz multiempresa.
6.  Gestión de secretos.
7.  Auditoría.
8.  Ambientes y secretos separados.

## Fase B --- Login, MFA y sesiones

1.  Hash de contraseñas.
2.  Login backend.
3.  Desafío preautenticación.
4.  Segundo factor.
5.  Protección anti-fuerza bruta.
6.  Sesiones revocables.
7.  Timeout server-side.
8.  Reautenticación de operaciones críticas.
9.  Recuperación segura de cuenta.

## Fase C --- Autorización

1.  Guards de autenticación.
2.  Guards de permisos.
3.  Validación por empresa.
4.  Autorización por registro.
5.  Permisos por campo.
6.  Protección contra mass assignment.
7.  Pruebas de elevación de privilegios.

## Fase D --- Datos e infraestructura

1.  Privilegios mínimos PostgreSQL.
2.  Cifrado de datos sensibles.
3.  Gestión de claves.
4.  Seguridad de Redis.
5.  TLS y proxy.
6.  Seguridad de archivos.
7.  Backups y restauración.

## Fase E --- Web y móvil

1.  CSP y cabeceras.
2.  Protección CSRF/XSS.
3.  Almacenamiento móvil seguro.
4.  Offline cifrado.
5.  Vinculación y revocación de dispositivos.
6.  Sincronización segura.
7.  Pruebas de API y móviles.

## Fase F --- Operación segura

1.  Logs y alertas.
2.  Revisión de vulnerabilidades.
3.  CI/CD seguro.
4.  Prueba de penetración.
5.  Corrección de hallazgos.
6.  Simulacro de incidentes.
7.  Aprobación de liberación.

------------------------------------------------------------------------

# 26. Control de cambios del documento

Este informe debe mantenerse como documento vivo. Cada cambio de
arquitectura, integración, flujo de autenticación, permiso, entidad
sensible o infraestructura debe activar una revisión de seguridad.

  Versión   Fecha        Descripción
  --------- ------------ ------------------------------------------------
  1.0       04/12/2026   Primera versión del Plan Integral de Seguridad

Las nuevas versiones deben registrar: - Control agregado o modificado. -
Motivo. - Riesgo asociado. - Módulos afectados. - Pruebas nuevas. -
Responsable. - Fecha de aprobación.

------------------------------------------------------------------------

# 27. Conclusión técnica

La protección de H-ISP no puede depender de ocultar botones, bloquear
DevTools o confiar en que el usuario no modifique las solicitudes del
navegador. Esos mecanismos no impiden que un usuario controle su propio
cliente.

La defensa debe estar concentrada en el servidor y reforzada por
controles independientes: autenticación sólida, MFA correctamente
implementado, sesiones revocables, autorización RBAC + ABAC, aislamiento
multiempresa, validación por registro y campo, cifrado de secretos,
privilegios mínimos en PostgreSQL, auditoría protegida, monitoreo,
pruebas de seguridad y recuperación.

Los tres riesgos expresamente señalados ---bypass de login, bypass del
segundo factor y elevación de rol mediante inspección del navegador---
deben tratarse como riesgos críticos y contar con pruebas negativas
obligatorias antes de producción.

**No se debe declarar que el sistema es seguro solo porque estas medidas
estén escritas.** Cada control debe implementarse, probarse y
documentarse con evidencia. La aprobación de seguridad debe basarse en
resultados verificables y en el tratamiento explícito de los riesgos
residuales.

------------------------------------------------------------------------

# 28. Referencias técnicas

Las siguientes fuentes oficiales sustentan los controles y deben
consultarse durante la implementación:

1.  OWASP Application Security Verification Standard (ASVS), versión
    5.0.0:\
    https://owasp.org/www-project-application-security-verification-standard/

2.  OWASP API Security Top 10 --- 2023:\
    https://owasp.org/www-project-api-security/

3.  OWASP Authentication Cheat Sheet:\
    https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html

4.  OWASP Session Management Cheat Sheet:\
    https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html

5.  OWASP Secrets Management Cheat Sheet:\
    https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html

6.  OWASP Cross Site Scripting Prevention Cheat Sheet:\
    https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html

7.  OWASP Mobile Application Security Verification Standard (MASVS):\
    https://mas.owasp.org/MASVS/

8.  OWASP Mobile Application Security Testing Guide (MASTG):\
    https://mas.owasp.org/MASTG/

9.  NIST SP 800-63B-4 --- Digital Identity Guidelines: Authentication
    and Authenticator Management:\
    https://csrc.nist.gov/pubs/sp/800/63/B/4/final

10. NIST SP 800-218 --- Secure Software Development Framework (SSDF):\
    https://csrc.nist.gov/pubs/sp/800/218/final

11. OWASP Mobile Application Security Cheat Sheet:\
    https://cheatsheetseries.owasp.org/cheatsheets/Mobile_Application_Security_Cheat_Sheet.html

12. OWASP API Security Top 10 --- riesgos detallados:\
    https://owasp.org/API-Security/
