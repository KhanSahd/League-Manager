package com.sahdkhan.leaguemanager.team;

import org.springframework.jdbc.core.JdbcTemplate;
import java.util.UUID;

final class RosterCapacity {
    private RosterCapacity() {}

    // Every placement writer locks the season before inspecting pending reservations.
    static void check(JdbcTemplate db, UUID season, UUID team) {
        boolean active = Boolean.TRUE.equals(db.queryForObject(
                "select is_active from season where id=? for update",Boolean.class,season));
        if (!active) throw new RegistrationService.Conflict("The active season changed.");
        boolean full = Boolean.TRUE.equals(db.queryForObject("""
                select exists(select 1 from team_limit l where l.season_id=? and l.team_id=?
                and l.capacity <= (select count(*) from roster_entry where season_id=? and team_id=?)
                    + (select count(*) from season_application where season_id=? and team_id=? and status='PENDING'))
                """,Boolean.class,season,team,season,team,season,team));
        if (full) throw new RegistrationService.Conflict("No unreserved spots. Review the registration queue.");
    }
}
