package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
class RegistrationService {
    private final JdbcTemplate db;
    private final LeagueAccessService access;
    private final TeamRepository teams;
    private final UserRepository users;

    RegistrationService(JdbcTemplate db, LeagueAccessService access, TeamRepository teams, UserRepository users) {
        this.db = db;
        this.access = access;
        this.teams = teams;
        this.users = users;
    }

    record Request(UUID requestId, UUID playerId, UUID fromEntryId, String firstName, String lastName,
                   Integer jerseyNumber, String position, boolean confirmNamesake) {}
    record Entry(UUID entryId, UUID playerId, String firstName, String lastName, Integer jerseyNumber, String position) {}
    record Candidate(UUID playerId, String firstName, String lastName, UUID currentTeamId,
                     String currentTeam, String lastTeam, String lastSeason, Integer lastJersey) {}
    static class Conflict extends RuntimeException {
        Conflict(String message) { super(message); }
    }

    private Team scope(UUID league, UUID season, UUID team, UUID actor, boolean manage, boolean write) {
        var target = teams.findById(team).filter(t -> league.equals(t.getLeague().getId())).orElseThrow();
        var user = users.findById(actor).orElseThrow();
        if (manage) access.requireTeamManageAccess(target.getLeague(), user, target);
        else access.requireMembership(target.getLeague(), user);
        // Serialize placements in the same season, including concurrent transfers and deactivation.
        boolean active = db.queryForList("select is_active from season where id=? and league_id=?" +
                (write ? " for update" : ""), Boolean.class, season, league).stream().findFirst().orElseThrow();
        if (manage && !active) throw new Conflict("The active season changed. Refresh the roster.");
        if (manage && !teams.entered(season, team)) throw new Conflict("This team is outside the active season.");
        return target;
    }

    List<Entry> roster(UUID league, UUID season, UUID team, UUID actor) {
        scope(league,season,team,actor,false,false);
        return entries(league,season,team);
    }

    private List<Entry> entries(UUID league, UUID season, UUID team) {
        return db.query("""
                select r.id,p.id,p.first_name,p.last_name,r.jersey_number,r.position
                from roster_entry r join player p on p.id=r.player_id
                where r.season_id=? and r.team_id=? and p.league_id=?
                order by p.last_name,p.first_name,p.id
                """, (rs,i) -> new Entry(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
                rs.getString(3),rs.getString(4),rs.getObject(5,Integer.class),rs.getString(6)),season,team,league);
    }

    List<Candidate> candidates(UUID league, UUID season, UUID team, UUID actor) {
        scope(league,season,team,actor,true,false);
        return db.query("""
                select p.id,p.first_name,p.last_name,c.id,c.name,h.team,h.season,h.jersey_number
                from player p
                left join roster_entry r on r.player_id=p.id and r.season_id=?
                left join team c on c.id=r.team_id and c.league_id=p.league_id
                left join lateral (
                    select t.name as team,s.name as season,e.jersey_number from roster_entry e
                    join team t on e.team_id=t.id and t.league_id=p.league_id
                    join season s on e.season_id=s.id and s.league_id=p.league_id
                    where e.player_id=p.id and e.season_id<>?
                    order by e.created_at desc, e.id limit 1
                ) h on true
                where p.league_id=? order by p.last_name,p.first_name,p.id
                """, (rs,i) -> new Candidate(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),
                rs.getObject(4,UUID.class),rs.getString(5),rs.getString(6),rs.getString(7),rs.getObject(8,Integer.class)),
                season,season,league);
    }

    @Transactional
    public void remove(UUID league, UUID season, UUID team, UUID actor, UUID entry) {
        scope(league,season,team,actor,true,true);
        if (db.update("delete from roster_entry where id=? and season_id=? and team_id=?",entry,season,team)==0)
            throw new Conflict("This roster changed. Refresh before removing players.");
    }

    record Edit(Entry expected, String firstName, String lastName,
                @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=WholeNumber.class) Integer jerseyNumber,
                String position) {}

    @Transactional
    public Entry edit(UUID league, UUID season, UUID team, UUID actor, UUID id, Edit edit) {
        var target=scope(league,season,team,actor,true,true);
        var current=entries(league,season,team).stream().filter(e->id.equals(e.entryId())).findFirst().orElseThrow();
        boolean rename=edit.firstName()!=null || edit.lastName()!=null;
        if (rename) access.requireAdmin(target.getLeague(),users.findById(actor).orElseThrow());
        String first=rename?clean(edit.firstName(),255):current.firstName();
        String last=rename?clean(edit.lastName(),255):current.lastName();
        Integer jersey=edit.jerseyNumber();
        if (first==null || last==null || jersey!=null && jersey<0)
            throw new IllegalArgumentException("Check both names and the jersey number.");
        var next=new Entry(id,current.playerId(),first,last,jersey,clean(edit.position(),50));
        if (current.equals(next)) return current;
        if (!current.equals(edit.expected())) throw new Conflict("Player changed. Refresh the roster before editing.");
        if (jersey!=null && db.queryForObject("""
                select exists(select 1 from roster_entry where season_id=? and team_id=? and jersey_number=? and id<>?)
                """,Boolean.class,season,team,jersey,id)) throw new Conflict("Jersey number already taken.");
        if (rename) db.update("update player set first_name=?, last_name=?, updated_at=now() where id=? and league_id=?",
                first,last,current.playerId(),league);
        int changed=db.update("""
                update roster_entry set jersey_number=?,position=? where id=? and season_id=? and team_id=?
                """,jersey,next.position(),id,season,team);
        if (changed!=1) throw new Conflict("Roster changed. Refresh before editing.");
        return next;
    }

    private String clean(String text, int limit) {
        if (text == null || text.isBlank()) return null;
        if (text.strip().length()>limit) throw new IllegalArgumentException("Field is too long");
        return text.strip();
    }

    @Transactional
    public Entry register(UUID league, UUID season, UUID team, UUID actor, Request request) {
        return place(league,season,team,actor,request,false);
    }

    Entry place(UUID league,UUID season,UUID team,UUID actor,Request request,boolean reserved) {
        Team target = scope(league,season,team,actor,true,true);
        UUID id = request.requestId();
        UUID player = request.playerId();
        UUID source = request.fromEntryId();
        if (source != null) access.requireAdmin(target.getLeague(), users.findById(actor).orElseThrow());
        String first = clean(request.firstName(),255), last = clean(request.lastName(),255);
        String position = clean(request.position(),50);
        Integer jersey = request.jerseyNumber();
        if (id == null || (jersey != null && jersey < 0) ||
                (player == null ? first == null || last == null || source != null : first != null || last != null))
            throw new IllegalArgumentException("Check the player, jersey and registration details.");
        String kind = source != null ? "TRANSFER" : player == null ? "NEW" : "RETURNING";
        if (db.queryForObject("select exists(select 1 from roster_registration where id=?)",Boolean.class,id)) {
            boolean matches = db.queryForObject("""
                    select exists(select 1 from roster_registration where id=? and actor_id=? and season_id=?
                    and team_id=? and kind=? and previous_entry_id is not distinct from ?::uuid)
                    """,Boolean.class,id,actor,season,team,kind,source);
            if (matches) {
                for (Entry e : entries(league,season,team)) {
                    if (id.equals(e.entryId()) && Objects.equals(jersey,e.jerseyNumber()) && Objects.equals(position,e.position())
                            && (player == null ? first.equals(e.firstName()) && last.equals(e.lastName()) : player.equals(e.playerId())))
                        return e;
                }
            }
            throw new Conflict("This registration has changed. Refresh the roster.");
        }
        if (!reserved) RosterCapacity.check(db,season,team);
        if (player == null) {
            if (!request.confirmNamesake() && db.queryForObject("""
                    select exists(select 1 from player where league_id=? and lower(trim(first_name))=lower(?)
                    and lower(trim(last_name))=lower(?))
                    """,Boolean.class,league,first,last))
                throw new Conflict("A player with this name exists. Check returning players first.");
            player = UUID.randomUUID();
            db.update("insert into player(id,league_id,first_name,last_name) values(?,?,?,?)",player,league,first,last);
        } else if (!db.queryForObject("select exists(select 1 from player where id=? and league_id=?)",
                Boolean.class,player,league)) throw new NoSuchElementException();
        if (jersey != null && db.queryForObject("""
                select exists(select 1 from roster_entry where season_id=? and team_id=? and jersey_number=?)
                """,Boolean.class,season,team,jersey)) throw new Conflict("That jersey number is already taken.");
        if (source == null && db.queryForObject("""
                select exists(select 1 from roster_entry where season_id=? and player_id=?)
                """,Boolean.class,season,player)) throw new Conflict("Already registered this season. Ask a commissioner to transfer this player.");
        int recorded = db.update("""
                insert into roster_registration(id,season_id,player_id,actor_id,kind,team_id,team_name,jersey_number,position,
                    previous_entry_id,previous_team_id,previous_team_name,previous_jersey,previous_position)
                select ?,?,?,?,?,?,?,?,?,r.id,r.team_id,t.name,r.jersey_number,r.position
                from (select ?::uuid as source) x
                left join roster_entry r on r.id=x.source and r.season_id=? and r.player_id=? and r.team_id<>?
                left join team t on t.id=r.team_id and t.league_id=?
                where x.source is null or t.id is not null
                """,id,season,player,actor,kind,team,target.getName(),jersey,position,source,season,player,team,league);
        if (recorded!=1 || (source!=null && db.update("delete from roster_entry where id=?",source)!=1))
            throw new Conflict("The source roster changed. Refresh before transferring.");
        db.update("""
                insert into roster_entry(id,season_id,team_id,player_id,jersey_number,position) values(?,?,?,?,?,?)
                """,id,season,team,player,jersey,position);
        return entries(league,season,team).stream().filter(e -> e.entryId().equals(id)).findFirst().orElseThrow();
    }
}
