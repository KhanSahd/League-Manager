ALTER TABLE season ADD COLUMN intake_key UUID UNIQUE,
                   ADD COLUMN intake_revision INTEGER NOT NULL DEFAULT 0,
                   ADD COLUMN intake_deadline TIMESTAMPTZ;

CREATE TABLE team_limit (
    season_id UUID NOT NULL,
    team_id UUID NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    PRIMARY KEY (season_id, team_id),
    FOREIGN KEY (season_id, team_id) REFERENCES season_team(season_id, team_id) ON DELETE CASCADE
);

-- Numbers are assigned after locking the season, independently of device clocks.
CREATE TABLE season_application (
    id UUID PRIMARY KEY,
    sequence_no BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    season_id UUID NOT NULL REFERENCES season(id) ON DELETE CASCADE,
    applicant UUID NOT NULL REFERENCES users(id),
    team_id UUID NOT NULL,
    team_name TEXT NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    position VARCHAR(50) NOT NULL,
    rule_revision INTEGER NOT NULL,
    accepted_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
    revision INTEGER NOT NULL DEFAULT 0,
    decided_by UUID REFERENCES users(id),
    decided_at TIMESTAMPTZ,
    player_id UUID,
    UNIQUE (season_id, applicant),
    CHECK ((status='APPROVED')=(player_id IS NOT NULL))
);
CREATE INDEX ix_application_queue ON season_application(season_id,team_id,sequence_no) WHERE status='PENDING';
CREATE INDEX ix_my_applications ON season_application(applicant,sequence_no);
CREATE UNIQUE INDEX uk_player_league_account ON player(league_id,user_id) WHERE user_id IS NOT NULL;
