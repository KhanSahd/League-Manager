package com.sahdkhan.leaguemanager.game;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.UUID;
import static com.sahdkhan.leaguemanager.game.StandingsService.*;
import static org.assertj.core.api.Assertions.assertThat;

class StandingsTest {
    @Test
    void ranksByPercentageThenConfiguredTiebreaksAndSharesUnresolvedPlaces() {
        var a = new StandingsService.Record(UUID.randomUUID(), "A", 1, 1, 100, 70);
        var b = new StandingsService.Record(UUID.randomUUID(), "B", 2, 2, 150, 145);
        var c = new StandingsService.Record(UUID.randomUUID(), "C", 1, 1, 100, 70);
        var d = new StandingsService.Record(UUID.randomUUID(), "D", 1, 0, 5, 4);
        var e = new StandingsService.Record(UUID.randomUUID(), "E", 0, 1, 1, 2);
        var f = new StandingsService.Record(UUID.randomUUID(), "F", 0, 0, 0, 0);
        var rows = List.of(f, e, d, c, b, a);
        assertThat(rank(rows, Rule.DIFFERENTIAL)).extracting(Row::name).containsExactly("D","A","C","B","E","F");
        assertThat(rank(rows, Rule.DIFFERENTIAL)).extracting(Row::rank).containsExactly(1,2,2,4,5,null);
        assertThat(rank(rows, Rule.POINTS_FOR)).extracting(Row::name).containsExactly("D","B","A","C","E","F");
        assertThat(rank(rows, Rule.SHARED)).extracting(Row::rank).containsExactly(1,2,2,2,5,null);
        assertThat(rank(rows, Rule.SHARED).get(1).winPercentage()).isEqualTo(0.5);
    }
}
