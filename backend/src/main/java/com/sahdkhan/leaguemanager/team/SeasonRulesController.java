package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/leagues/{league}/seasons/{season}/registration-rules")
class SeasonRulesController {
    private final EligibilityService checks;
    SeasonRulesController(EligibilityService checks) { this.checks=checks; }

    @GetMapping
    EligibilityService.Board read(@PathVariable UUID league, @PathVariable UUID season,
                                  @AuthenticationPrincipal AuthPrincipal actor) {
        return checks.seasonRules(league,season,actor.userId(),null);
    }

    @PutMapping
    EligibilityService.Board update(@PathVariable UUID league, @PathVariable UUID season,
            @AuthenticationPrincipal AuthPrincipal actor, @RequestBody EligibilityService.Edit body) {
        return checks.seasonRules(league,season,actor.userId(),body);
    }

    @ExceptionHandler({EligibilityService.Conflict.class, RegistrationService.Conflict.class})
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String,String> conflict(RuntimeException e) { return Map.of("message",e.getMessage()); }
}
