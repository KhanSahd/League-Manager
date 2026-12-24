package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
class ReconciliationController {
    private final ReconciliationService service;

    ReconciliationController(ReconciliationService service) { this.service = service; }

    @GetMapping("/api/leagues/{league}/seasons/{season}/reconciliation")
    ResponseEntity<ReconciliationService.Report> report(@PathVariable UUID league, @PathVariable UUID season,
                                                        @AuthenticationPrincipal AuthPrincipal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.report(league, season, principal.userId()));
    }
}
