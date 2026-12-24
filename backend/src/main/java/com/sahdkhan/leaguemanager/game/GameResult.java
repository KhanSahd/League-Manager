package com.sahdkhan.leaguemanager.game;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record GameResult(@NotNull @PositiveOrZero Long revision, JsonNode homeScore, JsonNode awayScore,
                         @Size(max = 255) String reason) {
    // Reject fractional values before Jackson can silently truncate them to integers.
    static int points(String field, JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() < 0) {
            throw new GameService.InvalidField(field, "Enter a nonnegative whole score for each team");
        }
        return value.intValue();
    }
}
