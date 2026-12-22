CREATE TABLE IF NOT EXISTS personal_secrets (
  key TEXT PRIMARY KEY,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  updated INTEGER NOT NULL
);
