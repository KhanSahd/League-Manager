# First-session audit · main at 7dde078

Historical baseline. The [mobile scheduling experience](DESIGN_SYSTEM.md) has replaced the original Home placeholder and added scheduling from Teams. The [scheduling API](ARCHITECTURE.md) now adds game creation and season schedules to the backend. [Sprint progress](BACKLOG.md) supersedes the original status for API logging, session recovery, delete responses, invitation access and mobile role controls. Docker was available during Sprint 1 and the full backend suite passed after configuring the test client and correcting an array assertion.

Source review of both packages, CI, tests and migrations. The prior roadmap mixes completed and planned work. Specifically V3 already adds seasons and timestamps. No device walkthrough, live API, email delivery or database run was verified here.

## Implementation map

All paths below follow /api. See controllers under backend/src/main/java/com/sahdkhan/leaguemanager and screens under mobile/src.

| Experience | Server contract | Mobile coverage |
|---|---|---|
| Account | POST auth/register and auth/login, GET me, POST password-reset/forgot-password and password-reset/reset-password | ParentContainer bootstraps SecureStore and /me, then AuthStack or drawer. Welcome, Login, Register, ForgotPassword, drawer logout. ResetPassword.tsx is empty and absent from AuthStack. PasswordResetService links to localhost port 5173. |
| League | GET sports/all, POST leagues, GET leagues/mine, PUT and DELETE leagues/{id} | Home → drawer → Leagues → MyLeagues or Join Leagues. League creation starts Season 1 and owner membership. |
| Invites | GET and POST leagues/{id}/invites, POST invites/redeem | MyLeagues shares MEMBER codes. JoinLeague accepts codes. API supports roles, team, expiry and use limits beyond that UI. |
| Seasons | GET and POST leagues/{id}/seasons, GET leagues/{id}/seasons/active, PUT seasons/{id}/activate | Teams offers admin season management. Switching activates a season for everyone. |
| Teams | GET and POST teams/league/{leagueId}, DELETE teams/{id} | Teams list and creation, selection and removal, drill-down to Roster. |
| Players | GET and POST teams/{id}/players, DELETE teams/{id}/players/{playerId} | Roster captures names, jersey and position. TeamService creates a new player each time. Removal drops only the active placement. |

There is no game, schedule, result, standings, stats, registration, checkout, waiver, draft, anonymous league view or dedicated web console in this checkout. Home always says there are no upcoming games.

## Findings in priority order

1. **Credentials** — mobile/src/api/client.ts logs serialized options including Login and Register bodies and constructs an HTTP URL from an IP. Remove payload logging before further real credentials are used. Review any captured logs for exposure. Require a configured HTTPS origin for releases.
2. **Authorization** — LeagueAccessService has useful membership, admin and scoped manager checks. LeagueInviteController accepts any non-null role and LeagueInviteService checks team ownership only when supplied. Define allowed grants explicitly. Redemption reads then increments use count without visible locking. Test simultaneous last-use requests. Teams allows delete UI for any role except MEMBER, Roster sets canDelete true, and LeagueResponse omits team scope. Server checks still apply.
3. **Mutation feedback** — TeamController returns void on deletes. api/client.ts always parses JSON, including empty successes and non-JSON failures. Roster.submit clears input even after a rejected thunk. Preserve input and update lists only on confirmed success.
4. **Session state** — AuthSlice.bootstrapAuth erases stored credentials on any caught error. Preserve them on transport failure, offer retry, clear private slices on account change and ignore late responses. Test account switching with pending requests.
5. **History** — TeamService.deleteTeam removes placements across seasons. V3/V4 team references from members and invites can block removal. Exercise deletion with both references and define archival behavior. Implicit active season can change between viewing and submitting a roster. Require explicit scope on new workflows.
6. **Maintenance** — backend/build.gradle uses a floating Resend version. Pin a tested release. CI builds backend and typechecks mobile. Add mobile behavior tests and lint to CI.

## Verification

npm run typecheck passed. npm run lint reported 0 errors and 11 warnings including missing load dependencies in Teams and Roster. No mobile test script. AuthFlowTest, LeagueAuthorizationTest, LeagueInviteTest and SeasonAndRosterTest cover examples of login, membership restrictions, deletion, code limits, season changes, jersey conflicts and manager boundaries. Docker daemon unavailable, so these PostgreSQL integration tests remain unverified. Findings above are based on code paths, not observed production incidents.
