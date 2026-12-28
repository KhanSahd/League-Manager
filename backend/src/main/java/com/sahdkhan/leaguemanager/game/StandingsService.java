package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.season.SeasonRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
class StandingsService {
    enum Rule { DIFFERENTIAL, POINTS_FOR, SHARED }
    record Row(Integer rank, UUID teamId, String name, int wins, int losses, long pointsFor, long pointsAgainst,
               long differential, Double winPercentage) {}
    record Table(Rule tiebreak, List<Row> teams, List<com.sahdkhan.leaguemanager.season.SeasonGroups> groups) {}
    record Record(UUID id, String name, int wins, int losses, long scored, long allowed) {
        int played() { return wins + losses; }
        long margin() { return scored - allowed; }
        Row row(int rank) {
            return new Row(played() == 0 ? null : rank, id, name, wins, losses, scored, allowed, margin(),
                    played() == 0 ? null : (double) wins / played());
        }
    }

    private final JdbcTemplate db;
    private final SeasonRepository seasons;
    private final LeagueAccessService access;
    private final UserRepository users;

    StandingsService(JdbcTemplate db, SeasonRepository seasons, LeagueAccessService access, UserRepository users) {
        this.db = db;
        this.seasons = seasons;
        this.access = access;
        this.users = users;
    }

    private void authorize(UUID leagueId, UUID seasonId, UUID userId, boolean write) {
        var league = seasons.findById(seasonId).filter(s -> s.getLeague().getId().equals(leagueId))
                .orElseThrow().getLeague();
        var user = users.findById(userId).orElseThrow();
        if (write) access.requireAdmin(league, user);
        else access.requireMembership(league, user);
    }

    @Transactional(readOnly = true)
    public Table read(UUID leagueId, UUID seasonId, UUID userId) {
        authorize(leagueId, seasonId, userId, false);
        return table(leagueId, seasonId);
    }

    @Transactional
    public Table change(UUID leagueId, UUID seasonId, UUID userId, Rule expected, Rule next) {
        authorize(leagueId, seasonId, userId, true);
        int updated = db.update("""
                update season set tiebreak = ? where id = ? and league_id = ? and tiebreak in (?, ?)
                """, next.name(), seasonId, leagueId, expected.name(), next.name());
        if (updated == 0) throw new RulesChanged();
        return table(leagueId, seasonId);
    }

    static class RulesChanged extends RuntimeException {}

    Table table(UUID leagueId, UUID seasonId) {
        Rule rule = Rule.valueOf(db.queryForObject("select tiebreak from season where id = ? and league_id = ?",
                String.class, seasonId, leagueId));
        // Each current final contributes one row per side. History is never counted.
        List<Record> records = db.query("""
                with finals as (
                    select home_team_id, away_team_id, home_score, away_score from game
                    where league_id = ? and season_id = ? and status = 'FINAL'
                ), sides(team_id, scored, allowed) as (
                    select home_team_id, home_score, away_score from finals
                    union all
                    select away_team_id, away_score, home_score from finals
                )
                select t.id, t.name, count(*) filter (where scored > allowed) wins,
                    count(*) filter (where scored < allowed) losses,
                    coalesce(sum(scored), 0) pf, coalesce(sum(allowed), 0) pa
                from team t join season_team st on st.team_id=t.id and st.season_id=? left join sides s on s.team_id = t.id
                where t.league_id = ? group by t.id, t.name
                """, (rs, n) -> new Record(rs.getObject("id", UUID.class), rs.getString("name"),
                rs.getInt("wins"), rs.getInt("losses"), rs.getLong("pf"), rs.getLong("pa")),
                leagueId, seasonId, seasonId, leagueId);
        return new Table(rule, rank(records, rule),com.sahdkhan.leaguemanager.season.SeasonGroups.read(db,seasonId));
    }

    static List<Row> rank(List<Record> records, Rule rule) {
        // Compare exact ratios before rounding for display. Unplayed teams come last.
        Comparator<Record> byRecord = Comparator.comparing((Record r) -> r.played() == 0)
                .thenComparing((a, b) -> Long.compare((long) b.wins() * a.played(), (long) a.wins() * b.played()));
        var margin = Comparator.comparingLong(Record::margin).reversed();
        var points = Comparator.comparingLong(Record::scored).reversed();
        Comparator<Record> competitive = switch (rule) {
            case DIFFERENTIAL -> byRecord.thenComparing(margin).thenComparing(points);
            case POINTS_FOR -> byRecord.thenComparing(points).thenComparing(margin);
            case SHARED -> byRecord;
        };
        var ordered = records.stream().sorted(competitive.thenComparing(Record::name, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(Record::id)).toList();
        List<Row> rows = new ArrayList<>();
        int rank = 0;
        for (int i = 0; i < ordered.size(); i++) {
            if (i == 0 || competitive.compare(ordered.get(i - 1), ordered.get(i)) != 0) rank = i + 1;
            rows.add(ordered.get(i).row(rank));
        }
        return rows;
    }
}
