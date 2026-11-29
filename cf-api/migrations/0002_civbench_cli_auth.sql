-- CivBench CLI token auth & account role support on existing admins table
-- 为原有 admins 表增加角色字段（默认 admin，支持新增 tester）并建立可吊销 CLI Token 表。

ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'tester'));

CREATE TABLE IF NOT EXISTS cli_tokens (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'civbench-cli',
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL DEFAULT '["civbench:run"]',
  expires_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cli_tokens_admin_id ON cli_tokens(admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cli_tokens_expires_at ON cli_tokens(expires_at);
