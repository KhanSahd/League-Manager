package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.season.SeasonRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
class PublicationService {
    record Settings(UUID key, long revision) {}
    private record Scope(UUID league, UUID season, String leagueName, String seasonName) {}
    record Fixture(String home, String away, Instant startsAt, String timeZone, String venue,
                   Game.Status status, Integer homeScore, Integer awayScore) {}
    record Standing(Integer rank, String name, int wins, int losses, long differential) {}
    record Group(String label, List<Integer> games, List<Integer> rows) {}
    record Page(String league, String season, List<Fixture> games, List<Standing> standings,
                @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY)
                List<Group> groups) {}

    // Use local array positions so even teams with identical names need no public identifiers.
    private List<Group> filters(List<Game> games, StandingsService.Table table) {
        var groups=new java.util.TreeMap<String,java.util.Set<UUID>>();
        for (var row:table.groups()) {
            String[] labels={row.division(),row.conference(),row.tier()};
            String[] types={"Division","Conference","Tier"};
            for (int i=0;i<labels.length;i++) if (labels[i]!=null)
                groups.computeIfAbsent(types[i]+" · "+labels[i],k->new java.util.HashSet<>()).add(row.teamId());
        }
        return groups.entrySet().stream().map(entry->{
            var ids=entry.getValue();
            var matches=new java.util.ArrayList<Integer>();
            var rows=new java.util.ArrayList<Integer>();
            for (int i=0;i<games.size();i++) {
                var game=games.get(i);
                if (ids.contains(game.getHomeTeam().getId()) || ids.contains(game.getAwayTeam().getId())) matches.add(i);
            }
            for (int i=0;i<table.teams().size();i++) if (ids.contains(table.teams().get(i).teamId())) rows.add(i);
            return new Group(entry.getKey(),matches,rows);
        }).toList();
    }
    static class Changed extends RuntimeException {}

    private final JdbcTemplate db;
    private final SeasonRepository seasons;
    private final LeagueAccessService access;
    private final UserRepository users;
    private final GameRepository games;
    private final StandingsService standings;

    PublicationService(JdbcTemplate db, SeasonRepository seasons, LeagueAccessService access,
                       UserRepository users, GameRepository games, StandingsService standings) {
        this.db = db;
        this.seasons = seasons;
        this.access = access;
        this.users = users;
        this.games = games;
        this.standings = standings;
    }

    private void authorize(UUID league, UUID season, UUID actor) {
        var target = seasons.findById(season).filter(s -> s.getLeague().getId().equals(league)).orElseThrow();
        access.requireAdmin(target.getLeague(), users.findById(actor).orElseThrow());
    }

    @Transactional(readOnly = true)
    public Settings read(UUID league, UUID season, UUID actor) {
        authorize(league,season,actor);
        return db.queryForObject("select publication_key, publication_revision from season where id=? and league_id=?",
                (rs,i) -> new Settings(rs.getObject(1,UUID.class),rs.getLong(2)),season,league);
    }

    @Transactional
    public Settings change(UUID league, UUID season, UUID actor, long expected, boolean publish) {
        authorize(league,season,actor);
        UUID key = publish ? UUID.randomUUID() : null;
        // Never rotate a live link through a repeated publish request.
        int count = db.update("""
                update season set publication_key=?, publication_revision=publication_revision+1
                where id=? and league_id=? and publication_revision=? and (publication_key is null)=?
                """,key,season,league,expected,publish);
        if (count != 1) throw new Changed();
        return new Settings(key,expected+1);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Page watch(String key) {
        if (key == null || key.length()!=36) throw new NoSuchElementException();
        UUID token;
        try { token = UUID.fromString(key); }
        catch (IllegalArgumentException invalid) { throw new NoSuchElementException(); }
        var scope = db.query("""
                select l.id,s.id,l.name,s.name from season s join league l on l.id=s.league_id
                where s.publication_key=?
                """,(rs,i) -> new Scope(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
                        rs.getString(3),rs.getString(4)),token).stream().findFirst().orElseThrow();
        var schedule = games.schedule(scope.league(),scope.season(),Instant.EPOCH,Instant.EPOCH,true,true);
        var fixtures = schedule
                .stream().map(g -> new Fixture(g.getHomeTeam().getName(),g.getAwayTeam().getName(),
                        g.getStartsAt(),g.getTimeZone(),g.getVenue(),g.getStatus(),g.getHomeScore(),g.getAwayScore())).toList();
        var table = standings.table(scope.league(),scope.season());
        var rows = table.teams().stream()
                .map(r -> new Standing(r.rank(),r.name(),r.wins(),r.losses(),r.differential())).toList();
        return new Page(scope.leagueName(),scope.seasonName(),fixtures,rows,filters(schedule,table));
    }
}
