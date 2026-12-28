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

class EligibilityTest extends AbstractIntegrationTest {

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
    private Map call(String path, HttpMethod method, Object body, String token, int expected) {
        var response=rest.exchange(path,method,authed(body,token),Map.class);
        assertThat(response.getStatusCode().value()).isEqualTo(expected);
        return response.getBody();
    }

    private Map rules(int revision,int fee,String wording) {
        return call(home+"/checks/rules",HttpMethod.PUT,Map.of("expected",revision,"fee",fee,
                "currency","USD","wording",wording),owner,200);
    }

    private Map row(Map board) { return (Map)((List)board.get("players")).get(0); }
    private Map details(Map board) { return (Map)row(board).get("details"); }
    private Map<String,Object> event(int version,int expected,String kind,int amount,String detail) {
        var body=new java.util.HashMap<String,Object>();
        body.put("requestId",UUID.randomUUID());
        body.put("ruleRevision",version);
        body.put("expected",expected);
        body.put("kind",kind);
        body.put("amount",amount);
        body.put("detail",detail);
        if (kind.equals("ACCEPT")) body.put("signedOn","2026-01-01");
        return body;
    }

    @Test
    void holdsAndReleaseRequireCurrentEntryAndSeason() {
        var placement=post(home,fresh(),owner,200);
        String path=home+"/checks/"+placement.get("entryId");
        assertThat(row(call(home+"/checks",HttpMethod.GET,null,owner,200))).containsEntry("status","NOT_REVIEWED");
        var hold=event(0,0,"HOLD",0,"Review");
        assertThat(row(call(path,HttpMethod.POST,hold,owner,200))).containsEntry("status","INELIGIBLE");
        call(path,HttpMethod.POST,event(0,0,"RELEASE",0,""),owner,409);
        assertThat(row(call(path,HttpMethod.POST,event(0,1,"RELEASE",0,""),owner,200))).containsEntry("status","ELIGIBLE");
        call(away+"/checks/"+placement.get("entryId"),HttpMethod.POST,hold,owner,404);
        var foreign=createLeague(owner);
        call(path(foreign,season,sharks)+"/checks",HttpMethod.GET,null,owner,404);
        call("/api/leagues/"+league+"/seasons",HttpMethod.POST,Map.of("name","New","activate",true),owner,200);
        call(path,HttpMethod.POST,event(0,2,"HOLD",0,"Check"),owner,409);
        assertThat(call(home+"/checks",HttpMethod.GET,null,owner,200)).containsEntry("active",false);
    }

    @Test
    void waiverAcceptanceIsVersionedAndCanBeRevoked() {
        String path=home+"/checks/"+post(home,fresh(),owner,200).get("entryId");
        assertThat(row(rules(0,0,"First wording"))).containsEntry("status","NOT_REVIEWED");
        call(path,HttpMethod.POST,event(1,0,"ACCEPT",0," "),owner,400);
        var signed=call(path,HttpMethod.POST,event(1,0,"ACCEPT",0,"Jo Chen"),owner,200);
        assertThat(row(signed)).containsEntry("status","NOT_REVIEWED");
        assertThat(details(rules(1,100,"First wording"))).containsEntry("accepted",true);
        var changed=rules(2,100,"Second wording");
        assertThat(details(changed)).containsEntry("accepted",false);
        assertThat(((List)changed.get("rules")).get(1).toString()).contains("First wording");
        call(path,HttpMethod.POST,event(2,1,"ACCEPT",0,"Jo Chen"),owner,409);
        call(path,HttpMethod.POST,event(3,1,"ACCEPT",0,"Jo Chen"),owner,200);
        assertThat(details(call(path,HttpMethod.POST,event(3,2,"REVOKE",0,"Correction"),owner,200)))
                .containsEntry("accepted",false);
    }
    @Test
    void manualDecisionSurvivesUnpaidFeesChangesRefundsAndTransfer() {
        var placement=post(home,fresh(),owner,200);
        String path=home+"/checks/"+placement.get("entryId");
        var initial=call(home+"/checks",HttpMethod.GET,null,owner,200);
        assertThat(((Map)((List)initial.get("rules")).get(0)).get("currency")).isEqualTo("USD");
        rules(0,10000,"League wording");
        assertThat(row(call(path,HttpMethod.POST,event(1,0,"RELEASE",0,"Approved"),owner,200)))
                .containsEntry("status","ELIGIBLE");
        var fractional=event(1,1,"PAYMENT",1,"");
        fractional.put("amount",1.5);
        call(path,HttpMethod.POST,fractional,owner,400);
        var payment=event(1,1,"PAYMENT",6000,"Receipt 1");
        var saved=call(path,HttpMethod.POST,payment,owner,200);
        assertThat(details(saved)).containsEntry("net",6000).containsEntry("due",4000);
        assertThat(call(path,HttpMethod.POST,payment,owner,200)).isEqualTo(saved);
        payment.put("amount",5000);
        call(path,HttpMethod.POST,payment,owner,409);
        call(path,HttpMethod.POST,event(1,2,"PAYMENT",4001,""),owner,400);
        call(path,HttpMethod.POST,event(1,2,"REFUND",6001,""),owner,400);
        call(path,HttpMethod.POST,event(1,2,"PAYMENT",4000,""),owner,200);
        var refund=call(path,HttpMethod.POST,event(1,3,"REFUND",3500,"Returned"),owner,200);
        assertThat(details(refund)).containsEntry("due",3500);
        assertThat(row(refund)).containsEntry("status","ELIGIBLE");
        assertThat(details(call(path,HttpMethod.POST,event(1,4,"WAIVE",0,"Scholarship"),owner,200)))
                .containsEntry("due",0).containsEntry("net",6500);
        call(path,HttpMethod.POST,event(1,5,"RESTORE",0,""),owner,200);
        post(away,Map.of("requestId",UUID.randomUUID(),"playerId",placement.get("playerId"),
                "fromEntryId",placement.get("entryId")),owner,200);
        call(path,HttpMethod.POST,event(1,6,"HOLD",0,""),owner,404);
        var moved=call(away+"/checks",HttpMethod.GET,null,owner,200);
        assertThat(row(moved)).containsEntry("status","ELIGIBLE");
        assertThat(details(moved)).containsEntry("due",3500);
    }

    @Test
    void managersOnlySeeTheirTeamsDecision() {
        var placement=post(home,fresh(),owner,200);
        String path=home+"/checks/"+placement.get("entryId");
        rules(0,1200,"Private waiver");
        call(path,HttpMethod.POST,event(1,0,"HOLD",0,"Private reason"),owner,200);
        var manager=registerAndLogin(UUID.randomUUID()+"@example.com");
        call(home+"/checks",HttpMethod.GET,null,manager,403);
        var code=call("/api/leagues/"+league+"/invites",HttpMethod.POST,
                Map.of("role","TEAM_MANAGER","teamId",sharks),owner,200).get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        var visible=call(home+"/checks",HttpMethod.GET,null,manager,200);
        assertThat(visible).doesNotContainKey("rules");
        assertThat(row(visible)).containsOnlyKeys("entryId","name","status").containsEntry("status","INELIGIBLE");
        call(away+"/checks",HttpMethod.GET,null,manager,403);
        call(path,HttpMethod.POST,event(1,1,"RELEASE",0,""),manager,403);
        call(home+"/checks/rules",HttpMethod.PUT,Map.of(),manager,403);
    }

    @Test
    void competingReceiptsCannotDoubleCollectAndNewSeasonsStartClean() throws Exception {
        var placement=post(home,fresh(),owner,200);
        String path=home+"/checks/"+placement.get("entryId");
        rules(0,1000,"");
        var gate=new java.util.concurrent.CompletableFuture<Void>();
        var calls=List.of("A","B").stream().map(ref -> gate.thenApplyAsync(ignored ->
                rest.exchange(path,HttpMethod.POST,authed(event(1,0,"PAYMENT",1000,ref),owner),Map.class)
                        .getStatusCode().value())).toList();
        gate.complete(null);
        assertThat(List.of(calls.get(0).get(15,java.util.concurrent.TimeUnit.SECONDS),
                calls.get(1).get(15,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        var current=call(home+"/checks",HttpMethod.GET,null,owner,200);
        assertThat(details(current)).containsEntry("due",0).containsEntry("net",1000);
        assertThat(row(current)).containsEntry("status","NOT_REVIEWED");
        call(home+"/checks/rules",HttpMethod.PUT,Map.of("expected",0,"fee",2000,"currency","USD","wording",""),owner,409);
        call(home+"/checks/rules",HttpMethod.PUT,Map.of("expected",1,"fee",1000,"currency","CAD","wording",""),owner,409);
        String next=(String)call("/api/leagues/"+league+"/seasons",HttpMethod.POST,
                Map.of("name","Winter","activate",true),owner,200).get("id");
        String target=path(league,next,sharks);
        post(target,Map.of("requestId",UUID.randomUUID(),"playerId",placement.get("playerId")),owner,200);
        var clean=call(target+"/checks",HttpMethod.GET,null,owner,200);
        assertThat(details(clean)).containsEntry("net",0).containsEntry("events",List.of());
        assertThat(row(clean)).containsEntry("status","NOT_REVIEWED");
    }

    private String reportPath() {
        return "/api/leagues/"+league+"/seasons/"+season+"/reconciliation";
    }

    private Map report() {
        var response=rest.exchange(reportPath(),HttpMethod.GET,authed(null,owner),Map.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        return response.getBody();
    }

    @Test
    void seasonReconciliationIncludesRemovedPaymentsAndNeverDoubleCountsTransfers() {
        assertThat((List)report().get("players")).isEmpty();
        rules(0,10000,"Private waiver");
        var jo=post(home,fresh(),owner,200);
        String path=home+"/checks/"+jo.get("entryId");
        call(path,HttpMethod.POST,event(1,0,"RELEASE",0,"Private decision"),owner,200);
        call(path,HttpMethod.POST,event(1,1,"ACCEPT",0,"Private signer"),owner,200);
        var payment=event(1,2,"PAYMENT",6000,"Cash receipt");
        call(path,HttpMethod.POST,payment,owner,200);
        call(path,HttpMethod.POST,payment,owner,200);
        var moved=post(away,Map.of("requestId",UUID.randomUUID(),"playerId",jo.get("playerId"),
                "fromEntryId",jo.get("entryId")),owner,200);
        String movedPath=away+"/checks/"+moved.get("entryId");
        call(movedPath,HttpMethod.POST,event(1,3,"REFUND",500,"Cash return"),owner,200);
        call(movedPath,HttpMethod.POST,event(1,4,"WAIVE",0,"Private reason"),owner,200);
        var sam=post(home,Map.of("requestId",UUID.randomUUID(),"firstName","Sam","lastName","Hill"),owner,200);
        call(home+"/checks/"+sam.get("entryId"),HttpMethod.POST,event(1,0,"PAYMENT",2000,"A"),owner,200);
        var data=report();
        assertThat((List)data.get("players")).hasSize(2);
        assertThat(data.toString()).doesNotContain("Private").contains("Cash receipt","teamAtEntry=Sharks","teamAtEntry=Wolves");
        assertThat((Map)data.get("totals")).containsEntry("fees",20000).containsEntry("net",7500)
                .containsEntry("waived",4500).containsEntry("due",8000).containsEntry("offRosterNet",0);
        call(home+"/roster/"+sam.get("entryId"),HttpMethod.DELETE,null,owner,200);
        assertThat((Map)report().get("totals")).containsEntry("offRosterNet",2000).containsEntry("due",0)
                .containsEntry("net",7500).containsEntry("fees",10000);
        call(movedPath,HttpMethod.POST,event(1,5,"RESTORE",0,""),owner,200);
        assertThat((Map)report().get("totals")).containsEntry("due",4500).containsEntry("waived",0);
        rules(1,4000,"Private waiver");
        assertThat((Map)report().get("totals")).containsEntry("credit",1500).containsEntry("net",7500);
        var next=call("/api/leagues/"+league+"/seasons",HttpMethod.POST,Map.of("name","Next","activate",true),owner,200);
        assertThat((Map)report().get("totals")).containsEntry("net",7500);
        assertThat((List)call(reportPath().replace(season,(String)next.get("id")),HttpMethod.GET,null,owner,200)
                .get("players")).isEmpty();
    }

    @Test
    void seasonReportsArePrivateEvenForAssignedManagers() {
        var manager=registerAndLogin(UUID.randomUUID()+"@example.com");
        call(reportPath(),HttpMethod.GET,null,manager,403);
        var code=call("/api/leagues/"+league+"/invites",HttpMethod.POST,
                Map.of("role","TEAM_MANAGER","teamId",sharks),owner,200).get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        call(reportPath(),HttpMethod.GET,null,manager,403);
        call(reportPath().replace(league.toString(),createLeague(owner).toString()),HttpMethod.GET,null,owner,404);
    }

    @Test
    void participationCarriesIdentityButPreservesPriorRosters() {
        var first=post(home,fresh(),owner,200);
        var base="/api/leagues/"+league+"/seasons";
        String next=(String)call(base,HttpMethod.POST,Map.of("name","New","activate",true,"startEmpty",true),owner,200).get("id");
        var path=base+"/"+next+"/teams";
        var pick=Map.of("expectedTeamIds",List.of(),"teamIds",List.of(sharks));
        var returning=Map.of("playerId",first.get("playerId"),"requestId",UUID.randomUUID());
        post(path+"/"+sharks,returning,owner,409);
        call("/api/teams/"+sharks+"/players",HttpMethod.POST,fresh(),owner,400);
        for(int i=0;i<2;i++) assertThat((List)call(path,HttpMethod.PUT,pick,owner,200).get("teamIds"))
                .containsExactly(sharks.toString());
        post(path+"/"+sharks,returning,owner,200);
        call(path,HttpMethod.PUT,Map.of("expectedTeamIds",List.of(sharks),"teamIds",List.of(wolves)),owner,409);
        call(base+"/"+season+"/teams",HttpMethod.PUT,pick,owner,409);
        call("/api/teams/"+sharks,HttpMethod.DELETE,null,owner,409);
        assertThat(get(home+"/roster",owner)).containsExactly(first);
        assertThat((List)call(base+"/active",HttpMethod.GET,null,owner,200).get("teamIds")).containsExactly(sharks.toString());
        createTeam(league,"New team",owner);
        assertThat((List)java.util.Arrays.stream(get(base,owner)).filter(s->s.get("id").equals(season)).findFirst()
                .orElseThrow().get("teamIds")).hasSize(2);
    }

    @Test
    void entrySelectionChecksRoleLeagueDuplicatesAndStaleWrites() {
        var path="/api/leagues/"+league+"/seasons/"+season+"/teams";
        var pick=Map.of("expectedTeamIds",List.of(sharks,wolves),"teamIds",List.of(sharks));
        var manager=registerAndLogin(UUID.randomUUID()+"@example.com");
        call(path,HttpMethod.PUT,pick,manager,403);
        var code=call("/api/leagues/"+league+"/invites",HttpMethod.POST,
                Map.of("role","TEAM_MANAGER","teamId",sharks),owner,200).get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        call(path,HttpMethod.PUT,pick,manager,403);
        var foreign=createLeague(owner);
        call(path.replace(league.toString(),foreign.toString()),HttpMethod.PUT,pick,owner,404);
        call(path,HttpMethod.PUT,Map.of("expectedTeamIds",List.of(sharks,wolves),"teamIds",
                List.of(createTeam(foreign,"Other",owner))),owner,400);
        call(path,HttpMethod.PUT,Map.of("expectedTeamIds",List.of(sharks,wolves),"teamIds",List.of(sharks,sharks)),owner,400);
        call(path,HttpMethod.PUT,pick,owner,200);
        call(path,HttpMethod.PUT,Map.of("expectedTeamIds",List.of(sharks,wolves),"teamIds",List.of(wolves)),owner,409);
        call(path,HttpMethod.PUT,Map.of("expectedTeamIds",List.of(sharks),"teamIds",List.of()),owner,200);
    }

    @Test
    void dashboardReadinessCountsRosteredPlayersAndKeepsManualDecisionsSeparate() {
        var entry=post(home,fresh(),owner,200);
        rules(0,5000,"Season waiver");
        var path=home+"/checks/"+entry.get("entryId");
        call(path,HttpMethod.POST,event(1,0,"RELEASE",0,""),owner,200);
        var board=call(intake(),HttpMethod.GET,null,owner,200);
        var stats=(Map)((Map)board.get("readiness")).get(sharks.toString());
        assertThat(stats).containsEntry("eligible",1).containsEntry("unreviewed",0)
                .containsEntry("held",0).containsEntry("missingWaivers",1).containsEntry("unpaid",1);
        call(path,HttpMethod.POST,event(1,1,"WAIVE",0,"Scholarship"),owner,200);
        rules(1,5000,"");
        var updated=(Map)call(intake(),HttpMethod.GET,null,owner,200).get("readiness");
        assertThat((Map)updated.get(sharks.toString())).containsEntry("eligible",1)
                .containsEntry("missingWaivers",0).containsEntry("unpaid",0);
    }

    private String intake() { return "/api/leagues/"+league+"/seasons/"+season+"/intake"; }
    private String applicant() { return registerAndLogin(UUID.randomUUID()+"@example.com"); }
    private Map config(int revision,boolean open,int limit) {
        return Map.of("expected",revision,"open",open,"limits",List.of(
                Map.of("team",sharks,"capacity",limit),Map.of("team",wolves)));
    }
    private Object openIntake() { return call(intake(),HttpMethod.PUT,config(0,true,1),owner,200).get("key"); }
    private Map apply(String token,Object key,int version,boolean accepted,int status) {
        var response=rest.exchange("/api/registration/mine",HttpMethod.POST,authed(Map.of(
                "team",sharks,"key",key,"ruleRevision",version,"accepted",accepted,"position","Guard"),token),String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(status);
        return status==200?get("/api/registration/mine",token)[0]:null;
    }
    private Map approve(Object id,int status) {
        return call(intake()+"/"+id,HttpMethod.PUT,Map.of("expected",0,"approve",true,"confirmNew",true),owner,status);
    }

    @Test
    void applicationScopeDeadlineAndRevocation() {
        String outsider=applicant();
        call(intake(),HttpMethod.GET,null,outsider,403);
        call(intake(),HttpMethod.PUT,config(0,true,1),outsider,403);
        call(intake().replace(league.toString(),createLeague(owner).toString()),HttpMethod.GET,null,owner,404);
        var expired=new java.util.HashMap<>(config(0,true,1));
        expired.put("deadline","2020-01-01T00:00:00Z");
        call(intake(),HttpMethod.PUT,expired,owner,400);
        Object key=openIntake();
        var form=Map.of("key",key);
        String route="/api/registration/form";
        assertThat(rest.postForEntity(route,form,String.class).getStatusCode().value()).isEqualTo(401);
        assertThat(call(route,HttpMethod.POST,form,outsider,200)).doesNotContainKeys("queue","key","applicant");
        call(route,HttpMethod.POST,Map.of("key",season),outsider,404);
        call(intake(),HttpMethod.PUT,config(0,false,1),owner,409);
        call(intake(),HttpMethod.PUT,config(1,false,1),owner,200);
        call(route,HttpMethod.POST,form,outsider,404);
        var next=call(intake(),HttpMethod.PUT,config(2,true,1),owner,200);
        assertThat(next.get("key")).isNotEqualTo(key);
        db.update("update season set intake_deadline=now()-interval '1 minute' where id=?",UUID.fromString(season));
        apply(outsider,next.get("key"),0,false,404);
    }

    @Test
    void fifoReservesPlacesAndApprovalGrantsOnlyMember() {
        String first=applicant(),second=applicant();
        Object key=openIntake();
        var a=apply(first,key,0,false,200);
        apply(first,key,0,false,409);
        var b=apply(second,key,0,false,200);
        assertThat(b).containsEntry("place",2).containsEntry("status","WAITLISTED");
        assertThat(get("/api/registration/mine",owner)).isEmpty();
        call("/api/registration/mine/"+a.get("id"),HttpMethod.PUT,Map.of("expected",0,"withdraw",true),second,404);
        approve(b.get("id"),409);
        post(home,fresh(),owner,409);
        call("/api/teams/"+sharks+"/players",HttpMethod.POST,fresh(),owner,409);
        var placed=post(away,fresh(),owner,200);
        post(home,Map.of("requestId",UUID.randomUUID(),"playerId",placed.get("playerId"),
                "fromEntryId",placed.get("entryId")),owner,409);
        call(intake()+"/"+a.get("id"),HttpMethod.PUT,Map.of("expected",0,"approve",false),owner,200);
        assertThat(get("/api/registration/mine",first)[0]).containsEntry("status","REJECTED");
        assertThat(get("/api/registration/mine",second)[0]).containsEntry("place",1).containsEntry("status","PENDING");
        approve(b.get("id"),200);
        approve(b.get("id"),409);
        assertThat(get("/api/leagues/mine",second)[0]).containsEntry("role","MEMBER");
        assertThat(get("/api/leagues/mine",first)).isEmpty();
        assertThat(get(home+"/roster",owner)).hasSize(1);
        assertThat(row(call(home+"/checks",HttpMethod.GET,null,owner,200))).containsEntry("status","NOT_REVIEWED");
        call(intake(),HttpMethod.GET,null,second,403);
    }

    @Test
    void changedTermsRequireFreshConsentAndExistingOwnerRoleSurvives() {
        rules(0,5000,"First waiver");
        var key=openIntake();
        apply(owner,key,1,false,400);
        var a=apply(owner,key,1,true,200);
        rules(1,5000,"Revised waiver");
        approve(a.get("id"),409);
        var path="/api/registration/mine/"+a.get("id");
        assertThat(rest.exchange(path,HttpMethod.PUT,authed(Map.of("expected",0,"ruleRevision",2,
                "accepted",true),owner),String.class).getStatusCode().value()).isEqualTo(200);
        approve(a.get("id"),409);
        call(intake()+"/"+a.get("id"),HttpMethod.PUT,Map.of("expected",1,"approve",true),owner,200);
        assertThat(details(call(home+"/checks",HttpMethod.GET,null,owner,200)))
                .containsEntry("accepted",true).containsEntry("due",5000);
        assertThat(get("/api/leagues/mine",owner)[0]).containsEntry("role","OWNER");
    }

    @Test
    void concurrentDecisionsAndReturningProfileMatching() throws Exception {
        var returning=post(home,Map.of("requestId",UUID.randomUUID(),"firstName","Test","lastName","User"),owner,200);
        call(home+"/roster/"+returning.get("entryId"),HttpMethod.DELETE,null,owner,200);
        var a=apply(applicant(),openIntake(),0,false,200);
        String route=intake()+"/"+a.get("id");
        call(route,HttpMethod.PUT,Map.of("expected",0,"approve",true),owner,409);
        var body=Map.of("expected",0,"approve",true,"playerId",returning.get("playerId"));
        java.util.function.Supplier<Integer> save=()->rest.exchange(route,HttpMethod.PUT,
                authed(body,owner),String.class).getStatusCode().value();
        var one=java.util.concurrent.CompletableFuture.supplyAsync(save);
        var two=java.util.concurrent.CompletableFuture.supplyAsync(save);
        assertThat(List.of(one.get(),two.get())).containsExactlyInAnyOrder(200,409);
        assertThat(get(home+"/roster",owner)[0]).containsEntry("playerId",returning.get("playerId"));
    }

    @Test
    void signupLandingIsPublicButApplicationDataRequiresSignIn() {
        var page=rest.getForEntity("/api/signup",String.class);
        assertThat(page.getStatusCode().value()).isEqualTo(200);
        assertThat(page.getBody()).contains("signup.js").doesNotContain(league.toString(),season);
        assertThat(rest.getForEntity("/api/signup.js",String.class).getStatusCode().value()).isEqualTo(200);
        assertThat(rest.getForEntity("/api/registration/mine",String.class).getStatusCode().value()).isEqualTo(401);
        String manager=applicant();
        var code=call("/api/leagues/"+league+"/invites",HttpMethod.POST,
                Map.of("role","TEAM_MANAGER","teamId",sharks),owner,200).get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        call(intake(),HttpMethod.GET,null,manager,403);
        var key=openIntake();
        var first=apply(manager,key,0,false,200);
        call(intake()+"/"+first.get("id"),HttpMethod.PUT,Map.of("expected",0,"approve",true),manager,403);
        approve(first.get("id"),200);
        assertThat(get("/api/leagues/mine",manager)[0]).containsEntry("role","TEAM_MANAGER");
    }

    @Test
    void withdrawalsReleasePriorityAndTeamLimitsAreIndependent() {
        String first=applicant(),second=applicant();
        var key=openIntake();
        var a=apply(first,key,0,false,200);
        var b=apply(second,key,0,false,200);
        post(away,fresh(),owner,200);
        var response=rest.exchange("/api/registration/mine/"+a.get("id"),HttpMethod.PUT,
                authed(Map.of("expected",0,"withdraw",true),first),String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        approve(a.get("id"),409);
        approve(b.get("id"),200);
        var third=apply(applicant(),key,0,false,200);
        assertThat(third).containsEntry("status","WAITLISTED");
        approve(third.get("id"),409);
        var roster=get(home+"/roster",owner);
        call(home+"/roster/"+roster[0].get("entryId"),HttpMethod.DELETE,null,owner,200);
        post(home,fresh(),owner,409);
        approve(third.get("id"),200);
        assertThat(get(home+"/roster",owner)).hasSize(1);
    }

    @Test
    void seasonSettingsWorkWithoutTeamsAndRespectScope() {
        var fresh=createLeague(owner);
        String root="/api/leagues/"+fresh+"/seasons/";
        String id=(String)call(root+"active",HttpMethod.GET,null,owner,200).get("id");
        String route=root+id+"/registration-rules";
        var data=Map.of("expected",0,"fee",4250,"currency","USD","wording","");
        call(route,HttpMethod.PUT,data,applicant(),403);
        call(route.replace(fresh.toString(),league.toString()),HttpMethod.GET,null,owner,404);
        call(route,HttpMethod.PUT,data,owner,200);
        var result=call(route,HttpMethod.GET,null,owner,200);
        assertThat((Map)((List)result.get("rules")).get(1)).containsEntry("fee",4250);
        assertThat((List)result.get("players")).isEmpty();
        call(route,HttpMethod.PUT,Map.of("expected",0,"fee",100,"currency","USD","wording",""),owner,409);
        call(root.substring(0,root.length()-1),HttpMethod.POST,Map.of("name","Next","activate",true),owner,200);
        call(route,HttpMethod.PUT,data,owner,409);
    }

    @Test
    void rosterEditsKeepIdentityAndProtectNamesAndHistory() {
        var original=post(home,fresh(),owner,200);
        String route=home+"/roster/"+original.get("entryId");
        var change=Map.of("expected",original,"jerseyNumber",7,"position","Point guard");
        var manager=applicant();
        var code=call("/api/leagues/"+league+"/invites",HttpMethod.POST,
                Map.of("role","TEAM_MANAGER","teamId",sharks),owner,200).get("code");
        rest.postForEntity("/api/invites/redeem",authed(Map.of("code",code),manager),Map.class);
        call(route.replace(home,away),HttpMethod.PUT,change,manager,403);
        call(route.replace(league.toString(),createLeague(owner).toString()),HttpMethod.PUT,change,owner,404);
        call(route,HttpMethod.PUT,Map.of("expected",original,"firstName","Fake","lastName","Name"),manager,403);
        var updated=call(route,HttpMethod.PUT,change,manager,200);
        assertThat(updated).containsEntry("position","Point guard").containsEntry("jerseyNumber",7);
        call(route,HttpMethod.PUT,Map.of("expected",original,"jerseyNumber",8),owner,409);
        post(home,Map.of("requestId",UUID.randomUUID(),"firstName","Casey","lastName","B","jerseyNumber",8),owner,200);
        call(route,HttpMethod.PUT,Map.of("expected",updated,"jerseyNumber",8),owner,409);
        var renamed=call(route,HttpMethod.PUT,Map.of("expected",updated,"firstName","Joey","lastName","Chen"),owner,200);
        assertThat(renamed).containsEntry("playerId",original.get("playerId")).containsEntry("firstName","Joey");
        call("/api/leagues/"+league+"/seasons",HttpMethod.POST,Map.of("name","Next","activate",true),owner,200);
        call(route,HttpMethod.PUT,change,owner,409);
    }
}
