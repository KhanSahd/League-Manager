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
}
