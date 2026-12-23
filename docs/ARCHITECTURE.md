# Architecture and proposed decisions

## Keep the current stack

Expo 54, React Native 0.81 and React Navigation 7 serve mobile. Redux Toolkit slices call fetch wrappers and store domain data. SecureStore persists the JWT. NativeWind, custom components and React Native styles coexist. Spring Boot 3.3.4 on Java 17 uses Spring Security, JWT, controllers, services, JPA repositories, PostgreSQL and Flyway. Resend handles password email. GitHub Actions runs separate mobile and backend jobs.

This is sufficient for a first league. Keep one deployable backend and one transactional database. Add feature packages alongside league, season and team. Avoid separate services until load or delivery constraints are measured. The primary risks are inconsistent client/server contracts, implicit season context and incomplete operator workflows. See [audit](AUDIT.md).

## Sprint 1 · implemented client and session contract

Set EXPO_PUBLIC_API_URL to a trusted HTTPS API root including /api, with no credentials, query or fragment. Expo embeds this public value at bundle time. Development alone can fall back to EXPO_PUBLIC_IP_ADDY on port 8080. Use fictional credentials for local HTTP. A missing release URL fails before sending any request.

Spring returns 401 for missing or invalid bearer authentication on protected routes. A 403 denies the operation while retaining the session. The client verifies /me before persisting a new token. SecureStore retains credentials across restarts. The active bearer stays outside Redux and authentication requests omit it. Offline startup and server errors offer retry. Logout and expiry clear domain slices, preserving the theme. A request guard ignores old session completions.

Deploy the server first. GET /api/leagues/mine adds nullable managedTeamId. Older responses leave managers read-only on mobile. The backend continues to enforce scope. Use npm test in mobile/ for Node tests with mocked fetch and SecureStore. Gradle integration tests use disposable PostgreSQL and a test-only Docker API setting for Docker 29.

Password reset completion accepts the emailed token and a nonblank password. The service hashes the presented token, locks the matching row and updates the password and consumes the token in one transaction. POST /api/password-reset/reset-password now returns a JSON message on success. This fixes server redemption only. Email still targets localhost and the mobile reset route remains unfinished. Existing JWTs are not revoked by changing a password.

## Proposed first game contract · discuss before implementation

- POST /api/leagues/{leagueId}/seasons/{seasonId}/games accepts homeTeamId, awayTeamId, startsAt with offset, venue, timeZone and a client request ID. Check authenticated owner/admin and all relationships in one transaction. Return 201 with the game. A matching retry returns the original game, conflicting reuse returns 409.
- GET on the same collection returns a stable startsAt/id order with team names and game status for members. Filter by time window. Expose no contact data. Home selects the first upcoming game in the selected league and labels that scope. Do not claim the user is playing without a verified player link.
- Return field errors for invalid inputs, 401 for expired authentication, 403 for denied actions and 409 for conflicts. Standardize errors with code, message, field errors and request ID. Scope client cache by user, league and season. Revalidate on focus and invalidate after writes.
- Next add versioned reschedule, cancellation and finalization commands with actor and reason. Derive standings from authoritative finals. Track request failures, rejected writes, latency and corrections by operation without logging personal payloads. Test backups and restore before pilot.

## Later clients

Add a desktop commissioner workspace when repeated bulk workflows warrant it. Reuse contracts and design tokens. Keep anonymous web views on explicit published projections. Add per-league visibility, revocation and field allowlists. Never expose membership records as public profiles.

## Live Game Center and draft · future proposal

Start with HTTP writes and refetch for fixtures. For live play prefer acknowledged commands plus WebSocket updates for bidirectional scorekeeper and draft sessions. Evaluate server-sent events for read-only web spectators if one-way traffic dominates. A socket is never the record of a score.

1. Persist a local outbox with unique command IDs, actor, game and expected revision. Show pending events distinctly. Start with one assigned scorer and explicit handoff.
2. Authorize each command, deduplicate retries and append under a per-game sequence in one transaction. Reject stale conflicting commands for review. Publish only committed revisions. Reconnect from last sequence, fetch missing events or snapshot and replay unsent commands.
3. Record corrections referencing original events. Rebuild score, box score, play-by-play, shot maps and runs deterministically. Persist period, clock baseline, running flag and server timestamp instead of writing each tick. Test replay, concurrent edits, interruption and clock drift.
4. Draft picks require server time, turn checks and unique player selection per draft. Pause, resume and autopick are recorded decisions. Offline picks must be revalidated. Share transport and recovery logic while keeping draft rules separate.
