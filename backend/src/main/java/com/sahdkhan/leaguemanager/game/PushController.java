package com.sahdkhan.leaguemanager.game;

import com.sahdkhan.leaguemanager.config.JwtAuthFilter.AuthPrincipal;
import com.sahdkhan.leaguemanager.exceptions.ForbiddenException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/push")
class PushController {
    private final JdbcTemplate db;
    private final boolean enabled;

    PushController(JdbcTemplate db, @Value("${PUSH_ENABLED:false}") boolean enabled) {
        this.db = db;
        this.enabled = enabled;
    }

    record Preference(boolean available, boolean subscribed, UUID teamId) {}
    record Registration(String token, UUID teamId) {
        @Override public String toString() { return "Registration[redacted]"; }
    }
    record Target(UUID leagueId, UUID seasonId, UUID gameId) {}

    private void member(UUID user, UUID league) {
        if (!Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from league_member where user_id=? and league_id=?)",
                Boolean.class, user, league))) throw new ForbiddenException("League membership required");
    }

    @GetMapping("/devices/{device}/leagues/{league}")
    Preference preference(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device,
                          @PathVariable UUID league) {
        member(principal.userId(), league);
        return db.query("""
                select team_id from push_subscription where user_id=? and device_id=? and league_id=?
                """, (rs, i) -> new Preference(enabled, true, rs.getObject(1, UUID.class)),
                principal.userId(), device, league).stream().findFirst().orElse(new Preference(enabled, false, null));
    }

    @PutMapping("/devices/{device}/leagues/{league}")
    @Transactional
    Preference subscribe(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device,
                         @PathVariable UUID league, @RequestBody Registration body) {
        UUID user = principal.userId();
        member(user, league);
        if (!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        if (body.teamId() != null && !Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from team where id=? and league_id=?)", Boolean.class, body.teamId(), league))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        bind(user, device, body.token());
        // Changing the audience invalidates pending deliveries from the previous selection.
        db.update("""
                delete from push_subscription where device_id=? and league_id=? and team_id is distinct from ?::uuid
                """, device, league, body.teamId());
        db.update("""
                insert into push_subscription(device_id,user_id,league_id,team_id) values(?,?,?,?)
                on conflict(device_id,league_id) do nothing
                """, device, user, league, body.teamId());
        return new Preference(true, true, body.teamId());
    }

    private void bind(UUID user, UUID device, String token) {
        if (token == null || !token.matches("Expo(nent)?PushToken\\[[A-Za-z0-9_-]{1,220}\\]"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        db.update("delete from push_device where token=? and id<>?", token, device);
        int count = db.update("""
                insert into push_device(id,user_id,token) values(?,?,?)
                on conflict(id) do update set token=excluded.token, refreshed_at=now(),
                    generation=case when push_device.token=excluded.token then push_device.generation else excluded.generation end
                where push_device.user_id=excluded.user_id
                """, device, user, token);
        if (count == 0) throw new ForbiddenException("Device unavailable");
    }

    @GetMapping("/devices/{device}")
    boolean registered(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device) {
        return enabled && Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from push_device where id=? and user_id=?)",
                Boolean.class, device, principal.userId()));
    }

    @PatchMapping("/devices/{device}")
    @Transactional
    void refresh(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device,
                 @RequestBody Registration body) {
        if (!enabled) return;
        if (!db.queryForList("select id from push_device where id=? and user_id=? for update",
                UUID.class, device, principal.userId()).isEmpty()) bind(principal.userId(), device, body.token());
    }

    @DeleteMapping("/devices/{device}/leagues/{league}")
    @Transactional
    void unsubscribe(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device,
                     @PathVariable UUID league) {
        db.update("delete from push_subscription where device_id=? and user_id=? and league_id=?",
                device, principal.userId(), league);
        db.update("""
                delete from push_device where id=? and user_id=?
                  and not exists(select 1 from push_subscription where device_id=?)
                """, device, principal.userId(), device);
    }

    @DeleteMapping("/devices/{device}")
    void remove(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID device) {
        db.update("delete from push_device where id=? and user_id=?", device, principal.userId());
    }

    @GetMapping("/deliveries/{id}")
    Target resolve(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return db.query("""
                select g.league_id,g.season_id,g.id from push_delivery d
                join push_subscription s on s.id=d.subscription_id
                join game g on g.id=d.game_id and g.league_id=s.league_id
                where d.id=? and s.user_id=?
                """, (rs, i) -> new Target(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getObject(3, UUID.class)), id, principal.userId()).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
