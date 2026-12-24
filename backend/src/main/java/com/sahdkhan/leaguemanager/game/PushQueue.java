package com.sahdkhan.leaguemanager.game;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
class PushQueue {
    private final JdbcTemplate db;
    private final boolean enabled;
    private final ExpoGateway expo;

    PushQueue(JdbcTemplate db, @Value("${PUSH_ENABLED:false}") boolean enabled, ExpoGateway expo) {
        this.db = db;
        this.enabled = enabled;
        this.expo = expo;
    }

    // Called in the game transaction. Retries and no-op edits never enter this method.
    void enqueue(Game game, GameResponse previous) {
        if (!enabled) return;
        db.update("""
                insert into push_delivery(subscription_id,game_id,revision)
                select s.id,?,? from push_subscription s
                where s.league_id=? and (s.team_id is null or s.team_id in (?,?,?,?))
                on conflict do nothing
                """, game.getId(), game.getRevision(), game.getLeagueId(),
                game.getHomeTeam().getId(), game.getAwayTeam().getId(),
                previous == null ? null : previous.homeTeamId(), previous == null ? null : previous.awayTeamId());
    }

    private record Job(UUID id, UUID device, String token, String ticket, int attempts) {}

    boolean processOne() {
        if (!enabled) return false;
        // One atomic lease per job. Do not hold a database transaction over the network.
        var jobs = db.query("""
                with candidate as (
                    select id from push_delivery where due<=now() and attempts<5
                    and created_at > now() - case when ticket is null then interval '1 hour' else interval '23 hours' end
                    order by due, id limit 1 for update skip locked
                )
                update push_delivery d set due=now()+interval '2 minutes', attempts=attempts+1,
                    token_generation=case when d.ticket is null then p.generation else d.token_generation end
                from candidate c, push_subscription s join push_device p on s.device_id=p.id
                where d.id=c.id and d.subscription_id=s.id
                returning d.id,p.id,p.token,d.ticket,d.attempts
                """, (rs,i) -> new Job(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getString(3), rs.getString(4), rs.getInt(5)));
        if (jobs.isEmpty()) return false;
        Job job = jobs.get(0);
        var result = expo.deliver(job.token(), job.id(), job.ticket());
        switch (result.status()) {
            case ACCEPTED -> db.update("""
                    update push_delivery set ticket=?, attempts=0, due=now()+interval '15 minutes'
                    where id=? and attempts=? and ticket is null
                    """, result.ticket(), job.id(), job.attempts());
            case UNREGISTERED -> {
                // A receipt can arrive after token rotation. Retire only the generation that was sent.
                db.update("""
                        delete from push_device where id=? and generation=(
                            select token_generation from push_delivery where id=?)
                        """, job.device(), job.id());
                db.update("update push_delivery set due=null,outcome='UNREGISTERED' where id=?", job.id());
            }
            case RETRY -> db.update("""
                    update push_delivery set due=case when attempts<5 then now() + ? * interval '1 minute' end,
                    outcome=case when attempts>=5 then 'FAILED' end where id=? and attempts=?
                    """, 1 << (job.attempts()-1), job.id(), job.attempts());
            default -> db.update("update push_delivery set outcome=?,due=null where id=?",
                    result.status().name(), job.id());
        }
        return true;
    }

    void cleanup() {
        db.update("delete from push_delivery where created_at < now()-interval '7 days'");
        db.update("delete from push_device where refreshed_at < now()-interval '90 days'");
    }
}

@Component
@EnableScheduling
@ConditionalOnProperty(name="PUSH_ENABLED", havingValue="true")
class PushWorker {
    private final PushQueue queue;
    PushWorker(PushQueue queue) { this.queue = queue; }

    @Scheduled(fixedDelay=3000, initialDelayString="${PUSH_INITIAL_DELAY:3000}")
    void dispatch() {
        for (int i=0; i<25 && queue.processOne(); i++) { /* bounded drain */ }
    }

    @Scheduled(fixedDelay=3600000)
    void cleanup() { queue.cleanup(); }
}
