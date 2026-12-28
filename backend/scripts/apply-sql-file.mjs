import { config } from 'dotenv'
import pg from 'pg'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

config()

const name = process.argv[2]
if (!name) {
  console.error('Usage: node scripts/apply-sql-file.mjs <migration_folder_name>')
  process.exit(1)
}

const file = path.resolve('prisma/migrations', name, 'migration.sql')
const sql = readFileSync(file, 'utf8')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const exists = await client.query(`select 1 from _prisma_migrations where migration_name = $1`, [name])
if (exists.rowCount) {
  console.log('Already recorded:', name)
  await client.end()
  process.exit(0)
}

try {
  await client.query('BEGIN')
  await client.query(sql)
  const checksum = createHash('sha256').update(sql).digest('hex')
  await client.query(
    `insert into _prisma_migrations
      (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
     values (gen_random_uuid()::text, $1, now(), $2, null, null, now(), 1)`,
    [checksum, name],
  )
  await client.query('COMMIT')
  console.log('Applied', name)
} catch (error) {
  await client.query('ROLLBACK')
  console.error(error.message)
  process.exit(1)
} finally {
  await client.end()
}
