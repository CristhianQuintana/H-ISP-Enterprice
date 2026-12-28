-- Centro de actividad: programaciones, destinatarios, canales y entregas.

CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  title varchar(200) NOT NULL,
  description text,
  category varchar(40) NOT NULL DEFAULT 'MANUAL',
  priority varchar(20) NOT NULL DEFAULT 'NORMAL',
  start_at timestamptz NOT NULL,
  all_day boolean NOT NULL DEFAULT false,
  timezone varchar(64) NOT NULL DEFAULT 'America/Lima',
  recurrence_rule varchar(40) NOT NULL DEFAULT 'NONE',
  recurrence_until date,
  responsible_area_id uuid REFERENCES company_areas(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  responsible_area_label varchar(120),
  audience_type varchar(20) NOT NULL DEFAULT 'STAFF',
  recipient_mode varchar(20) NOT NULL DEFAULT 'INDIVIDUAL',
  segment_resolution varchar(20) NOT NULL DEFAULT 'FIXED',
  source_type varchar(20) NOT NULL DEFAULT 'MANUAL',
  source_module varchar(40),
  source_record_id uuid,
  source_record_label varchar(200),
  source_scope varchar(20) NOT NULL DEFAULT 'NONE',
  source_filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  recipient_filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status varchar(20) NOT NULL DEFAULT 'PENDING',
  email_subject varchar(250),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  updated_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS activities_company_start_idx ON activities (company_id, start_at);
CREATE INDEX IF NOT EXISTS activities_company_status_idx ON activities (company_id, status);
CREATE INDEX IF NOT EXISTS activities_category_idx ON activities (category);
CREATE INDEX IF NOT EXISTS activities_deleted_at_idx ON activities (deleted_at);

CREATE TABLE IF NOT EXISTS activity_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  recipient_type varchar(20) NOT NULL,
  recipient_id uuid,
  display_name varchar(200) NOT NULL,
  email varchar(254),
  role_label varchar(120),
  area_label varchar(120),
  delivery_status varchar(20) NOT NULL DEFAULT 'PENDING',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_recipients_activity_idx ON activity_recipients (activity_id);
CREATE INDEX IF NOT EXISTS activity_recipients_lookup_idx ON activity_recipients (recipient_type, recipient_id);

CREATE TABLE IF NOT EXISTS activity_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  target_type varchar(20) NOT NULL,
  module varchar(40),
  scope_type varchar(20) NOT NULL,
  filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_segments_activity_idx ON activity_segments (activity_id);

CREATE TABLE IF NOT EXISTS activity_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  channel_type varchar(20) NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  configuration_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_channels_unique UNIQUE (activity_id, channel_type)
);

CREATE TABLE IF NOT EXISTS activity_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  lead_minutes integer NOT NULL,
  scheduled_at timestamptz NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'SCHEDULED',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_reminders_activity_idx ON activity_reminders (activity_id);
CREATE INDEX IF NOT EXISTS activity_reminders_schedule_idx ON activity_reminders (status, scheduled_at);

CREATE TABLE IF NOT EXISTS activity_notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  recipient_id uuid REFERENCES activity_recipients(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  reminder_id uuid REFERENCES activity_reminders(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  channel varchar(20) NOT NULL,
  scheduled_at timestamptz NOT NULL,
  sent_at timestamptz,
  status varchar(20) NOT NULL DEFAULT 'SCHEDULED',
  attempts integer NOT NULL DEFAULT 0,
  error_message text,
  idempotency_key varchar(120) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_notification_deliveries_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS activity_deliveries_schedule_idx ON activity_notification_deliveries (status, scheduled_at);
CREATE INDEX IF NOT EXISTS activity_deliveries_activity_idx ON activity_notification_deliveries (activity_id);
