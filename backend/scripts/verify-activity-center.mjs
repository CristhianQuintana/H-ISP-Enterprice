import { config } from 'dotenv'
import pg from 'pg'

config()
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
const tables = await client.query(
  `select table_name from information_schema.tables where table_schema = 'public' and table_name like 'activit%' order by 1`,
)
const perm = await client.query(
  `select code from permissions where code in ('notifications.view','notifications.manage') order by 1`,
)
const grants = await client.query(
  `select r.code, p.code as perm from role_permissions rp
   join roles r on r.id = rp.role_id
   join permissions p on p.id = rp.permission_id
   where p.code = 'notifications.manage'
   order by 1`,
)
console.log(JSON.stringify({ tables: tables.rows, perm: perm.rows, grants: grants.rows }, null, 2))
await client.end()
