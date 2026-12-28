# Architecture and proposed decisions

## Keep the current stack

Expo SDK 58, React Native 0.88, React 19.3 and React Navigation 7 serve mobile. Redux Toolkit slices call fetch wrappers and store domain data. SecureStore persists the JWT. NativeWind, custom components and React Native styles coexist. Spring Boot 3.3.4 on Java 17 uses Spring Security, JWT, controllers, services, JPA repositories, PostgreSQL and Flyway. Resend handles password email. GitHub Actions runs separate mobile and backend jobs.

This is sufficient for a first league. Keep one deployable backend and one transactional database. Add feature packages alongside league, season and team. Avoid separate services until load or delivery constraints are measured. The primary risks are inconsistent client/server contracts, implicit season context and incomplete operator workflows. See [audit](AUDIT.md).

## Expo SDK 58

The mobile package and CI use Node 22 (at least 22.13), TypeScript 6 and the SDK 58 native dependency set. The logo animation uses Reanimated directly with system reduced motion support. Splash assets use the expo-splash-screen config plugin. Use the lowercase leaguemanager scheme for native links. The schedule picker uses separate selection and dismissal callbacks. Rebuild custom native clients after changing SDK versions. See the [mobile setup](../README.md).

## Sprint 1 · implemented client and session contract

Set EXPO_PUBLIC_API_URL to a trusted HTTPS API root including /api, with no credentials, query or fragment. Expo embeds this public value at bundle time. Development alone can fall back to EXPO_PUBLIC_IP_ADDY on port 8080. Use fictional credentials for local HTTP. A missing release URL fails before sending any request.

Spring returns 401 for missing or invalid bearer authentication on protected routes. A 403 denies the operation while retaining the session. The client verifies /me before persisting a new token. SecureStore retains credentials across restarts. The active bearer stays outside Redux and authentication requests omit it. Offline startup and server errors offer retry. Logout and expiry clear domain slices, preserving the theme. A request guard ignores old session completions.

Deploy the server first. GET /api/leagues/mine adds nullable managedTeamId. Older responses leave managers read-only on mobile. The backend continues to enforce scope. Use npm test in mobile/ for Node tests with mocked fetch and SecureStore. Gradle integration tests use disposable PostgreSQL and a test-only Docker API setting for Docker 29.

Password reset completion accepts the emailed token and a nonblank password. The service hashes the presented token, locks the matching row and updates the password and consumes the token in one transaction. POST /api/password-reset/reset-password now returns a JSON message on success. This fixes server redemption only. Email still targets localhost and the mobile reset route remains unfinished. Existing JWTs are not revoked by changing a password.

## Sprint 1 · game scheduling API

Use a bearer token on `/api/leagues/{leagueId}/seasons/{seasonId}/games`. The caller explicitly selects the season, including when preparing a future season. Scheduling does not change the active roster season.

### POST · owner or admin

All fields are required. Generate one UUID per intended submission and retain it for retries. Example using fictional team IDs follows.

```json
{
  "requestId": "2751d725-8eb1-406d-9dcf-70f9f57a231a",
  "homeTeamId": "dfda5a17-dba1-4efe-aae5-e8aa7a22f441",
  "awayTeamId": "984b0869-0200-4c75-a4a2-17b2f8d19153",
  "startsAt": "2028-01-02T19:30:00-05:00",
  "timeZone": "America/Toronto",
  "venue": "East Gym"
}
```

- Supply a start with an explicit offset or Z. This determines the instant. The IANA zone determines the venue date for inclusive season bounds and display. A UTC value is valid for any venue. The example returns `2028-01-03T00:30:00Z` and belongs to January 2 in Toronto. Undated seasons have no date restriction. Venue is a nonblank label of at most 255 characters.
- A new write returns 201. Replaying the same league request ID and normalized values returns 200 with the same game. A changed payload, including a different season, returns 409. Normalize start to microseconds and strip surrounding venue whitespace. Distinct request IDs can create overlapping games. Court availability and team collision rules are future work.
- A short pessimistic league lock serializes scheduling transactions within a league. The unique database constraint also prevents duplicate keys. Creation retries compare against the original fixture and return the current game without reverting later changes.

### GET · any league member

The result is an array ordered by start, then UUID. Optional `from` is inclusive and `to` exclusive. Use ISO timestamps with offsets or Z, encoding positive offset signs as %2B. For example, `?from=2028-01-03T00:00:00Z&to=2028-01-04T00:00:00Z` selects a UTC day. Without filters the full season is returned.

GET items and POST responses contain id, leagueId, seasonId, homeTeamId, homeTeamName, awayTeamId, awayTeamName, startsAt, timeZone, venue, status and revision. A new game is SCHEDULED at revision 0. Creator and submission IDs stay private.

Invalid inputs return 400 with code, message, fieldErrors and requestId. A conflicting retry returns 409 with the reused ID. Existing security and lookup errors retain the shared API format. Missing authentication returns 401, insufficient privileges 403, and an unknown league or a season outside the specified league 404.

### Sprint 2B · game management

Append these paths to the games collection above. Owners and admins can modify fixtures. Members can read details and history.

- PUT /{gameId} replaces homeTeamId, awayTeamId, venue, startsAt and timeZone with the same validation as creation. Send the current revision instead of requestId. The season and game ID are fixed.
- POST /{gameId}/cancel takes revision and reason (1–255 characters). Cancellation is terminal. The schedule includes the game with status CANCELLED and cancellationReason. Scheduled games have no reason.
- GET /{gameId}/history returns changedAt and previous (the prior public game snapshot), newest first. User IDs stay private.
- A successful write returns the current game. Identical no-ops and exact retries of the immediately preceding change do not create another revision. Other stale changes and edits to cancelled games return 409 GAME_CHANGED. The client must refresh before applying new changes. Wrong league or season returns 404 after authorization.

### Mobile scheduling integration

- `mobile/src/api/games.ts` uses the authenticated fetch client. The scheduling modal loads teams and seasons for its league directly to avoid reusing the latest Teams screen's Redux lists. It preselects the browsed season or active season. It never activates a season.
- Native date and time controls supply an instant. The client sends UTC plus the venue zone and checks season limits in that zone. Devices without Intl.supportedValuesOf use a shorter zone list including the device zone and UTC.
- The modal generates a UUID with expo-crypto on first valid submit. It blocks parallel submissions, preserves inputs on failure and reuses the key on unchanged retries in the same open form. Editing and submitting a different payload generates a new key. Closing the form or restarting drops the draft and key. After an uncertain submission check the schedule before starting another form.
- Home stores only league and season preference IDs per account in SecureStore. It checks current membership before restoring the league. A keyed view keeps the fetched schedule in memory for one account, league and season. Requests from old scopes cannot update the current view. Home reloads on focus, foreground, pull-to-refresh and successful scheduling. Network errors label retained data with its refresh time. Access and missing-resource errors discard it.
- The Teams entry returns to Home on success. Home selects the submitted league and season. Home fetches the selected season, promotes only future scheduled games and groups past and cancelled fixtures separately. Each list expands in batches of five. After a write the confirmed game is applied locally and the schedule is refreshed. Consider server pagination for large seasons.

Native dependencies added are @react-native-community/datetimepicker, expo-crypto and expo-system-ui. Rebuild custom development clients after installation. Game management requires the V6 backend. Update all clients before enabling cancellations in a shared environment because older clients may treat cancelled fixtures as scheduled. For results and standings, apply V7 and V8 and deploy the Sprint 2C client before publishing scores.

## Later clients

Add a desktop commissioner workspace when repeated bulk workflows warrant it. Reuse contracts and design tokens. Keep anonymous web views on explicit published projections. Add per-league visibility, revocation and field allowlists. Never expose membership records as public profiles.

## Live Game Center and draft · future proposal

Start with HTTP writes and refetch for fixtures. For live play prefer acknowledged commands plus WebSocket updates for bidirectional scorekeeper and draft sessions. Evaluate server-sent events for read-only web spectators if one-way traffic dominates. A socket is never the record of a score.

1. Persist a local outbox with unique command IDs, actor, game and expected revision. Show pending events distinctly. Start with one assigned scorer and explicit handoff.
2. Authorize each command, deduplicate retries and append under a per-game sequence in one transaction. Reject stale conflicting commands for review. Publish only committed revisions. Reconnect from last sequence, fetch missing events or snapshot and replay unsent commands.
3. Record corrections referencing original events. Rebuild score, box score, play-by-play, shot maps and runs deterministically. Persist period, clock baseline, running flag and server timestamp instead of writing each tick. Test replay, concurrent edits, interruption and clock drift.
4. Draft picks require server time, turn checks and unique player selection per draft. Pause, resume and autopick are recorded decisions. Offline picks must be revalidated. Share transport and recovery logic while keeping draft rules separate.

## Sprint 2C · results and standings

The owner or an admin posts a final score with `PUT /api/leagues/{leagueId}/seasons/{seasonId}/games/{gameId}/result`. Send revision, homeScore and awayScore as integers. A correction uses the latest revision and adds a nonblank reason of up to 255 characters. League members can see this reason. Do not include private information. The initial submission omits reason. Scores must be nonnegative, distinct and within the PostgreSQL integer range. A game must have reached its scheduled start. The server returns the updated game. Retrying the same score and reason against the immediately preceding revision is safe. A stale, incompatible change or a cancelled game returns 409. Finals cannot be rescheduled or cancelled.

Members read `GET /api/leagues/{leagueId}/seasons/{seasonId}/standings`. The response includes tiebreak and teams. Each row has rank, teamId, name, wins, losses, winPercentage (a fraction), pointsFor, pointsAgainst and differential. Owners and admins change the order with `PUT` on the same path plus `/rules`, sending expected and tiebreak. A competing rule change returns 409. The options are DIFFERENTIAL, POINTS_FOR and SHARED.

## Sprint 2D · game updates

Game responses include updatedAt, the server timestamp of the last change. Creation flushes before serialization. Existing history snapshots can omit this field. Replaying an unchanged request leaves the timestamp intact. No new database tables, permissions or delivery services are required.

Home uses the authorized schedule already loaded for the active season. The feed shows the current state per game ordered by updatedAt. Prior changes remain in Game details. Opening a row does not acknowledge it. Mark all read saves the latest loaded update time in milliseconds in SecureStore per account, league and season. This device-local timestamp is a convenience, not a delivery receipt. Delayed commits with earlier timestamps and changes in the same millisecond may appear read. Other devices track their own status. Older servers without timestamps need an upgrade before the panel can list games.

## Sprint 2E · push notifications

Expo notifications use the games channel, a generic lock-screen message and an opaque delivery ID. The app resolves the ID with its current bearer before opening a game. No team names, scores, reasons or account identifiers travel in push content. Expo acceptance yields a ticket, not proof that a user saw a notification. See [push setup](PUSH.md).

Under /api/push, authenticated GET and PUT on /devices/{device}/leagues/{league} read or set a preference. PUT takes token and optional teamId. DELETE removes that league preference. GET /devices/{device} checks registration, PATCH rotates a registered token and DELETE removes the signed-in user's device. GET /deliveries/{id} returns leagueId, seasonId and gameId only for the subscribing account with continuing membership. Device IDs are random per local account. Device routes never return provider tokens.

Enqueue occurs after a successful flush in the same transaction as each game revision. No-op writes and replayed commands bypass it. The dispatcher sends after commit. Mobile resolves notification responses on startup and while running and reuses the scoped Home game detail view. Server delivery defaults off. See [configuration and device QA](PUSH.md).

## Sprint 2F · sharing season snapshots

Use existing authenticated league, season, game and standings reads. The owner/admin share action verifies the current role and exact season before composing text and again before opening the system sheet. A changed preview requires fresh review. Permission loss, missing season or a failed refresh prevents export. Sharing adds no public endpoint or permission. The action is a client convenience and does not restrict what members can copy from their own screens.

Only league, season, team names, game times in venue time, cancellation status, optional scheduled venues, final scores and displayed standings fields are eligible. Internal identifiers, membership and roster data, change history and reasons are excluded. The rolling seven-day window includes the start and excludes the end. Sent text cannot be revoked or refreshed.

## Sprint 3A · season registration

Base path is `/api/leagues/{league}/seasons/{season}/teams/{team}`. Members read GET /roster for an explicit season. Owners, admins and the assigned manager can GET /candidates and POST /roster on an active team. DELETE /roster/{entryId} removes only that placement. Older routes remain available for existing clients.

Supply a requestId, optional jerseyNumber and position, plus either firstName and lastName for a new person or playerId for reuse. An exact name match requires confirmNamesake to intentionally create another person. No name-based auto-linking. A transfer POST goes to the destination with playerId and fromEntryId and requires owner/admin access. Stale placement, inactive season, jersey collision or conflicting registration returns 409. Replaying the same request returns the same current placement, never resurrecting a removed entry. The server locks the season for writes, records the transfer and replaces the old placement in a single transaction.

## Sprint 3B · registration checks

Team checks use `/api/leagues/{league}/seasons/{season}/teams/{team}/checks`. GET returns the roster's current eligibility. PUT /rules changes season-wide requirements using an expected revision. POST /{entry} records a player event using a request UUID, expected event count and rule revision. Details are private. The client validates decimal inputs before sending integer cents. This feature records external activity only and never submits funds, card details or bank credentials to a provider.

Eligibility is decided manually. Owners and admins alone can read private fields and edit eligibility, fees and waivers. Assigned managers get only their team's player names, roster entry IDs and manual statuses. Other members have no checks endpoint access. The existing public-facing shares and notifications omit these records. Historical seasons are read-only. A write checks the active season, locks the current placement and serializes with transfers. A matching retry returns the latest state. Stale versions or mismatched reuse of an event ID return 409.

## Sprint 3C · season payment reconciliation

Owners and admins can GET `/api/leagues/{league}/seasons/{season}/reconciliation` including past seasons. Read-only repeatable-read queries return one consistent snapshot with no-store caching. The report uses integer cents and the latest season fee and currency. It includes current placements and players with fee activity even when off roster. Each payment, refund, fee waiver and reinstatement appears once. Eligibility decisions, signatures, staff IDs and private reasons are excluded. References are included for payments and refunds only.

The mobile report lives in component state. A comparison against an external total is temporary and never sent to the API. Export fetches an authorized snapshot again. If report contents changed, the user must review them before retrying. Failed verification clears the report. The app generates a UTF-8 CSV with a byte order mark, quotes text, normalizes line breaks and neutralizes formula-like prefixes. Expo FileSystem writes a randomly named cache file. Expo Sharing presents the system share sheet. Cleanup runs when sharing returns or throws. Copies saved outside the app remain under recipient control. The full season is loaded in memory, so profile larger leagues before scaling up.

## Sprint 3D · season team entry

Season responses include teamIds. The app sends startEmpty=true when creating a season. Omission preserves older clients’ all-team behavior. Creating a team enters it in the active season. PUT /api/leagues/{leagueId}/seasons/{seasonId}/teams accepts expectedTeamIds and teamIds and returns the updated season. Only owners and admins may replace the active list. A season lock serializes selection with registrations. Identical retries succeed. Stale selections, inactive seasons and withdrawal with games or roster placements return 409. Cross-league and duplicate selections are rejected as a unit. Standings and game creation and editing respect the selected season. The directory retains league teams for historical browsing.

## Sprint 3E · spectator access

Owners and admins GET or PUT /api/leagues/{league}/seasons/{season}/publication. A write includes expected revision and published boolean. Stale or repeated transitions return 409. Reload after a lost response. The authenticated setting contains the current key and revision. Every other league API retains its membership checks.

Spectators POST a key to /api/watch. Unknown, malformed and revoked keys return the same unavailable response. One repeatable-read snapshot includes league and season names, team names, scheduled times, time zones, venues, statuses, scores and ranked team records. Standings reuse the authenticated ranking calculation. No internal IDs, notes, history, contacts, roster, waiver or payment records appear. A link covers the full season, including future changes and all venues. Revocation blocks subsequent reads. Previously viewed or copied information cannot be recalled.

The mobile app builds /api/watch#KEY on the configured API host. Spring serves the anonymous HTML, CSS and JS from that host. The browser sends only the fragment key in the POST body without cookies. No third-party assets. Use HTTPS, disable body capture and analytics on these routes, and treat full shared URLs as sensitive. Responses request no storage, no indexing and no referrer. The page refreshes every minute while visible, on return and on demand. Loading a new key, losing access or failing a refresh clears the old data. Apply traffic limits at the deployment edge before external use. A development LAN URL works only where that server is reachable.

## Sprint 3F · applications

Owner/admin GET and PUT /api/leagues/{league}/seasons/{season}/intake read and configure active registration. PUT /intake/{applicationId} reviews an application with an expected revision. Signed-in users POST a separate key to /api/registration/form, POST an application to /api/registration/mine and GET their own history there. PUT /mine/{id} withdraws a pending request or accepts updated terms without losing priority. The server supplies the account name and timestamps. Private registration is independent of spectator publication.

Applications close at the configured instant. Staff can review existing applications afterward. The first unresolved application for a team is the only one approvable when space exists. Manual additions and transfers may use unreserved capacity only. Approval links a chosen unclaimed matching profile or creates a new one, places the player, records any waiver acceptance and grants MEMBER only if no membership exists. It never changes manual eligibility or records a payment.

GET /api/signup and /api/signup.js serve static instructions only. Share the URL with the signup key in the fragment. The installed app can open leaguemanager://signup/{key}. In Expo Go, paste the original link from the same API host. The app holds the link while sign-in completes. Registration data endpoints require authentication. The signup key cannot load the public scoreboard or grant league membership on its own. Closing registration clears it. Treat full URLs and POST bodies as sensitive.

The admin dashboard derives readiness from current roster placements using the same versioned rules and event calculations as Eligibility. It counts eligible, unreviewed and held players independently from missing waivers and outstanding fees. The applicant form never receives these counts or any other applicant’s identity.

## Sprint 4A · league settings

GET and PUT /api/leagues/{league}/seasons/{season}/registration-rules use the active season lock and owner/admin access. They share the roster fee and waiver version history and return no player records. A team is no longer required to configure the per-player fee.

PUT /api/leagues/{league}/seasons/{season}/teams/{team}/roster/{entry} updates an active placement in place. Send the expected entry and complete jersey and position values. Omitted or null values clear these fields. Only owners and admins may supply first and last names. Managers can edit only their assigned team's placement. Name corrections follow the league player across seasons. Account names, submitted forms, signed records, player IDs and financial history stay intact.

Season and standings reads include one groups entry per participating team. PUT /api/leagues/{league}/seasons/{season}/groups takes the original array as expected and the complete replacement as groups. Each entry contains teamId and nullable division, conference and tier labels. Only an owner or admin can update the active season. Compare assignments under the season lock and reload after concurrent edits.

Home and the public page include a game once if either opponent belongs to the selected group. Filter the ordered season table, then assign ranks within that subset while preserving ties, gaps and unranked rows. Published seasons expose group names and indexes into the public games and standings arrays only when groups exist. Group selection is a view preference. Shared links cover the full season.

## Sprint 4B · round-robin preview

The mobile client builds a draft from season entries and an optional group using the existing scheduling reads. Sort by team ID for repeatable results, rotate opponents around a fixed team or bye and optionally reverse every matchup for a second pass. Each team plays at most once per round. No schema change, writes, pushes or changes to public pages. The draft models a complete season independently of existing games, dates, court availability and conflicts.
