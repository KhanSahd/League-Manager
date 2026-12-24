package com.sahdkhan.leaguemanager.game;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/leagues/{leagueId}/seasons/{seasonId}/games")
public class GameController {
    private final GameService games;

    GameController(GameService games) {
        this.games = games;
    }

    @PostMapping
    public ResponseEntity<GameResponse> schedule(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody ScheduleGame request) {
        var result = games.schedule(leagueId, seasonId, principal.userId(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.game());
    }

    @PutMapping("/{gameId}")
    public GameResponse edit(@PathVariable UUID leagueId, @PathVariable UUID seasonId, @PathVariable UUID gameId,
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody EditGame request) {
        return games.edit(leagueId, seasonId, gameId, principal.userId(), request);
    }

    @PostMapping("/{gameId}/cancel")
    public GameResponse cancel(@PathVariable UUID leagueId, @PathVariable UUID seasonId, @PathVariable UUID gameId,
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody CancelGame request) {
        return games.cancel(leagueId, seasonId, gameId, principal.userId(), request);
    }

    @PutMapping("/{gameId}/result")
    public GameResponse result(@PathVariable UUID leagueId, @PathVariable UUID seasonId, @PathVariable UUID gameId,
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody GameResult request) {
        return games.result(leagueId, seasonId, gameId, principal.userId(), request);
    }

    @GetMapping("/{gameId}/history")
    public List<GameHistory.Change> history(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
            @PathVariable UUID gameId, @AuthenticationPrincipal AuthPrincipal principal) {
        return games.history(leagueId, seasonId, gameId, principal.userId());
    }

    @ExceptionHandler(GameService.RevisionConflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    ScheduleError stale() {
        return new ScheduleError("GAME_CHANGED", "This game has changed. Refresh and review the latest details.",
                Map.of(), UUID.randomUUID());
    }

    @GetMapping
    public List<GameResponse> list(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return games.list(leagueId, seasonId, principal.userId(), from, to);
    }

    record ScheduleError(String code, String message, Map<String, String> fieldErrors, UUID requestId) {}

    @ExceptionHandler(GameService.RequestConflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    ScheduleError conflict(GameService.RequestConflict conflict) {
        return new ScheduleError("REQUEST_CONFLICT", "Request ID already used for a different game",
                Map.of("requestId", "Use a new ID for a different request"), conflict.requestId);
    }

    @ExceptionHandler({GameService.InvalidField.class, MethodArgumentNotValidException.class,
            HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    ScheduleError invalid(Exception error) {
        Map<String, String> fields = new LinkedHashMap<>();
        if (error instanceof GameService.InvalidField invalid) {
            fields.put(invalid.field, invalid.getMessage());
        } else if (error instanceof MethodArgumentNotValidException validation) {
            validation.getFieldErrors().forEach(e -> fields.putIfAbsent(e.getField(), e.getDefaultMessage()));
        } else if (error instanceof MethodArgumentTypeMismatchException mismatch) {
            fields.put(mismatch.getName(), "Invalid identifier");
        } else if (error.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            fields.put(java.util.Objects.toString(mapping.getPath().get(0).getFieldName(), "body"), "Invalid field value");
        } else {
            fields.put("body", "Provide a valid JSON object");
        }
        return new ScheduleError("INVALID_SCHEDULE", fields.values().iterator().next(), fields, UUID.randomUUID());
    }
}
