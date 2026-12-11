# Informe técnico 06: Procesamiento asíncrono

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnologías:** BullMQ + Redis

## 1. Resumen ejecutivo
BullMQ sobre Redis permitirá ejecutar trabajos que no necesitan completarse dentro de una solicitud HTTP. Se utilizará para emisión electrónica con proveedores externos, facturación masiva, notificaciones, generación de documentos, exportaciones y sincronizaciones. No reemplaza las transacciones de PostgreSQL ni garantiza ejecución exactamente una vez.

## 2. Necesidades
Los procesos interactivos deben responder con rapidez. Tareas prolongadas o masivas pueden provocar timeouts si se ejecutan dentro de la petición HTTP. Se requiere desacoplarlas, distribuirlas entre workers, controlar concurrencia y gestionar reintentos.

## 3. Justificación y ventajas
- Workers independientes de la API.
- Reintentos configurables.
- Backoff.
- Programación y priorización de trabajos.
- Control de concurrencia.
- Estados de trabajo.
- Integración con NestJS y Redis.
- Escalamiento independiente de workers.

## 4. Casos de uso
| Proceso | Estrategia |
|---|---|
| Emisión electrónica | Cola con estados y reintentos |
| Facturación masiva | Lotes por empresa |
| Notificaciones | Worker dedicado |
| Generación PDF | Worker documental |
| Exportaciones | Worker de archivos |
| Sincronización externa | Cola de integración |
| Reportes extensos | Worker de reportes |

Registrar un pago y confirmar su persistencia debe ser una operación transaccional síncrona. Las notificaciones derivadas pueden ser asíncronas.

## 5. Arquitectura
```text
Solicitud -> NestJS -> PostgreSQL
                  |
                  +-> evento/trabajo -> Redis/BullMQ
                                           |
                                      Workers
                                  /      |      \
                              Facturas Documentos Notificaciones
```
API y workers deben poder desplegarse y escalarse por separado.

## 6. Confiabilidad: idempotencia y Outbox
Existe riesgo de confirmar una transacción y fallar antes de publicar el trabajo, o publicar un trabajo cuya operación no quedó confirmada. Se recomienda evaluar Transactional Outbox:
1. Guardar operación de negocio y evento pendiente en la misma transacción PostgreSQL.
2. Un publicador lee eventos pendientes.
3. Publica el trabajo en BullMQ.
4. Marca el evento como publicado.
5. Reintenta ante fallos.

Los workers deben ser idempotentes. La prevención de duplicados debe apoyarse en identificadores de operación y restricciones persistentes en PostgreSQL, no solo en IDs de BullMQ.

## 7. Reintentos y errores
- Máximo de intentos y backoff exponencial acotado.
- Diferenciar errores transitorios y definitivos.
- No reintentar indefinidamente rechazos de negocio.
- Registrar causas de fallo.
- Habilitar revisión y reprocesamiento controlado.
- Evitar duplicados por reintentos.
Para comprobantes, definir estados de negocio según proveedor y normativa: pendiente, enviado, aceptado, observado, rechazado o en revisión, cuando correspondan.

## 8. Multiempresa
Cada trabajo debe incluir referencias de empresa y operación. El worker debe validar el contexto antes de actuar. Limitar concurrencia por tipo de tarea y proveedor, evitar que una empresa monopolice workers y respetar límites de APIs externas.

## 9. Seguridad y operación
Redis solo será accesible por servicios autorizados. Usar secretos protegidos, evitar payloads con datos personales completos, persistir estados de negocio en PostgreSQL, definir retención de trabajos y auditar reprocesamientos.

## 10. Límites
- Redis es una dependencia operativa adicional.
- Las colas pueden acumular backlog.
- Reintentos sin idempotencia pueden duplicar operaciones.
- BullMQ no es un bus de eventos empresarial de gran escala.
- Los trabajos deben ser pequeños, reanudables y con límites de tiempo.

## 11. Alternativas
- **Síncrono:** simple, pero no apropiado para procesos largos.
- **RabbitMQ:** alternativa madura si se requieren patrones de mensajería más amplios.
- **Kafka:** orientado a flujos de eventos de alto volumen; complejidad prematura para la fase inicial.
- **Cron local:** útil para tareas simples, pero limitado para colas distribuidas y reintentos.

## 12. Decisión
Se selecciona **BullMQ + Redis** para trabajos en segundo plano. La confiabilidad dependerá de idempotencia, persistencia de estados, reintentos controlados y Outbox para eventos críticos.
