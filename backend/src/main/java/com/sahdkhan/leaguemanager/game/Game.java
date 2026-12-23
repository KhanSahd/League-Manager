package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.team.Team;
import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
public class Game {
    public enum Status { SCHEDULED }

    @Id @GeneratedValue
    private UUID id;
    private UUID leagueId;
    private UUID seasonId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Team homeTeam;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Team awayTeam;
    private Instant startsAt;
    private String timeZone;
    private String venue;
    @Enumerated(EnumType.STRING)
    private Status status = Status.SCHEDULED;
    @Version
    private long revision;
    private UUID requestId;
    private UUID createdBy;
    @CreationTimestamp
    private Instant createdAt;
    @UpdateTimestamp
    private Instant updatedAt;

    protected Game() {}

    Game(UUID leagueId, UUID seasonId, Team homeTeam, Team awayTeam, Instant startsAt,
         String timeZone, String venue, UUID requestId, UUID createdBy) {
        this.leagueId = leagueId;
        this.seasonId = seasonId;
        this.homeTeam = homeTeam;
        this.awayTeam = awayTeam;
        this.startsAt = startsAt;
        this.timeZone = timeZone;
        this.venue = venue;
        this.requestId = requestId;
        this.createdBy = createdBy;
    }

    public UUID getId() { return id; }
    public UUID getLeagueId() { return leagueId; }
    public UUID getSeasonId() { return seasonId; }
    public Team getHomeTeam() { return homeTeam; }
    public Team getAwayTeam() { return awayTeam; }
    public Instant getStartsAt() { return startsAt; }
    public String getTimeZone() { return timeZone; }
    public String getVenue() { return venue; }
    public Status getStatus() { return status; }
    public long getRevision() { return revision; }
}
