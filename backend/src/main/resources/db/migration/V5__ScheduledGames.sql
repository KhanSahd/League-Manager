-- Composite targets let PostgreSQL enforce league boundaries on every write.
ALTER TABLE season ADD CONSTRAINT uk_season_league_id UNIQUE (league_id, id);
ALTER TABLE team ADD CONSTRAINT uk_team_league_id UNIQUE (league_id, id);

CREATE TABLE game (
    id UUID PRIMARY KEY,
    league_id UUID NOT NULL REFERENCES league(id),
    season_id UUID NOT NULL,
    home_team_id UUID NOT NULL,
    away_team_id UUID NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    time_zone VARCHAR(64) NOT NULL CHECK (btrim(time_zone) <> ''),
    venue VARCHAR(255) NOT NULL CHECK (btrim(venue) <> ''),
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED')),
    revision BIGINT NOT NULL DEFAULT 0,
    request_id UUID NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_game_request UNIQUE (league_id, request_id),
    CONSTRAINT ck_game_opponents CHECK (home_team_id <> away_team_id),
    CONSTRAINT fk_game_season FOREIGN KEY (league_id, season_id) REFERENCES season(league_id, id),
    CONSTRAINT fk_game_home FOREIGN KEY (league_id, home_team_id) REFERENCES team(league_id, id),
    CONSTRAINT fk_game_away FOREIGN KEY (league_id, away_team_id) REFERENCES team(league_id, id)
);

CREATE INDEX ix_game_schedule ON game (league_id, season_id, starts_at, id);
