ALTER TABLE invites ADD COLUMN packet_feature TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN director_note TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS lookbook_reads (
  id TEXT PRIMARY KEY,
  lookbook TEXT NOT NULL,
  email TEXT NOT NULL,
  first TEXT NOT NULL DEFAULT '',
  last TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'invite',
  invite TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  furthest_section INTEGER NOT NULL DEFAULT 0,
  total_sections INTEGER NOT NULL DEFAULT 0,
  active_sec REAL NOT NULL DEFAULT 0,
  sections_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS lookbook_reads_slug ON lookbook_reads(lookbook, updated DESC);
CREATE INDEX IF NOT EXISTS lookbook_reads_email ON lookbook_reads(email, updated DESC);
