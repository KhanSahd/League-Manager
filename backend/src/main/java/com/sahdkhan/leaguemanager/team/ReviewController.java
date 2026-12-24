package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/leagues/{league}/seasons/{season}/intake")
class ReviewController {
    private final ApplicationReview review;
    private final IntakeService intake;
    ReviewController(ApplicationReview review,IntakeService intake) { this.review=review; this.intake=intake; }

    @GetMapping
    ApplicationReview.Dashboard board(@PathVariable UUID league,@PathVariable UUID season,
                                      @AuthenticationPrincipal AuthPrincipal actor) {
        return review.board(league,season,actor.userId());
    }

    @PutMapping
    ApplicationReview.Dashboard settings(@PathVariable UUID league,@PathVariable UUID season,
            @AuthenticationPrincipal AuthPrincipal actor,@RequestBody IntakeService.Settings body) {
        intake.configure(league,season,actor.userId(),body);
        return review.board(league,season,actor.userId());
    }

    @PutMapping("/{id}")
    ApplicationReview.Dashboard decide(@PathVariable UUID league,@PathVariable UUID season,@PathVariable UUID id,
            @AuthenticationPrincipal AuthPrincipal actor,@RequestBody ApplicationReview.Decision body) {
        return review.decide(league,season,actor.userId(),id,body);
    }

    @ExceptionHandler(RegistrationService.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String,String> conflict(RegistrationService.Conflict e) { return Map.of("message",e.getMessage()); }
}
