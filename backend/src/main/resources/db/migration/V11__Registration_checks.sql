-- Rules are immutable. A fee-only edit preserves the current waiver version.
CREATE TABLE registration_rule (
    season_id UUID NOT NULL REFERENCES season(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    fee INTEGER NOT NULL CHECK (fee BETWEEN 0 AND 99999999),
    currency TEXT NOT NULL CHECK (currency IN ('CAD','USD')),
    waiver_version INTEGER NOT NULL CHECK (waiver_version BETWEEN 0 AND revision),
    wording TEXT NOT NULL CHECK (length(wording) <= 12000),
    actor_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (season_id, revision)
);

-- A transfer replaces the roster entry, never the player's season history.
CREATE TABLE registration_event (
    id UUID PRIMARY KEY,
    season_id UUID NOT NULL REFERENCES season(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    entry_id UUID NOT NULL,
    actor_id UUID NOT NULL REFERENCES users(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    rule_revision INTEGER NOT NULL CHECK (rule_revision >= 0),
    kind TEXT NOT NULL CHECK (kind IN ('HOLD','RELEASE','ACCEPT','REVOKE','PAYMENT','REFUND','WAIVE','RESTORE')),
    amount INTEGER NOT NULL DEFAULT 0 CHECK (amount BETWEEN 0 AND 99999999),
    detail VARCHAR(160) NOT NULL,
    signed_on DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(season_id,player_id,revision),
    CHECK ((kind IN ('PAYMENT','REFUND')) = (amount > 0)),
    CHECK ((kind='ACCEPT') = (signed_on IS NOT NULL))
);
