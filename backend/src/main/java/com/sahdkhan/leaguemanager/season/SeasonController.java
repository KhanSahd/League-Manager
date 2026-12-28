package com.sahdkhan.leaguemanager.season;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
public class SeasonController {

    private final SeasonService seasons;

    public SeasonController(SeasonService seasons) {
        this.seasons = seasons;
    }

    public record CreateSeasonRequest(
            @NotBlank String name,
            LocalDate startsOn,
            LocalDate endsOn,
            boolean activate, boolean startEmpty
    ) {}

    public record SeasonResponse(
            UUID id, String name, LocalDate startsOn, LocalDate endsOn, boolean active, List<UUID> teamIds, List<SeasonGroups> groups
    ) {}

    private SeasonResponse toResponse(Season season) {
        var groups=seasons.assignments(season.getId());
        return new SeasonResponse(
                season.getId(), season.getName(), season.getStartsOn(), season.getEndsOn(), season.isActive(), groups.stream().map(SeasonGroups::teamId).toList(),groups
        );
    }

    @GetMapping("/api/leagues/{leagueId}/seasons")
    public List<SeasonResponse> list(
            @PathVariable UUID leagueId,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        return seasons.getSeasons(leagueId, principal.userId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @GetMapping("/api/leagues/{leagueId}/seasons/active")
    public SeasonResponse active(
            @PathVariable UUID leagueId,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        return toResponse(seasons.getActiveSeason(leagueId, principal.userId()));
    }

    @PostMapping("/api/leagues/{leagueId}/seasons")
    public SeasonResponse create(
            @PathVariable UUID leagueId,
            @Valid @RequestBody CreateSeasonRequest req,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        Season season = seasons.createSeason(
                leagueId, req.name(), req.startsOn(), req.endsOn(), req.activate(), req.startEmpty(), principal.userId()
        );
        return toResponse(season);
    }

    record GroupEdit(@jakarta.validation.constraints.NotNull List<SeasonGroups> expected,
                     @jakarta.validation.constraints.NotNull List<SeasonGroups> groups) {}

    @PutMapping("/api/leagues/{leagueId}/seasons/{seasonId}/groups")
    public SeasonResponse groups(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
                                 @Valid @RequestBody GroupEdit body, @AuthenticationPrincipal AuthPrincipal principal) {
        return toResponse(seasons.updateGroups(leagueId,seasonId,principal.userId(),body.expected(),body.groups()));
    }

    record Selection(@jakarta.validation.constraints.NotNull List<UUID> expectedTeamIds,
                     @jakarta.validation.constraints.NotNull List<UUID> teamIds) {}

    @PutMapping("/api/leagues/{leagueId}/seasons/{seasonId}/teams")
    public SeasonResponse select(@PathVariable UUID leagueId, @PathVariable UUID seasonId,
                                 @Valid @RequestBody Selection body, @AuthenticationPrincipal AuthPrincipal principal) {
        return toResponse(seasons.replaceTeams(leagueId,seasonId,principal.userId(),body.expectedTeamIds(),body.teamIds()));
    }

    @ExceptionHandler(SeasonService.EntryConflict.class)
    @ResponseStatus(org.springframework.http.HttpStatus.CONFLICT)
    java.util.Map<String,String> conflict(SeasonService.EntryConflict e) {
        return java.util.Map.of("message",e.getMessage());
    }

    @PutMapping("/api/seasons/{seasonId}/activate")
    public SeasonResponse activate(
            @PathVariable UUID seasonId,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        return toResponse(seasons.activateSeason(seasonId, principal.userId()));
    }
}
