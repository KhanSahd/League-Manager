package com.sahdkhan.leaguemanager.game;

import jakarta.validation.constraints.*;

public record CancelGame(@NotNull @PositiveOrZero Long revision, @NotBlank @Size(max = 255) String reason) {}
