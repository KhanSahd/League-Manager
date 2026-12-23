package com.sahdkhan.leaguemanager.game;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ScheduleGame(
        @NotNull UUID homeTeamId,
        @NotNull UUID awayTeamId,
        @NotBlank String startsAt,
        @NotBlank @Size(max = 64) String timeZone,
        @NotBlank @Size(max = 255) String venue,
        @NotNull UUID requestId
) {}
