CREATE TABLE IF NOT EXISTS fin_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('cash','investment','retirement','debt','property')),
  institution TEXT NOT NULL DEFAULT '',
  balance REAL NOT NULL DEFAULT 0,
  apr REAL NOT NULL DEFAULT 0,
  credit_limit REAL NOT NULL DEFAULT 0,
  include_core INTEGER NOT NULL DEFAULT 1,
  sync_source TEXT NOT NULL DEFAULT 'manual',
  notes TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fin_snapshots (
  day TEXT PRIMARY KEY,
  cash REAL NOT NULL DEFAULT 0,
  investment REAL NOT NULL DEFAULT 0,
  retirement REAL NOT NULL DEFAULT 0,
  debt REAL NOT NULL DEFAULT 0,
  property REAL NOT NULL DEFAULT 0,
  core_nw REAL NOT NULL DEFAULT 0,
  combined_nw REAL NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fin_transactions (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  amount REAL NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('income','expense','transfer','debt_payment','investment')),
  entity TEXT NOT NULL DEFAULT 'personal' CHECK(entity IN ('personal','llc')),
  category TEXT NOT NULL DEFAULT 'General',
  merchant TEXT NOT NULL DEFAULT '',
  account TEXT NOT NULL DEFAULT '',
  deductible INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fin_tx_day ON fin_transactions(day DESC, created DESC);
CREATE INDEX IF NOT EXISTS fin_tx_entity ON fin_transactions(entity, day DESC);

CREATE TABLE IF NOT EXISTS fin_roadmap (
  id INTEGER PRIMARY KEY CHECK(id=1),
  current_age INTEGER NOT NULL DEFAULT 30,
  target_age INTEGER NOT NULL DEFAULT 40,
  debt_free_date TEXT NOT NULL DEFAULT '2028-01-14',
  cash_floor REAL NOT NULL DEFAULT 3224,
  emergency_target REAL NOT NULL DEFAULT 15000,
  net_paycheck REAL NOT NULL DEFAULT 2229,
  retirement_per_check REAL NOT NULL DEFAULT 230.08,
  debt_check_alloc REAL NOT NULL DEFAULT 1800,
  post_debt_alloc REAL NOT NULL DEFAULT 1350,
  off_check_voo REAL NOT NULL DEFAULT 500,
  annual_raise REAL NOT NULL DEFAULT 0.03,
  tax_rate REAL NOT NULL DEFAULT 0.28,
  monthly_burn REAL NOT NULL DEFAULT 2200,
  return_low REAL NOT NULL DEFAULT 0.05,
  return_base REAL NOT NULL DEFAULT 0.07,
  return_high REAL NOT NULL DEFAULT 0.09,
  updated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'binary' CHECK(kind IN ('binary','numeric')),
  unit TEXT NOT NULL DEFAULT '',
  target REAL NOT NULL DEFAULT 1,
  direction TEXT NOT NULL DEFAULT 'at_least' CHECK(direction IN ('at_least','at_most','track')),
  step REAL NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  value REAL NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  PRIMARY KEY(habit_id, day)
);
CREATE INDEX IF NOT EXISTS habit_logs_day ON habit_logs(day DESC);

CREATE TABLE IF NOT EXISTS daily_notes (
  day TEXT PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  mood INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  entry_time TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Journal #6 - 30 Years Old',
  doc_id TEXT NOT NULL DEFAULT '16P9-Xe1VC1QFTTzkiM-ASy4DHt4PQAffgelW01hztJA',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS journal_entries_day ON journal_entries(day DESC, created DESC);

INSERT OR IGNORE INTO fin_roadmap (id, updated) VALUES (1, 1797640000000);

INSERT OR IGNORE INTO fin_accounts (id,name,kind,institution,balance,apr,credit_limit,include_core,sync_source,notes,updated) VALUES
  ('acc_cash_main','Checking & Savings','cash','Primary Bank',11415.36,0.03,0,1,'manual','Hard floor $3,224 · Post-debt reserve target $15,000',1797640000000),
  ('acc_fid_voo','Taxable VOO / SPAXX','investment','Fidelity',1.05,0,0,1,'manual','Off-check $500 VOO · Post-debt $1,350 + $500 cadence',1797640000000),
  ('acc_alpaca','Alpaca Brokerage','investment','Alpaca',0,0,0,1,'alpaca','Live synced via Alpaca API',1797640000000),
  ('acc_403b','403(b) + Employer Match','retirement','Fidelity',704.44,0,0,1,'manual','$230.08/check total ($115.04 + $115.04 match)',1797640000000),
  ('acc_chase_3003','Chase 3003','debt','Chase',929.85,27.99,0,1,'manual','Priority 1 payoff',1797640000000),
  ('acc_chase_3842','Chase 3842','debt','Chase',6642.18,27.24,0,1,'manual','Priority 2 payoff',1797640000000),
  ('acc_citi_7994','Citi 7994 (0% BT)','debt','Citi',0,0,2000,1,'manual','0% promotional bridge',1797640000000),
  ('acc_property','Gear & Personal Property','property','Monos Pros Monon',30000,0,0,0,'manual','Resale estimate (excluded from core NW)',1797640000000);

INSERT OR IGNORE INTO fin_snapshots (day,cash,investment,retirement,debt,property,core_nw,combined_nw,updated) VALUES
  ('2026-08-26',11415.36,1.05,704.44,7572.03,30000,4548.82,34548.82,1787760000000);

INSERT OR IGNORE INTO habits (id,name,kind,unit,target,direction,step,sort_order,active,created) VALUES
  ('hab_wake','Wake 4:30 AM','binary','',1,'at_least',1,1,1,1797640000000),
  ('hab_workout','Workout','binary','',1,'at_least',1,2,1,1797640000000),
  ('hab_write','Write','binary','',1,'at_least',1,3,1,1797640000000),
  ('hab_read','Read','binary','',1,'at_least',1,4,1,1797640000000),
  ('hab_nospend','No-Spend Day','binary','',1,'at_least',1,5,1,1797640000000),
  ('hab_sleep','Good Sleep','binary','',1,'at_least',1,6,1,1797640000000),
  ('hab_caffeine','Caffeine','numeric','mg',400,'at_most',50,7,1,1797640000000),
  ('hab_pages','Pages Written','numeric','pp',3,'at_least',1,8,1,1797640000000),
  ('hab_deepwork','Deep Work','numeric','hrs',3,'at_least',0.5,9,1,1797640000000);
