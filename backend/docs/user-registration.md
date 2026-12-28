# Registro de usuarios con varias empresas y permisos personalizados

## Base de datos

La migración `20261226151000_user_registration_permissions` agrega:

- `users.scoped_access`: `false` para las cuentas existentes, que conservan su autorización anterior. Todas las cuentas creadas mediante el registro quedan con `true`.
- `users.credential_mode`: `invitation` o `admin_password`; es nulo para cuentas anteriores.
- `user_permission_overrides`: excepciones por usuario y permiso. `is_granted = true` agrega un permiso al rol base y `false` lo retira.

Las empresas se guardan en `user_company_memberships`, con una sola empresa predeterminada (`is_default`). Seleccionar todas las empresas guarda únicamente las existentes en ese momento. Las concesiones directas anteriores de `user_permission_grants`, utilizadas por el acceso móvil, se mantienen separadas.

Aplicar la migración antes de iniciar la nueva versión del backend:

```powershell
node --env-file=.env node_modules/prisma/build/index.js migrate deploy
npx prisma generate
```

## API

Ambas operaciones requieren el permiso `users.manage`.

### `GET /api/v1/users/registration-options`

Devuelve los roles activos, las empresas activas que el administrador puede gestionar, los permisos que puede delegar en cada empresa, el catálogo agrupado por módulos con etiquetas y dependencias, y la política de contraseñas.

### `POST /api/v1/users`

```json
{
  "employeeId": "<uuid>",
  "email": "persona@example.com",
  "roleId": "<uuid>",
  "companyIds": ["<uuid>", "<uuid>"],
  "defaultCompanyId": "<uuid>",
  "permissions": ["home.view", "customers.view"],
  "credentialMode": "invitation"
}
```

- El rol se identifica mediante `roleId`, `roleCode` o ambos si coinciden.
- Se requiere al menos una empresa activa. La empresa predeterminada debe estar incluida en `companyIds`.
- Con `credentialMode: "invitation"`, la cuenta queda `PENDING_ACTIVATION`. Después de guardar el registro se envía un enlace de un solo uso válido por 48 horas; la base de datos almacena solo el hash del token.
- Con `credentialMode: "admin_password"` se envían `initialPassword` y `confirmPassword`. La contraseña debe tener entre 12 y 128 caracteres, al menos una letra y un número. Se almacena con Argon2 y la cuenta queda `ACTIVE`. El inicio de sesión sigue requiriendo el código enviado por correo. El sistema no exige cambiar la contraseña en el primer acceso.
- Las solicitudes anteriores con un solo `companyId` y `roleCode`, sin `companyIds` ni `permissions`, siguen siendo aceptadas. En ese caso se usan los permisos predeterminados que el administrador puede delegar y, si no se indica otra modalidad, se envía una invitación. Estas cuentas nuevas también quedan limitadas a sus empresas.

## Autorización

Los permisos efectivos son los del rol base, menos los retirados, más los concedidos, siempre que se cumplan sus dependencias. El administrador general corporativo existente puede delegar todo el catálogo. Los demás administradores solo pueden delegar permisos que poseen en todas las empresas seleccionadas.

Cada solicitud comprueba las membresías vigentes y los permisos efectivos. Un administrador general con `scoped_access = true` queda limitado a sus empresas y no puede crear empresas. Las cuentas limitadas no pueden administrar cuentas globales ni cuentas con permisos superiores.

## Pruebas

`test/user-registration.spec.ts` contiene pruebas de catálogo y DTO. Las pruebas de integración se ejecutan cuando `HISP_REGISTRATION_TEST_DATABASE_URL` apunta a una base PostgreSQL vacía, con las migraciones aplicadas, cuyo nombre empiece por `hisp_reg_test_`. El envío de correo se simula. Eliminar esa base de datos al terminar.
