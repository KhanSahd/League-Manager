package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/registration")
class IntakeController {
    private final IntakeService service;
    IntakeController(IntakeService service) { this.service=service; }

    record Lookup(UUID key) {}
    @PostMapping("/form")
    IntakeService.Offer offer(@RequestBody Lookup body,@AuthenticationPrincipal AuthPrincipal actor) {
        return service.offer(body.key(),actor.userId());
    }

    @PostMapping("/mine")
    List<IntakeService.Mine> submit(@RequestBody IntakeService.Apply body,@AuthenticationPrincipal AuthPrincipal actor) {
        return service.submit(actor.userId(),body);
    }

    @GetMapping("/mine")
    List<IntakeService.Mine> mine(@AuthenticationPrincipal AuthPrincipal actor) {
        return service.mine(actor.userId());
    }

    @PutMapping("/mine/{id}")
    List<IntakeService.Mine> update(@PathVariable UUID id,@RequestBody IntakeService.Update body,
                                    @AuthenticationPrincipal AuthPrincipal actor) {
        return service.update(actor.userId(),id,body);
    }

    @ExceptionHandler(RegistrationService.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String,String> conflict(RegistrationService.Conflict e) { return Map.of("message",e.getMessage()); }
}
