/**
 * Sincroniza módulos, permisos y grants de roles de sistema desde access-catalog
 * sin recrear usuarios ni empresas.
 */
import { config } from 'dotenv'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

config()

const require = createRequire(import.meta.url)
const catalogPath = path.resolve('dist/modules/identity/domain/access-catalog.js')

async function loadCatalog() {
  try {
    return await import(pathToFileURL(catalogPath).href)
  } catch {
    // Fallback: transpile-free duplicate via ts-node is unavailable; use compiled if present.
    return require(catalogPath)
  }
}

const { ACCESS_MODULES, ACCESS_PERMISSIONS, ROLE_DEFINITIONS, MOBILE_APP_PERMISSIONS } = await loadCatalog()

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const moduleIds = new Map()
for (const module of ACCESS_MODULES) {
  const saved = await prisma.module.upsert({
    where: { code: module.code },
    update: { name: module.name, isActive: true },
    create: { code: module.code, name: module.name, isActive: true },
  })
  moduleIds.set(module.code, saved.id)
}

const permissionIds = new Map()
for (const permission of ACCESS_PERMISSIONS) {
  const moduleId = moduleIds.get(permission.moduleCode)
  if (!moduleId) throw new Error(`Missing module ${permission.moduleCode}`)
  const saved = await prisma.permission.upsert({
    where: { code: permission.code },
    update: { name: permission.name, action: permission.action, moduleId },
    create: {
      code: permission.code,
      name: permission.name,
      action: permission.action,
      moduleId,
    },
  })
  permissionIds.set(permission.code, saved.id)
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
  })
  await prisma.rolePermission.deleteMany({ where: { roleId: saved.id } })
  await prisma.rolePermission.createMany({
    data: role.permissions.map((code) => {
      const permissionId = permissionIds.get(code)
      if (!permissionId) throw new Error(`Missing permission ${code}`)
      return { roleId: saved.id, permissionId, isGranted: true }
    }),
  })
}

console.log(
  `Synced ${ACCESS_MODULES.length} modules, ${ACCESS_PERMISSIONS.length} permissions, ${ROLE_DEFINITIONS.length} roles.`,
)
await prisma.$disconnect()
