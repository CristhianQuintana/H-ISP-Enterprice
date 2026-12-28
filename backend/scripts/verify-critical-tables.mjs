import { config } from 'dotenv'
import pg from 'pg'

config()

const tables = [
  'company_service_records',
  'commercial_contracts',
  'flow_templates',
  'flow_stages',
  'flow_template_versions',
  'contract_flow_instances',
  'contract_flow_stages',
  'contract_flow_events',
  'work_tasks',
  'work_orders',
  'task_comments',
  'technician_location_reports',
  'suppliers',
  'supplier_services',
  'supplier_contacts',
  'supplier_bank_accounts',
]

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()

const result = await client.query(
  `select table_name from information_schema.tables
   where table_schema = 'public' and table_name = any($1::text[])
   order by 1`,
  [tables],
)

const found = new Set(result.rows.map((r) => r.table_name))
console.log('Tables present:')
for (const name of [...found].sort()) console.log(' -', name)

const missing = tables.filter((t) => !found.has(t))
if (missing.length) {
  console.log('MISSING:', missing.join(', '))
  process.exitCode = 1
} else {
  console.log('All critical tables OK')
}

const mig = await client.query(
  `select migration_name from _prisma_migrations order by started_at`,
)
console.log('Migrations recorded:', mig.rows.length)
for (const row of mig.rows) console.log(' -', row.migration_name)

const cols = await client.query(
  `select column_name from information_schema.columns
   where table_schema = 'public' and table_name = 'suppliers'
     and column_name in ('status','person_type','billing_frequency')
   order by 1`,
)
console.log(
  'Supplier columns:',
  cols.rows.map((r) => r.column_name).join(', ') || '(none)',
)

await client.end()
