CREATE TABLE IF NOT EXISTS site_visits (
  id TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  started INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  path TEXT NOT NULL,
  referrer_host TEXT NOT NULL DEFAULT '',
  referrer_path TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  active_sec REAL NOT NULL DEFAULT 0,
  scenes TEXT NOT NULL DEFAULT '[]',
  last_scene TEXT NOT NULL DEFAULT '',
  max_depth REAL NOT NULL DEFAULT 0,
  actions INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS site_visits_started ON site_visits(started DESC);
CREATE INDEX IF NOT EXISTS site_visits_path ON site_visits(path, started DESC);
CREATE INDEX IF NOT EXISTS site_visits_visitor ON site_visits(visitor, started DESC);

CREATE TABLE IF NOT EXISTS site_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit TEXT NOT NULL REFERENCES site_visits(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  path TEXT NOT NULL,
  kind TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  value REAL
);
CREATE INDEX IF NOT EXISTS site_events_at ON site_events(at DESC);
CREATE INDEX IF NOT EXISTS site_events_visit ON site_events(visit, at ASC);
CREATE INDEX IF NOT EXISTS site_events_kind ON site_events(kind, at DESC);

CREATE TABLE IF NOT EXISTS site_video (
  id TEXT PRIMARY KEY,
  visit TEXT NOT NULL REFERENCES site_visits(id) ON DELETE CASCADE,
  video_key TEXT NOT NULL,
  duration REAL NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  position REAL NOT NULL DEFAULT 0,
  furthest REAL NOT NULL DEFAULT 0,
  active REAL NOT NULL DEFAULT 0,
  intervals TEXT NOT NULL DEFAULT '[]',
  covered REAL NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'ready'
);
CREATE INDEX IF NOT EXISTS site_video_key ON site_video(video_key, updated DESC);
CREATE INDEX IF NOT EXISTS site_video_visit ON site_video(visit);
