package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/leagues/{leagueId}/seasons/{seasonId}/standings")
class StandingsController {
    private final StandingsService standings;

    StandingsController(StandingsService standings) {
        this.standings = standings;
    }

    record Change(@NotNull StandingsService.Rule expected, @NotNull StandingsService.Rule tiebreak) {}

    @GetMapping
    StandingsService.Table read(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
                               @AuthenticationPrincipal AuthPrincipal principal) {
        return standings.read(leagueId, seasonId, principal.userId());
    }

    @PutMapping("/rules")
    StandingsService.Table change(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
                                 @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody Change change) {
        return standings.change(leagueId, seasonId, principal.userId(), change.expected(), change.tiebreak());
    }

    @ExceptionHandler(StandingsService.RulesChanged.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String, String> conflict() {
        return Map.of("message", "Standings rules changed. Refresh and try again.");
    }
}
