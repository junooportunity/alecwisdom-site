PRAGMA foreign_keys = ON;
CREATE TABLE films (
 slug TEXT PRIMARY KEY,title TEXT NOT NULL,seconds REAL NOT NULL CHECK(seconds>0),
 media TEXT NOT NULL,captions TEXT,mode TEXT NOT NULL DEFAULT 'invite' CHECK(mode IN ('invite','link'))
);
INSERT INTO films VALUES('an-unsaying','An Unsaying',510,'an-unsaying/screener.mp4',NULL,'invite');
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1),alerts INTEGER NOT NULL DEFAULT 0);
INSERT INTO settings(id) VALUES(1);
CREATE TABLE invites (
 id TEXT PRIMARY KEY, film TEXT NOT NULL REFERENCES films(slug), email TEXT, first TEXT,last TEXT,
 label TEXT NOT NULL,category TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL, expires INTEGER NOT NULL, revoked INTEGER, max_views INTEGER, alerts INTEGER
);
CREATE INDEX addresses ON invites(film,email,created DESC);
CREATE TABLE viewers (
 id TEXT PRIMARY KEY,film TEXT NOT NULL REFERENCES films(slug),email TEXT NOT NULL,
 first TEXT NOT NULL,last TEXT NOT NULL,invite TEXT NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
 verified INTEGER NOT NULL,accessed INTEGER NOT NULL,position REAL NOT NULL DEFAULT 0,
 notes TEXT NOT NULL DEFAULT '',blocked INTEGER,UNIQUE(film,email)
);
CREATE INDEX viewer_invite ON viewers(invite);
CREATE INDEX viewer_age ON viewers(accessed);
CREATE TABLE codes (
 key TEXT PRIMARY KEY, digest TEXT NOT NULL, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE limits (key TEXT PRIMARY KEY,expires INTEGER NOT NULL,n INTEGER NOT NULL);
CREATE TABLE sessions (
 id TEXT PRIMARY KEY,scope TEXT NOT NULL,email TEXT NOT NULL,viewer TEXT REFERENCES viewers(id) ON DELETE CASCADE,
 invite TEXT REFERENCES invites(id) ON DELETE CASCADE,expires INTEGER NOT NULL
);
CREATE INDEX session_owner ON sessions(viewer);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE plays (
 id TEXT PRIMARY KEY, viewer TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
 invite TEXT NOT NULL REFERENCES invites(id) ON DELETE CASCADE, session TEXT NOT NULL,
 device TEXT NOT NULL,browser TEXT NOT NULL,created INTEGER NOT NULL,started INTEGER,
 updated INTEGER NOT NULL,position REAL NOT NULL, furthest REAL NOT NULL DEFAULT 0,
 active REAL NOT NULL DEFAULT 0, intervals TEXT NOT NULL DEFAULT '[]', covered REAL NOT NULL DEFAULT 0,
 seq INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'ready',completed INTEGER
);
CREATE INDEX play_owner ON plays(viewer,started);
CREATE INDEX play_access ON plays(invite,viewer,created);
CREATE INDEX play_time ON plays(updated);
CREATE TABLE events(
 play TEXT NOT NULL REFERENCES plays(id) ON DELETE CASCADE, seq INTEGER NOT NULL,
 kind TEXT NOT NULL,at INTEGER NOT NULL,position REAL NOT NULL,from_pos REAL,detail TEXT,PRIMARY KEY(play,seq)
);
CREATE TABLE notices (
 viewer TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,kind TEXT NOT NULL,
 occurrence TEXT NOT NULL,at INTEGER NOT NULL, PRIMARY KEY(viewer,kind,occurrence)
);
