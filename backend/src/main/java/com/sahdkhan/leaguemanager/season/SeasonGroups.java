package com.sahdkhan.leaguemanager.season;

import org.springframework.jdbc.core.JdbcTemplate;
import java.util.List;
import java.util.UUID;

public record SeasonGroups(UUID teamId, String division, String conference, String tier) {
    public static List<SeasonGroups> read(JdbcTemplate db, UUID season) {
        return db.query("""
                select team_id,division,conference,tier from season_team where season_id=? order by team_id
                """,(rs,i)->new SeasonGroups(rs.getObject(1,UUID.class),rs.getString(2),
                rs.getString(3),rs.getString(4)),season);
    }

    private static String label(String value) {
        if (value==null || value.isBlank()) return null;
        if (value.strip().length()>48 || value.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("Use a single line with up to 48 characters per group.");
        return value.strip().replaceAll(" +"," ");
    }

    SeasonGroups normalized() {
        return new SeasonGroups(teamId,label(division),label(conference),label(tier));
    }
}
