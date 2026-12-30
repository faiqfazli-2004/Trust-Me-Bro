PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value)));
CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS people (
 id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('judge','host','participant')),
 topic INTEGER UNIQUE REFERENCES topics(id) ON DELETE SET NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 CHECK(role='participant' OR topic IS NULL)
);
CREATE TABLE IF NOT EXISTS accounts (
 id TEXT PRIMARY KEY, person TEXT UNIQUE REFERENCES people(id) ON DELETE CASCADE,
 secret TEXT, disabled INTEGER NOT NULL DEFAULT 0, last INTEGER,
 CHECK((person IS NULL AND id IN ('OWNER','FAMILY')) OR (person IS NOT NULL AND id=person))
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL, tv INTEGER DEFAULT 0, voter TEXT UNIQUE, nick TEXT, avatar INTEGER
);
CREATE INDEX IF NOT EXISTS active_session ON sessions(account,expires);
CREATE TABLE IF NOT EXISTS passes (hash TEXT PRIMARY KEY, used INTEGER);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY, name TEXT, kind TEXT, size INTEGER);
CREATE TABLE IF NOT EXISTS files (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, name TEXT, format TEXT, size INTEGER,
 time INTEGER, status TEXT, pages INTEGER, warning TEXT, active INTEGER DEFAULT 0, width REAL, height REAL
);
CREATE UNIQUE INDEX IF NOT EXISTS active_deck ON files(owner) WHERE active=1;
CREATE INDEX IF NOT EXISTS file_history ON files(owner,time);
CREATE TABLE IF NOT EXISTS marks(
 person TEXT REFERENCES people(id), judge TEXT REFERENCES people(id), scores TEXT, comment TEXT, confirmed INTEGER, changed INTEGER,
 PRIMARY KEY(person,judge)
);
CREATE TABLE IF NOT EXISTS penalties(person TEXT PRIMARY KEY REFERENCES people(id), data TEXT);
CREATE TABLE IF NOT EXISTS votes(round TEXT, voter TEXT, choice TEXT NOT NULL, PRIMARY KEY(round,voter), CHECK(voter!=choice));
CREATE TABLE IF NOT EXISTS taps(time INTEGER, counts TEXT);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, time INTEGER, actor TEXT, action TEXT, target TEXT);
PRAGMA user_version=1;
