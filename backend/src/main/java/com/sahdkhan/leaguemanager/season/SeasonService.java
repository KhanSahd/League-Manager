package com.sahdkhan.leaguemanager.season;

import com.sahdkhan.leaguemanager.league.League;
import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.league.LeagueRepository;
import com.sahdkhan.leaguemanager.user.User;
import com.sahdkhan.leaguemanager.user.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.HashSet;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.UUID;

@Service
public class SeasonService {

    private final JdbcTemplate db;
    private final SeasonRepository seasons;
    private final LeagueRepository leagues;
    private final UserRepository users;
    private final LeagueAccessService access;

    public SeasonService(
            JdbcTemplate db, SeasonRepository seasons,
            LeagueRepository leagues,
            UserRepository users,
            LeagueAccessService access
    ) {
        this.db = db;
        this.seasons = seasons;
        this.leagues = leagues;
        this.users = users;
        this.access = access;
    }

    public List<Season> getSeasons( UUID leagueId, UUID userId ) {
        League league = leagues.findById( leagueId ).orElseThrow();
        access.requireMembership( league, users.findById( userId ).orElseThrow() );
        return seasons.findByLeagueOrderByStartsOnDesc( league );
    }

    public Season getActiveSeason( UUID leagueId, UUID userId ) {
        League league = leagues.findById( leagueId ).orElseThrow();
        access.requireMembership( league, users.findById( userId ).orElseThrow() );
        return seasons.findByLeagueAndActiveTrue( league ).orElseThrow();
    }

    @Transactional
    public Season createSeason(
            UUID leagueId, String name, LocalDate startsOn, LocalDate endsOn, boolean activate, boolean startEmpty, UUID userId
    ) {
        League league = leagues.findById( leagueId ).orElseThrow();
        access.requireAdmin( league, users.findById( userId ).orElseThrow() );

        if ( activate ) {
            deactivateCurrent( league );
        }
        var season = seasons.saveAndFlush(new Season(league, name, startsOn, endsOn, activate));
        // Old clients expect every league team to be available immediately.
        if (!startEmpty) db.update("""
                insert into season_team(league_id,season_id,team_id)
                select league_id,?,id from team where league_id=?
                """,season.getId(),leagueId);
        return season;
    }

    List<UUID> participants(UUID season) {
        return db.queryForList("select team_id from season_team where season_id=? order by team_id",UUID.class,season);
    }

    static class EntryConflict extends RuntimeException {
        EntryConflict(String message) { super(message); }
    }

    @Transactional
    public Season replaceTeams(UUID leagueId, UUID seasonId, UUID actor, List<UUID> expected, List<UUID> selected) {
        var league = leagues.findById(leagueId).orElseThrow();
        access.requireAdmin(league, users.findById(actor).orElseThrow());
        var active = db.queryForList("select is_active from season where id=? and league_id=? for update",
                Boolean.class,seasonId,leagueId).stream().findFirst().orElseThrow();
        if (!active) throw new EntryConflict("Only the active season can change. Refresh Teams.");
        var before = new HashSet<>(participants(seasonId));
        var after = new HashSet<>(selected);
        if (after.size()!=selected.size() || after.contains(null)) throw new IllegalArgumentException("Choose each team once");
        if (!before.equals(after)) {
            if (!before.equals(new HashSet<>(expected))) throw new EntryConflict("Entries changed. Refresh Teams and review again.");
            var available = db.queryForList("select id from team where league_id=?",UUID.class,leagueId);
            if (!available.containsAll(after)) throw new IllegalArgumentException("Choose teams from this league");
            for (var team : before) {
                if (after.contains(team)) continue;
                if (Boolean.TRUE.equals(db.queryForObject("""
                        select exists(select 1 from game where season_id=? and (home_team_id=? or away_team_id=?))
                            or exists(select 1 from season_application where season_id=? and team_id=? and status='PENDING')
                            or exists(select 1 from roster_entry where season_id=? and team_id=?)
                        """,Boolean.class,seasonId,team,team,seasonId,team,seasonId,team))) {
                    throw new EntryConflict("Teams with applications, games or rostered players must stay in this season.");
                }
                db.update("delete from season_team where season_id=? and team_id=?",seasonId,team);
            }
            after.removeAll(before);
            for (var team : after) db.update("insert into season_team(league_id,season_id,team_id) values (?,?,?)",
                    leagueId,seasonId,team);
        }
        return seasons.findById(seasonId).orElseThrow();
    }

    @Transactional
    public Season activateSeason( UUID seasonId, UUID userId ) {
        Season season = seasons.findById( seasonId ).orElseThrow();
        League league = season.getLeague();
        access.requireAdmin( league, users.findById( userId ).orElseThrow() );

        deactivateCurrent( league );
        season.setActive( true );
        return seasons.save( season );
    }

    /**
     * Flushes the deactivation immediately. Hibernate flushes pending inserts
     * before updates, so without this, activating a new season would insert
     * or update a second active=true row before this row's update to false
     * lands — tripping the "one active season per league" partial index.
     */
    private void deactivateCurrent( League league ) {
        seasons.findByLeagueAndActiveTrue( league ).ifPresent( current -> {
            current.setActive( false );
            seasons.saveAndFlush( current );
        } );
    }
}
