CREATE TABLE evidence(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),object_key TEXT NOT NULL UNIQUE,filename TEXT NOT NULL,content_type TEXT NOT NULL,hash TEXT NOT NULL,model_id TEXT REFERENCES models(id),battery_id TEXT REFERENCES batteries(id),classification TEXT NOT NULL,verification TEXT NOT NULL DEFAULT 'supplier-provided',version TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE access_grants(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),request_id TEXT NOT NULL REFERENCES access_requests(id),requester TEXT NOT NULL,purpose TEXT NOT NULL,fields TEXT NOT NULL,expires_at TEXT NOT NULL,verified_by TEXT NOT NULL,revoked_at TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX grants_request ON access_grants(org_id,requester);
CREATE TABLE invitations(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),email TEXT NOT NULL,role TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL,accepted_at TEXT);
CREATE TABLE model_versions(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,model_id TEXT NOT NULL REFERENCES models(id),version INTEGER NOT NULL,data TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(model_id,version));
CREATE INDEX evidence_org ON evidence(org_id);
CREATE INDEX audit_org ON audit(org_id,created_at);
CREATE TRIGGER immutable_revision_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'Immutable revision'); END;
CREATE TABLE restricted_values(id TEXT PRIMARY KEY,org_id TEXT NOT NULL REFERENCES organizations(id),model_id TEXT NOT NULL REFERENCES models(id),field TEXT NOT NULL,value TEXT NOT NULL,UNIQUE(model_id,field));
