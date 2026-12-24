ALTER TABLE game DROP CONSTRAINT game_status_check;
ALTER TABLE game ADD COLUMN cancellation_reason VARCHAR(255);
ALTER TABLE game ADD CONSTRAINT ck_game_status CHECK (
    (status = 'SCHEDULED' AND cancellation_reason IS NULL) OR
    (status = 'CANCELLED' AND cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
);

-- Snapshot the public fixture before each write, including team names at the time.
CREATE TABLE game_change (
    game_id UUID NOT NULL REFERENCES game(id),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    previous_game JSONB NOT NULL,
    changed_by UUID NOT NULL REFERENCES users(id),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (game_id, revision)
);
