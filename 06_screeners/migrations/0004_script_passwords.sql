ALTER TABLE scripts ADD COLUMN password_hash TEXT;

INSERT OR IGNORE INTO scripts (slug, title, subtitle) VALUES
  ('jewel-pitch-deck', 'Jewel of the Silent Plain', 'Pitch Deck');
