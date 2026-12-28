package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.AbstractIntegrationTest;
import com.sahdkhan.leaguemanager.sports.SportRepository;
import com.sahdkhan.leaguemanager.league.LeagueMemberRepository;
import com.sahdkhan.leaguemanager.league.LeagueRepository;
import com.sahdkhan.leaguemanager.league.LeagueRole;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@org.springframework.test.context.TestPropertySource(properties={"PUSH_ENABLED=true","PUSH_INITIAL_DELAY=3600000"})
class GameApiTest extends AbstractIntegrationTest {
    @Autowired SportRepository sports;
    @Autowired UserRepository users;
    @Autowired LeagueRepository leagues;
    @Autowired LeagueMemberRepository members;
    private String owner, league, season, url;
    private Map<String, String> fixture;

    private String register() {
        return (String) rest.postForObject("/api/auth/register", Map.of(
                "firstName", "Test", "lastName", "User", "email", UUID.randomUUID() + "@example.com",
                "password", "fixture-password"), Map.class).get("token");
    }

    private HttpEntity<?> auth(String token, Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(body, headers);
    }

    private String create(String path, Map<String, ?> body) {
        var response = rest.postForEntity(path, auth(owner, body), Map.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        return (String) response.getBody().get("id");
    }

    private String league() {
        return create("/api/leagues", Map.of("name", "Rec " + UUID.randomUUID(),
                "sportId", sports.findByName("Basketball").orElseThrow().getId()));
    }

    private String active(String id) {
        return (String) rest.exchange("/api/leagues/" + id + "/seasons/active", HttpMethod.GET,
                auth(owner, null), Map.class).getBody().get("id");
    }

    private String games(String id) {
        return "/api/leagues/" + league + "/seasons/" + id + "/games";
    }

    @BeforeEach
    void setUp() {
        owner = register();
        league = league();
        season = active(league);
        url = games(season);
        fixture = new HashMap<>(Map.of(
                "homeTeamId", create("/api/teams/league/" + league, Map.of("name", "Waves")),
                "awayTeamId", create("/api/teams/league/" + league, Map.of("name", "Falcons")),
                "startsAt", "2028-01-02T19:30:00-05:00", "timeZone", "America/Toronto",
                "venue", "  East Gym  ", "requestId", UUID.randomUUID().toString()));
    }

    private ResponseEntity<Map> post() {
        return rest.postForEntity(url, auth(owner, fixture), Map.class);
    }

    private Map[] list(String path, String token) {
        var result = rest.exchange(path, HttpMethod.GET, auth(token, null), Map[].class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        return result.getBody();
    }

    @Test
    void createsAndReplaysOneGame() {
        var first = post();
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map game = first.getBody();
        assertThat(game).containsEntry("leagueId", league).containsEntry("seasonId", season)
                .containsEntry("homeTeamName", "Waves").containsEntry("awayTeamName", "Falcons")
                .containsEntry("venue", "East Gym").containsEntry("timeZone", "America/Toronto")
                .containsEntry("startsAt", "2028-01-03T00:30:00Z").containsEntry("status", "SCHEDULED")
                .containsEntry("revision", 0).doesNotContainKeys("requestId", "createdBy", "email");
        fixture.put("startsAt", "2028-01-03T00:30:00Z");
        var replay = post();
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(replay.getBody()).isEqualTo(game);
        fixture.put("venue", "West Gym");
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(list(url, owner)).containsExactly(game);
    }

    @Test
    void deletingScheduledTeamsOrLeagueCannotEraseHistory() {
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CREATED);
        for (String path : List.of("/api/teams/" + fixture.get("homeTeamId"), "/api/leagues/" + league)) {
            var response = rest.exchange(path, HttpMethod.DELETE, auth(owner, null), String.class);
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(list(url, owner)).hasSize(1);
        }
    }

    @Test
    void sameRequestIdIsIndependentAcrossLeagues() {
        Map first = post().getBody();
        String firstUrl = url;
        league = league();
        url = games(active(league));
        fixture.put("homeTeamId", create("/api/teams/league/" + league, Map.of("name", "North")));
        fixture.put("awayTeamId", create("/api/teams/league/" + league, Map.of("name", "South")));
        var second = post();
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(second.getBody().get("id")).isNotEqualTo(first.get("id"));
        assertThat(list(firstUrl, owner)).containsExactly(first);
        assertThat(list(url, owner)).containsExactly(second.getBody());
    }

    @Test
    void simultaneousRetriesCreateOnlyOneRow() throws Exception {
        var gate = new CompletableFuture<Void>();
        var a = gate.thenApplyAsync(ignored -> post());
        var b = gate.thenApplyAsync(ignored -> post());
        gate.complete(null);
        var first = a.get(15, TimeUnit.SECONDS);
        var second = b.get(15, TimeUnit.SECONDS);
        assertThat(List.of(first.getStatusCode().value(), second.getStatusCode().value()))
                .containsExactlyInAnyOrder(201, 200);
        assertThat(first.getBody()).isEqualTo(second.getBody());
        assertThat(list(url, owner)).hasSize(1);
    }

    @Test
    void onlyAdminsCanScheduleAndOnlyMembersCanRead() {
        assertThat(rest.getForEntity(url, String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        String other = register();
        assertThat(rest.exchange(url, HttpMethod.GET, auth(other, null), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(rest.postForEntity(url, auth(other, fixture), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        String code = (String) rest.postForObject("/api/leagues/" + league + "/invites",
                auth(owner, Map.of("role", "MEMBER")), Map.class).get("code");
        rest.postForEntity("/api/invites/redeem", auth(other, Map.of("code", code)), Map.class);
        assertThat(list(url, other)).isEmpty();
        assertThat(rest.postForEntity(url, auth(other, fixture), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        // Promote the member in the fixture without allowing admin grants by code.
        String userId = (String) rest.exchange("/api/me", HttpMethod.GET, auth(other, null), Map.class)
                .getBody().get("id");
        var member = members.findByLeagueAndUser(leagues.findById(UUID.fromString(league)).orElseThrow(),
                users.findById(UUID.fromString(userId)).orElseThrow()).orElseThrow();
        member.setRole(LeagueRole.ADMIN);
        members.save(member);
        assertThat(rest.postForEntity(url, auth(other, fixture), Map.class).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);
        member.setRole(LeagueRole.MEMBER);
        members.save(member);
        assertThat(list(url, other)).hasSize(1);
        assertThat(rest.postForEntity(url, auth(other, fixture), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void rejectsForeignReferencesAndInvalidFieldsWithoutWriting() {
        String foreign = league();
        String outside = games(active(foreign));
        assertThat(rest.exchange(outside, HttpMethod.GET, auth(owner, null), String.class).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(rest.postForEntity(outside, auth(owner, fixture), String.class).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        String visitors = create("/api/teams/league/" + foreign, Map.of("name", "Visitors"));
        invalid("awayTeamId", visitors);
        invalid("homeTeamId", visitors);
        invalid("awayTeamId", fixture.get("homeTeamId"));
        invalid("timeZone", "Mars/Olympus");
        invalid("startsAt", "2028-01-01T12:00");
        invalid("startsAt", "2028-02-31T12:00:00Z");
        invalid("venue", "  ");
        invalid("venue", "a".repeat(256));
        invalid("requestId", "incorrect");
        fixture.remove("requestId");
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(url, owner)).isEmpty();
    }

    private void invalid(String field, String value) {
        String saved = fixture.put(field, value);
        var response = post();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat((Map) response.getBody().get("fieldErrors")).containsKey(field);
        fixture.put(field, saved);
    }

    @Test
    void checksSeasonBoundariesAtVenueAndKeepsSeasonsSeparate() {
        String previous = url;
        url = games(create("/api/leagues/" + league + "/seasons", Map.of("name", "One day",
                "startsOn", "2028-01-02", "endsOn", "2028-01-02", "activate", false)));
        invalid("startsAt", "2028-01-02T04:59:59Z");
        invalid("startsAt", "2028-01-03T05:00:00Z");
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(list(url, owner)).hasSize(1);
        assertThat(list(previous, owner)).isEmpty();
        url = previous;
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void ordersByInstantThenIdAndUsesHalfOpenWindows() {
        List<String> tied = new ArrayList<>();
        for (String time : List.of("2028-01-05T00:00:00Z", "2028-01-03T00:00:00Z",
                "2028-01-01T00:00:00Z", "2028-01-03T00:00:00Z")) {
            fixture.put("startsAt", time);
            fixture.put("requestId", UUID.randomUUID().toString());
            var response = post();
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            if (time.startsWith("2028-01-03")) tied.add((String) response.getBody().get("id"));
        }
        Collections.sort(tied);
        String from = "2028-01-03T00:00:00Z";
        String to = "2028-01-05T00:00:00Z";
        assertThat(list(url + "?from=" + from + "&to=" + to, owner))
                .extracting(g -> (String) g.get("id")).containsExactlyElementsOf(tied);
        assertThat(list(url + "?from=" + from, owner)).hasSize(3);
        assertThat(list(url + "?to=" + to, owner)).hasSize(3);
        assertThat(list(url, owner)).extracting(g -> g.get("startsAt"))
                .containsExactly("2028-01-01T00:00:00Z", from, from, to);
        assertThat(rest.exchange(url + "?from=" + to + "&to=" + from, HttpMethod.GET,
                auth(owner, null), Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private ResponseEntity<Map> edit(String path, String token, Map<String, ?> body) {
        return rest.exchange(path, HttpMethod.PUT, auth(token, body), Map.class);
    }

    private Map<String, Object> changes() {
        Map<String, Object> body = new HashMap<>(fixture);
        body.remove("requestId");
        body.put("revision", 0);
        body.put("venue", " West Gym ");
        body.put("startsAt", "2028-02-02T20:15:00Z");
        return body;
    }

    @Test
    void editAndRescheduleRetainIdentityAndReplayOriginalCreation() {
        Map original = post().getBody();
        String path = url + "/" + original.get("id");
        var body = changes();
        body.put("homeTeamId", fixture.get("awayTeamId"));
        body.put("awayTeamId", fixture.get("homeTeamId"));
        var result = edit(path, owner, body);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(result.getBody()).containsEntry("id", original.get("id")).containsEntry("revision", 1)
                .containsEntry("homeTeamName", "Falcons").containsEntry("venue", "West Gym")
                .containsEntry("startsAt", body.get("startsAt"));
        assertThat(java.time.Instant.parse(result.getBody().get("updatedAt").toString()))
                .isAfter(java.time.Instant.parse(original.get("updatedAt").toString()));
        assertThat(edit(path, owner, body).getBody()).isEqualTo(result.getBody());
        assertThat(post().getBody()).isEqualTo(result.getBody());
        fixture.put("venue", "West Gym");
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        body.put("venue", "Stale change");
        assertThat(edit(path, owner, body).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(list(url, owner)).containsExactly(result.getBody());
        var history = list(path + "/history", owner);
        assertThat(history).hasSize(1);
        assertThat(history[0]).containsEntry("previous", original).doesNotContainKeys("changedBy");
    }

    @Test
    void cancellationsRequireReasonAndCannotBeOverwritten() {
        String path = url + "/" + post().getBody().get("id");
        assertThat(edit(path, owner, changes()).getStatusCode()).isEqualTo(HttpStatus.OK);
        for (String reason : List.of(" ", "x".repeat(256))) {
            assertThat(rest.postForEntity(path + "/cancel", auth(owner, Map.of("revision", 1, "reason", reason)),
                    Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        assertThat(rest.postForEntity(path + "/cancel", auth(owner, Map.of("revision", 0, "reason", "Rain")),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        var cancel = auth(owner, Map.of("revision", 1, "reason", "  Gym closed  "));
        var result = rest.postForEntity(path + "/cancel", cancel, Map.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(result.getBody()).containsEntry("status", "CANCELLED").containsEntry("revision", 2)
                .containsEntry("cancellationReason", "Gym closed");
        assertThat(rest.postForEntity(path + "/cancel", cancel, Map.class).getBody()).isEqualTo(result.getBody());
        var body = changes();
        body.put("revision", 2);
        assertThat(edit(path, owner, body).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(list(url, owner)).containsExactly(result.getBody());
        assertThat(list(path + "/history", owner)).hasSize(2);
    }

    @Test
    void gameChangesAreScopedAndValidated() {
        String id = (String) post().getBody().get("id");
        String path = url + "/" + id;
        String member = register();
        assertThat(rest.exchange(path + "/history", HttpMethod.GET, auth(member, null), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        String code = (String) rest.postForObject("/api/leagues/" + league + "/invites",
                auth(owner, Map.of("role", "MEMBER")), Map.class).get("code");
        rest.postForEntity("/api/invites/redeem", auth(member, Map.of("code", code)), Map.class);
        assertThat(edit(path, member, changes()).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(rest.postForEntity(path + "/cancel", auth(member, Map.of("revision", 0, "reason", "No")),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        String foreign = league();
        String second = create("/api/leagues/" + league + "/seasons", Map.of("name", "Other", "activate", false));
        for (String outside : List.of(games(second) + "/" + id,
                "/api/leagues/" + foreign + "/seasons/" + active(foreign) + "/games/" + id)) {
            assertThat(edit(outside, owner, changes()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
            assertThat(rest.postForEntity(outside + "/cancel", auth(owner, Map.of("revision", 0, "reason", "No")),
                    Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        }
        var body = changes();
        body.remove("revision");
        assertThat(edit(path, owner, body).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        body = changes();
        body.put("homeTeamId", create("/api/teams/league/" + foreign, Map.of("name", "North")));
        assertThat(edit(path, owner, body).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(path + "/history", member)).isEmpty();
        rest.postForEntity(path + "/cancel", auth(owner, Map.of("revision", 0, "reason", "Closed")), Map.class);
        assertThat(list(url, member)[0]).containsEntry("cancellationReason", "Closed");
        assertThat(list(path + "/history", member)).hasSize(1);
    }

    @Test
    void competingChangesCannotOverwriteEachOther() throws Exception {
        String path = url + "/" + post().getBody().get("id");
        var gate = new CompletableFuture<Void>();
        var a = gate.thenApplyAsync(v -> edit(path, owner, changes()).getStatusCode().value());
        var b = gate.thenApplyAsync(v -> rest.postForEntity(path + "/cancel",
                auth(owner, Map.of("revision", 0, "reason", "Closed")), Map.class).getStatusCode().value());
        gate.complete(null);
        assertThat(List.of(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS))).containsExactlyInAnyOrder(200, 409);
        assertThat(list(path + "/history", owner)).hasSize(1);
    }

    private String pastGame() {
        fixture.put("startsAt", "2021-01-02T20:00:00Z");
        fixture.put("requestId", UUID.randomUUID().toString());
        return url + "/" + post().getBody().get("id");
    }

    private String memberToken() {
        String member = register();
        String code = (String) rest.postForObject("/api/leagues/" + league + "/invites",
                auth(owner, Map.of("role", "MEMBER")), Map.class).get("code");
        rest.postForEntity("/api/invites/redeem", auth(member, Map.of("code", code)), Map.class);
        return member;
    }

    @Test
    void publishesCorrectsAndReplaysWithoutChangingHistoryTwice() {
        String path = pastGame();
        var score = Map.of("revision", 0, "homeScore", 72, "awayScore", 70);
        var first = edit(path + "/result", owner, score);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(first.getBody()).containsEntry("status", "FINAL").containsEntry("revision", 1);
        assertThat(edit(path + "/result", owner, score).getBody()).isEqualTo(first.getBody());
        assertThat(edit(path + "/result", owner, Map.of("revision", 1, "homeScore", 0, "awayScore", 70))
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        var correction = Map.of("revision", 1, "homeScore", 0, "awayScore", 70, "reason", "  Scorebook review  ");
        var result = edit(path + "/result", owner, correction);
        assertThat(result.getBody()).containsEntry("homeScore", 0).containsEntry("awayScore", 70)
                .containsEntry("correctionReason", "Scorebook review").containsEntry("revision", 2);
        assertThat(edit(path + "/result", owner, correction).getBody()).isEqualTo(result.getBody());
        assertThat(edit(path + "/result", owner, score).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(post().getBody()).isEqualTo(result.getBody());
        String member = memberToken();
        assertThat(list(url, member)).containsExactly(result.getBody());
        var history = list(path + "/history", member);
        assertThat(history).hasSize(2);
        assertThat(history[0]).containsEntry("previous", first.getBody()).doesNotContainKey("changedBy");
        var body = changes();
        body.put("revision", 2);
        assertThat(edit(path, owner, body).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(rest.postForEntity(path + "/cancel", auth(owner, Map.of("reason", "test", "revision", 2)),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void invalidOrUnauthorizedResultsNeverCount() {
        String path = pastGame();
        var score = Map.of("revision", 0, "homeScore", 1, "awayScore", 0);
        assertThat(edit(path + "/result", memberToken(), score).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        for (Object points : List.of(-1, 0, 1.5, "12", 2147483648L)) {
            assertThat(edit(path + "/result", owner, Map.of("revision", 0, "homeScore", points, "awayScore", 0))
                    .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        assertThat(edit(path + "/result", owner, Map.of("revision", 0, "awayScore", 1)).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        String foreign = league();
        assertThat(edit(path.replace(league, foreign).replace(season, active(foreign)) + "/result", owner, score)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(list(path + "/history", owner)).isEmpty();
        rest.postForEntity(path + "/cancel", auth(owner, Map.of("revision", 0, "reason", "Closed")), Map.class);
        assertThat(edit(path + "/result", owner, score).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        fixture.put("startsAt", "2099-01-01T00:00:00Z");
        fixture.put("requestId", UUID.randomUUID().toString());
        String future = url + "/" + post().getBody().get("id");
        assertThat(edit(future + "/result", owner, score).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private StandingsService.Table standings(String path, String token) {
        var response = rest.exchange(path, HttpMethod.GET, auth(token, null), StandingsService.Table.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    @Test
    void onlyFinalsCountAndReversingTheWinnerUpdatesEachSideOnce() {
        String table = url.replace("/games", "/standings");
        String member = memberToken();
        String path = pastGame();
        String cancelled = pastGame();
        rest.postForEntity(cancelled + "/cancel", auth(owner, Map.of("revision", 0, "reason", "Rain")), Map.class);
        pastGame();
        assertThat(standings(table, member).teams()).allMatch(r -> r.rank() == null && r.winPercentage() == null);
        edit(path + "/result", owner, Map.of("revision", 0, "homeScore", 78, "awayScore", 70));
        var first = standings(table, member).teams();
        assertThat(first).extracting(StandingsService.Row::name).containsExactly("Waves", "Falcons");
        assertThat(first.get(0).differential()).isEqualTo(8);
        var corrected = Map.of("revision", 1, "homeScore", 68, "awayScore", 70, "reason", "Review");
        edit(path + "/result", owner, corrected);
        edit(path + "/result", owner, corrected);
        var rows = standings(table, member).teams();
        assertThat(rows).extracting(StandingsService.Row::name).containsExactly("Falcons", "Waves");
        assertThat(rows).extracting(StandingsService.Row::wins).containsExactly(1, 0);
        assertThat(rows).extracting(StandingsService.Row::losses).containsExactly(0, 1);
        assertThat(rows).extracting(StandingsService.Row::pointsFor).containsExactly(70L, 68L);
        assertThat(rows).extracting(StandingsService.Row::pointsAgainst).containsExactly(68L, 70L);
        assertThat(rows).extracting(StandingsService.Row::differential).containsExactly(2L, -2L);
        String second = create("/api/leagues/" + league + "/seasons", Map.of("name", "Other", "activate", false));
        assertThat(standings(table.replace(season, second), member).teams()).allMatch(r -> r.rank() == null);
    }

    @Test
    void standingsAndRulesRequireLeagueScopeAndGuardAgainstStaleChanges() {
        String table = url.replace("/games", "/standings");
        String member = memberToken();
        var rules = Map.of("expected", "DIFFERENTIAL", "tiebreak", "POINTS_FOR");
        assertThat(rest.exchange(table, HttpMethod.GET, auth(register(), null), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(rest.exchange(table.replace(season, active(league())), HttpMethod.GET, auth(owner, null), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(edit(table + "/rules", member, rules).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(edit(table + "/rules", owner, rules).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(edit(table + "/rules", owner, Map.of("expected", "DIFFERENTIAL", "tiebreak", "SHARED"))
                .getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(standings(table, member).tiebreak()).isEqualTo(StandingsService.Rule.POINTS_FOR);
    }
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired PushQueue queue;
    @org.springframework.boot.test.mock.mockito.MockBean ExpoGateway expo;

    private String devicePath(UUID device) {
        return "/api/push/devices/" + device + "/leagues/" + league;
    }

    private Map<String,String> subscription(UUID device, String team) {
        var request = new HashMap<String,String>();
        request.put("token", "ExponentPushToken[" + device + "]");
        if (team != null) request.put("teamId", team);
        return request;
    }

    private void subscribe(UUID device, String team) {
        var response = rest.exchange(devicePath(device), HttpMethod.PUT,
                auth(owner, subscription(device, team)), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("subscribed",true).doesNotContainKey("token");
    }

    private List<UUID> recipients() {
        return db.queryForList("""
                select s.device_id from push_subscription s join push_delivery d on s.id=d.subscription_id
                where s.league_id=?::uuid
                """, UUID.class, league);
    }

    @Test
    void scopesDevicesAndQueuesBothSidesOfAReassignmentOnce() {
        UUID all = UUID.randomUUID(), old = UUID.randomUUID(), incoming = UUID.randomUUID(), other = UUID.randomUUID();
        String outsider = register();
        String foreign = create("/api/teams/league/" + league(), Map.of("name","Elsewhere"));
        assertThat(rest.exchange(devicePath(all), HttpMethod.PUT, auth(outsider,subscription(all,null)), String.class)
                .getStatusCode().value()).isEqualTo(403);
        assertThat(rest.exchange(devicePath(all), HttpMethod.PUT, auth(owner,subscription(all,foreign)), String.class)
                .getStatusCode().value()).isEqualTo(400);
        assertThat(rest.exchange(devicePath(all), HttpMethod.PUT, auth(owner,Map.of("token","invalid")), String.class)
                .getStatusCode().value()).isEqualTo(400);
        String next = create("/api/teams/league/" + league, Map.of("name","New"));
        subscribe(all,null);
        subscribe(all,null);
        subscribe(old,fixture.get("homeTeamId"));
        subscribe(incoming,next);
        subscribe(other,create("/api/teams/league/" + league, Map.of("name","Idle")));
        var game = post().getBody();
        post();
        assertThat(recipients()).containsExactlyInAnyOrder(all, old);
        String path = url + "/" + game.get("id");
        var change = changes();
        change.put("homeTeamId", next);
        edit(path,owner,change);
        edit(path,owner,change);
        assertThat(recipients()).containsExactlyInAnyOrder(all,old,all,old,incoming);
        var delivery = db.queryForObject("""
                select d.id from push_delivery d join push_subscription s on s.id=d.subscription_id
                where s.device_id=? and revision=0
                """,UUID.class,all);
        String tap = "/api/push/deliveries/" + delivery;
        assertThat(rest.exchange(tap,HttpMethod.GET,auth(outsider,null),String.class).getStatusCode().value()).isEqualTo(404);
        assertThat(rest.exchange(tap,HttpMethod.GET,auth(owner,null),Map.class).getBody()).containsEntry("gameId",game.get("id"));
        rest.exchange(devicePath(all),HttpMethod.DELETE,auth(outsider,null),String.class);
        assertThat(recipients()).hasSize(5);
        rest.exchange(devicePath(all),HttpMethod.DELETE,auth(owner,null),String.class);
        assertThat(recipients()).containsExactlyInAnyOrder(old,old,incoming);
        db.update("delete from league_member where league_id=?::uuid",league);
        assertThat(recipients()).isEmpty();
    }

    @Test
    void retriesThenPollsAndRevokesInvalidDevice() {
        UUID device = UUID.randomUUID();
        subscribe(device,null);
        post();
        org.mockito.Mockito.when(expo.deliver(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.any())).thenReturn(
                new ExpoGateway.Outcome(ExpoGateway.Status.RETRY),
                new ExpoGateway.Outcome(ExpoGateway.Status.ACCEPTED,"ticket"),
                new ExpoGateway.Outcome(ExpoGateway.Status.UNREGISTERED));
        assertThat(queue.processOne()).isTrue();
        assertThat(queue.processOne()).isFalse();
        db.update("update push_delivery set due=now()");
        assertThat(queue.processOne()).isTrue();
        assertThat(db.queryForObject("select ticket from push_delivery",String.class)).isEqualTo("ticket");
        assertThat(queue.processOne()).isFalse();
        db.update("update push_delivery set due=now()");
        assertThat(queue.processOne()).isTrue();
        assertThat(recipients()).isEmpty();
    }

    @Test
    void memberGetsOneDeliveryPerCommittedScoreOrCancellationAndCanSignOut() {
        String member = memberToken();
        UUID device = UUID.randomUUID();
        var result = rest.exchange(devicePath(device),HttpMethod.PUT,auth(member,subscription(device,null)),Map.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        String scheduled = url + "/" + post().getBody().get("id");
        var cancel = auth(owner, Map.of("revision",0,"reason","Closed"));
        rest.postForEntity(scheduled + "/cancel", cancel, Map.class);
        rest.postForEntity(scheduled + "/cancel", cancel, Map.class);
        String path = pastGame() + "/result";
        edit(path,owner,Map.of("revision",0,"homeScore",78,"awayScore",76));
        var correction = Map.of("revision",1,"homeScore",75,"awayScore",76,"reason","Review");
        edit(path,owner,correction);
        edit(path,owner,correction);
        assertThat(recipients()).hasSize(5);
        rest.exchange("/api/push/devices/" + device,HttpMethod.DELETE,auth(member,null),String.class);
        assertThat(recipients()).isEmpty();
    }

    @Test
    void receiptForOldTokenDoesNotRemoveRotatedDevice() {
        UUID device = UUID.randomUUID();
        subscribe(device,null);
        post();
        org.mockito.Mockito.when(expo.deliver(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.any())).thenReturn(
                new ExpoGateway.Outcome(ExpoGateway.Status.ACCEPTED,"rotate"),
                new ExpoGateway.Outcome(ExpoGateway.Status.UNREGISTERED));
        assertThat(queue.processOne()).isTrue();
        assertThat(rest.exchange(devicePath(device), HttpMethod.PUT,
                auth(owner,Map.of("token","ExpoPushToken[rotated]")),Map.class).getStatusCode().value()).isEqualTo(200);
        db.update("update push_delivery set due=now() where ticket='rotate'");
        assertThat(queue.processOne()).isTrue();
        assertThat(recipients()).containsExactly(device);
        rest.exchange("/api/push/devices/" + device,HttpMethod.DELETE,auth(owner,null),String.class);
    }

    @Test
    void gamesAndStandingsOnlyIncludeEnteredTeams() {
        var path=url.replace("/games","/teams");
        var home=fixture.get("homeTeamId");
        var both=List.of(home,fixture.get("awayTeamId"));
        var single=List.of(home);
        var remove=Map.of("expectedTeamIds",both,"teamIds",single);
        assertThat(rest.exchange(path,HttpMethod.PUT,auth(owner,remove),Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(standings(url.replace("/games","/standings"),owner).teams())
                .extracting(StandingsService.Row::name).containsExactly("Waves");
        var restore=Map.of("expectedTeamIds",single,"teamIds",both);
        assertThat(rest.exchange(path,HttpMethod.PUT,auth(owner,restore),Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post().getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(rest.exchange(path,HttpMethod.PUT,auth(owner,remove),Map.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    private String publication() { return url.replace("/games","/publication"); }

    private ResponseEntity<Map> watch(Object key) {
        return rest.postForEntity("/api/watch",Map.of("key",key),Map.class);
    }

    private Map<String,Object> publish() { return Map.of("expected",0,"published",true); }

    @Test
    void privateByDefaultAndOnlyScopedAdminsControlPublication() {
        var path=publication();
        var initial=rest.exchange(path,HttpMethod.GET,auth(owner,null),Map.class);
        assertThat(initial.getBody()).containsEntry("revision",0);
        assertThat(initial.getBody().get("key")).isNull();
        assertThat(rest.getForEntity(path,String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(rest.getForEntity(url,String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        var member=memberToken();
        for (var actor : List.of(register(),member)) {
            assertThat(rest.exchange(path,HttpMethod.GET,auth(actor,null),Map.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(edit(path,actor,publish()).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        }
        var foreign=league();
        assertThat(edit(path.replace(league,foreign),owner,publish()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        var userId=(String)rest.exchange("/api/me",HttpMethod.GET,auth(member,null),Map.class).getBody().get("id");
        var membership=members.findByLeagueAndUser(leagues.findById(UUID.fromString(league)).orElseThrow(),
                users.findById(UUID.fromString(userId)).orElseThrow()).orElseThrow();
        membership.setRole(LeagueRole.ADMIN);
        members.save(membership);
        assertThat(edit(path,member,publish()).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void staleRequestsCannotRepublishOrReplaceRevokedLinks() {
        var first=edit(publication(),owner,publish());
        assertThat(first.getHeaders().getCacheControl()).contains("no-store");
        Object key=first.getBody().get("key");
        assertThat(watch(key).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(edit(publication(),owner,publish()).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(edit(publication(),owner,Map.of("expected",1,"published",false)).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(edit(publication(),owner,publish()).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        var next=edit(publication(),owner,Map.of("expected",2,"published",true)).getBody().get("key");
        assertThat(next).isNotEqualTo(key);
        for (var invalid : List.of(key,season,league,"invalid",UUID.randomUUID())) {
            assertThat(watch(invalid).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        }
        assertThat(watch(next).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void spectatorDataTracksResultsAndExcludesInternalFieldsAndOtherSeasons() {
        var key=edit(publication(),owner,publish()).getBody().get("key");
        var second=create("/api/leagues/"+league+"/seasons",Map.of("name","Other","activate",false));
        assertThat(rest.exchange("/api/leagues/"+league+"/seasons",HttpMethod.GET,auth(memberToken(),null),String.class)
                .getBody()).doesNotContain(key.toString());
        rest.postForEntity(games(second),auth(owner,fixture),Map.class);
        var result=pastGame()+"/result";
        edit(result,owner,Map.of("revision",0,"homeScore",71,"awayScore",70));
        var cancelled=pastGame();
        rest.postForEntity(cancelled+"/cancel",auth(owner,Map.of("revision",0,"reason","Private note")),Map.class);
        var page=watch(key);
        assertThat(page.getHeaders().getCacheControl()).contains("no-store");
        assertThat(page.getBody().keySet()).containsExactlyInAnyOrder("league","season","games","standings");
        var games=(List<Map>)page.getBody().get("games");
        assertThat(games).hasSize(2);
        for (var g:games) {
            assertThat(g.keySet()).containsExactlyInAnyOrder("home","away","startsAt","timeZone","venue","status","homeScore","awayScore");
            assertThat(g).containsEntry("venue","East Gym");
        }
        assertThat(games).extracting(g -> g.get("status")).containsExactlyInAnyOrder("FINAL","CANCELLED");
        var leader=(Map)((List)page.getBody().get("standings")).get(0);
        assertThat(leader.keySet()).containsExactlyInAnyOrder("rank","name","wins","losses","differential");
        assertThat(leader).containsEntry("name","Waves").containsEntry("wins",1);
        edit(result,owner,Map.of("revision",1,"homeScore",68,"awayScore",70,"reason","Private correction"));
        var updated=watch(key).getBody();
        assertThat((Map)((List)updated.get("standings")).get(0)).containsEntry("name","Falcons");
        assertThat(updated.toString()).doesNotContain("Private",league,season,key.toString());
    }

    @Test
    void spectatorShellIsAnonymousAndNeverEmbedsSeasonData() {
        var html=rest.getForEntity("/api/watch",String.class);
        assertThat(html.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(html.getHeaders().getCacheControl()).contains("no-store");
        assertThat(html.getHeaders().getFirst("Content-Security-Policy")).contains("default-src 'none'");
        assertThat(html.getHeaders().getFirst("Referrer-Policy")).isEqualTo("no-referrer");
        assertThat(html.getBody()).contains("watch.js","watch.css").doesNotContain(league,season);
        for (String suffix : List.of(".css",".js")) {
            var asset=rest.getForEntity("/api/watch"+suffix,String.class);
            assertThat(asset.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(asset.getBody()).isNotBlank();
        }
        assertThat(rest.getForEntity("/api/watch/private",String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(rest.exchange("/api/watch",HttpMethod.PUT,null,String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void independentSeasonGroupsAreOptionalScopedAndVersionChecked() {
        var route=url.replace("/games","/groups");
        var current=rest.exchange("/api/leagues/"+league+"/seasons/active",HttpMethod.GET,auth(owner,null),Map.class).getBody();
        var before=(List)current.get("groups");
        var home=Map.of("teamId",fixture.get("homeTeamId"),"tier","Competitive","conference","East","division","A");
        var away=Map.of("teamId",fixture.get("awayTeamId"),"tier","Recreation","division","A");
        var change=Map.of("groups",List.of(home,away),"expected",before);
        assertThat(edit(route,memberToken(),change).getStatusCode().value()).isEqualTo(403);
        var other=league();
        assertThat(edit(route.replace(league,other),owner,change).getStatusCode().value()).isEqualTo(404);
        var invalid=Map.of("teamId",create("/api/teams/league/"+other,Map.of("name","Other")));
        assertThat(edit(route,owner,Map.of("groups",List.of(home,invalid),"expected",before)).getStatusCode().value()).isEqualTo(400);
        assertThat(edit(route,owner,Map.of("groups",List.of(home,home),"expected",before)).getStatusCode().value()).isEqualTo(400);
        var updated=edit(route,owner,change);
        assertThat(updated.getStatusCode().value()).isEqualTo(200);
        assertThat(edit(route,owner,change).getStatusCode().value()).isEqualTo(200);
        assertThat(edit(route,owner,Map.of("expected",before,"groups",before)).getStatusCode().value()).isEqualTo(409);
        var path=pastGame();
        edit(path+"/result",owner,Map.of("revision",0,"homeScore",65,"awayScore",60));
        var table=standings(url.replace("/games","/standings"),owner);
        assertThat(table.teams().get(0).wins()).isOne();
        assertThat(table.groups()).hasSize(2);
        var key=edit(publication(),owner,publish()).getBody().get("key");
        var groups=(List<Map>)watch(key).getBody().get("groups");
        assertThat(groups).hasSize(4);
        assertThat(groups).allMatch(g->g.get("games").equals(List.of(0)));
        assertThat(groups.toString()).doesNotContain(fixture.get("homeTeamId"));
        var newer=create("/api/leagues/"+league+"/seasons",Map.of("name","Next","activate",true));
        assertThat(edit(route,owner,change).getStatusCode().value()).isEqualTo(409);
        assertThat(standings(games(newer).replace("/games","/standings"),owner).groups())
                .allMatch(g->g.division()==null && g.tier()==null && g.conference()==null);
    }
}
