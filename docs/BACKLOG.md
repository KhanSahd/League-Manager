# Sprint 1 backlog

## Implementation status

- P0 API and credentials implemented. Release builds require EXPO_PUBLIC_API_URL. Empty success bodies are accepted only on void operations. Mutation failures preserve form inputs. Existing logs from previous builds still need an exposure review if retained.
- P0 sessions and permissions implemented. Test on devices before release, including airplane mode, expired JWT, account switching and scoped roster controls. Authentication changes require deploying the backend first for consistent 401 handling and manager scope.
- P0 invite policy approved and implemented. Existing admin and owner codes can no longer be redeemed. Existing memberships are unchanged.
- Earlier mobile checkpoint passed 10 tests and typechecking. Lint has eight warnings. Android production export passed using a fictional HTTPS URL. Device verification remains open.
- P1 backend implemented. V5 adds Game and database integrity checks. The [scheduling API](ARCHITECTURE.md#sprint-1--game-scheduling-api) supports manual creation, safe retries and member reads by time window.
- Scheduling verification passed all 33 backend tests with ./gradlew build --rerun-tasks in the checkout. Nine new tests cover the populated V4 upgrade, relational constraints, authorization, retries, tenant isolation, season dates, time filtering, ordering and deletion protection. No live database was migrated.
- P1 mobile implemented. Owners and admins can publish from Teams or Home. Members can browse league and season schedules, see details and refresh. Team and venue conflict detection, editing and cancellation remain separate work.
- Verification passed 15 mobile tests, typechecking and both Android and iOS Expo production bundle exports against a fictional HTTPS root. Lint has three pre-existing unused imports. A temporary React Native Web preview with mocked services verified the form, swap, lost-response retry, refreshed fixture, details, member view, cold preference restore, late response isolation and offline/permission handling. This did not exercise the native pickers, device SecureStore, drawer transitions or live server.
- Remaining sprint review on devices follows the checklist below.

## Device review

1. Use a test API, two leagues, two accounts and at least two teams. Verify a new owner sees setup guidance. Open Schedule game from Teams and Home. Check native keyboard, date/time pickers and a game spanning UTC midnight.
2. Simulate a lost response, retry in the open form and verify one game. Check pull-to-refresh and restart as a member. Confirm the venue, time and league and verify scheduling is hidden.
3. Switch league and season while requests are in flight. Confirm no old fixtures flash, browsing leaves the active season unchanged and revoked access clears data.
4. Test both system appearances, large text, screen readers, narrow devices and legacy screens. Recheck custom development builds after adding native modules.

## Sprint 1 · publish one fixture

Plan for ten working days with a review on day five. Estimates assume one engineer, existing dependencies and a working test environment. No production rollout. If reliability work expands, retain the fixes and game API tests, then carry the mobile demo forward.

| Order | Work | Acceptance check |
|---|---|---|
| P0 · days 1–2 | Remove request payload logs, configure release HTTPS, handle empty responses and text errors. Add focused client tests. | No login body appears in logs. Successful team and player removal updates the list once. Failed create preserves inputs. |
| P0 · days 2–3 | Separate network failure from rejected auth. Clear private state on logout. Align roster controls with server scope. | Offline restart offers retry. Invalid token prompts login. Account B sees no A records. A manager can edit only their assigned team. |
| P0 · days 3–4 | Agree grant matrix, validate invite role/team and serialize limited redemption. Run existing integration suite. | Unauthorized grants and foreign team fail. Two simultaneous last-use requests create one membership. |
| P1 · days 5–7 | Review fixture contract, add forward migration and create/list API with request deduplication. | Admin schedules two distinct teams. Member reads but cannot write. Foreign league and season, self-match and invalid time fail. Retrying produces one game. Test migration with prior records. |
| P1 · days 8–9 | Add Schedule game from Teams and selected-league next game on Home. Use proposed tokens on this slice. | Owner sees time, zone, venue and teams after restart. Member sees matching details. Test empty, pending, offline, error, retry, large text and both themes. |
| Review · day 10 | Run CI-equivalent checks and demonstrate with two accounts and two leagues. | A member finds the right court without guidance. Switching leagues never shows the previous fixture. Record issues and pilot feedback. |

During the sprint ask for a sample schedule, roster rules and anonymized registration process. Confirm whether all league teams are eligible each season, whether managers may schedule, and which timezone governs venues. Default proposal is all league teams, owner/admin scheduling and venue local time.

## Next, ordered by dependency

1. **Before external testing** — finish password reset using configured links and a routed completion form. Server tests cover expired, blank-password and reused submissions. Still test real link routing and delivery with an authorized test recipient and decide session revocation after reset. Resolve team archive and references, explicitly scope roster requests, pin Resend and add mobile CI checks.
2. **Weekly loop** — reschedule and notify, finalize and correct with history, publish standings. Test one corrected result changes both teams exactly once.
3. **Pilot intake** — player reuse, team entry, waiver records, payment reconciliation, public visibility controls and export. Prove a returning player keeps their past season.
4. **Commissioner efficiency** — validate desktop week editor, bulk import, divisions, blackout rules and court assignments against the pilot file. Compare setup time to their current method.
5. **After pilot evidence** — live scoring, draft, career identity, awards, graphics, analytics and repeatable billing. See [roadmap](ROADMAP.md).
