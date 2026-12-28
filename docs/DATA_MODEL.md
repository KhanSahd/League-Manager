# Domain model

## Present in Flyway V1–V15

- User has login credentials and reset tokens. User and League connect through LeagueMember, unique per user/league with one role and optional team. Sport is a seeded catalog. League has slug, settings and branding fields.
- League has many Team, Season, LeagueInvite and Player records. A partial unique index permits at most one active season per league. League creation initializes Season 1. Invites carry role, optional team, expiry and usage controls.
- Player is a league person with optional user link. RosterEntry joins season, team and player with jersey and position. V10 enforces one placement per player per season and keeps jersey numbers unique within each team and season.

### Game · V5 and V6

A game references one league, one season and two distinct teams. Composite foreign keys enforce the league on all three references. Existing teams and seasons remain unchanged. A referenced team or league cannot be hard-deleted. The schedule index sorts by league, season, start instant and game ID. The league and request ID pair is unique.

Store the start as TIMESTAMPTZ with the venue’s IANA zone separately. Keep the venue label, creator, creation and update timestamps, and version for later edits. V6 adds CANCELLED and requires a nonblank cancellation reason for that status only. Cancelling retains the fixture and its original start. The league and season never change.

Each edit, reschedule or cancellation inserts a game_change row before updating the fixture in the same transaction. The key is game ID plus the preceding revision. The JSON snapshot stores the public game response with team names as they were at the time of the change. The actor ID and change time are separate columns. Revision zero is the original submission for retry comparisons. Unchanged V5 games need no backfill.

### Results and standings · V7 and V8

V7 adds FINAL, home_score, away_score and correction_reason. Only finals have scores. Each write stores the previous game in game_change, retaining actor and timestamp. The current game carries the latest reason. Subsequent corrections preserve preceding scores and reasons in the snapshots.

V8 stores a season-specific tiebreak. Standings aggregate both sides of each current final once. Since V12, only entered teams appear. A team with no finals has null rank and win percentage. Compare exact win ratios, then differential and points scored by default. POINTS_FOR reverses those two tiebreaks. SHARED uses only win percentage. Unresolved ties share the same rank and skip the next place. Name and ID stabilize display order.

## Proposed increments

| When | Relationship and invariant |
|---|---|
| Competition | Add SeasonTeam for participating teams if leagues rotate entrants. Division belongs to season and groups entrants. Agree cross-division games before enforcing assignments. Normalize Venue and Court when checking conflicts. |
| Registration | Registration joins season, entrant and player with eligibility status. WaiverVersion and Acceptance retain wording version, signer and timestamp. Payment and Refund store provider IDs, currency, integer minor units and status. Deduplicate webhook IDs. Reconcile independently of roster membership. |
| Identity | Reuse existing Player on roster changes. Add verified, revocable claims linking league players to one career profile. Never merge on name alone. Retain historical roster dates and game participants. |
| Live play | GameAssignment scopes scorer or referee to game. GameEvent records sequence, command ID, type, period, clock, actor, participants, normalized coordinates, payload version and correction reference. Draft has ordered picks linked to eligible players and season entrants. |
| Growth | Add Organization above League for shared billing and staff only when required. Keep league checks independent. |

## Access decisions

Today owner/admin manage league resources, team managers can manage their own roster, and membership allows roster reads. SCOREKEEPER and SPECTATOR enum values alone confer no dedicated live workflow. A single membership cannot represent simultaneous manager and scorer assignments.

Sprint 1 implements an allowlist for both issuance and redemption. Owner/admin can issue MEMBER, SPECTATOR and SCOREKEEPER without a team, or TEAM_MANAGER with exactly one same-league team. OWNER and ADMIN cannot be granted by code. Existing noncompliant codes are rejected. Redemption locks the invite row until membership and usage commit together. The league list includes managedTeamId for scoped managers.

Future proposals include a separate verified ownership transfer. Allow only assigned scorers to submit game events. Public access requires opt-in publication and a minimal projection. Archive teams with history. Test wrong-league IDs, stale season edits and concurrent invite redemption.

### Push subscriptions · V9

A push_device belongs to one user, stores a unique Expo token and tracks generation and refresh time. Treat token rows and backups as sensitive. A push_subscription references both the device owner and league membership through composite keys. Null team means every league game. A chosen team must belong to the league. Membership removal, team deletion and device deletion cascade to the affected subscriptions. Removing a team never broadens a preference.

Each push_delivery references a subscription, game and revision. That triple is unique. Rows double as opaque notification tap identifiers. Preference changes remove obsolete queued jobs. Polling stores the Expo ticket and the generation used for the send. See [operations and retention](PUSH.md).

### Registration · V10

Registration is staff-managed placement in the active season. Prior seasons are read-only in the roster picker. A roster_registration row records the request ID, actor, season, player, destination and uniform information. Transfers include the previous placement ID, team name and ID, jersey and position. The placement changes atomically. The player identity and past seasons stay intact. Removing the placement retains the player and the registration receipt. Deleting the league and its players or seasons removes those receipts.

Before migration, inspect `select season_id, player_id, count(*) from roster_entry group by season_id, player_id having count(*) > 1`. The new index stops migration on ambiguous existing data. Review conflicts with the league owner and preserve history before proceeding. No player records are merged by name.

### Registration checks · V11

The player and season identify one history across team changes. A new season starts with no decision, no fee and no waiver requirement. USD is the initial currency. Each immutable registration_rule records a revision, fee in cents, currency and waiver wording. Editing the wording advances the waiver version and requires a new signature record. Previous acceptances retain their original rule revision, signer, signed date, recording actor and server time.

Registration_event is append-only in the API. HOLD and RELEASE record explicit ineligible and eligible decisions. Until the first decision a player is Not reviewed. Fees, refunds, waivers and signatures never change that decision. PAYMENT and REFUND track external funds. WAIVE and RESTORE exclude or restore the player's fee obligation without changing money received. No financial credentials belong in the optional reference. Removal from a roster retains the history for re-registration in the same season. Deletion of a season or player cascades to their records. Agree retention rules before real usage.

## Sprint 3C · season balances

No schema change after V11. A report derives one account per season and player from roster_entry and registration_event. Current placement determines the team and fee. A transfer preserves the ledger. A removed player with financial activity remains visible without a roster fee, amount due or overpayment. Historical team names come from roster_registration where available. Missing team history stays blank.

- Net collected equals payments less refunds across the entire season. Off-roster net is included once.
- Each rostered player owes the positive remainder of the latest fee less net, unless waived. A waiver covers that remainder only. Credit is the positive excess of net over fee. Calculate per player before summing so credits cannot hide someone else's debt.
- Cross-check that roster fees minus waived balances equals net collected minus off-roster net plus outstanding minus credit. A 100 fee with 60 paid and 5 refunded leaves 45 due. Waiving that remainder keeps 55 collected and reduces due to zero.
- Balance CSV has one row per account. Transactions CSV has one row per financial event with a unique event ID, UTC timestamp and signed amount. Payments are positive, refunds negative, WAIVE and RESTORE zero. File amounts use two decimal places in the indicated currency.

## Sprint 3D · team participation

V12 snapshots the former league-wide team list into season_team for every existing season, including unplayed teams. The season and team must belong to the same league. Unique season/team pairs are referenced by both opponents and roster placements. Entries reuse team IDs. They never copy games, player placements, registration decisions or fees. Unselected teams remain available in the league directory.

## Sprint 3E · public season links

V13 adds nullable unique publication_key and a publication_revision counter to season. All existing and new seasons start private. A random UUID grants read access to a single published season. Treat this field and backups containing it as sensitive. Revocation clears the key and advances the counter. Republishing issues a fresh key. No public membership or invite is created. Season list responses never include these columns.

## Sprint 3F · registration intake

V14 adds an independent, initially null intake key, revision and optional deadline per season. A missing team_limit row means unlimited capacity. Applications are unique per season and authenticated account. The season lock and database sequence order requests. Queue positions are derived from unresolved applications in submission order and available roster spots. A withdrawal or rejection releases the reservation. A pending application blocks removal of its team. Player account links are unique within a league. Check existing data for duplicate non-null account links before upgrading.

## Sprint 4A · optional season groups

V15 adds nullable division, conference and tier labels to each season_team row. Existing and new seasons start without groups. Teams can have one label per independent category. Clearing a label removes the assignment. Withdrawing a team removes its assignments for that season. Group edits never rewrite games, rosters, fees or results. Group standings include crossover results and retain the season tiebreak rules.
