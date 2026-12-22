ALTER TABLE site_visits ADD COLUMN site TEXT NOT NULL DEFAULT 'alecwisdom.com';
ALTER TABLE site_campaigns ADD COLUMN site TEXT NOT NULL DEFAULT 'alecwisdom.com';
CREATE INDEX IF NOT EXISTS site_visits_site_started ON site_visits(site, started DESC);
CREATE INDEX IF NOT EXISTS site_campaigns_site ON site_campaigns(site, created DESC);
