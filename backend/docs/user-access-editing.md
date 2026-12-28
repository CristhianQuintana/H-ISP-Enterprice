# Detalle y edición de usuarios, empresas y permisos

## API

- `GET /api/v1/users/:userId/profile`: requiere `users.view`. Devuelve los datos de la cuenta, el empleado vinculado, las empresas visibles para quien consulta, los permisos efectivos y el catálogo central agrupado por módulos.
- `GET /api/v1/users/:userId/edit`: requiere `users.manage`. Devuelve el perfil y las opciones de empresas, roles y permisos que el administrador puede asignar.
- `PUT /api/v1/users/:userId/edit`: requiere `users.manage`. Guarda los datos personales y, si se incluye `access`, la configuración de acceso.

```json
{
  "version": "<versión recibida en el perfil>",
  "firstName": "Ana",
  "lastName": "Pérez",
  "email": "ana@example.com",
  "phone": null,
  "access": {
    "roleId": "<uuid>",
    "companyIds": ["<uuid>", "<uuid>"],
    "defaultCompanyId": "<uuid>",
    "permissions": ["home.view", "customers.view"],
    "applyRoleTemplate": false
  },
  "acknowledgePending": false
}
```

Omitir `access` permite modificar únicamente los datos personales. `version` evita sobrescribir cambios realizados por otro administrador; si la cuenta cambió, la API responde con 409 y `USER_EDIT_CONFLICT`.

## Autorización

Los permisos efectivos se calculan a partir del rol base, restando las excepciones negativas y agregando las positivas de `user_permission_overrides`, respetando las dependencias del catálogo. Las concesiones móviles específicas de una empresa se conservan en `user_permission_grants` mientras no se retiren.

El administrador solo puede asignar empresas que gestiona y modificar permisos que puede delegar en ellas. Ningún usuario puede cambiar su propio rol, sus empresas ni sus permisos. Se protege al último administrador general y al último administrador de cada empresa.

Los administradores generales anteriores con alcance corporativo conservan ese alcance mientras mantengan su rol y no se les retire ninguna empresa. Los demás usuarios pasan a estar limitados a sus membresías cuando se modifica su acceso.

Si el usuario tiene tareas, órdenes de trabajo, procesos contractuales o acceso móvil en una empresa que se retirará, el backend exige `acknowledgePending: true`.

## Persistencia, sesiones y auditoría

Se reutilizan las tablas existentes, sin necesidad de una migración adicional. Los datos, roles, membresías, permisos y la auditoría central se guardan en una sola transacción. Si falla alguna parte, se revierte toda la edición.

Cada solicitud carga los permisos y las empresas vigentes. Si se retira la empresa activa de una sesión, esa sesión pasa a la empresa predeterminada. El acceso móvil de una empresa retirada queda suspendido. Cambiar el correo revoca las sesiones e invalida las invitaciones y los códigos pendientes; para una cuenta pendiente de activación se envía una nueva invitación.

La tabla central `audit_logs` registra `user.access.updated` con los valores anteriores y nuevos, y `user.edit.failed` cuando la edición falla. Ninguna de estas respuestas ni registros incluye contraseñas, hashes o tokens.
