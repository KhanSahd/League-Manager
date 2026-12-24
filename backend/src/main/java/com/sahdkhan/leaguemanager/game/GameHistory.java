package com.sahdkhan.leaguemanager.game;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
class GameHistory {
    private final JdbcTemplate db;
    private final ObjectMapper mapper;

    GameHistory(JdbcTemplate db, ObjectMapper mapper) {
        this.db = db;
        this.mapper = mapper;
    }

    record Change(Instant changedAt, GameResponse previous) {}

    void record(GameResponse before, UUID actor) {
        try {
            db.update("""
                    insert into game_change(game_id, revision, previous_game, changed_by)
                    values (?, ?, cast(? as jsonb), ?)
                    """, before.id(), before.revision(), mapper.writeValueAsString(before), actor);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not save game history", e);
        }
    }

    GameResponse original(GameResponse current) {
        if (current.revision() == 0) return current;
        return db.queryForObject("select previous_game from game_change where game_id = ? and revision = 0",
                (rs, n) -> decode(rs.getString(1)), current.id());
    }

    List<Change> changes(UUID id) {
        return db.query("""
                select changed_at, previous_game from game_change where game_id = ? order by revision desc
                """, (rs, n) -> new Change(rs.getTimestamp(1).toInstant(), decode(rs.getString(2))), id);
    }

    private GameResponse decode(String snapshot) {
        try {
            return mapper.readValue(snapshot, GameResponse.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read game history", e);
        }
    }
}
