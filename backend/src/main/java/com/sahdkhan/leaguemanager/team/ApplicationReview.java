package com.sahdkhan.leaguemanager.team;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import static com.sahdkhan.leaguemanager.team.IntakeService.conflict;

@Service
@Transactional
class ApplicationReview {
    private final JdbcTemplate db;
    private final IntakeService intake;
    private final RegistrationService registration;
    private final EligibilityService eligibility;

    ApplicationReview(JdbcTemplate db, IntakeService intake, RegistrationService registration, EligibilityService eligibility) {
        this.eligibility=eligibility;
        this.db=db;
        this.intake=intake;
        this.registration=registration;
    }

    record Candidate(UUID id,String label,boolean linked,boolean rostered) {}
    record Item(UUID id,UUID team,String name,String position,Instant submitted,int revision,
                int place,boolean waitlisted,boolean outdated,List<Candidate> matches) {}
    record Dashboard(UUID key,int revision,Instant deadline,boolean open,IntakeService.Terms terms,
                     List<IntakeService.Club> teams,List<Item> queue,Map<UUID,EligibilityService.Readiness> readiness,int approved,int rejected) {}
    record Decision(Integer expected,Boolean approve,UUID playerId,Boolean confirmNew) {}
    private record Request(UUID id,UUID user,UUID team,String first,String last,String position,
                           Instant submitted,int revision,int rule,Timestamp signed) {}

    private List<Request> queue(UUID season) {
        return db.query("""
                select id,applicant,team_id,first_name,last_name,position,submitted_at,revision,rule_revision,accepted_at
                from season_application where season_id=? and status='PENDING' order by sequence_no
                """,(r,i)->new Request(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),
                r.getString(4),r.getString(5),r.getString(6),r.getTimestamp(7).toInstant(),r.getInt(8),r.getInt(9),
                r.getTimestamp(10)),season);
    }

    private List<Candidate> matches(UUID league,UUID season,Request a) {
        return db.query("""
                select p.id,p.first_name,p.last_name,p.user_id is not null,r.team_id,
                (select t.name || ' · ' || s.name from roster_entry h join team t on t.id=h.team_id
                 join season s on s.id=h.season_id where h.player_id=p.id order by h.created_at desc limit 1)
                from player p left join roster_entry r on r.player_id=p.id and r.season_id=?
                where p.league_id=? and (p.user_id=? or (p.user_id is null and lower(trim(p.first_name))=lower(trim(?))
                    and lower(trim(p.last_name))=lower(trim(?)))) order by p.user_id nulls last,p.id
                """,(r,i)->new Candidate(r.getObject(1,UUID.class),r.getString(2)+" "+r.getString(3)
                    +" · "+Objects.toString(r.getString(6),"No roster history")+" · "+r.getString(1).substring(0,6),
                    r.getBoolean(4),r.getObject(5)!=null),season,league,a.user(),a.first(),a.last());
    }

    public Dashboard board(UUID league,UUID season,UUID actor) {
        var window=intake.admin(league,season,actor);
        var terms=intake.terms(season);
        var teams=intake.clubs(season);
        var positions=new HashMap<UUID,Integer>();
        var items=new ArrayList<Item>();
        for (var a:queue(season)) {
            int place=positions.merge(a.team(),1,Integer::sum);
            var club=teams.stream().filter(c->c.id().equals(a.team())).findFirst().orElseThrow();
            items.add(new Item(a.id(),a.team(),a.first()+" "+a.last(),a.position(),a.submitted(),a.revision(),
                    place,place>club.spots(),terms.revision()!=a.rule(),matches(league,season,a)));
        }
        return new Dashboard(window.key(),window.revision(),window.deadline(),window.open(),terms,teams,items,eligibility.readiness(season),
                count(season,"APPROVED"),count(season,"REJECTED"));
    }

    private int count(UUID season,String status) {
        return db.queryForObject("select count(*) from season_application where season_id=? and status=?",
                Integer.class,season,status);
    }

    public Dashboard decide(UUID league,UUID season,UUID actor,UUID id,Decision body) {
        intake.admin(league,season,actor);
        var list=queue(season);
        var a=list.stream().filter(r->r.id().equals(id)).findFirst().orElseThrow(()->conflict("Already reviewed. Reload registration."));
        if (body.approve()==null || !Objects.equals(a.revision(),body.expected())) throw conflict("Application changed. Reload registration.");
        UUID player=null;
        if (body.approve()) {
            if (!list.stream().filter(r->r.team().equals(a.team())).findFirst().orElseThrow().id().equals(id))
                throw conflict("Review the first player in this team's queue first.");
            var team=intake.clubs(season).stream().filter(c->c.id().equals(a.team())).findFirst().orElseThrow();
            if (team.spots()<1) throw conflict("This team is full.");
            var terms=intake.terms(season);
            if (terms.revision()!=a.rule() || !terms.wording().isBlank() && a.signed()==null)
                throw conflict("The player must review updated terms.");
            var options=matches(league,season,a);
            var linked=options.stream().filter(Candidate::linked).findFirst();
            player=body.playerId();
            if (linked.isPresent() && !linked.get().id().equals(player)) throw conflict("Use the linked profile.");
            if (player!=null) {
                var selected=player;
                if (options.stream().noneMatch(c->c.id().equals(selected) && !c.rostered()))
                    throw conflict("This profile is unavailable or already rostered.");
            } else if (!options.isEmpty() && !Boolean.TRUE.equals(body.confirmNew())) {
                throw conflict("Review matching profiles first.");
            }
            var entry=registration.place(league,season,a.team(),actor,new RegistrationService.Request(
                    UUID.randomUUID(),player,null,player==null?a.first():null,player==null?a.last():null,
                    null,a.position(),true),true);
            player=entry.playerId();
            if (db.update("update player set user_id=? where id=? and league_id=? and (user_id is null or user_id=?)",
                    a.user(),player,league,a.user())!=1) throw conflict("Profile changed. Reload registration.");
            db.update("""
                    insert into league_member(id,user_id,league_id,role) values(?,?,?,'MEMBER')
                    on conflict(user_id,league_id) do nothing
                    """,UUID.randomUUID(),a.user(),league);
            if (a.signed()!=null) {
                String signer=a.first()+" "+a.last();
                db.update("""
                        insert into registration_event(id,season_id,player_id,entry_id,actor_id,revision,rule_revision,
                        kind,detail,signed_on) select ?,?,?,?,?,coalesce(max(revision),0)+1,?,'ACCEPT',?,?
                        from registration_event where season_id=? and player_id=?
                        """,UUID.randomUUID(),season,player,entry.entryId(),a.user(),a.rule(),
                        signer.substring(0,Math.min(160,signer.length())),a.signed().toInstant().atZone(ZoneOffset.UTC).toLocalDate(),
                        season,player);
            }
        }
        db.update("""
                update season_application set status=?,player_id=?,decided_by=?,decided_at=now(),revision=revision+1 where id=?
                """,body.approve()?"APPROVED":"REJECTED",player,actor,id);
        return board(league,season,actor);
    }
}
