# Informe técnico 03: Base de datos

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnología:** PostgreSQL

## 1. Resumen ejecutivo
PostgreSQL será el motor principal de datos. H-ISP administrará clientes, proveedores, facturas, recibos, pagos y cuentas por cobrar para cuatro empresas. Estos procesos requieren integridad relacional, transacciones, restricciones y seguridad multiempresa. PostgreSQL ofrece un conjunto maduro de capacidades para este escenario.

## 2. Requisitos
- Consistencia de operaciones financieras.
- Separación lógica por empresa.
- Entidades compartidas mediante relaciones explícitas.
- Auditoría y trazabilidad.
- Consultas eficientes y paginación.
- Respaldo y recuperación verificables.
- Crecimiento progresivo de volumen y operaciones.

## 3. Justificación y ventajas
PostgreSQL es un motor relacional objeto-relacional de código abierto.
- **ACID:** agrupa operaciones para confirmar o revertir cambios de manera consistente.
- **Integridad:** claves primarias/foráneas, UNIQUE, CHECK y NOT NULL.
- **MVCC:** permite concurrencia de lectores y escritores con menor interferencia en numerosos escenarios.
- **Índices:** B-tree, GIN, GiST, BRIN y otros.
- **RLS:** políticas para limitar filas visibles o modificables.
- **JSONB:** atributos flexibles cuando exista justificación.
- **Particionamiento:** organización de tablas grandes por rango, lista o hash.
- **Extensibilidad:** tipos, funciones y extensiones.
- **Ecosistema:** herramientas maduras de respaldo, replicación y administración.

## 4. Modelo multiempresa
No todas las tablas deben recibir automáticamente `company_id`. Primero se clasifican las entidades:
1. Corporativas compartidas.
2. Propias de una empresa.
3. Compartibles mediante relaciones.
4. Globales del sistema.

Modelo conceptual:
```text
GrupoEmpresarial
 ├── Empresa
 ├── UsuarioEmpresa
 ├── Cliente
 ├── ClienteEmpresa
 ├── Proveedor
 ├── ProveedorEmpresa
 ├── Factura (empresa emisora obligatoria)
 ├── Pago
 └── CuentaPorCobrar (empresa responsable)
```
La estructura final depende de los procesos y documentos que entregue COTAS. Compartir un cliente no implica compartir facturas, obligaciones ni responsabilidades tributarias.

## 5. Integridad financiera
- Usar NUMERIC/DECIMAL para importes; evitar FLOAT/REAL.
- Definir moneda, precisión y escala según reglas contables.
- Mantener trazabilidad de anulaciones, notas de crédito, reversos y ajustes.
- Registrar aplicaciones de pagos.
- Aplicar restricciones únicas para numeraciones dentro de su ámbito.
- Definir estados y transiciones válidas.
- Registrar usuario, empresa, fecha y motivo en operaciones críticas.
Los saldos derivados deben poder reconciliarse con los movimientos que los originan.

## 6. Concurrencia
Usar transacciones cortas, bloqueos de fila cuando corresponda, restricciones únicas, control optimista o pesimista y reintentos acotados ante conflictos. No mantener transacciones abiertas durante llamadas externas. `SERIALIZABLE` se reservará para casos que lo justifiquen, no como configuración universal.

## 7. Seguridad multiempresa y RLS
RLS puede aportar defensa adicional, pero no reemplaza autorización del backend. Se requiere contexto empresarial validado, políticas por tabla, privilegios mínimos y pruebas de aislamiento. Al reutilizar conexiones mediante pool, el contexto debe establecerse de forma segura dentro de cada transacción y no quedar contaminando la conexión para la siguiente solicitud.

## 8. Rendimiento
- Crear índices basados en patrones de consulta reales.
- Revisar planes con `EXPLAIN (ANALYZE, BUFFERS)`.
- Evitar índices redundantes.
- Usar paginación por cursor para listados grandes cuando convenga.
- Mantener estadísticas y autovacuum.
- Dimensionar conexiones.
- Evitar N+1.
- Particionar solo cuando volumen y patrones de consulta lo justifiquen.

## 9. Respaldo y recuperación
Definir backups, archivado WAL/PITR cuando corresponda, copias externas cifradas, RPO/RTO, control de acceso y pruebas periódicas de restauración. Un respaldo no verificado no demuestra recuperabilidad.

## 10. Alternativas
- **MySQL:** válido, pero PostgreSQL encaja mejor con las capacidades avanzadas de integridad, RLS y consultas propuestas.
- **SQL Server:** robusto, pero requiere evaluar ecosistema y licenciamiento.
- **MongoDB:** no se selecciona como base principal porque las relaciones y transacciones financieras son centrales.

## 11. Decisión
Se selecciona **PostgreSQL** como fuente autoritativa de datos. La decisión es adecuada para el sistema multiempresa, siempre que se diseñen correctamente la propiedad de datos, las relaciones compartidas, la seguridad, el modelo financiero y la recuperación.
