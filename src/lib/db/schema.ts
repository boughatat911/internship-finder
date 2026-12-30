export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, domain TEXT UNIQUE, website TEXT, careers_url TEXT, linkedin_url TEXT, linkedin_verified INTEGER NOT NULL DEFAULT 0,
  country TEXT, city TEXT, region TEXT NOT NULL DEFAULT 'Unknown', remote INTEGER NOT NULL DEFAULT 0, size INTEGER,
  description TEXT, skills TEXT NOT NULL DEFAULT '[]', spontaneous_url TEXT, interns_url TEXT, discovered_via TEXT,
  score INTEGER NOT NULL DEFAULT 0, score_detail TEXT NOT NULL DEFAULT '{}', track TEXT NOT NULL DEFAULT 'backend',
  verification TEXT NOT NULL DEFAULT 'unverified', last_verified TEXT, duplicate_of TEXT
);
CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, title TEXT NOT NULL, type TEXT NOT NULL,
  url TEXT NOT NULL, country TEXT, location TEXT, remote INTEGER NOT NULL DEFAULT 0, skills TEXT NOT NULL DEFAULT '[]', start_date TEXT, months TEXT,
  deadline TEXT, paid TEXT, level TEXT, note TEXT, warnings TEXT NOT NULL DEFAULT '[]', posted TEXT, source_url TEXT NOT NULL, snippet TEXT,
  verification TEXT NOT NULL, last_verified TEXT, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, kind TEXT NOT NULL, role TEXT NOT NULL,
  name TEXT, title TEXT, email TEXT, linkedin_url TEXT, country TEXT, city TEXT, source_url TEXT NOT NULL, snippet TEXT,
  verification TEXT NOT NULL, last_verified TEXT
);
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, url TEXT NOT NULL, label TEXT NOT NULL, snippet TEXT, checked_at TEXT NOT NULL
);
-- Everything below belongs to the user. The pipeline never updates these rows.
CREATE TABLE IF NOT EXISTS applications (
  company_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'Not contacted', favorite INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '',
  contacted_at TEXT, follow_up_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS messages (
  company_id TEXT NOT NULL, type TEXT NOT NULL, lang TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, origin TEXT NOT NULL DEFAULT 'user', updated_at TEXT NOT NULL,
  PRIMARY KEY (company_id, type, lang)
);
CREATE TABLE IF NOT EXISTS duplicate_reviews ( a TEXT NOT NULL, b TEXT NOT NULL, reason TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', PRIMARY KEY (a, b) );
CREATE TABLE IF NOT EXISTS pipeline_runs ( id INTEGER PRIMARY KEY AUTOINCREMENT, started_at TEXT, finished_at TEXT, summary TEXT );
CREATE INDEX IF NOT EXISTS idx_opp_company ON opportunities(company_id);
CREATE INDEX IF NOT EXISTS idx_contact_company ON contacts(company_id);
`;
