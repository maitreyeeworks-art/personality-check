CREATE TABLE IF NOT EXISTS respondents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deletion_requested_at TEXT
);

CREATE TABLE IF NOT EXISTS responses (
  respondent_id TEXT NOT NULL REFERENCES respondents(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  answer INTEGER NOT NULL,
  PRIMARY KEY (respondent_id, question_id)
);

CREATE TABLE IF NOT EXISTS results (
  respondent_id TEXT PRIMARY KEY REFERENCES respondents(id) ON DELETE CASCADE,
  scores_json TEXT NOT NULL,
  primary_role TEXT NOT NULL,
  complexity_level TEXT NOT NULL,
  scoring_version INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_respondents_created_at ON respondents(created_at);
CREATE INDEX IF NOT EXISTS idx_respondents_name ON respondents(name);
