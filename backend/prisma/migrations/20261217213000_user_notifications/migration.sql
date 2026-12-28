CREATE TABLE IF NOT EXISTS user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES companies(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  event_type varchar(80) NOT NULL,
  category varchar(40) NOT NULL,
  title varchar(200) NOT NULL,
  message text NOT NULL,
  source_module varchar(40) NOT NULL,
  entity_type varchar(80),
  entity_id uuid,
  priority varchar(20) NOT NULL DEFAULT 'normal',
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  source_audit_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_audit_recipient_uidx
  ON user_notifications (source_audit_id, recipient_user_id)
  WHERE source_audit_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_notifications_recipient_created_idx
  ON user_notifications (recipient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS user_notifications_recipient_read_idx
  ON user_notifications (recipient_user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS user_notifications_company_idx
  ON user_notifications (company_id, created_at DESC);
