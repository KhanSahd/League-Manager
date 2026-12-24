package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.league.League;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeamRepository extends JpaRepository<Team, UUID> {
    @org.springframework.data.jpa.repository.Query(value =
            "select exists(select 1 from season_team where season_id=?1 and team_id=?2)", nativeQuery = true)
    boolean entered(UUID season, UUID team);

    List<Team> findByLeague(League league);
}
