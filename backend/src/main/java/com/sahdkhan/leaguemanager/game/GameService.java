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
    private final GameHistory history;
    private final PushQueue pushes;
    private final EntityManager entityManager;

    GameService(LeagueRepository leagues, UserRepository users, LeagueAccessService access,
                SeasonRepository seasons, TeamRepository teams, GameRepository games, EntityManager entityManager,
                GameHistory history, PushQueue pushes) {
        this.pushes = pushes;
        this.leagues = leagues;
        this.users = users;
        this.access = access;
        this.seasons = seasons;
        this.teams = teams;
        this.games = games;
        this.history = history;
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
            GameResponse current = GameResponse.from(existing.get());
            if (!matches(history.original(current), seasonId, request.homeTeamId(), request.awayTeamId(),
                    start, request.timeZone(), venue)) {
                throw new RequestConflict(request.requestId());
            }
            return new Result(current, false);
        }

        Opponents pair = validate(leagueId, season, request.homeTeamId(), request.awayTeamId(), start, request.timeZone());
        Game game = games.saveAndFlush(new Game(leagueId, seasonId, pair.home(), pair.away(), start,
                request.timeZone(), venue, request.requestId(), userId));
        pushes.enqueue(game, null);
        return new Result(GameResponse.from(game), true);
    }

    private record Opponents(Team home, Team away) {}

    private Opponents validate(UUID leagueId, Season season, UUID homeId, UUID awayId, Instant start, String zone) {
        if (homeId.equals(awayId)) {
            throw new InvalidField("awayTeamId", "Choose two different teams");
        }
        if (!ZoneId.getAvailableZoneIds().contains(zone)) {
            throw new InvalidField("timeZone", "Choose a valid IANA time zone");
        }
        LocalDate localDate = start.atZone(ZoneId.of(zone)).toLocalDate();
        if ((season.getStartsOn() != null && localDate.isBefore(season.getStartsOn()))
                || (season.getEndsOn() != null && localDate.isAfter(season.getEndsOn()))) {
            throw new InvalidField("startsAt", "Game date is outside the season at this venue");
        }
        Team home = team(leagueId, homeId, "homeTeamId");
        Team away = team(leagueId, awayId, "awayTeamId");
        if (!teams.entered(season.getId(),homeId)) throw new InvalidField("homeTeamId","Choose a team entered in this season");
        if (!teams.entered(season.getId(),awayId)) throw new InvalidField("awayTeamId","Choose a team entered in this season");
        return new Opponents(home, away);
    }

    private boolean matches(GameResponse game, UUID seasonId, UUID home, UUID away,
                            Instant start, String zone, String venue) {
        return game.seasonId().equals(seasonId) && game.homeTeamId().equals(home)
                && game.awayTeamId().equals(away) && game.startsAt().equals(start)
                && game.timeZone().equals(zone) && game.venue().equals(venue);
    }

    private Game scoped(UUID leagueId, UUID seasonId, UUID gameId, UUID userId, boolean write) {
        League league = leagues.findById(leagueId).orElseThrow();
        var user = users.findById(userId).orElseThrow();
        if (write) {
            access.requireAdmin(league, user);
            entityManager.lock(league, LockModeType.PESSIMISTIC_WRITE);
        } else {
            access.requireMembership(league, user);
        }
        return games.findById(gameId).filter(game -> game.getLeagueId().equals(leagueId)
                && game.getSeasonId().equals(seasonId)).orElseThrow();
    }

    @Transactional
    public GameResponse edit(UUID leagueId, UUID seasonId, UUID gameId, UUID userId, EditGame request) {
        Game game = scoped(leagueId, seasonId, gameId, userId, true);
        GameResponse before = GameResponse.from(game);
        Instant start = timestamp("startsAt", request.startsAt());
        String venue = request.venue().strip();
        if (game.getStatus() != Game.Status.SCHEDULED) throw new RevisionConflict();
        boolean same = matches(before, seasonId, request.homeTeamId(), request.awayTeamId(), start, request.timeZone(), venue);
        // A lost response can be retried against the immediately following revision.
        if (same && request.revision() == before.revision() - 1) return before;
        if (before.revision() != request.revision()) throw new RevisionConflict();
        if (same) return before;
        Opponents pair = validate(leagueId, season(leagueId, seasonId), request.homeTeamId(),
                request.awayTeamId(), start, request.timeZone());
        history.record(before, userId);
        game.update(pair.home(), pair.away(), start, request.timeZone(), venue);
        games.flush();
        pushes.enqueue(game, before);
        return GameResponse.from(game);
    }

    @Transactional
    public GameResponse cancel(UUID leagueId, UUID seasonId, UUID gameId, UUID userId, CancelGame request) {
        Game game = scoped(leagueId, seasonId, gameId, userId, true);
        String reason = request.reason().strip();
        if (reason.isBlank()) throw new InvalidField("reason", "Enter a cancellation reason");
        if (game.getStatus() == Game.Status.CANCELLED && request.revision() == game.getRevision() - 1
                && reason.equals(game.getCancellationReason())) return GameResponse.from(game);
        if (game.getStatus() != Game.Status.SCHEDULED || game.getRevision() != request.revision()) {
            throw new RevisionConflict();
        }
        history.record(GameResponse.from(game), userId);
        game.cancel(reason);
        games.flush();
        pushes.enqueue(game, null);
        return GameResponse.from(game);
    }

    @Transactional(readOnly = true)
    public List<GameHistory.Change> history(UUID leagueId, UUID seasonId, UUID gameId, UUID userId) {
        return history.changes(scoped(leagueId, seasonId, gameId, userId, false).getId());
    }

    @Transactional
    public GameResponse result(UUID leagueId, UUID seasonId, UUID gameId, UUID userId, GameResult request) {
        Game game = scoped(leagueId, seasonId, gameId, userId, true);
        if (game.getStatus() == Game.Status.CANCELLED) throw new RevisionConflict();
        int home = GameResult.points("homeScore", request.homeScore());
        int away = GameResult.points("awayScore", request.awayScore());
        if (home == away) throw new InvalidField("awayScore", "A final score needs a winner");
        String reason = request.reason() == null || request.reason().isBlank() ? null : request.reason().strip();
        boolean correction = game.getStatus() == Game.Status.FINAL;
        boolean same = correction && game.getHomeScore() == home && game.getAwayScore() == away;
        if (same && java.util.Objects.equals(game.getCorrectionReason(), reason)
                && (request.revision() == game.getRevision() - 1 || request.revision() == game.getRevision())) {
            return GameResponse.from(game);
        }
        if (request.revision() != game.getRevision()) throw new RevisionConflict();
        if (game.getStartsAt().isAfter(Instant.now())) {
            throw new InvalidField("startsAt", "Wait until tip-off to post the result");
        }
        if (same) throw new InvalidField("homeScore", "Change the score before submitting a correction");
        if (correction && reason == null) throw new InvalidField("reason", "Explain the score correction");
        if (!correction && reason != null) throw new InvalidField("reason", "Only corrections take a reason");
        history.record(GameResponse.from(game), userId);
        game.finalizeScore(home, away, reason);
        games.flush();
        pushes.enqueue(game, null);
        return GameResponse.from(game);
    }

    static class RevisionConflict extends RuntimeException {}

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
