-- Abort on ambiguous historical placements rather than silently choosing a team.
CREATE UNIQUE INDEX uk_roster_season_player ON roster_entry(season_id, player_id);

-- A request is also the ID of the resulting placement. Keep the receipt when
-- the placement is removed so that a late retry cannot undo a subsequent move.
CREATE TABLE roster_registration (
    id UUID PRIMARY KEY,
    season_id UUID NOT NULL REFERENCES season(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL CHECK (kind IN ('NEW','RETURNING','TRANSFER')),
    team_id UUID NOT NULL,
    team_name TEXT NOT NULL,
    jersey_number INTEGER,
    position VARCHAR(50),
    previous_entry_id UUID,
    previous_team_id UUID,
    previous_team_name TEXT,
    previous_jersey INTEGER,
    previous_position VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((kind='TRANSFER') = (previous_entry_id IS NOT NULL))
);
CREATE INDEX ix_registration_player ON roster_registration(player_id, season_id, created_at);
