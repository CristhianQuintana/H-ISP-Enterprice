import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const REQUIRED_PERMISSION = 'requiredPermission';

export const Public = () => SetMetadata(IS_PUBLIC, true);
export const RequirePermission = (permission: string) => SetMetadata(REQUIRED_PERMISSION, permission);
