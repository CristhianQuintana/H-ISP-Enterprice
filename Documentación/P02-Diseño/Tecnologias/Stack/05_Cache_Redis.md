# Informe técnico 05: Caché

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnología:** Redis

## 1. Resumen ejecutivo
Redis se utilizará como almacén en memoria para caché selectiva, datos temporales y soporte de procesamiento asíncrono. Su objetivo es reducir consultas repetitivas a PostgreSQL y mejorar latencia en lecturas apropiadas. Redis no será la fuente de verdad de información empresarial o financiera.

## 2. Necesidades
Con el crecimiento de las cuatro empresas aumentarán consultas de clientes, proveedores, catálogos, permisos y paneles. Algunas lecturas pueden reutilizar resultados durante periodos controlados. Se requiere baja latencia, expiración, invalidación y separación por empresa.

## 3. Justificación y ventajas
- Acceso de baja latencia por almacenamiento en memoria.
- TTL y expiración automática.
- Estructuras de datos variadas.
- Operaciones atómicas.
- Soporte para rate limiting y coordinación.
- Integración con BullMQ.
- Ecosistema amplio.

## 4. Casos de uso
| Caso | Uso |
|---|---|
| Catálogos estables | Caché con TTL e invalidación |
| Parámetros por empresa | Caché segmentada |
| Permisos efectivos | Caché breve e invalidación ante cambios |
| Paneles | Caché de resultados derivados |
| Rate limiting | Contadores temporales |
| Colas | Infraestructura de BullMQ |

## 5. Datos que no deben depender de Redis
Facturas emitidas, pagos confirmados, saldos oficiales, cuentas por cobrar, numeraciones tributarias e historial financiero deben persistir en PostgreSQL. Redis puede mantener datos derivados temporales, nunca ser la única copia de información crítica.

## 6. Estrategia
Se recomienda cache-aside:
1. Consultar Redis.
2. Si existe un valor vigente, devolverlo.
3. Si no existe, consultar PostgreSQL.
4. Guardar el resultado con TTL.
5. Invalidar o actualizar la clave después de cambios confirmados.

Ejemplos de claves:
```text
company:{companyId}:catalog:plans
company:{companyId}:user:{userId}:permissions
company:{companyId}:dashboard:summary
```

## 7. Consistencia e invalidación
- Definir TTL según el tipo de dato.
- Invalidar después de confirmar la transacción en PostgreSQL.
- Usar eventos internos u Outbox cuando se necesite invalidación confiable.
- No actualizar Redis antes de confirmar la base de datos.
- Aceptar consistencia eventual solo donde el negocio lo permita.
- Validar en PostgreSQL operaciones financieras sensibles.

## 8. Seguridad y multiempresa
Las claves deben incorporar el ámbito empresarial cuando corresponda. Redis no debe exponerse a Internet; aplicar autenticación, controles de red, TLS cuando sea necesario, límites de memoria y política de eviction. No almacenar datos sensibles innecesarios. Evitar que una caché compartida entregue datos de otra empresa.

## 9. Rendimiento
Medir hit ratio, latencia, memoria, evictions y errores. La caché no corrige SQL deficiente y no debe aplicarse indiscriminadamente. Para cada dato se debe justificar el beneficio y definir cómo se invalida.

## 10. Alternativas
- **Memoria local:** rápida, pero no compartida entre réplicas y se pierde al reiniciar.
- **Memcached:** adecuado para caché simple; Redis ofrece estructuras adicionales y soporte para colas.
- **PostgreSQL:** debe seguir siendo el almacén persistente transaccional, no convertirse en caché general.

## 11. Decisión
Se selecciona **Redis** para caché selectiva y datos temporales. PostgreSQL conservará la autoridad sobre los datos financieros. La adopción queda condicionada a políticas de TTL, invalidación, aislamiento multiempresa y controles de seguridad.
