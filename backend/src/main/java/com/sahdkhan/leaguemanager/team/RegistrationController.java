package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/leagues/{league}/seasons/{season}/teams/{team}")
class RegistrationController {
    private final RegistrationService service;

    RegistrationController(RegistrationService service) { this.service = service; }

    @GetMapping("/roster")
    List<RegistrationService.Entry> roster(@PathVariable UUID league, @PathVariable UUID season,
            @PathVariable UUID team, @AuthenticationPrincipal AuthPrincipal actor) {
        return service.roster(league, season, team, actor.userId());
    }

    @GetMapping("/candidates")
    List<RegistrationService.Candidate> candidates(@PathVariable UUID league, @PathVariable UUID season,
            @PathVariable UUID team, @AuthenticationPrincipal AuthPrincipal actor) {
        return service.candidates(league, season, team, actor.userId());
    }

    @PostMapping("/roster")
    RegistrationService.Entry register(@PathVariable UUID league, @PathVariable UUID season,
            @PathVariable UUID team, @AuthenticationPrincipal AuthPrincipal actor,
            @RequestBody RegistrationService.Request request) {
        return service.register(league, season, team, actor.userId(), request);
    }

    @PutMapping("/roster/{entry}")
    RegistrationService.Entry edit(@PathVariable UUID league, @PathVariable UUID season, @PathVariable UUID team,
            @PathVariable UUID entry, @AuthenticationPrincipal AuthPrincipal actor,
            @RequestBody RegistrationService.Edit edit) {
        return service.edit(league,season,team,actor.userId(),entry,edit);
    }

    @DeleteMapping("/roster/{entry}")
    void remove(@PathVariable UUID league, @PathVariable UUID season, @PathVariable UUID team,
                @PathVariable UUID entry, @AuthenticationPrincipal AuthPrincipal actor) {
        service.remove(league, season, team, actor.userId(), entry);
    }

    @ExceptionHandler(RegistrationService.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String,String> conflict(RegistrationService.Conflict e) { return Map.of("message", e.getMessage()); }
}
