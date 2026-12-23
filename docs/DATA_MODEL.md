# Domain model

## Present in Flyway V1–V5

- User has login credentials and reset tokens. User and League connect through LeagueMember, unique per user/league with one role and optional team. Sport is a seeded catalog. League has slug, settings and branding fields.
- League has many Team, Season, LeagueInvite and Player records. A partial unique index permits at most one active season per league. League creation initializes Season 1. Invites carry role, optional team, expiry and usage controls.
- Player is a league person with optional user link. RosterEntry joins season, team and player with jersey and position. Unique placement per triple and unique non-null jersey per season/team. This permits several teams per season. Confirm eligibility rules with the pilot.

### Game · V5

A game references one league, one season and two distinct teams. Composite foreign keys enforce the league on all three references. Existing teams and seasons remain unchanged. A referenced team or league cannot be hard-deleted. The schedule index sorts by league, season, start instant and game ID. The league and request ID pair is unique.

Store the start as TIMESTAMPTZ with the venue’s IANA zone separately. Keep the venue label, creator, creation and update timestamps, and version for later edits. V5 permits only SCHEDULED. Extend the status constraint in a forward migration before adding results or cancellations.

## Proposed increments

| When | Relationship and invariant |
|---|---|
| Competition | Add SeasonTeam for participating teams if leagues rotate entrants. Division belongs to season and groups entrants. Agree cross-division games before enforcing assignments. Normalize Venue and Court when checking conflicts. |
| Results | Scheduled → final or canceled. Rescheduling retains identity. Keep immutable result revisions including actor and reason, one current result per game. Validate nonnegative basketball scores and tie/forfeit policy. Only eligible finals count. Recompute standings after corrections. |
| Registration | Registration joins season, entrant and player with eligibility status. WaiverVersion and Acceptance retain wording version, signer and timestamp. Payment and Refund store provider IDs, currency, integer minor units and status. Deduplicate webhook IDs. Reconcile independently of roster membership. |
| Identity | Reuse existing Player on roster changes. Add verified, revocable claims linking league players to one career profile. Never merge on name alone. Retain historical roster dates and game participants. |
| Live play | GameAssignment scopes scorer or referee to game. GameEvent records sequence, command ID, type, period, clock, actor, participants, normalized coordinates, payload version and correction reference. Draft has ordered picks linked to eligible players and season entrants. |
| Growth | Add Organization above League for shared billing and staff only when required. Keep league checks independent. |

## Access decisions

Today owner/admin manage league resources, team managers can manage their own roster, and membership allows roster reads. SCOREKEEPER and SPECTATOR enum values alone confer no dedicated live workflow. A single membership cannot represent simultaneous manager and scorer assignments.

Sprint 1 implements an allowlist for both issuance and redemption. Owner/admin can issue MEMBER, SPECTATOR and SCOREKEEPER without a team, or TEAM_MANAGER with exactly one same-league team. OWNER and ADMIN cannot be granted by code. Existing noncompliant codes are rejected. Redemption locks the invite row until membership and usage commit together. The league list includes managedTeamId for scoped managers.

Future proposals include a separate verified ownership transfer. Allow only assigned scorers to submit game events. Public access requires opt-in publication and a minimal projection. Archive teams with history. Test wrong-league IDs, stale season edits and concurrent invite redemption.
