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
- A short pessimistic league lock serializes scheduling transactions within a league. The unique database constraint also prevents duplicate keys. Before shipping edits, retain the original submission for replay comparison separately from mutable game fields.

### GET · any league member

The result is an array ordered by start, then UUID. Optional `from` is inclusive and `to` exclusive. Use ISO timestamps with offsets or Z, encoding positive offset signs as %2B. For example, `?from=2028-01-03T00:00:00Z&to=2028-01-04T00:00:00Z` selects a UTC day. Without filters the full season is returned.

GET items and POST responses contain id, leagueId, seasonId, homeTeamId, homeTeamName, awayTeamId, awayTeamName, startsAt, timeZone, venue, status and revision. A new game is SCHEDULED at revision 0. Creator and submission IDs stay private.

Invalid inputs return 400 with code, message, fieldErrors and requestId. A conflicting retry returns 409 with the reused ID. Existing security and lookup errors retain the shared API format. Missing authentication returns 401, insufficient privileges 403, and an unknown league or a season outside the specified league 404.

### Mobile scheduling integration

- `mobile/src/api/games.ts` uses the authenticated fetch client. The scheduling modal loads teams and seasons for its league directly to avoid reusing the latest Teams screen's Redux lists. It preselects the browsed season or active season. It never activates a season.
- Native date and time controls supply an instant. The client sends UTC plus the venue zone and checks season limits in that zone. Devices without Intl.supportedValuesOf use a shorter zone list including the device zone and UTC.
- The modal generates a UUID with expo-crypto on first valid submit. It blocks parallel submissions, preserves inputs on failure and reuses the key on unchanged retries in the same open form. Editing and submitting a different payload generates a new key. Closing the form or restarting drops the draft and key. After an uncertain submission check the schedule before starting another form.
- Home stores only league and season preference IDs per account in SecureStore. It checks current membership before restoring the league. A keyed view keeps the fetched schedule in memory for one account, league and season. Requests from old scopes cannot update the current view. Home reloads on focus, foreground, pull-to-refresh and successful scheduling. Network errors label retained data with its refresh time. Access and missing-resource errors discard it.
- The Teams entry returns to Home on success. Home selects the submitted league and season. Only future games appear. The entire upcoming result is fetched, with progressive display. Consider server pagination for large seasons.

Native dependencies added are @react-native-community/datetimepicker, expo-crypto and expo-system-ui. Rebuild custom development clients after installation. Later add versioned reschedule, cancellation and finalization commands with actor and reason.

## Later clients

Add a desktop commissioner workspace when repeated bulk workflows warrant it. Reuse contracts and design tokens. Keep anonymous web views on explicit published projections. Add per-league visibility, revocation and field allowlists. Never expose membership records as public profiles.

## Live Game Center and draft · future proposal

Start with HTTP writes and refetch for fixtures. For live play prefer acknowledged commands plus WebSocket updates for bidirectional scorekeeper and draft sessions. Evaluate server-sent events for read-only web spectators if one-way traffic dominates. A socket is never the record of a score.

1. Persist a local outbox with unique command IDs, actor, game and expected revision. Show pending events distinctly. Start with one assigned scorer and explicit handoff.
2. Authorize each command, deduplicate retries and append under a per-game sequence in one transaction. Reject stale conflicting commands for review. Publish only committed revisions. Reconnect from last sequence, fetch missing events or snapshot and replay unsent commands.
3. Record corrections referencing original events. Rebuild score, box score, play-by-play, shot maps and runs deterministically. Persist period, clock baseline, running flag and server timestamp instead of writing each tick. Test replay, concurrent edits, interruption and clock drift.
4. Draft picks require server time, turn checks and unique player selection per draft. Pause, resume and autopick are recorded decisions. Offline picks must be revalidated. Share transport and recovery logic while keeping draft rules separate.
