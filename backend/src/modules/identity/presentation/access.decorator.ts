import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const REQUIRED_PERMISSION = 'requiredPermission';

export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Uno o varios permisos: basta con que el actor tenga cualquiera de ellos. */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSION, permissions.length === 1 ? permissions[0] : permissions);
