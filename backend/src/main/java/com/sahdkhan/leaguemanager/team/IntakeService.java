package com.sahdkhan.leaguemanager.team;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.season.SeasonRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Service
@Transactional
class IntakeService {
    final JdbcTemplate db;
    private final LeagueAccessService access;
    private final SeasonRepository seasons;
    private final UserRepository users;

    IntakeService(JdbcTemplate db, LeagueAccessService access, SeasonRepository seasons, UserRepository users) {
        this.db=db;
        this.access=access;
        this.seasons=seasons;
        this.users=users;
    }

    record Limit(UUID team, @JsonDeserialize(using=WholeNumber.class) Integer capacity) {}
    record Settings(Integer expected, Boolean open, Instant deadline, List<Limit> limits) {}
    record Club(UUID id,String name,Integer capacity,int rostered,int waiting) {
        int spots() { return capacity==null ? Integer.MAX_VALUE : capacity-rostered; }
    }
    record Window(UUID league, UUID season, String leagueName, String seasonName, UUID key, int revision,
                  Instant deadline, boolean active) {
        boolean open() { return active && key!=null && (deadline==null || Instant.now().isBefore(deadline)); }
    }
    record Terms(int revision,int fee,String currency,String wording) {}
    record Offer(String league,String season,String sport,Instant deadline,String name,Terms terms,List<Club> teams) {}
    record Apply(UUID key, UUID team, String position, Integer ruleRevision, Boolean accepted) {}
    record Mine(UUID id,String league,String season,String team,String status,int place,boolean active,
                int revision,Terms updatedTerms) {}

    static RegistrationService.Conflict conflict(String message) { return new RegistrationService.Conflict(message); }

    Window lock(UUID season) {
        return db.query("""
                select s.league_id,s.id,l.name,s.name,s.intake_key,s.intake_revision,s.intake_deadline,s.is_active
                from season s join league l on l.id=s.league_id where s.id=? for update of s
                """,(r,i)->new Window(r.getObject(1,UUID.class),season,r.getString(3),r.getString(4),
                r.getObject(5,UUID.class),r.getInt(6),r.getTimestamp(7)==null?null:r.getTimestamp(7).toInstant(),
                r.getBoolean(8)),season).stream().findFirst().orElseThrow();
    }

    Window admin(UUID league, UUID season, UUID actor) {
        var target=seasons.findById(season).filter(s->s.getLeague().getId().equals(league)).orElseThrow();
        access.requireAdmin(target.getLeague(),users.findById(actor).orElseThrow());
        var state=lock(season);
        if (!state.active()) throw conflict("Only the active season can accept registrations.");
        return state;
    }

    Terms terms(UUID season) {
        return db.query("""
                select revision,fee,currency,wording from registration_rule where season_id=? order by revision desc limit 1
                """,(r,i)->new Terms(r.getInt(1),r.getInt(2),r.getString(3),r.getString(4)),season)
                .stream().findFirst().orElse(new Terms(0,0,"USD",""));
    }

    List<Club> clubs(UUID season) {
        return db.query("""
                select t.id,t.name,l.capacity,
                (select count(*) from roster_entry r where r.season_id=s.season_id and r.team_id=t.id),
                (select count(*) from season_application a where a.season_id=s.season_id and a.team_id=t.id and status='PENDING')
                from season_team s join team t on t.id=s.team_id
                left join team_limit l on l.season_id=s.season_id and l.team_id=t.id
                where s.season_id=? order by t.name,t.id
                """,(r,i)->new Club(r.getObject(1,UUID.class),r.getString(2),r.getObject(3,Integer.class),
                r.getInt(4),r.getInt(5)),season);
    }

    public void configure(UUID league,UUID season,UUID actor,Settings change) {
        var current=admin(league,season,actor);
        if (!Objects.equals(current.revision(),change.expected())) throw conflict("Settings changed. Reload registration.");
        var teams=clubs(season);
        if (change.open()==null || change.limits()==null || change.limits().size()!=teams.size())
            throw conflict("Check the current season teams.");
        if (change.open() && (teams.isEmpty() || change.deadline()!=null && !change.deadline().isAfter(Instant.now())))
            throw new IllegalArgumentException("Enter teams and choose a future deadline or leave it blank.");
        var seen=new HashSet<UUID>();
        db.update("delete from team_limit where season_id=?",season);
        for (var limit:change.limits()) {
            if (limit==null || !seen.add(limit.team())) throw new IllegalArgumentException("Choose each team once.");
            var team=teams.stream().filter(t->t.id().equals(limit.team())).findFirst().orElseThrow();
            if (limit.capacity()==null) continue;
            if (limit.capacity()<1 || limit.capacity()<team.rostered())
                throw new IllegalArgumentException("Limits must be positive and cover existing rosters.");
            db.update("insert into team_limit values(?,?,?)",season,limit.team(),limit.capacity());
        }
        UUID key=change.open() ? (current.key()==null ? UUID.randomUUID() : current.key()) : null;
        db.update("update season set intake_key=?,intake_revision=intake_revision+1,intake_deadline=? where id=?",
                key,change.deadline()==null?null:Timestamp.from(change.deadline()),season);
    }

    private Window resolve(UUID key) {
        UUID season=db.queryForList("select id from season where intake_key=?",UUID.class,key)
                .stream().findFirst().orElseThrow();
        var scope=lock(season);
        if (!scope.open() || !key.equals(scope.key())) throw new NoSuchElementException();
        return scope;
    }

    public Offer offer(UUID key,UUID actor) {
        var w=resolve(key);
        String sport=seasons.findById(w.season()).orElseThrow().getLeague().getSport().getName();
        return new Offer(w.leagueName(),w.seasonName(),sport,w.deadline(),users.findById(actor).orElseThrow().getFullName(),
                terms(w.season()),clubs(w.season()));
    }

    private Timestamp consent(UUID season,Integer revision,Boolean accepted) {
        var latest=terms(season);
        if (!Objects.equals(latest.revision(),revision)) throw conflict("Terms changed. Review the latest version.");
        if (latest.wording().isBlank()) return null;
        if (!Boolean.TRUE.equals(accepted)) throw new IllegalArgumentException("Accept the season waiver to apply.");
        return Timestamp.from(Instant.now());
    }

    public List<Mine> submit(UUID actor,Apply request) {
        var w=resolve(request.key());
        var user=users.findById(actor).orElseThrow();
        var team=clubs(w.season()).stream().filter(c->c.id().equals(request.team())).findFirst().orElseThrow();
        String position=request.position()==null ? "" : request.position().strip();
        if (position.length()>50) throw new IllegalArgumentException("Position is too long.");
        var signed=consent(w.season(),request.ruleRevision(),request.accepted());
        if (Boolean.TRUE.equals(db.queryForObject("""
                select exists(select 1 from roster_entry r join player p on p.id=r.player_id
                where r.season_id=? and p.user_id=?)
                """,Boolean.class,w.season(),actor))) throw conflict("You already have a roster spot.");
        int saved=db.update("""
                insert into season_application(id,season_id,applicant,team_id,team_name,first_name,last_name,
                position,rule_revision,accepted_at) values(?,?,?,?,?,?,?,?,?,?)
                on conflict(season_id,applicant) do nothing
                """,UUID.randomUUID(),w.season(),actor,team.id(),team.name(),user.getFirstName(),user.getLastName(),
                position,request.ruleRevision(),signed);
        if (saved==0) throw conflict("You already applied. Check My applications.");
        return mine(actor);
    }

    public List<Mine> mine(UUID actor) {
        return db.query("""
                select a.id,l.name,s.name,a.team_name,a.status,s.is_active,a.revision,a.rule_revision,a.season_id,
                    (select count(*) from season_application b where b.season_id=a.season_id and b.team_id=a.team_id
                        and b.status='PENDING' and b.sequence_no<=a.sequence_no),
                    lim.capacity,(select count(*) from roster_entry r where r.season_id=a.season_id and r.team_id=a.team_id)
                from season_application a join season s on s.id=a.season_id join league l on l.id=s.league_id
                left join team_limit lim on lim.season_id=a.season_id and lim.team_id=a.team_id
                where a.applicant=? order by a.sequence_no desc
                """,(r,i)->{
            boolean pending="PENDING".equals(r.getString(5));
            var rule=pending ? terms(r.getObject(9,UUID.class)) : null;
            int place=pending ? r.getInt(10) : 0;
            boolean wait=pending && r.getObject(11)!=null && place>r.getInt(11)-r.getInt(12);
            return new Mine(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),
                    wait?"WAITLISTED":r.getString(5),place,r.getBoolean(6),r.getInt(7),
                    pending && rule.revision()!=r.getInt(8)?rule:null);
        },actor);
    }

    record Update(Integer expected,Boolean withdraw,Integer ruleRevision,Boolean accepted) {}
    public List<Mine> update(UUID actor,UUID id,Update request) {
        UUID season=db.queryForList("select season_id from season_application where id=? and applicant=?",
                UUID.class,id,actor).stream().findFirst().orElseThrow();
        if (!lock(season).active()) throw conflict("This season is inactive.");
        boolean leave=Boolean.TRUE.equals(request.withdraw());
        Timestamp signed=leave?null:consent(season,request.ruleRevision(),request.accepted());
        int saved=db.update("""
                update season_application set revision=revision+1,status=case when ? then 'WITHDRAWN' else status end,
                rule_revision=coalesce(?,rule_revision),accepted_at=case when ? then accepted_at else ? end
                where id=? and applicant=? and status='PENDING' and revision=?
                """,leave,leave?null:request.ruleRevision(),leave,signed,id,actor,request.expected());
        if (saved==0) throw conflict("Application changed. Refresh your applications.");
        return mine(actor);
    }
}
