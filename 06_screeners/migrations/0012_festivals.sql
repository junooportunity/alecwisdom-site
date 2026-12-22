CREATE TABLE IF NOT EXISTS festivals (
  id TEXT PRIMARY KEY,
  film TEXT NOT NULL DEFAULT 'an-unsaying',
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  deadline TEXT NOT NULL,
  deadline_tier TEXT NOT NULL DEFAULT 'Regular',
  event_dates TEXT NOT NULL DEFAULT '',
  fee INTEGER NOT NULL DEFAULT 0,
  oscar INTEGER NOT NULL DEFAULT 0,
  premiere TEXT NOT NULL DEFAULT 'None',
  status TEXT NOT NULL DEFAULT 'target',
  url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_festivals_film_deadline ON festivals(film, deadline);

INSERT OR IGNORE INTO festivals (id, film, name, location, deadline, deadline_tier, event_dates, fee, oscar, premiere, status, url, notes, updated) VALUES
('noff-2027', 'an-unsaying', 'New Orleans Film Festival', 'New Orleans, LA', '2026-12-18', 'Early Bird', 'Oct 21-26, 2027', 45, 1, 'None', 'skip', 'https://filmfreeway.com/NewOrleansFilmFestival', 'Skipped Dec 18, 2026 (taste fit / saving budget for stronger targets).', 1797626420000),
('palm-springs-2027', 'an-unsaying', 'Palm Springs Int''l ShortFest', 'Palm Springs, CA', '2026-12-31', 'Regular', 'Jun 22-28, 2027', 60, 1, 'None', 'target', 'https://filmfreeway.com/PalmSpringsInternationalShortFest', 'Late deadline Feb 7, 2027 ($70). Top North American shorts market for reps, BAFTA and Oscar qualifying.', 1797600000000),
('deadcenter-2027', 'an-unsaying', 'deadCenter Film Festival', 'Oklahoma City, OK', '2027-01-02', 'Regular', 'Jun 2027', 50, 1, 'OK Premiere', 'target', 'https://filmfreeway.com/deadCenterFilmFestival', 'Final deadline Feb 6, 2027. 3 hours from Fort Worth, strong Red River qualifier.', 1797600000000),
('diff-2027', 'an-unsaying', 'Dallas Int''l Film Festival (DIFF)', 'Dallas, TX', '2027-01-15', 'Regular', 'Apr 22-29, 2027', 70, 1, 'None', 'target', 'https://filmfreeway.com/DallasInternationalFilmFestival', 'Late Feb 5, Final Mar 3, Notification ~Apr 3. Oscar-qualifying DFW hometown festival.', 1797624200000),
('oak-cliff-2027', 'an-unsaying', 'Oak Cliff Film Festival', 'Dallas, TX', '2027-01-25', 'Early', 'Jun 24-27, 2027', 40, 0, 'DFW Pref', 'target', 'https://filmfreeway.com/OakCliffFilmFestival', 'Texas Theatre cinephile audience in Dallas.', 1797600000000),
('tribeca-2027', 'an-unsaying', 'Tribeca Festival', 'New York, NY', '2027-02-03', 'Final', 'Jun 3-12, 2027', 80, 1, 'NY Premiere', 'target', 'https://filmfreeway.com/TribecaFestival', 'Top Spring/Summer US launchpad.', 1797600000000),
('locarno-2027', 'an-unsaying', 'Locarno (Pardi di Domani)', 'Locarno, CH', '2027-02-18', 'Early', 'Aug 2027', 45, 1, 'World / Int''l', 'target', 'https://www.locarnofestival.ch/', 'CHF 40 Early / 60 Reg (Apr 8). Strongest European aesthetic match for austere 2.35:1 cinema.', 1797600000000),
('cannes-2027', 'an-unsaying', 'Cannes Short Film Competition', 'Cannes, FR', '2027-03-01', 'Official', 'May 2027', 0, 1, 'World / Int''l', 'target', 'https://www.festival-cannes.com/', 'Free submission, upload closes Mar 8. Fits strict 15-min cap.', 1797600000000),
('cannes-semaine-2027', 'an-unsaying', 'Cannes Critics'' Week', 'Cannes, FR', '2027-03-08', 'Final', 'May 2027', 28, 0, 'Int''l', 'target', 'https://www.semainedelacritique.com/', 'Auteur discovery sidebar (~EUR 25).', 1797600000000),
('santa-fe-2027', 'an-unsaying', 'Santa Fe Int''l Film Festival', 'Santa Fe, NM', '2027-03-15', 'Early', 'Oct 13-18, 2027', 45, 1, 'NM Premiere', 'target', 'https://filmfreeway.com/SantaFeInternationalFilmFestival', 'Southwest aesthetic bullseye, Oscar-qualifying.', 1797600000000),
('austin-2027', 'an-unsaying', 'Austin Film Festival', 'Austin, TX', '2027-03-19', 'Early', 'Oct 14-21, 2027', 55, 1, 'TX Pref', 'target', 'https://filmfreeway.com/AustinFilmFestival', 'Flagship Texas writer/director festival, Regular deadline May 12.', 1797600000000),
('afi-fest-2027', 'an-unsaying', 'AFI FEST', 'Los Angeles, CA', '2027-04-01', 'Early', 'Oct 2027', 50, 1, 'None', 'target', 'https://filmfreeway.com/AFIFEST', 'Zero premiere lock, direct LA rep and awards-season visibility.', 1797600000000),
('tiff-2027', 'an-unsaying', 'TIFF (Toronto)', 'Toronto, ON', '2027-04-15', 'Early', 'Sep 2027', 60, 1, 'World / NA', 'target', 'https://filmfreeway.com/TIFF', 'Fall North American prestige launchpad (~CAD 75).', 1797600000000),
('lone-star-2027', 'an-unsaying', 'Lone Star Film Festival', 'Fort Worth, TX', '2027-04-15', 'Early', 'Nov 2027', 35, 0, 'DFW Weighted', 'target', 'https://filmfreeway.com/LoneStarFilmFestival', 'Hometown Fort Worth homecoming (Modern Art Museum).', 1797600000000),
('indie-memphis-2027', 'an-unsaying', 'Indie Memphis', 'Memphis, TN', '2027-05-01', 'Early', 'Nov 2027', 35, 0, 'Memphis Premiere', 'target', 'https://filmfreeway.com/IndieMemphisFilmFestival', 'Deeply cinephile Southern indie tastemaker.', 1797600000000),
('nashville-2027', 'an-unsaying', 'Nashville Film Festival', 'Nashville, TN', '2027-05-12', 'Early', 'Sep 23-29, 2027', 55, 1, 'Flexible', 'target', 'https://filmfreeway.com/NashvilleFilmFestival', 'Clean Fall Southern Oscar-qualifier.', 1797600000000),
('telluride-2027', 'an-unsaying', 'Telluride Film Festival', 'Telluride, CO', '2027-07-01', 'Final', 'Sep 2027', 45, 0, 'Offline Only', 'target', 'https://www.telluridefilmfestival.org/', 'Submissions open Apr 15. Unbeatable cinephile prestige, no public online release.', 1797600000000),
('clermont-2028', 'an-unsaying', 'Clermont-Ferrand (2028)', 'Clermont-Ferrand, FR', '2027-07-15', 'Early', 'Jan/Feb 2028', 15, 1, 'None', 'target', 'https://www.shortfilmwire.com/', 'World''s premier shorts market (~EUR 13).', 1797600000000);
