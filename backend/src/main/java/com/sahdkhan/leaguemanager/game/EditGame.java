package com.sahdkhan.leaguemanager.game;

import jakarta.validation.constraints.*;
import java.util.UUID;

public record EditGame(
        @NotNull @PositiveOrZero Long revision,
        @NotNull UUID homeTeamId,
        @NotNull UUID awayTeamId,
        @NotBlank String startsAt,
        @NotBlank @Size(max = 64) String timeZone,
        @NotBlank @Size(max = 255) String venue
) {}
