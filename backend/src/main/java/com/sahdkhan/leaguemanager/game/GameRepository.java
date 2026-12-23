package com.sahdkhan.leaguemanager.game;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface GameRepository extends JpaRepository<Game, UUID> {
    Optional<Game> findByLeagueIdAndRequestId(UUID leagueId, UUID requestId);

    @Query("""
            select g from Game g join fetch g.homeTeam join fetch g.awayTeam
            where g.leagueId = :leagueId and g.seasonId = :seasonId
              and (:openStart = true or g.startsAt >= :fromTime)
              and (:openEnd = true or g.startsAt < :toTime)
            order by g.startsAt, g.id
            """)
    List<Game> schedule(UUID leagueId, UUID seasonId, Instant fromTime, Instant toTime,
                        boolean openStart, boolean openEnd);
}
