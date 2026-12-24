CREATE TABLE season_team (
    league_id UUID NOT NULL,
    season_id UUID NOT NULL,
    team_id UUID NOT NULL,
    PRIMARY KEY (season_id, team_id),
    FOREIGN KEY (league_id, season_id) REFERENCES season(league_id, id) ON DELETE CASCADE,
    FOREIGN KEY (league_id, team_id) REFERENCES team(league_id, id) ON DELETE CASCADE
);
CREATE INDEX ix_season_team_league ON season_team(league_id, team_id);

-- The pre-V12 standings listed every league team, even with zero games.
INSERT INTO season_team (league_id, season_id, team_id)
SELECT s.league_id, s.id, t.id FROM season s JOIN team t ON t.league_id=s.league_id;

ALTER TABLE game ADD CONSTRAINT fk_home_entry FOREIGN KEY (season_id,home_team_id)
    REFERENCES season_team(season_id,team_id);
ALTER TABLE game ADD CONSTRAINT fk_away_entry FOREIGN KEY (season_id,away_team_id)
    REFERENCES season_team(season_id,team_id);
ALTER TABLE roster_entry ADD CONSTRAINT fk_roster_participant FOREIGN KEY (season_id,team_id)
    REFERENCES season_team(season_id,team_id);
