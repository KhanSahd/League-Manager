package com.sahdkhan.leaguemanager.season;

import com.sahdkhan.leaguemanager.AbstractIntegrationTest;
import com.sahdkhan.leaguemanager.sports.Sport;
import com.sahdkhan.leaguemanager.sports.SportRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Covers the Phase 1 domain model: a league's first season is created
 * automatically, rosters are scoped to whichever season is active, jersey
 * numbers are unique per team per season, and TEAM_MANAGER access is scoped
 * to their own team.
 */
class RegistrationTest extends AbstractIntegrationTest {

    @Autowired
    private SportRepository sports;

    private String registerAndLogin(String email) {
        rest.postForEntity("/api/auth/register", Map.of(
                "firstName", "Test", "lastName", "User", "email", email, "password", "correct-password"
        ), Map.class);
        ResponseEntity<Map> login = rest.postForEntity("/api/auth/login",
                Map.of("email", email, "password", "correct-password"), Map.class);
        return (String) login.getBody().get("token");
    }

    private HttpEntity<?> authed(Object body, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(body, headers);
    }

    private UUID basketballId() {
        return sports.findByName("Basketball").map(Sport::getId).orElseThrow();
    }

    private UUID createLeague(String ownerToken) {
        ResponseEntity<Map> response = rest.exchange("/api/leagues", HttpMethod.POST,
                authed(Map.of("name", "Rec League " + UUID.randomUUID(), "sportId", basketballId()), ownerToken), Map.class);
        return UUID.fromString((String) response.getBody().get("id"));
    }

    private UUID createTeam(UUID leagueId, String name, String ownerToken) {
        ResponseEntity<Map> response = rest.exchange("/api/teams/league/" + leagueId, HttpMethod.POST,
                authed(Map.of("name", name), ownerToken), Map.class);
        return UUID.fromString((String) response.getBody().get("id"));
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    private String owner, season, home, away;
    private UUID league, sharks, wolves;

    private String path(UUID leagueId, String seasonId, UUID teamId) {
        return "/api/leagues/"+leagueId+"/seasons/"+seasonId+"/teams/"+teamId;
    }

    private Map post(String path, Object body, String token, int status) {
        var response = rest.exchange(path+"/roster",HttpMethod.POST,authed(body,token),Map.class);
        assertThat(response.getStatusCode().value()).isEqualTo(status);
        return response.getBody();
    }

    private Map[] get(String path, String token) {
        return rest.exchange(path,HttpMethod.GET,authed(null,token),Map[].class).getBody();
    }

    private Map<String,Object> fresh() {
        return Map.of("requestId",UUID.randomUUID(),"firstName","Jo","lastName","Chen","jerseyNumber",0);
    }

    @org.junit.jupiter.api.BeforeEach
    void setup() {
        owner = registerAndLogin(UUID.randomUUID()+"@example.com");
        league = createLeague(owner);
        sharks = createTeam(league,"Sharks",owner);
        wolves = createTeam(league,"Wolves",owner);
        season = (String)rest.exchange("/api/leagues/"+league+"/seasons/active",HttpMethod.GET,
                authed(null,owner),Map.class).getBody().get("id");
        home=path(league,season,sharks);
        away=path(league,season,wolves);
    }

    @Test
    void returningPlayerKeepsTheirPastAndOneCurrentTeam() {
        var create = fresh();
        var original = post(home,create,owner,200);
        assertThat(post(home,create,owner,200)).isEqualTo(original);
        post(away,fresh(),owner,409);
        var player = original.get("playerId");
        var next = (String)rest.exchange("/api/leagues/"+league+"/seasons",HttpMethod.POST,
                authed(Map.of("name","Winter","activate",true),owner),Map.class).getBody().get("id");
        var target=path(league,next,wolves);
        var candidates=get(target+"/candidates",owner);
        assertThat(candidates).hasSize(1);
        assertThat(candidates[0]).containsEntry("lastTeam","Sharks").containsEntry("lastJersey",0)
                .doesNotContainKeys("user","email","birthdate");
        var request=Map.of("requestId",UUID.randomUUID(),"playerId",player,"jerseyNumber",12,"position","Guard");
        post(home,request,owner,409);
        var result=post(target,request,owner,200);
        assertThat(result).containsEntry("playerId",player).containsEntry("jerseyNumber",12);
        post(path(league,next,sharks),Map.of("requestId",UUID.randomUUID(),"playerId",player),owner,409);
        assertThat(get(home+"/roster",owner)).containsExactly(original);
        assertThat(rest.exchange(home+"/roster/"+original.get("entryId"),HttpMethod.DELETE,
                authed(null,owner),String.class).getStatusCode().value()).isEqualTo(409);
    }

    @Test
    void transferIsAtomicAuditedAndReplaySafe() {
        var player=post(home,fresh(),owner,200);
        post(away,Map.of("requestId",UUID.randomUUID(),"firstName","Sam","lastName","Lee","jerseyNumber",8),owner,200);
        var move = new java.util.HashMap<String,Object>();
        move.put("playerId",player.get("playerId"));
        move.put("fromEntryId",player.get("entryId"));
        move.put("jerseyNumber",8);
        move.put("requestId",UUID.randomUUID());
        post(away,move,owner,409);
        assertThat(get(home+"/roster",owner)).containsExactly(player);
        move.put("jerseyNumber",9);
        var moved=post(away,move,owner,200);
        assertThat(post(away,move,owner,200)).isEqualTo(moved);
        assertThat(get(home+"/roster",owner)).isEmpty();
        assertThat(get(away+"/roster",owner)).hasSize(2);
        assertThat(db.queryForObject("select previous_team_name from roster_registration where id=?",String.class,
                move.get("requestId"))).isEqualTo("Sharks");
        move.put("requestId",UUID.randomUUID());
        post(away,move,owner,409);
        assertThat(rest.exchange(away+"/roster/"+moved.get("entryId"),HttpMethod.DELETE,authed(null,owner),
                String.class).getStatusCode().value()).isEqualTo(200);
        assertThat(get(home+"/candidates",owner)).hasSize(2);
    }

    @Test
    void enforcesLeagueAndManagerBoundaries() {
        var other=createLeague(owner);
        var foreign=createTeam(other,"Other",owner);
        var foreignPlayer=rest.exchange("/api/teams/"+foreign+"/players",HttpMethod.POST,
                authed(Map.of("firstName","Pat","lastName","Two"),owner),Map.class).getBody().get("playerId");
        post(home,Map.of("requestId",UUID.randomUUID(),"playerId",foreignPlayer),owner,404);
        post(path(league,season,foreign),fresh(),owner,404);
        String manager=registerAndLogin(UUID.randomUUID()+"@example.com");
        assertThat(rest.exchange(home+"/candidates",HttpMethod.GET,authed(null,manager),String.class)
                .getStatusCode().value()).isEqualTo(403);
        var code=rest.exchange("/api/leagues/"+league+"/invites",HttpMethod.POST,
                authed(Map.of("role","TEAM_MANAGER","teamId",sharks),owner),Map.class).getBody().get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        var player=post(away,fresh(),owner,200);
        assertThat(get(home+"/candidates",manager)).hasSize(1);
        post(away,fresh(),manager,403);
        post(home,Map.of("requestId",UUID.randomUUID(),"playerId",player.get("playerId"),
                "fromEntryId",player.get("entryId")),manager,403);
        post(home,Map.of("requestId",UUID.randomUUID(),"firstName","Jo","lastName","Chen","confirmNamesake",true),manager,200);
        assertThat(get(home+"/candidates",manager)).hasSize(2);
    }

    @Test
    void twoTeamsCannotClaimOneReturningPlayerConcurrently() throws Exception {
        var player=post(home,fresh(),owner,200);
        rest.exchange(home+"/roster/"+player.get("entryId"),HttpMethod.DELETE,authed(null,owner),String.class);
        var gate=new java.util.concurrent.CompletableFuture<Void>();
        var calls=List.of(home,away).stream().map(path -> gate.thenApplyAsync(ignored ->
                rest.exchange(path+"/roster",HttpMethod.POST,authed(Map.of("requestId",UUID.randomUUID(),
                        "playerId",player.get("playerId")),owner),Map.class).getStatusCode().value())).toList();
        gate.complete(null);
        assertThat(List.of(calls.get(0).get(15,java.util.concurrent.TimeUnit.SECONDS),
                calls.get(1).get(15,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        assertThat(get(home+"/roster",owner).length+get(away+"/roster",owner).length).isOne();
    }
}
