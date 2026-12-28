CREATE TABLE IF NOT EXISTS report_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES companies(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  name varchar(200) NOT NULL,
  description text,
  category varchar(40) NOT NULL,
  definition_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS report_templates_company_idx ON report_templates (company_id, deleted_at);
CREATE INDEX IF NOT EXISTS report_templates_category_idx ON report_templates (category);

CREATE TABLE IF NOT EXISTS report_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL UNIQUE,
  company_id uuid REFERENCES companies(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  company_scope varchar(20) NOT NULL DEFAULT 'COMPANY',
  title varchar(200) NOT NULL,
  category varchar(40) NOT NULL,
  period_kind varchar(30) NOT NULL DEFAULT 'UNLIMITED',
  period_start date,
  period_end date,
  definition_snapshot jsonb NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PROCESSING',
  output_format varchar(40) NOT NULL,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS report_executions_company_idx ON report_executions (company_id, created_at);
CREATE INDEX IF NOT EXISTS report_executions_status_idx ON report_executions (status, created_at);

CREATE TABLE IF NOT EXISTS report_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_execution_id uuid NOT NULL REFERENCES report_executions(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  format varchar(20) NOT NULL,
  storage_key text NOT NULL,
  file_name varchar(255) NOT NULL,
  mime_type varchar(120) NOT NULL,
  file_size bigint NOT NULL,
  checksum varchar(64),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_files_execution_idx ON report_files (report_execution_id);
