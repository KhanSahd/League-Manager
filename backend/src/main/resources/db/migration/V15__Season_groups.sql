-- Optional labels live on this season's team entry. Existing seasons stay ungrouped.
ALTER TABLE season_team
    ADD COLUMN division VARCHAR(48),
    ADD COLUMN conference VARCHAR(48),
    ADD COLUMN tier VARCHAR(48);
