/**
 * Aplica SQL de migraciones pendientes (tolerante a constraints ya existentes)
 * y las registra en `_prisma_migrations` + `prisma generate`.
 */
import { config } from 'dotenv'
import pg from 'pg'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

config()

const root = path.resolve('prisma/migrations')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const applied = new Set(
  (await client.query(`select migration_name from _prisma_migrations`)).rows.map((r) => r.migration_name),
)

const pending = readdirSync(root)
  .filter((name) => /^\d{14}_/.test(name))
  .sort()
  .filter((name) => !applied.has(name))

console.log(`Pending: ${pending.length}`)
if (pending.length === 0) {
  await client.end()
  process.exit(0)
}

function wrapSql(sql) {
  return sql.replace(
    /ALTER TABLE\s+"([^"]+)"\s+ADD CONSTRAINT\s+"([^"]+)"([\s\S]*?);/gi,
    (_m, table, constraint, rest) => `
DO $$ BEGIN
  ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}"${rest};
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;`,
  )
}

for (const name of pending) {
  const file = path.join(root, name, 'migration.sql')
  if (!existsSync(file)) {
    console.error('Missing SQL', name)
    process.exit(1)
  }
  const sql = wrapSql(readFileSync(file, 'utf8'))
  console.log(`\n>>> Applying ${name}`)
  try {
    await client.query('BEGIN')
    await client.query(sql)
    await client.query('COMMIT')
    console.log('SQL OK')
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('SQL failed:', error.message)
    process.exit(1)
  }
}

const { createHash } = await import('node:crypto')
for (const name of pending) {
  const file = path.join(root, name, 'migration.sql')
  const sqlRaw = readFileSync(file, 'utf8')
  const checksum = createHash('sha256').update(sqlRaw).digest('hex')
  await client.query(
    `insert into _prisma_migrations
      (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
     values
      (gen_random_uuid()::text, $1, now(), $2, null, null, now(), 1)
     on conflict do nothing`,
    [checksum, name],
  )
  console.log(`Marked ${name}`)
}

await client.end()

const gen = spawnSync('npx', ['prisma', 'generate'], { stdio: 'inherit', shell: true, env: process.env })
if (gen.status !== 0) process.exit(gen.status ?? 1)
console.log('\nAll pending migrations applied and resolved.')
