-- All seasons start private. A revoked key is never reused.
ALTER TABLE season ADD COLUMN publication_key UUID UNIQUE,
                   ADD COLUMN publication_revision BIGINT NOT NULL DEFAULT 0;
