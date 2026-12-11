# Informe técnico 02: Backend

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnologías:** NestJS + Fastify + TypeScript

## 1. Resumen ejecutivo
Se selecciona NestJS con Fastify como adaptador HTTP. NestJS aporta estructura modular, inyección de dependencias, mecanismos transversales y convenciones para organizar dominios empresariales. Fastify proporciona una capa HTTP eficiente. El backend será la autoridad para reglas de negocio, autenticación, autorización, contexto multiempresa, transacciones e integraciones.

## 2. Necesidades
El backend debe soportar cuatro empresas con procesos compartidos y particulares, módulos iniciales de clientes, proveedores, facturación y cobranza, y futuras áreas como administración, contabilidad y NOC. Se requiere API versionada, seguridad multiempresa, consistencia financiera, integraciones desacopladas y escalamiento horizontal.

## 3. NestJS: justificación y ventajas
NestJS estructura la aplicación mediante módulos, controladores, proveedores e inyección de dependencias.
**Ventajas:** modularidad explícita; guards para autorización; pipes para validación; interceptors y filtros; integración con colas y bases de datos; soporte TypeScript; convenciones compartidas para el equipo.
**Justificación:** H-ISP crecerá en dominios y funcionalidades. La estructura de NestJS facilita mantener límites y responsabilidades.
**Riesgos:** NestJS no garantiza Clean Architecture automáticamente. Servicios demasiado grandes y dependencias circulares deben evitarse.

## 4. Fastify: justificación y ventajas
Fastify será el adaptador HTTP de NestJS.
**Ventajas:** bajo overhead, buen manejo de concurrencia, validación/serialización orientada a esquemas y ecosistema de plugins.
**Justificación:** permite una capa de transporte eficiente sin renunciar a la estructura de NestJS.
**Consideraciones:** verificar compatibilidad de bibliotecas con el adaptador Fastify; no asumir que cambiar Express por Fastify resuelve cuellos de botella en SQL o lógica de negocio.

## 5. Arquitectura propuesta
Monolito modular con límites de dominio y principios DDD cuando aporten valor.
```text
src/
├── core/              # auth, authorization, tenancy, audit, errors
├── modules/
│   ├── companies/
│   ├── users/
│   ├── customers/
│   ├── suppliers/
│   ├── billing/
│   └── collections/
├── integrations/      # PSE/OSE, notificaciones, bancos
└── shared/
```
Separar presentación (controladores/DTO), aplicación (casos de uso), dominio (reglas e invariantes) e infraestructura (Prisma, Redis, proveedores externos). No introducir abstracciones ceremoniales que no protejan reglas o reduzcan acoplamiento.

## 6. Modelo multiempresa
Cada solicitud debe autenticar al usuario, determinar empresas autorizadas, validar la empresa activa y autorizar la operación sobre el recurso. No basta con recibir `company_id` del cliente. Distinguir datos corporativos compartidos, datos propios de una empresa y entidades relacionadas entre empresas. Las facturas, pagos y cuentas por cobrar deben conservar la empresa responsable.

## 7. API
Se recomienda REST bajo `/api/v1`, DTO explícitos, validación en servidor, paginación y filtros definidos, errores consistentes, documentación OpenAPI e idempotencia en operaciones repetibles. No exponer directamente modelos de Prisma como contratos públicos.

## 8. Integridad financiera y concurrencia
- Operaciones financieras mediante transacciones cortas.
- Restricciones únicas y controles de concurrencia.
- Idempotencia para prevenir pagos o emisiones duplicadas.
- Estados de negocio explícitos para comprobantes.
- No mantener transacciones abiertas durante llamadas HTTP externas.
- Integraciones tributarias mediante estados y procesos asíncronos.
- Auditoría de cambios, anulaciones, reversos y ajustes.

## 9. Seguridad
Aplicar autenticación robusta, RBAC y autorización por recurso/empresa, validación de entradas, rate limiting, gestión segura de secretos, protección contra asignación masiva, CORS restrictivo, TLS y errores sin detalles internos. Operaciones sensibles podrán requerir aprobación o doble control según las reglas de COTAS.

## 10. Rendimiento y escalabilidad
Mantener instancias HTTP preferentemente stateless, dimensionar pool de conexiones, evitar N+1, limitar concurrencia costosa, utilizar workers para tareas largas, establecer timeouts y circuit breakers en integraciones y escalar horizontalmente solo después de medir.

## 11. Alternativas
- **Express:** maduro y sencillo, pero con menos estructura integrada.
- **Fastify sin NestJS:** eficiente, pero exige definir más convenciones.
- **Spring Boot:** sólido, pero incorpora otro lenguaje/ecosistema.
- **ASP.NET Core:** alternativa empresarial de alto rendimiento; se prioriza TypeScript de extremo a extremo.

## 12. Decisión
Se selecciona **NestJS + Fastify + TypeScript** en un monolito modular multiempresa. La aprobación técnica depende de definir límites de dominio, contratos API, contexto empresarial y reglas transaccionales antes de implementar módulos financieros.
