package com.sahdkhan.leaguemanager.game;

import java.time.Instant;
import java.util.UUID;

public record GameResponse(
        UUID id, UUID leagueId, UUID seasonId, UUID homeTeamId, String homeTeamName,
        UUID awayTeamId, String awayTeamName, Instant startsAt, String timeZone,
        String venue, Game.Status status, long revision, String cancellationReason,
        Integer homeScore, Integer awayScore, String correctionReason, Instant updatedAt
) {
    static GameResponse from(Game game) {
        return new GameResponse(game.getId(), game.getLeagueId(), game.getSeasonId(),
                game.getHomeTeam().getId(), game.getHomeTeam().getName(),
                game.getAwayTeam().getId(), game.getAwayTeam().getName(), game.getStartsAt(),
                game.getTimeZone(), game.getVenue(), game.getStatus(), game.getRevision(),
                game.getCancellationReason(), game.getHomeScore(), game.getAwayScore(), game.getCorrectionReason(),
                game.getUpdatedAt());
    }
}
