package com.sahdkhan.leaguemanager.team;

import com.sahdkhan.leaguemanager.league.LeagueAccessService;
import com.sahdkhan.leaguemanager.league.LeagueRepository;
import com.sahdkhan.leaguemanager.season.SeasonRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
class ReconciliationService {
    private final JdbcTemplate db;
    private final LeagueAccessService access;
    private final LeagueRepository leagues;
    private final SeasonRepository seasons;
    private final UserRepository users;

    ReconciliationService(JdbcTemplate db, LeagueAccessService access, LeagueRepository leagues,
                          SeasonRepository seasons, UserRepository users) {
        this.db = db;
        this.access = access;
        this.leagues = leagues;
        this.seasons = seasons;
        this.users = users;
    }

    record Pricing(long fee, String currency) {}
    record Movement(UUID id, Instant recordedAt, String kind, long amount, String reference, String teamAtEntry) {}
    record Balance(UUID playerId, String name, String team, boolean waived, long payments, long refunds,
                   long net, long due, long credit, List<Movement> movements) {}
    record Totals(long fees, long waived, long payments, long refunds, long net, long due,
                  long credit, long offRosterNet) {}
    record Report(String league, String season, String currency, long fee, Instant generatedAt,
                  Totals totals, List<Balance> players) {}

    static class Account {
        final UUID id;
        final String name, team;
        final List<Movement> movements = new ArrayList<>();
        long payments, refunds;
        boolean waived;

        Account(UUID id, String name, String team) {
            this.id = id;
            this.name = name;
            this.team = team;
        }

        void apply(Movement m) {
            movements.add(m);
            switch (m.kind()) {
                case "PAYMENT" -> payments += m.amount();
                case "REFUND" -> refunds += m.amount();
                case "WAIVE" -> waived = true;
                case "RESTORE" -> waived = false;
                default -> throw new IllegalArgumentException("Unexpected fee event");
            }
        }

        Balance balance(long fee) {
            long net = payments - refunds;
            return new Balance(id, name, team, waived, payments, refunds, net,
                    team == null || waived ? 0 : Math.max(0, fee-net),
                    team == null ? 0 : Math.max(0, net-fee), movements);
        }
    }

    // Read the rules, roster and ledger from one snapshot, even during transfers.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Report report(UUID leagueId, UUID seasonId, UUID actor) {
        var league = leagues.findById(leagueId).orElseThrow();
        access.requireAdmin(league, users.findById(actor).orElseThrow());
        var season = seasons.findById(seasonId).filter(s -> s.getLeague().getId().equals(leagueId)).orElseThrow();
        var price = db.query("""
                select fee,currency from registration_rule where season_id=? order by revision desc limit 1
                """,(rs,i)->new Pricing(rs.getLong(1),rs.getString(2)),seasonId)
                .stream().findFirst().orElse(new Pricing(0,"USD"));
        var accounts = new LinkedHashMap<UUID,Account>();
        db.query("""
                select p.id,p.first_name,p.last_name,t.name from player p
                left join roster_entry r on r.player_id=p.id and r.season_id=?
                left join team t on t.id=r.team_id and t.league_id=p.league_id
                where p.league_id=? and (t.id is not null or exists (
                    select 1 from registration_event e where e.season_id=? and e.player_id=p.id
                    and e.kind in ('PAYMENT','REFUND','WAIVE','RESTORE')))
                order by p.last_name,p.first_name,p.id
                """,rs -> {
            var id = rs.getObject(1,UUID.class);
            accounts.put(id,new Account(id,rs.getString(2)+" "+rs.getString(3),rs.getString(4)));
        },seasonId,leagueId,seasonId);

        // Never select private eligibility notes, waiver details, signer or staff identity.
        db.query("""
                select e.player_id,e.id,e.created_at,e.kind,e.amount,
                       case when e.kind in ('PAYMENT','REFUND') then e.detail else '' end,
                       coalesce(h.team_name,t.name)
                from registration_event e join player p on p.id=e.player_id
                left join roster_registration h on h.id=e.entry_id and h.season_id=e.season_id and h.player_id=e.player_id
                left join roster_entry r on r.id=e.entry_id and r.season_id=e.season_id and r.player_id=e.player_id
                left join team t on t.id=r.team_id and t.league_id=p.league_id
                where e.season_id=? and p.league_id=? and e.kind in ('PAYMENT','REFUND','WAIVE','RESTORE')
                order by e.player_id,e.revision
                """,rs -> {
            var account = accounts.get(rs.getObject(1,UUID.class));
            account.apply(new Movement(rs.getObject(2,UUID.class),rs.getTimestamp(3).toInstant(),
                    rs.getString(4),rs.getLong(5),rs.getString(6),rs.getString(7)));
        },seasonId,leagueId);

        long fees=0, waived=0, payments=0, refunds=0, due=0, credit=0, offRoster=0;
        var rows = new ArrayList<Balance>();
        for (var account : accounts.values()) {
            var row = account.balance(price.fee());
            rows.add(row);
            payments += row.payments();
            refunds += row.refunds();
            if (row.team()==null) {
                offRoster += row.net();
                continue;
            }
            fees += price.fee();
            // A waived remainder never erases cash already received.
            if (row.waived()) waived += Math.max(0,price.fee()-row.net());
            due += row.due();
            credit += row.credit();
        }
        var totals = new Totals(fees,waived,payments,refunds,payments-refunds,due,credit,offRoster);
        return new Report(league.getName(),season.getName(),price.currency(),price.fee(),Instant.now(),totals,rows);
    }
}
