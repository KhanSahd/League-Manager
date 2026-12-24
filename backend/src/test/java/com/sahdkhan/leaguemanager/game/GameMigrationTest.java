package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;

class GameMigrationTest extends AbstractIntegrationTest {
    @Autowired DataSource db;
    @Autowired PostgreSQLContainer<?> postgres;

    @Test
    void upgradePreservesExistingDataAndEnforcesLeagueBoundaries() throws SQLException {
        String schema = "upgrade_" + UUID.randomUUID().toString().replace("-", "");
        Flyway.configure().dataSource(db).schemas(schema).target("4").load().migrate();
        // Use a dedicated connection so a changed search path never returns to the app pool.
        try (var connection = DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
             var sql = connection.createStatement()) {
            connection.setSchema(schema);
            sql.execute("insert into users(id,email,password_hash) values(gen_random_uuid(),'test@example.com','fixture')");
            sql.execute("""
                    insert into league(id,name,sport_id,slug)
                    select gen_random_uuid(), label, sport.id, label from sport cross join (values ('a'),('b')) x(label)
                    where sport.name='Basketball'
                    """);
            sql.execute("insert into season(id,league_id,name) select gen_random_uuid(),id,name from league");
            sql.execute("insert into team(id,league_id,name) select gen_random_uuid(),id,name from league");
            sql.execute("insert into team(id,league_id,name) select gen_random_uuid(),id,'visitors' from league where name='a'");
            Flyway.configure().dataSource(db).schemas(schema).target("5").load().migrate();
            String insert = """
                    insert into game(id,league_id,season_id,home_team_id,away_team_id,starts_at,time_zone,venue,request_id,created_by)
                    select gen_random_uuid(), h.league_id, s.id, h.id, v.id, now(), 'UTC', 'Gym', gen_random_uuid(), u.id
                    from team h, team v, season s, users u where h.name='a' and v.name='%s' and s.name='%s'
                    """;
            assertThat(sql.executeUpdate(insert.formatted("visitors", "a"))).isOne();
            Flyway.configure().dataSource(db).schemas(schema).target("6").load().migrate();
            assertThatThrownBy(() -> sql.executeUpdate("update game set status='CANCELLED'"))
                    .hasMessageContaining("ck_game_status");
            assertThat(sql.executeUpdate("update game set status='CANCELLED', cancellation_reason='Rain' where status='SCHEDULED' and revision=0")).isOne();
            Flyway.configure().dataSource(db).schemas(schema).target("7").load().migrate();
            assertThatThrownBy(() -> sql.executeUpdate("update game set home_score=1")).hasMessageContaining("ck_game_result");
            assertThat(sql.executeUpdate(insert.formatted("visitors", "a"))).isOne();
            assertThatThrownBy(() -> sql.executeUpdate("update game set status='FINAL', home_score=3, away_score=3 where status='SCHEDULED'"))
                    .hasMessageContaining("ck_game_result");
            assertThat(sql.executeUpdate("update game set status='FINAL', home_score=0, away_score=2 where status='SCHEDULED'")).isOne();
            assertThatThrownBy(() -> sql.executeUpdate(insert.formatted("a", "a"))).hasMessageContaining("ck_game_opponents");
            assertThatThrownBy(() -> sql.executeUpdate(insert.formatted("b", "a"))).hasMessageContaining("fk_game_away");
            assertThatThrownBy(() -> sql.executeUpdate(insert.formatted("visitors", "b"))).hasMessageContaining("fk_game_season");
            assertThatThrownBy(() -> sql.executeUpdate("delete from team where name='visitors'")).hasMessageContaining("fk_game_away");
            Flyway.configure().dataSource(db).schemas(schema).target("12").load().migrate();
            try (var rows=sql.executeQuery("select count(*) from season_team")) {
                rows.next();
                assertThat(rows.getInt(1)).isEqualTo(3);
            }
            assertThatThrownBy(() -> sql.executeUpdate("delete from season_team where team_id=(select id from team where name='visitors')"))
                    .hasMessageContaining("fk_away_entry");
            assertThatThrownBy(() -> sql.executeUpdate("""
                    insert into season_team select s.league_id,s.id,t.id from season s cross join team t
                    where s.name='a' and t.name='b'
                    """)).isInstanceOf(SQLException.class);
        }
    }
}
