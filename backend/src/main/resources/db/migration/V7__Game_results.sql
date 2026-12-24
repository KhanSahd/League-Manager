ALTER TABLE game DROP CONSTRAINT ck_game_status;
ALTER TABLE game
    ADD COLUMN home_score INTEGER,
    ADD COLUMN away_score INTEGER,
    ADD COLUMN correction_reason VARCHAR(255),
    ADD CONSTRAINT ck_game_status CHECK (
        (status = 'SCHEDULED' AND cancellation_reason IS NULL) OR
        (status = 'CANCELLED' AND cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '') OR
        (status = 'FINAL' AND cancellation_reason IS NULL)
    ),
    ADD CONSTRAINT ck_game_result CHECK (
        (status = 'FINAL' AND home_score IS NOT NULL AND away_score IS NOT NULL
            AND home_score >= 0 AND away_score >= 0 AND home_score <> away_score
            AND (correction_reason IS NULL OR btrim(correction_reason) <> '')) OR
        (status <> 'FINAL' AND home_score IS NULL AND away_score IS NULL AND correction_reason IS NULL)
    );

CREATE INDEX ix_game_finals ON game (league_id, season_id) WHERE status = 'FINAL';
