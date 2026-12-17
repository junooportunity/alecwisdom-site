ALTER TABLE site_visits ADD COLUMN campaign TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS site_visits_campaign ON site_visits(campaign, started DESC);

CREATE TABLE IF NOT EXISTS site_requests (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  project TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  campaign TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','invited','replied','archived')),
  invite_url TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS site_requests_created ON site_requests(created DESC);
CREATE INDEX IF NOT EXISTS site_requests_status ON site_requests(status, created DESC);

CREATE TABLE IF NOT EXISTS site_campaigns (
  slug TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '/an-unsaying',
  notify INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  last_notified INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS scripts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT 'Feature Screenplay',
  r2_key TEXT NOT NULL DEFAULT '',
  pages INTEGER NOT NULL DEFAULT 0,
  size INTEGER NOT NULL DEFAULT 0,
  uploaded INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'invite' CHECK(mode IN ('invite','link'))
);
INSERT OR IGNORE INTO scripts (slug, title, subtitle) VALUES
  ('knox-city', 'Knox City', 'Feature Screenplay'),
  ('jewel-of-the-silent-plain', 'Jewel of the Silent Plain', 'Feature Screenplay'),
  ('groundwater', 'Groundwater', 'Feature Screenplay');

CREATE TABLE IF NOT EXISTS script_invites (
  id TEXT PRIMARY KEY,
  script TEXT NOT NULL REFERENCES scripts(slug) ON DELETE CASCADE,
  email TEXT,
  first TEXT,
  last TEXT,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  revoked INTEGER,
  watermark INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS script_invites_lookup ON script_invites(script, email, created DESC);

CREATE TABLE IF NOT EXISTS script_readers (
  id TEXT PRIMARY KEY,
  script TEXT NOT NULL REFERENCES scripts(slug) ON DELETE CASCADE,
  email TEXT NOT NULL,
  first TEXT NOT NULL,
  last TEXT NOT NULL,
  invite TEXT NOT NULL REFERENCES script_invites(id) ON DELETE CASCADE,
  verified INTEGER NOT NULL,
  accessed INTEGER NOT NULL,
  last_page INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  blocked INTEGER,
  UNIQUE(script, email)
);
CREATE INDEX IF NOT EXISTS script_readers_invite ON script_readers(invite);

CREATE TABLE IF NOT EXISTS script_reads (
  id TEXT PRIMARY KEY,
  reader TEXT NOT NULL REFERENCES script_readers(id) ON DELETE CASCADE,
  script TEXT NOT NULL REFERENCES scripts(slug) ON DELETE CASCADE,
  invite TEXT NOT NULL REFERENCES script_invites(id) ON DELETE CASCADE,
  device TEXT NOT NULL,
  browser TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  last_page INTEGER NOT NULL DEFAULT 1,
  furthest_page INTEGER NOT NULL DEFAULT 1,
  active_sec REAL NOT NULL DEFAULT 0,
  pages_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS script_reads_reader ON script_reads(reader, updated DESC);
CREATE INDEX IF NOT EXISTS script_reads_script ON script_reads(script, updated DESC);
