/**
 * Inserta en _prisma_migrations las carpetas ya aplicadas en SQL
 * (cuando `prisma migrate resolve` no registra filas).
 */
import { config } from 'dotenv'
import pg from 'pg'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'

config()

const root = path.resolve('prisma/migrations')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const applied = new Set(
  (await client.query(`select migration_name from _prisma_migrations`)).rows.map(
    (r) => r.migration_name,
  ),
)

const sample = await client.query(
  `select migration_name, checksum, logs, applied_steps_count
   from _prisma_migrations order by started_at desc limit 1`,
)
console.log('Sample row shape:', sample.rows[0])

const pending = readdirSync(root)
  .filter((name) => /^\d{14}_/.test(name))
  .sort()
  .filter((name) => !applied.has(name))

console.log(`To mark: ${pending.length}`)

for (const name of pending) {
  const file = path.join(root, name, 'migration.sql')
  if (!existsSync(file)) {
    console.error('Missing', file)
    process.exit(1)
  }
  const sql = readFileSync(file, 'utf8')
  const checksum = createHash('sha256').update(sql).digest('hex')
  await client.query(
    `insert into _prisma_migrations
      (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
     values
      (gen_random_uuid()::text, $1, now(), $2, null, null, now(), 1)`,
    [checksum, name],
  )
  console.log('Marked', name)
}

const count = await client.query(`select count(*)::int as n from _prisma_migrations`)
console.log('Total migrations:', count.rows[0].n)
await client.end()
