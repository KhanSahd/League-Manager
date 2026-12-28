package com.sahdkhan.leaguemanager.team;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.league.LeagueRole;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@Service
class EligibilityService {
    private final JdbcTemplate db;
    private final LeagueAccessService access;
    private final TeamRepository teams;
    private final IntakeService intake;
    private final UserRepository users;

    EligibilityService(JdbcTemplate db, LeagueAccessService access, TeamRepository teams, UserRepository users, IntakeService intake) {
        this.intake=intake;
        this.db = db;
        this.access = access;
        this.teams = teams;
        this.users = users;
    }

    record Rule(int revision, int fee, String currency, int waiverVersion, String wording) {}
    record Edit(Integer expected, @JsonDeserialize(using=WholeNumber.class) Integer fee, String currency, String wording) {}
    enum Kind { HOLD, RELEASE, ACCEPT, REVOKE, PAYMENT, REFUND, WAIVE, RESTORE }
    record Command(UUID requestId, Integer expected, Integer ruleRevision, Kind kind,
                   @JsonDeserialize(using=WholeNumber.class) Integer amount, String detail, LocalDate signedOn) {}
    record Event(int ruleRevision, Kind kind, int amount, String detail, LocalDate signedOn, Instant recordedAt) {}
    enum Status { NOT_REVIEWED, ELIGIBLE, INELIGIBLE }
    record Details(Status decision, boolean accepted, boolean waived, int net, int due, List<Event> events) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Row(UUID entryId, String name, Status status, Details details) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Board(boolean active, List<Rule> rules, List<Row> players) {}
    record Scope(UUID league, UUID season, UUID team, boolean admin, boolean active) {}
    static class Conflict extends RuntimeException {
        Conflict(String message) { super(message); }
    }

    private Scope scope(UUID league, UUID season, UUID team, UUID actor, boolean write) {
        Team target = teams.findById(team).filter(t -> league.equals(t.getLeague().getId())).orElseThrow();
        var user = users.findById(actor).orElseThrow();
        var member = write ? access.requireAdmin(target.getLeague(),user)
                : access.requireTeamManageAccess(target.getLeague(),user,target);
        boolean active = db.queryForList("select is_active from season where id=? and league_id=? " +
                (write ? "for update" : "for share"),Boolean.class,season,league).stream().findFirst().orElseThrow();
        if (write && !active) throw new Conflict("Only the active season can be changed.");
        return new Scope(league,season,team,member.getRole()!=LeagueRole.TEAM_MANAGER,active);
    }

    private List<Rule> versions(UUID season) {
        var rules = db.query("""
                select revision,fee,currency,waiver_version,wording from registration_rule
                where season_id=? order by revision
                """,(rs,i)->new Rule(rs.getInt(1),rs.getInt(2),rs.getString(3),rs.getInt(4),rs.getString(5)),season);
        rules.add(0,new Rule(0,0,"USD",0,""));
        return rules;
    }

    private Map<UUID,List<Event>> history(Scope scope) {
        Map<UUID,List<Event>> result = new HashMap<>();
        db.query("""
                select e.player_id,e.rule_revision,e.kind,e.amount,e.detail,e.signed_on,e.created_at
                from registration_event e join roster_entry r on r.season_id=e.season_id and r.player_id=e.player_id
                where e.season_id=? and r.team_id=? order by e.revision
                """,rs -> {
            UUID player = rs.getObject(1,UUID.class);
            result.computeIfAbsent(player,key->new ArrayList<>()).add(new Event(rs.getInt(2),
                    Kind.valueOf(rs.getString(3)),rs.getInt(4),rs.getString(5),rs.getObject(6,LocalDate.class),
                    rs.getTimestamp(7).toInstant()));
        },scope.season(),scope.team());
        return result;
    }

    static Details summarize(List<Rule> rules, List<Event> events) {
        Rule rule = rules.get(rules.size()-1);
        Status decision = Status.NOT_REVIEWED;
        boolean accepted = false, waived = false;
        int net = 0;
        for (Event event : events) {
            switch (event.kind()) {
                case HOLD -> decision = Status.INELIGIBLE;
                case RELEASE -> decision = Status.ELIGIBLE;
                case ACCEPT -> accepted = rules.get(event.ruleRevision()).waiverVersion()==rule.waiverVersion();
                case REVOKE -> accepted = false;
                case PAYMENT -> net += event.amount();
                case REFUND -> net -= event.amount();
                case WAIVE -> waived = true;
                case RESTORE -> waived = false;
            }
        }
        return new Details(decision,accepted,waived,net,waived ? 0 : Math.max(0,rule.fee()-net),events);
    }

    @Transactional
    public Board read(UUID league, UUID season, UUID team, UUID actor) {
        return board(scope(league,season,team,actor,false));
    }

    record Readiness(int eligible, int unreviewed, int held, int missingWaivers, int unpaid) {}

    // Called only from the authorized application dashboard. Reuse the same rules as player checks.
    Map<UUID,Readiness> readiness(UUID season) {
        var rules=versions(season);
        boolean required=!rules.get(rules.size()-1).wording().isBlank();
        var byTeam=new HashMap<UUID, Map<UUID,List<Event>>>();
        db.query("""
                select r.team_id,r.player_id,e.rule_revision,e.kind,e.amount
                from roster_entry r left join registration_event e
                    on e.season_id=r.season_id and e.player_id=r.player_id
                where r.season_id=? order by r.team_id,r.player_id,e.revision
                """,rs->{
            var events=byTeam.computeIfAbsent(rs.getObject(1,UUID.class),k->new HashMap<>())
                    .computeIfAbsent(rs.getObject(2,UUID.class),k->new ArrayList<>());
            if (rs.getString(4)!=null) events.add(new Event(rs.getInt(3),Kind.valueOf(rs.getString(4)),
                    rs.getInt(5),"",null,null));
        },season);
        var counts=new HashMap<UUID,Readiness>();
        byTeam.forEach((team,players)->{
            int eligible=0,unreviewed=0,held=0,missing=0,unpaid=0;
            for (var events:players.values()) {
                var state=summarize(rules,events);
                switch (state.decision()) {
                    case ELIGIBLE -> eligible++;
                    case NOT_REVIEWED -> unreviewed++;
                    case INELIGIBLE -> held++;
                }
                if (required && !state.accepted()) missing++;
                if (state.due()>0) unpaid++;
            }
            counts.put(team,new Readiness(eligible,unreviewed,held,missing,unpaid));
        });
        return counts;
    }

    private Board board(Scope scope) {
        var rules = versions(scope.season());
        var events = history(scope);
        var rows = db.query("""
                select r.id,p.id,p.first_name,p.last_name from roster_entry r join player p on p.id=r.player_id
                where r.team_id=? and r.season_id=? and p.league_id=? order by p.last_name,p.first_name,p.id
                """,(rs,i)->{
            var details = summarize(rules,events.getOrDefault(rs.getObject(2,UUID.class),List.of()));
            return new Row(rs.getObject(1,UUID.class),rs.getString(3)+" "+rs.getString(4),details.decision(),
                    scope.admin()?details:null);
        },scope.team(),scope.season(),scope.league());
        return new Board(scope.active(),scope.admin()?rules:null,rows);
    }

    @Transactional
    public Board rules(UUID league, UUID season, UUID team, UUID actor, Edit edit) {
        var scope = scope(league,season,team,actor,true);
        changeRules(season,actor,edit);
        return board(scope);
    }

    @Transactional
    public Board seasonRules(UUID league, UUID season, UUID actor, Edit edit) {
        intake.admin(league,season,actor);
        if (edit!=null) changeRules(season,actor,edit);
        return new Board(true,versions(season),List.of());
    }

    private void changeRules(UUID season,UUID actor,Edit edit) {
        var rules = versions(season);
        Rule current = rules.get(rules.size()-1);
        if (edit.expected()==null || edit.fee()==null || edit.fee()<0 || edit.fee()>99999999 ||
                edit.currency()==null || !Set.of("CAD","USD").contains(edit.currency()) ||
                edit.wording()==null || edit.wording().length()>12000)
            throw new IllegalArgumentException("Check the fee, currency and waiver text.");
        String wording = edit.wording().strip();
        if (current.revision()>0 && !current.currency().equals(edit.currency()))
            throw new Conflict("Season currency cannot change after setup.");
        if (current.fee()==edit.fee() && current.currency().equals(edit.currency()) && current.wording().equals(wording)
                && current.revision()>0) return;
        if (current.revision()!=edit.expected()) throw new Conflict("Rules changed. Reload before saving.");
        int version = current.waiverVersion() + (current.wording().equals(wording) ? 0 : 1);
        db.update("""
                insert into registration_rule(season_id,revision,fee,currency,waiver_version,wording,actor_id)
                values(?,?,?,?,?,?,?)
                """,season,current.revision()+1,edit.fee(),edit.currency(),version,wording,actor);
    }

    @Transactional
    public Board record(UUID league, UUID season, UUID team, UUID actor, UUID entry, Command cmd) {
        Scope scope = scope(league,season,team,actor,true);
        UUID player = db.queryForList("""
                select r.player_id from roster_entry r join player p on p.id=r.player_id
                where r.id=? and r.team_id=? and r.season_id=? and p.league_id=? for update of r
                """,UUID.class,entry,team,season,league).stream().findFirst().orElseThrow();
        if (cmd.requestId()==null || cmd.expected()==null || cmd.ruleRevision()==null || cmd.kind()==null)
            throw new IllegalArgumentException("Missing registration information.");
        String detail = cmd.detail()==null ? "" : cmd.detail().strip();
        int amount = cmd.amount()==null ? 0 : cmd.amount();
        boolean money = cmd.kind()==Kind.PAYMENT || cmd.kind()==Kind.REFUND;
        if (detail.length()>160 || (money ? amount<=0 || amount>99999999 : amount!=0) ||
                (cmd.kind()==Kind.ACCEPT)!=(cmd.signedOn()!=null))
            throw new IllegalArgumentException("Check the amount, date and details.");
        if (db.queryForObject("select exists(select 1 from registration_event where id=?)",Boolean.class,cmd.requestId())) {
            boolean same = db.queryForObject("""
                    select exists(select 1 from registration_event where id=? and season_id=? and player_id=?
                    and entry_id=? and actor_id=? and revision=? and rule_revision=? and kind=? and amount=?
                    and detail=? and signed_on is not distinct from ?::date)
                    """,Boolean.class,cmd.requestId(),season,player,entry,actor,cmd.expected()+1,
                    cmd.ruleRevision(),cmd.kind().name(),amount,detail,cmd.signedOn());
            if (!same) throw new Conflict("This request was already used.");
            return board(scope);
        }
        var rules=versions(season);
        var rule=rules.get(rules.size()-1);
        var events=history(scope).getOrDefault(player,List.of());
        if (rule.revision()!=cmd.ruleRevision() || events.size()!=cmd.expected())
            throw new Conflict("Registration changed. Reload and check the history before retrying.");
        Details state=summarize(rules,events);
        boolean allowed=switch(cmd.kind()) {
            case HOLD -> state.decision()!=Status.INELIGIBLE;
            case RELEASE -> state.decision()!=Status.ELIGIBLE;
            case ACCEPT -> !rule.wording().isEmpty() && !state.accepted() && !detail.isBlank()
                    && !cmd.signedOn().isAfter(LocalDate.now(ZoneOffset.UTC));
            case REVOKE -> state.accepted() && !detail.isBlank();
            case PAYMENT -> amount<=state.due();
            case REFUND -> amount<=state.net();
            case WAIVE -> state.due()>0 && !detail.isBlank();
            case RESTORE -> state.waived();
        };
        if (!allowed) throw new IllegalArgumentException("Check the current status, amount and required details.");
        db.update("""
                insert into registration_event(id,season_id,player_id,entry_id,actor_id,revision,
                    rule_revision,kind,amount,detail,signed_on) values(?,?,?,?,?,?,?,?,?,?,?)
                """,cmd.requestId(),season,player,entry,actor,events.size()+1,rule.revision(),
                cmd.kind().name(),amount,detail,cmd.signedOn());
        return board(scope);
    }
}
