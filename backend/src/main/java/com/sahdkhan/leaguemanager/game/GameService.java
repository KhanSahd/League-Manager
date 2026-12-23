package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.league.League;
import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.league.LeagueRepository;
import com.sahdkhan.leaguemanager.season.Season;
import com.sahdkhan.leaguemanager.season.SeasonRepository;
import com.sahdkhan.leaguemanager.team.Team;
import com.sahdkhan.leaguemanager.team.TeamRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
public class GameService {
    private final LeagueRepository leagues;
    private final UserRepository users;
    private final LeagueAccessService access;
    private final SeasonRepository seasons;
    private final TeamRepository teams;
    private final GameRepository games;
    private final EntityManager entityManager;

    GameService(LeagueRepository leagues, UserRepository users, LeagueAccessService access,
                SeasonRepository seasons, TeamRepository teams, GameRepository games, EntityManager entityManager) {
        this.leagues = leagues;
        this.users = users;
        this.access = access;
        this.seasons = seasons;
        this.teams = teams;
        this.games = games;
        this.entityManager = entityManager;
    }

    record Result(GameResponse game, boolean created) {}

    @Transactional
    public Result schedule(UUID leagueId, UUID seasonId, UUID userId, ScheduleGame request) {
        League league = leagues.findById(leagueId).orElseThrow();
        access.requireAdmin(league, users.findById(userId).orElseThrow());
        Season season = season(leagueId, seasonId);
        Instant start = timestamp("startsAt", request.startsAt());
        String venue = request.venue().strip();

        // Serialize short scheduling writes per league. A concurrent retry sees the
        // committed game before deciding whether to insert, even across API instances.
        entityManager.lock(league, LockModeType.PESSIMISTIC_WRITE);
        var existing = games.findByLeagueIdAndRequestId(leagueId, request.requestId());
        if (existing.isPresent()) {
            GameResponse game = GameResponse.from(existing.get());
            if (!game.seasonId().equals(seasonId) || !game.homeTeamId().equals(request.homeTeamId())
                    || !game.awayTeamId().equals(request.awayTeamId()) || !game.startsAt().equals(start)
                    || !game.timeZone().equals(request.timeZone()) || !game.venue().equals(venue)) {
                throw new RequestConflict(request.requestId());
            }
            return new Result(game, false);
        }

        if (request.homeTeamId().equals(request.awayTeamId())) {
            throw new InvalidField("awayTeamId", "Choose two different teams");
        }
        if (!ZoneId.getAvailableZoneIds().contains(request.timeZone())) {
            throw new InvalidField("timeZone", "Choose a valid IANA time zone");
        }
        LocalDate localDate = start.atZone(ZoneId.of(request.timeZone())).toLocalDate();
        if ((season.getStartsOn() != null && localDate.isBefore(season.getStartsOn()))
                || (season.getEndsOn() != null && localDate.isAfter(season.getEndsOn()))) {
            throw new InvalidField("startsAt", "Game date is outside the season at this venue");
        }
        Team home = team(leagueId, request.homeTeamId(), "homeTeamId");
        Team away = team(leagueId, request.awayTeamId(), "awayTeamId");
        Game game = games.save(new Game(leagueId, seasonId, home, away, start,
                request.timeZone(), venue, request.requestId(), userId));
        return new Result(GameResponse.from(game), true);
    }

    @Transactional(readOnly = true)
    public List<GameResponse> list(UUID leagueId, UUID seasonId, UUID userId, String from, String to) {
        League league = leagues.findById(leagueId).orElseThrow();
        access.requireMembership(league, users.findById(userId).orElseThrow());
        season(leagueId, seasonId);
        Instant lower = from == null ? null : timestamp("from", from);
        Instant upper = to == null ? null : timestamp("to", to);
        if (lower != null && upper != null && !lower.isBefore(upper)) {
            throw new InvalidField("to", "End must be later than start");
        }
        return games.schedule(leagueId, seasonId, lower, upper, lower == null, upper == null)
                .stream().map(GameResponse::from).toList();
    }

    private Season season(UUID leagueId, UUID id) {
        return seasons.findById(id).filter(s -> s.getLeague().getId().equals(leagueId)).orElseThrow();
    }

    private Team team(UUID leagueId, UUID id, String field) {
        return teams.findById(id).filter(t -> t.getLeague().getId().equals(leagueId))
                .orElseThrow(() -> new InvalidField(field, "Choose a team in this league"));
    }

    private Instant timestamp(String field, String value) {
        try {
            Instant instant = OffsetDateTime.parse(value).toInstant();
            int year = instant.atOffset(ZoneOffset.UTC).getYear();
            if (year >= 1 && year <= 9999) return instant.truncatedTo(ChronoUnit.MICROS);
        } catch (DateTimeException ignored) {
            // Return the same field error for malformed and out-of-range timestamps.
        }
        throw new InvalidField(field, "Provide an ISO 8601 timestamp with an offset or Z");
    }

    static class InvalidField extends RuntimeException {
        final String field;
        InvalidField(String field, String message) {
            super(message);
            this.field = field;
        }
    }

    static class RequestConflict extends RuntimeException {
        final UUID requestId;
        RequestConflict(UUID requestId) { this.requestId = requestId; }
    }
}
