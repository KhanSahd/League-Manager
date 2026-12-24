package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/leagues/{league}/seasons/{season}/teams/{team}/checks")
class EligibilityController {
    private final EligibilityService checks;
    EligibilityController(EligibilityService checks) { this.checks = checks; }

    @GetMapping
    EligibilityService.Board read(@PathVariable UUID league, @PathVariable UUID season, @PathVariable UUID team,
                                  @AuthenticationPrincipal AuthPrincipal actor) {
        return checks.read(league, season, team, actor.userId());
    }

    @PutMapping("/rules")
    EligibilityService.Board rules(@PathVariable UUID league, @PathVariable UUID season, @PathVariable UUID team,
            @AuthenticationPrincipal AuthPrincipal actor, @RequestBody EligibilityService.Edit edit) {
        return checks.rules(league, season, team, actor.userId(), edit);
    }

    @PostMapping("/{entry}")
    EligibilityService.Board record(@PathVariable UUID league, @PathVariable UUID season, @PathVariable UUID team,
            @PathVariable UUID entry, @AuthenticationPrincipal AuthPrincipal actor,
            @RequestBody EligibilityService.Command command) {
        return checks.record(league, season, team, actor.userId(), entry, command);
    }

    @ExceptionHandler(EligibilityService.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String,String> conflict(EligibilityService.Conflict e) { return Map.of("message", e.getMessage()); }
}
