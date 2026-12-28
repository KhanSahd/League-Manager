# LockTalk backlog

## Sprint 1 implementation status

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

## Sprint 2A · mobile UI refresh

Planned before game management. Keep Home as the visual reference and extend its typography, button contrast, spacing and system themes to the existing flows.

1. Implemented Welcome, sign-in, registration and reset request screens with shared Home styling. The reset link completion route remains separate work.
   - Passed 20 mobile tests, typecheck, lint and iOS and Android production exports. A temporary React Native Web preview exercised mocked sign-in, password visibility, registration, validation and reset confirmation at 390px light and 320px dark. The iPhone Metro bundle contains the new screens.
   - Still verify native keyboards, autofill, back gestures, screen readers and live authentication on device. No reset email was sent during these checks.
2. Implemented the right-hand menu with Home and Leagues, league schedule shortcuts, a signed-in account summary and sign-out.
3. Implemented direct league listing, Schedule and Teams shortcuts, join, create and management forms. A successful join can retry a failed membership refresh without using the code again. Stale refreshes no longer overwrite later league updates.
   - Typecheck, lint, 23 mobile tests and both native production bundle exports passed. Phone-sized web previews used real Redux with mocked services and navigation at 390px light and 320px dark. Covered shortcuts, role visibility, creation, editing, typed deletion safeguards, cancellation, join recovery and empty lists.
   - Still verify native drawer gestures, stack transitions, share sheet, keyboard and server-backed flows on device. No live invites were shared or leagues deleted.

4. Implemented Teams and Roster with Home’s badges, season controls, searchable lists, player entry and a named removal review. The team and season lists track the requested league, the roster tracks the requested team and late reads are ignored. The server still selects the active season for roster operations.
   - Passed 29 mobile tests, typecheck, lint and Android and iOS production exports. Phone-sized web previews at 390px light and 320px dark covered team creation, season activation, jersey validation, role visibility, search, partial removal retry, empty states and network recovery with simulated requests. Verified the served iOS bundle and the two test accounts’ read access to Harbour League and City Hoops.
   - Native gestures, keyboard behavior and live roster writes remain unverified. No real teams or players were removed.

## Sprint 2B · game management and appearance

- Implemented V6 and owner/admin editing, rescheduling and cancellation. Each change preserves the game ID and season, records the prior version and actor, and guards against concurrent overwrites. Membership is required to read history. Cancellation requires a reason and is final.
- Home now separates cancelled and past games from upcoming fixtures. The drawer stores System, Light or Dark per device, including across sign-out.
- Backend build passed 37 tests with PostgreSQL Testcontainers. Mobile passed typecheck, lint, 35 tests and both native bundle exports. Simulated 390px light and 320px dark previews verified prefilled editing, team swaps, venue changes, conflict recovery, cancellation validation, history, member visibility and appearance selection.
- Applied V6 to the backed-up walkthrough database only. Both fictional accounts read the original fixture and history on the updated API. Verified the iPhone development bundle. Physical device checks remain for date/time selection across time zones, appearance after relaunch, keyboard, native back navigation and updates after member refresh.
- Results, standings, push notifications, schedule conflicts and reinstating a cancelled game are outside this increment.

## Sprint 2C · game results and standings

- On Home, owners and admins choose a game under Awaiting results after its scheduled start and select Enter result. Publish a decisive basketball score. Recent results links to the final and its history. Correct result requires an explanation visible to members.
- Home → Standings follows the selected season. Expand a team for games played and points scored and allowed. Edit tiebreaks changes the season rule for all members. Pull to refresh after changes on another device.
- Verified 42 backend tests including migration, role restrictions, stale submissions and reversing a winner exactly once. All 40 mobile tests, typecheck, lint and native iOS and Android exports passed.
- Simulated light and compact dark browser flows covered tied scores, corrections, stale data recovery, member access and ranking changes. The isolated walkthrough database reached V8. Both accounts read the schedule and standings. Existing games were left intact.
- Pending device checks include score input and keyboard dismissal, correction history, cross-account refresh and switching seasons. Use a disposable game. Check that reversing the winner changes both records while games played stays constant.

## Sprint 2D · in-app game updates

- Home → Game updates lists the latest change per game, including new fixtures, edits, cancellations, finals and corrections. Refresh Home for changes from another account. Filter by current matchup team or tap a row for details.
- All games initially appear unread. Mark all read applies to the selected season on this device. The filter is temporary. Older game revisions remain available in history.
- Passed 42 backend tests, 43 mobile tests, typecheck, lint and both native exports. Verified timestamps through both walkthrough accounts and checked the Metro iOS bundle. Light and compact dark web previews with fictional data exercised team selection, details, storage failure, retry and read status after reload.
- Device follow-up: mark all read as a player, edit a game as commissioner, then switch back and refresh. Verify one new row, correct venue time, account isolation, persistence after reopening and offline refresh recovery.

## Sprint 2E · opt-in game notifications

- Implemented per-device league or single-team preferences, V9 transactional queue, Expo tickets and receipts, rotation, sign-out cleanup and access-checked notification taps. Delivery defaults off. See [setup, limitations and device checks](PUSH.md).
- Passed 49 backend tests with no skips and 45 mobile tests, typecheck, lint and both native JS exports. PostgreSQL integration tests used isolated containers and a mock provider. Mock HTTP tests verified generic content and receipt polling. Simulated light and compact dark mobile flows covered opt-in, switching teams or league-wide scope, opt-out, denial, offline retry, warm and cold taps and denied access.
- Backed up and migrated the isolated walkthrough database to V9. Both accounts retained schedule access and reported push unavailable. Expo Go serves the updated iOS bundle. No live push sent.
- Pending signed-device QA requires APNs or FCM credentials and an enabled test server. Verify delivery on a real device, screen privacy, tap handling, token refresh and sign-out. The simulator previews do not exercise OS permission dialogs.

## Sprint 2F · commissioner sharing

- Owners and admins can share a text copy of the selected season from Home or Standings. Schedule defaults to the next seven days, with venues hidden. Schedule and Results can filter by team. Standings uses the current league ranking rules.
- Member-only APIs stay private. No public URL or automatic send. Recheck access and content before the system share sheet opens. Preview tests use fictional data and a simulated share destination.
- Passed all 50 mobile tests, lint, typechecking and both platform exports. Simulated light and dark phone layouts verified changed-data review, team filtering, location opt-in, offline recovery and member controls. Verified the iOS Metro bundle and both walkthrough accounts against the unchanged backend.
- Device follow-up in Expo Go: check Copy and Cancel with a test account. Compare the preview with pasted text, including the time zone, cancellation labels, hidden venues and final scores.

## Sprint 3A · player registration and transfers

- Teams → Roster → Register player. Owners, admins and assigned managers can reuse league profiles or create players. Same-name matches require a deliberate choice. The season selector shows previous rosters without activating them.
- One team per player per season. Owners and admins tap an active player and choose Transfer player to select a destination, edit jersey or position and review the transfer. Transfers are recorded in the database. A manager cannot move a player from another team.
- All 53 backend tests and 54 mobile tests passed, including concurrent assignment, wrong league, old season, namesakes and transfer rollback. Typecheck, lint and iOS and Android exports passed. Phone-sized web previews used fictional records in both themes. The light matchup and details cards now use dark names and venue text.
- Backed up the walkthrough database, checked for multi-team conflicts and applied V10. Verified both account roles and the Metro iOS bundle. Physical iPhone checks remain open. Use a disposable league to test transfers, jersey conflicts, season changes and contrast on device.
- Next registration work includes eligibility, waivers and fees. Player self-service, multi-player trades and a visible transfer log remain separate.

## Sprint 3B · manual eligibility, waivers and payments

- Open Teams → Roster → Eligibility. Use Season settings for the season-wide fee and external waiver wording. USD is the default. The initial currency locks on save. Teams see their own current roster totals. Prior seasons are read-only.
- Owners and admins make manual decisions, record signatures, revoke mistaken entries, track external payments and refunds, and waive or restore fees. Assigned managers see only their own team's decisions. Members cannot open the checks view.
- Tests passed for isolation, competing payments, retries, transfer continuity, historical records, changed wording, role filtering and manual decisions independent of fee status. All 58 backend and 59 mobile tests, lint, typecheck and iOS and Android exports passed. Backed up and migrated the walkthrough database to V11. Verified owner and member access and the iOS Metro bundle.
- On iPhone, use fictional records. Try a USD 100 fee, record 60 paid then 5 refunded, and verify 45 due. Mark the player eligible, change the wording and confirm a new signature is needed while eligibility stays the same. Verify history and manager privacy. Signed-device push testing remains deferred.
- External tracking only. No payment processing, identity verification or in-app electronic signatures. The team total covers current placements only. Removed players retain their records for re-registration. Sprint 3C adds reporting for former players with financial activity. Editing those records still requires registration.

## Sprint 3C · season reconciliation and exports

- Owners and admins open Teams → Season payments. Switch seasons without changing the active one. Search by player, team or receipt, filter balances and open transaction history. Compare total checks an external net amount after refunds and before processor fees. It saves no reconciliation status and moves no money.
- Export CSV covers the full season regardless of filters. Player balances and Transactions exclude eligibility decisions, signature information and private reasons. Names, player IDs and receipt references are sensitive. Use approved recipients only.
- Passed 60 backend tests, 64 mobile tests, lint, typecheck and iOS and Android bundles. Verified the owner could read both Harbour League seasons and a member received 403 for each. Verified the iOS Metro bundle. Backed up the isolated walkthrough database before restarting the test API. No migration needed.
- Light and dark phone-sized simulations covered search, filters, historical seasons, comparison, refreshed data, access loss, both files and mock cleanup. Native QA remains open. Use fictional records, compare against the net total, save both CSVs to Files on iPhone, verify signed amounts sum to net, then cancel sharing and confirm the report remains usable. Repeat on Android when available.

## Sprint 3D · season team entry

- Commissioners and admins use Teams → Season teams to search, select, review and save the active season’s participants. Managers and members can see participation and past rosters. The app starts a new season with zero entries. Add team creates a new league team and enters it immediately. Reuse returning teams through the selector.
- Existing seasons retain the prior list. Team selection controls standings, matchups, registrations and transfer destinations. A team with a game of any status or current roster placements cannot leave. An unused team can sit out without deleting it. Hard deletion is blocked for earlier entries, games, registrations or current rosters.
- Passed 63 backend and 67 mobile tests, typecheck, lint and both native bundles. Phone-sized simulations covered light and dark themes, search, review, offline retry, concurrent change recovery, member visibility, opponent reset and switching away from an empty season. Backed up the V11 walkthrough database and applied V12. Verified both existing teams in both Harbour League seasons and standings with owner and player accounts. Confirmed the iOS Metro bundle.
- Phone QA remains open. In a disposable league create a season, enter two returning teams, register a returning player and check the prior roster. Schedule a game and verify withdrawal is refused. Check member and manager access and retry offline saves.

## Sprint 3E · public league access

- Home or Standings → Share season → Public season link. Owners and admins publish and revoke one link per season. Venues are always visible when published. The existing text export retains its separate filters. Anyone with a link can open Schedule, Results and Standings in a browser without joining the league.
- V13 starts all seasons private. Revocation disables the previous link even after republishing. Previously saved copies remain. No public directory, personal profiles, financial records, cancellation reasons or private notes.
- Passed 67 backend and 70 mobile tests, lint, typecheck and native bundle exports. Verified permissions, cross-league isolation, stale updates, revocation, republishing, corrected scores and response fields. Browser simulations at 320, 390 and 1000 pixels covered standings, cancellations, empty seasons, failure and recovery. Mobile simulations covered publishing, cancellation, share and browser handoff, lost access and stale link checks.
- Backed up the isolated V12 walkthrough database and applied V13. Verified publication, anonymous browser access and revocation end to end with a temporary fictional league. Removed that fixture and confirmed both Harbour League seasons stayed private. Verified the iOS Metro bundle.
- Device QA remains open. Use a disposable season on trusted Wi-Fi. Verify Safari access, venues, refresh after score correction, native sharing and revocation. Configure a reachable HTTPS API host and traffic limits before external use. No external release.

## Sprint 3F · player registration

- Teams → Registration lets owners and admins set a deadline, configure per-team limits, open registration, share the separate signup link and close intake. The dashboard counts approvals, rejections, roster places, pending requests, manual eligibility, missing waivers and fees due. Existing seasons start closed with unlimited capacity.
- Signed-in players can use a signup link without league membership. In Expo Go, open the menu → Player registration and paste the full address. The link is separate from spectator access. The form shows team availability, fee and optional waiver. Each account can apply once per season. Withdrawal and rejection are final for that season.
- Review each team in submission order. Spots released by departures, rejections or withdrawals go to the earliest unresolved requests. Commissioners still approve each placement. Capacity also governs staff placements and transfers. Verify identity before selecting a same-name profile. Approval grants MEMBER to newcomers, preserves existing roles and records acceptance where required. Payments remain external. Eligibility remains manual.
- The signed-in player can refresh My applications to see the result or accept revised terms while retaining priority. No automatic messaging, legal identity verification, payment collection or custom form builder. The signup landing page needs a reachable HTTPS host for external use.
- Verification passed with 74 backend tests, 74 mobile tests, typecheck, lint and iOS and Android bundles. Light and dark phone simulations covered registration settings, reservation order, review, waitlisting, withdrawal, failed access and offline recovery. V13 was backed up before migrating the walkthrough database to V14. Confirmed nonmember application, denied dashboard access, approval, readiness and membership against the running API, removed the temporary league and checked the iOS Metro bundle.
- Device QA remains open. Use a disposable season with one spot, two player accounts and a commissioner. Try a blank waiver, revise the terms, test a full queue and verify the first applicant can be approved after re-acceptance. Check native sharing, keyboard layout and the installed app link separately from Expo Go.

## Sprint 4A · optional competition groups and editing

- My leagues → Settings lets owners and admins edit the league name and sport. Fees and waivers sets the active season’s per-player fee, including zero for free play, before any team enters. The first save fixes the currency. Payment tracking stays manual.
- Season groups is optional. Leave a small league ungrouped to keep a single table. Assign any combination of division, conference and tier to entered teams. Review and save, or clear labels to remove assignments. Previous seasons retain their own assignments.
- Home, Standings and public season pages allow one group filter at a time. Include games involving either team in the group. Rank members by overall season record, including crossover games. Sharing covers the entire season and published group names are visible to anyone with the spectator link.
- Teams → active roster → tap a player. Owners and admins can correct names across the league’s seasons. Assigned managers can change only jersey and position on their own team. Registration and roster forms use sport-specific position choices and retain existing labels.
- Verification passed with 77 backend tests and 80 mobile tests, typecheck, lint and both native exports. Simulated light and dark phone layouts covered fees, assignments, edits, manager controls, filtered and ungrouped views. Spectator checks covered 320, 390 and 1000 px. Backed up the walkthrough database before V15 and verified both roles, blank assignments and the served iOS bundle.
- Physical device QA remains open. Start with a flat league, group two teams and check a crossover final. Try changing a position, clearing a jersey number and switching seasons. Verify keyboard reachability, native sharing and both themes.

## Sprint 4B · round-robin preview

- Owners and admins open Schedule game from Home or Teams, choose the season and tap Preview round robin. Use all entered teams or one division, conference or tier. Group drafts include only matchups between members of that group.
- Play once generates every pair once. Home & away repeats the rounds with sides reversed. With 6, 7 and 8 teams a single pass yields 15, 21 and 28 games respectively. Seven teams play six games each and rest once over seven rounds.
- Share draft offers the full draw as text through the device share sheet. Back restores the single-game form. The preview is computed locally. It ignores existing fixtures and creates no games, notifications or public links. Dates, courts, conflict checks and bulk publication remain future work.
- Verification passed with 85 mobile tests, 77 backend tests, typecheck, lint, both native bundle exports and an iOS Metro bundle check. Automated checks cover 2–40 teams, balanced home and away counts, byes, return games, stable ordering, group boundaries and draft text. Simulated 390 px light and 320 px dark layouts covered offline retry, empty seasons, group changes, season switches, role visibility, form preservation and sharing failure and recovery.
- Physical device QA remains open. Check navigation from both Home and Teams and open and dismiss the native share sheet with a fictional season.

## Deferred until final device testing

The EAS project is linked. Hold Apple membership renewal, APNs configuration, iPhone signing, paid build decisions and real push delivery until the owner is ready. Keep outbound push off. See [push setup](PUSH.md).

## Next, ordered by dependency

1. **Before external testing** — finish password reset using configured links and a routed completion form. Server tests cover expired, blank-password and reused submissions. Still test real link routing and delivery with an authorized test recipient and decide session revocation after reset. Resolve team archive and references, pin Resend and add mobile CI checks.
2. **Weekly loop** — check public links on device and confirm pilot rules for forfeits and season eligibility.
3. **Pilot intake** — rehearse a rollover with a returning team and player on device. Verify the prior roster, final standings and payment history.
4. **Commissioner efficiency** — validate desktop week editor, bulk import, blackout rules and court assignments against the pilot file. Compare setup time to their current method.
5. **After pilot evidence** — live scoring, draft, career identity, awards, graphics, analytics and repeatable billing. See [roadmap](ROADMAP.md).

## Sprint 1 · iPhone walkthrough

- Source baseline f30c187. The iPhone reached the Mac over Wi-Fi. Its Expo Go reported SDK 58 and rejected SDK 54. A temporary copy used Expo 58.1.5 with matched native dependencies. This led to the SDK 58 upgrade below.
- Spring Boot started on an isolated PostgreSQL 16 instance. Flyway applied V1–V5. The LAN API verified separate owner and member accounts. Two simultaneous scheduling submissions with one request ID produced a single game, the member read that game and a member write returned 403.
- Metro served the iOS SDK 58 bundle. The isolated copy passed 15 mobile tests with updated test type resolution. Its application typecheck found Moti transition and nullable list data compatibility issues. Those compatibility issues are resolved in the repository upgrade.
- Passed on iPhone in Expo Go after the navigation update. The commissioner scheduled a game and the player saw it on the schedule after switching accounts.
- The player saw no **Schedule game** button on either Home or Teams. The scheduled game remained visible after restarting the app.
- Round 1 passed for game details, dismissal and pull-to-refresh without duplicates. Done and Schedule game were hard to read on iPhone. Updated the shared button rendering and colors. All 17 mobile tests, typecheck and lint passed. The player confirmed Done is much easier to read. Verify Schedule game as commissioner and check both themes.
- Round 2 passed on iPhone. Switching between Harbour League and City Hoops and between Seasons 1 and 2 showed the correct schedules, including during rapid switching.
- Round 3 passed on iPhone. The loaded game stayed visible offline and the refresh error cleared after Wi-Fi reconnected. Cold offline launch remains untested.
- Paused after Round 3. Rounds 4–8 are deferred. Resume with the commissioner scheduling form, picker, keyboard and button readability. Failed submission and retry, appearance and accessibility, remaining authentication and permission checks and final verification are still open. Use disposable credentials on a trusted network.

## Expo SDK 58 upgrade

- Upgraded the repository to Expo 58.1.5 and matched native dependencies. Updated TypeScript, React types, CI, picker callbacks and app configuration. The scheduling endpoints and database are unchanged.
- A clean install passed dependency validation, all 20 Expo Doctor checks, typecheck, lint and all 15 mobile tests. Production bundles exported successfully for iOS and Android.
- The first iPhone launch failed in Card.js because React Native 0.88 removed InteractionManager. Updated React Navigation stack to 7.13.0, native to 7.5.5 and drawer to 7.15.0. Verified the iOS Metro bundle skips the removed API in both stack and drawer. Typecheck, lint, all 15 tests and 20 Expo Doctor checks passed. The iPhone retest confirmed launch and sign-in.
- Confirm drawer navigation, the welcome logo and picker dismissal alongside the remaining device checks above.
