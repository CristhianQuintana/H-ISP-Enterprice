import { config } from 'dotenv'
import pg from 'pg'
import { readdirSync } from 'node:fs'
import path from 'node:path'

config()
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const applied = new Set(
  (await client.query(`select migration_name from _prisma_migrations`)).rows.map((r) => r.migration_name),
)
const dirs = readdirSync(path.resolve('prisma/migrations'))
  .filter((name) => /^\d{14}_/.test(name))
  .sort()

console.log('applied_count', applied.size)
for (const name of dirs) {
  console.log(applied.has(name) ? 'APPLIED' : 'PENDING', name)
}

const critical = [
  'commercial_contracts',
  'flow_templates',
  'flow_template_versions',
  'flow_stages',
  'flow_stage_blocks',
  'contract_flow_instances',
  'contract_flow_stages',
  'contract_flow_events',
  'technician_location_reports',
  'task_comments',
  'company_service_records',
]
for (const t of critical) {
  const r = await client.query(
    `select exists(select 1 from information_schema.tables where table_schema='public' and table_name=$1) as e`,
    [t],
  )
  console.log('TABLE', t, r.rows[0].e ? 'EXISTS' : 'MISSING')
}
await client.end()
