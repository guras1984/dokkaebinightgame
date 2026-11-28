-- cloud saves: only the Google account number (sub) is kept — no e-mail, no name
CREATE TABLE IF NOT EXISTS users    (uid TEXT PRIMARY KEY, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS saves    (uid TEXT NOT NULL, game TEXT NOT NULL, data TEXT NOT NULL, summary TEXT, updated INTEGER NOT NULL, PRIMARY KEY (uid, game));
CREATE INDEX IF NOT EXISTS sessions_uid ON sessions (uid);
