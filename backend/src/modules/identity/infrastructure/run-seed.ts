import { loadEnvFile } from 'node:process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { PasswordHasher } from '../../../platform/security/password-hasher';
import { normalizeEmail } from '../../../shared/kernel/normalize-email';
import {
  ACCESS_MODULES,
  ACCESS_PERMISSIONS,
  GENERAL_ADMINISTRATOR_ROLE,
  ROLE_DEFINITIONS,
} from '../domain/access-catalog';
import { assertPasswordPolicy } from '../domain/security-policy';

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to seed identity data.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
  const moduleIds = new Map<string, string>();
  for (const module of ACCESS_MODULES) {
    const saved = await prisma.module.upsert({
      where: { code: module.code },
      update: { name: module.name, isActive: true },
      create: { code: module.code, name: module.name, isActive: true },
    });
    moduleIds.set(module.code, saved.id);
  }

  const permissionIds = new Map<string, string>();
  for (const permission of ACCESS_PERMISSIONS) {
    const moduleId = moduleIds.get(permission.moduleCode);
    if (!moduleId) {
      throw new Error(`Missing module ${permission.moduleCode}.`);
    }
    const saved = await prisma.permission.upsert({
      where: { code: permission.code },
      update: { name: permission.name, action: permission.action, moduleId },
      create: {
        code: permission.code,
        name: permission.name,
        action: permission.action,
        moduleId,
      },
    });
    permissionIds.set(permission.code, saved.id);
  }

  for (const role of ROLE_DEFINITIONS) {
    const saved = await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name, description: role.description, isSystemRole: true, isActive: true },
      create: {
        code: role.code,
        name: role.name,
        description: role.description,
        isSystemRole: true,
        isActive: true,
      },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: saved.id } });
    await prisma.rolePermission.createMany({
      data: role.permissions.map((code) => {
        const permissionId = permissionIds.get(code);
        if (!permissionId) {
          throw new Error(`Missing permission ${code}.`);
        }
        return { roleId: saved.id, permissionId, isGranted: true };
      }),
    });
  }

  const company = await prisma.company.upsert({
    where: { code: 'COTAS' },
    update: { legalName: 'COTAS PERÚ S.A.C.', isActive: true },
    create: {
      code: 'COTAS',
      legalName: 'COTAS PERÚ S.A.C.',
      tradeName: 'COTAS PERÚ',
      isActive: true,
    },
  });

  const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  const firstName = process.env.INITIAL_ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.INITIAL_ADMIN_LAST_NAME?.trim();
  if (adminEmail && adminPassword && firstName && lastName) {
    assertPasswordPolicy(adminPassword);
    const email = normalizeEmail(adminEmail);
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      const hasher = new PasswordHasher({
        memoryCost: 19_456,
        timeCost: 2,
        parallelism: 1,
      });
      const role = await prisma.role.findUniqueOrThrow({ where: { code: GENERAL_ADMINISTRATOR_ROLE } });
      const user = await prisma.user.create({
        data: {
          firstName,
          lastName,
          email,
          passwordHash: await hasher.hash(adminPassword),
          isActive: true,
          accountStatus: 'ACTIVE',
          activatedAt: new Date(),
        },
      });
      await prisma.userCompanyMembership.create({
        data: { userId: user.id, companyId: company.id, isDefault: true, isActive: true },
      });
      await prisma.userRoleAssignment.create({
        data: { userId: user.id, roleId: role.id, companyId: null, isActive: true },
      });
      console.log('Administrador general inicial creado.');
    } else {
      console.log('El administrador general inicial ya existía. No se modificó su contraseña.');
    }
  } else {
    console.log('No se creó un administrador inicial porque faltan variables INITIAL_ADMIN_*.');
  }

  console.log('Catálogo de identidad, roles y empresa COTAS PERÚ S.A.C. aplicado.');
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Seed failed.';
    console.error(message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
