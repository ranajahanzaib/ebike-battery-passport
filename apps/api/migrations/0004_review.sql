CREATE TABLE publication_reviews(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),battery_id TEXT NOT NULL REFERENCES batteries(id),content_hash TEXT NOT NULL,reviewer TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(battery_id,content_hash));
CREATE TABLE rate_windows(key TEXT PRIMARY KEY,count INTEGER NOT NULL,window INTEGER NOT NULL);
