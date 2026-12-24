package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
class PublicationController {
    private static final String SETTINGS = "/api/leagues/{league}/seasons/{season}/publication";
    private final PublicationService service;
    PublicationController(PublicationService service) { this.service = service; }

    record Change(@NotNull Long expected, @NotNull Boolean published) {}
    record Lookup(String key) {}

    @GetMapping(SETTINGS)
    ResponseEntity<?> read(@PathVariable UUID league, @PathVariable UUID season,
                           @AuthenticationPrincipal AuthPrincipal actor) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.read(league,season,actor.userId()));
    }

    @PutMapping(SETTINGS)
    ResponseEntity<?> change(@PathVariable UUID league, @PathVariable UUID season,
                             @AuthenticationPrincipal AuthPrincipal actor, @Valid @RequestBody Change body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.change(league,season,actor.userId(),body.expected(),body.published()));
    }

    @ExceptionHandler(PublicationService.Changed.class)
    ResponseEntity<?> conflict() {
        return ResponseEntity.status(409).body(Map.of("message","Publication changed. Reload the current settings."));
    }

    @PostMapping("/api/watch")
    ResponseEntity<?> watch(@RequestBody Lookup request) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.watch(request.key()));
        } catch (NoSuchElementException missing) {
            return ResponseEntity.status(404).cacheControl(CacheControl.noStore())
                    .body(Map.of("message","This season link is unavailable."));
        }
    }
}
