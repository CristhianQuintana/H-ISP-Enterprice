# Informe técnico 04: ORM y acceso a datos

**Proyecto:** H-ISP – Plataforma Integral de Gestión Empresarial para cuatro empresas de telecomunicaciones  
**Tecnología:** Prisma ORM

## 1. Resumen ejecutivo
Se propone Prisma ORM para acceder desde NestJS a PostgreSQL. Prisma define modelos mediante un esquema, genera un cliente TypeScript y permite gestionar migraciones. Se selecciona por productividad, tipado y mantenibilidad. No sustituye SQL ni garantiza automáticamente integridad o rendimiento.

## 2. Necesidades
H-ISP tendrá entidades relacionadas y varios dominios. Se necesita una capa que proporcione modelos tipados, operaciones habituales, migraciones versionadas, transacciones y capacidad de ejecutar SQL especializado cuando sea necesario.

## 3. Justificación y ventajas
- **Tipado estático:** tipos generados para modelos, filtros y operaciones.
- **Productividad:** simplifica CRUD y consultas relacionales comunes.
- **Migraciones:** versiona cambios del esquema.
- **Autocompletado:** mejora el desarrollo y reduce errores.
- **Integración TypeScript:** coherencia con el backend.
- **Transacciones:** agrupa operaciones relacionadas.
- **Mantenibilidad:** esquema declarativo legible.

## 4. Integración con NestJS
Encapsular Prisma en un `DatabaseModule` y un servicio compartido. No crear instancias por controlador. Los casos de uso deben depender de interfaces o servicios de persistencia cuando el desacoplamiento aporte valor.
```text
src/
├── core/database/
│   ├── database.module.ts
│   └── prisma.service.ts
└── modules/
    ├── customers/
    ├── billing/
    └── collections/
```
Evitar repositorios genéricos que solo repliquen cada método de Prisma sin aportar reglas ni aislamiento.

## 5. Migraciones
- Crear migraciones en desarrollo.
- Revisar el SQL generado.
- Aplicar migraciones mediante un paso controlado del despliegue.
- No ejecutar migraciones desde cada instancia API al arrancar.
- Realizar backup antes de cambios de alto riesgo.
- Usar estrategia expand/contract para cambios incompatibles.
- Probar migraciones con datos representativos.
- Documentar cambios que afecten a varios dominios.

## 6. Transacciones financieras
Prisma permite transacciones interactivas y por lote. El caso de uso debe validar reglas, controlar concurrencia y apoyarse en restricciones de PostgreSQL. Para pagos y aplicaciones, la operación completa debe confirmar o revertir como unidad. No se deben mantener transacciones abiertas mientras se espera una API externa.

Ejemplo conceptual:
```typescript
await prisma.$transaction(async (tx) => {
  // Persistir el pago.
  // Aplicarlo a obligaciones.
  // Actualizar estados derivados.
});
```
El código real requiere idempotencia, control de concurrencia y auditoría.

## 7. Límites y riesgos
- SQL complejo puede ser más claro y eficiente escrito directamente.
- El ORM no elimina la necesidad de conocer SQL.
- Migraciones requieren revisión.
- Debe dimensionarse el pool de conexiones.
- No exponer modelos Prisma como contratos de API.
- Manejar explícitamente errores de restricciones y concurrencia.
- RLS y características específicas pueden requerir SQL adicional.

## 8. Multiempresa
Las consultas deben usar un contexto empresarial validado por backend. El ORM no constituye por sí mismo una barrera de aislamiento. Si se implementa RLS, establecer el contexto de forma transaccional y probar conexiones reutilizadas para evitar fugas entre empresas.

## 9. Alternativas
- **TypeORM:** integración conocida con NestJS, pero Prisma ofrece cliente generado y tipado.
- **Drizzle:** más cercano a SQL y ligero; Prisma ofrece un flujo integrado de esquema y migraciones.
- **SQL directo:** control completo, pero más trabajo manual. Se utilizará puntualmente donde aporte valor.

## 10. Decisión
Se selecciona **Prisma ORM** como herramienta principal de acceso a datos, complementada con SQL parametrizado para operaciones especializadas. La productividad y el tipado son los beneficios principales; no debe atribuirse al ORM una mejora automática de velocidad.
