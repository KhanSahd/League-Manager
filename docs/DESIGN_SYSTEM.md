# Mobile design system

## Sprint 2A · account screens

Home and the account screens use the same LockTalk wordmark in `mobile/src/ui/Brand.tsx`. Welcome uses an original court illustration with a shorter crop on compact screens. Sign in and Create account are the entry points.

The shared layout in `mobile/src/screens/AuthScreens/AuthLayout.tsx` uses Home’s system colors, typography and action buttons. Forms scroll within safe areas, cap their width at 480 and keep labels visible above the inputs. Name fields stack for narrow layouts or larger text. Password fields have separate show and hide controls. Inline errors preserve entered values. The reset confirmation uses the same wording regardless of account existence and offers a return to sign-in.

## Sprint 2A · menu and leagues

The right-hand drawer uses the shared wordmark, highlights the current destination in navy and offers direct links to each league’s schedule. A scrollable account area displays initials, name, email and sign-out.

Leagues opens directly to My leagues. Cards show league initials, sport and role with separate Schedule and Teams actions. Schedule opens Home for the chosen league. Teams retains season and roster access. Owners and admins can open settings for that league, edit its name and sport, share a member invite or start a separate deletion confirmation. Deletion requires typing DELETE. Join and Create use full-screen, keyboard-aware forms with inline feedback.

## Sprint 2A · teams and rosters

Teams and Roster reuse Home’s navy matchup panel, team initials, system colors and actions. Directories with more than six entries offer search. Roster search matches names, positions and numbers, including #24. A missing jersey uses player initials. Zero is a valid jersey number.

Teams lists league-wide teams. Owners and admins can schedule, create or delete teams and manage seasons. Selecting an existing season requires an explicit activation action. Creating a season makes it active. This affects the entire league. Browsing a schedule on Home does not change the active season.

Roster shows the active season. Owners, admins and the assigned team manager can add players and select them for removal. Review lists names before confirmation. Each successful removal clears only that selection, so a partial failure can be retried without repeating completed removals. A player’s league record survives roster removal. Team deletion is reserved for unused teams. To sit out a season, withdraw the team from Season teams instead.

## Implemented in Sprint 1

Home, game details, selectors and Schedule game share the light and dark tokens, controls and typography in `mobile/src/schedule/controls.tsx` and `mobile/src/schedule/palette.ts`. Expo follows system appearance. Other screens still use the original mixed themes. Confirm contrast on these screens before rollout.

- Home retains the drawer. The league name switches leagues. The calendar opens a read-only season selector. Teams opens management for that league. Only owners and admins see Schedule game.
- The next league fixture uses a navy scoreboard, team initials and a low-contrast basketball motif. The initials and colors are generated placeholders until branding is available. The first team is home. The details view identifies both sides and shows device-local time alongside the venue time.
- Up next shows five additional fixtures initially, with more on demand. Each fixture has a single accessibility label. The list uses the returned chronological order. No team affiliation or result is inferred.
- Schedule game uses a full-screen modal, native date and time pickers, searchable long lists, a swap control, venue field and explicit submission. Changing the venue time zone preserves the instant and changes the displayed local time. Recheck tip-off after switching zones.
- Loading, no leagues, missing teams, no upcoming games, retry, stale data and lost permission have distinct states. The schedule stays in memory during a failed refresh. No schedule is available after a cold offline start.

## Original design reference

## First screen to prove the system

Use one quiet canvas, a compact league selector and a single prominent matchup. Example with fictional data for a league member follows.

```text
Harbour League  ▾                  Fall 2027
NEXT GAME                     Fri 12 Nov
Waves                              7:30 PM
Falcons                         Court 2
East Gym · Toronto                  Details ›

THIS WEEK                       Schedule ›
Sat  10:00   North v South         Court 1
Sat  11:30   West v Union          Court 2
```

Use team marks left, aligned times right. A live state replaces time with score and labeled period. Final rows show a text status and emphasize the winner. Never invent results or show empty schedule copy while loading. For commissioners put Schedule game alongside the week heading. For a new league guide the owner to create two teams first. For unaffiliated users show Join with code and Create league.

Keep the drawer during the first slice. Let Home open the selected league directly. Later test bottom tabs for Home, Schedule, League and Profile. Inside League use standings, teams and stats. Separate browsing another season from making it active. Return to the same league and week after edits.

## Scheduling tokens

| Role | Light | Dark |
|---|---|---|
| Canvas | #F6F7F9 | #0B1017 |
| Surface | #FFFFFF | #151D28 |
| Text | #101828 | #F5F7FA |
| Secondary text | #475467 | #B7C3D4 |
| Action fill / label | #982B06 / #FFFFFF | #FFAD85 / #090F18 |
| Pressed action fill | #792205 | #FF996B |

Use one semantic token source for NativeWind, navigation and custom components. Respect system theme. Reserve team hues for marks and narrow accents. Pair status color with text. Use system sans first, bold 32 for matchup, tabular 40 for scores, 20 headings, 16 body, 14 metadata. Support text scaling and long names. Use 4/8/12/16/24/32 spacing, 16 page insets, 12 radius, one icon family and 48-unit targets.

## Interaction checks

- Skeletons preserve layout. Distinguish no data, permission denied, failed request and cached offline data. Label last refresh, preserve failed form entries, offer retry and announce success.
- Check both themes, screen reader order, 200% text, reduced motion and keyboard focus. Target 4.5 to 1 normal text contrast. Label icons and read a fixture as one meaningful sentence.
- Desktop places a week grid beside an editor with conflict feedback. Tablet keeps score, clock and undo pinned. Select shooter, tap court, choose make/miss and optionally assist. Provide non-spatial shot zones and confirm corrections in the event log.

## Sprint 2B · appearance

The drawer offers System, Light and Dark as mutually exclusive options. System is the default. The device preference persists across sign-outs and restarts. The palette, navigator, native appearance and scheduling picker use the same choice. If saving fails, the current session keeps the choice and the drawer offers a retry.

## Sprint 2B · game management

Home retains the next-game card and Up next list. Cancelled games show their original time, venue and reason in a separate section. Past games appear newest first. Open any game for details. A changed game includes a list of previous versions, showing both opponents, venue, tip-off and time zone.

Owners and admins can open Edit or reschedule from Game details. The prefilled form reuses the scheduling controls, locks the season and preserves the original instant when only the venue label or teams change. To cancel, review the matchup, enter a reason visible to league members and confirm. Keep game exits without making a change. A conflict requires reviewing the latest fixture before saving again.

## Sprint 2C · results and standings

- Reuse the Home matchup card for final scores. Pair a FINAL label with aligned scores and accent the winner. Preserve team initials, venue and local time. Hide the empty schedule card while games await scores or finals are available.
- Keep home and away order stable in the score form. Label each numeric input by team. For corrections, show the published score and explain who can read the reason.
- Use the season and league in the standings header. Show rank, team, W–L, PCT and DIFF. At narrow widths or large text sizes, place labelled stats below each name. Expand rows for games played and scoring totals. A dash distinguishes an unranked team from a winless one.
- Keep current ranking rules readable by all members. Only owners and admins see publishing, correction and rule controls.

## Sprint 2D · game updates

Place a collapsible Game updates row below Home's season controls. Pair the bell with an unread count and use NEW labels so color is never the only indicator. Show fixture times in venue time with the zone and update times in device time. Tap a row for game details and history. Use the existing searchable team picker for larger leagues. Show Mark all read only in All teams.

## Sprint 2E · notification preferences

Open Push notifications from the expanded Game updates panel, including empty schedules. Show the league and THIS DEVICE in the navy Home card. Use labelled single-choice rows with checkmarks and the existing searchable team chooser. Permission is requested only on explicit save. Preserve choices on failure, provide a settings shortcut after denial, and explain unavailable builds without blocking game updates.

## Sprint 2F · Share season

Put the share icon beside the league name on Home and in the Standings header for owners and admins. Use Schedule, Results and Standings tabs above the navy message preview. Keep locations opt-in. Show the exact message, explain that copies are static and let the OS handle destination selection. A dismissed sheet must never appear as a successful send. Keep the sheet closed if data changes during the last check.

## Sprint 3A · readability and future references

On scheduled games, game details and results, use the theme surface with primary text for teams, time and venue. Keep secondary dates readable and use the action color for status, map pin and winner. Check at least 4.5 to 1 contrast, including over the ball watermark.

The three December 22 references are saved in the local Design references folder outside the app. Revisit the compact sports calendar and match cards, league dashboard with actionable counts, tablet scoring with thumb-sized actions and undo, and a searchable desktop draft board with aligned numeric columns. These are future design references. Keep both themes, accessible labels and original LockTalk branding.

In Register player, lead with returning records when the directory has players. Show prior team, season and jersey for available profiles and current team for unavailable profiles. Require a distinct-person confirmation on name collisions. The transfer review names both teams, season and new uniform details. Reserve the transfer control for league owners and admins. Inactive roster views are labelled Read only.

## Sprint 3B · eligibility, signatures and fees

Open Eligibility from Roster. The team overview uses the Home banner, manual status counts, a Not reviewed filter and an admin-only balance total. Use words for every decision. Assigned team managers see only names and eligibility in this view. Keep the decision, waiver and payment sections separate so a payment never looks like approval.

In Season settings, state the league-wide impact, fee currency and waiver version behavior. Record an external signature against the exact wording shown. Show the balance before a payment and the refundable amount before a refund. Use a private event history for corrections. Retain the draft on network failure. Require a reload on stale data and discard sensitive views on access denial.

## Sprint 3C · Teams → Season payments

Use the Home navy banner for net receipts. Show outstanding amounts and overpayments separately with text labels in both themes. The season selector affects this report only. A timestamp and Refresh button distinguish the current snapshot from live changes. Search and status filters apply to player cards only. The export screen explains full-season scope, file contents and privacy before opening the share sheet. Compare total displays a match or the amount higher or lower in words.

## Sprint 3D · Teams → Season teams

The Teams directory shows participation in the active season while keeping prior rosters accessible. Owners and admins can search the league directory, select teams, review additions and withdrawals, then save the list together. The banner shows the season and selection count. Checkbox state and text distinguish Entered, Entering, Leaving and Not entered. Select all applies to the entire league. Scheduling keeps the season selector accessible even when there are fewer than two entrants.

## Sprint 3E · spectator page

A responsive browser page uses the navy season banner, orange active tab, light and dark themes, and labeled Schedule, Results and Standings views. Group games by venue-local date. Scores are home first. Cancelled games keep the original time and location, with no reason displayed. An unavailable link gives no league information. Connection failures offer Refresh.

From Home or Standings, open Share season → Public season link. Review the league, season and audience before choosing Publish with venues. Nothing is sent automatically. Owners and admins can open the page, share the verified link or confirm revocation. The text preview remains independent, with its existing team, date and venue filters. A lost response requires reloading status.

## Sprint 3F · registration

Open the drawer → Player registration, including on an account with no league membership. Use the shared signup link or paste its complete address. The form displays the account name, participating teams, unreserved space, optional position, fee and current waiver. Acceptance starts unchecked. My applications shows the applicant’s own status, team queue position, updated terms and permanent withdrawal option. Refresh after a lost response. Approved players still need a separate eligibility decision.

Teams → Registration is the owner/admin dashboard. The banner shows the active season, intake state and application totals. Each team lists roster occupancy and queue order, with waitlisted and outdated terms labeled. Registration settings take optional limits and a deadline at the end of the chosen local day. Verify the league profile before confirming approval. Rejection requires confirmation. Only an open, rechecked link reaches the share sheet.

## Sprint 4A · optional season setup

Keep the six-to-eight team path short. Hide the Group field until at least one label exists. Default to All teams. Prefix labels with Division, Conference or Tier to distinguish matching names. Carry the Home selection into Standings and explain how crossover games count.

Owners and admins use the labeled Settings control on My leagues. Separate league identity from active-season fees and optional group assignments. Show Unassigned for empty fields, suggest existing labels and review changed teams before saving.

Tap an active roster row to edit. Keep names read-only for assigned managers. Explain the cross-season effect before a name correction. Offer sport-specific choices, preserve existing positions and allow clearing. Save edits before starting a transfer.

## Sprint 4B · round-robin preview

Schedule game → choose a season → Preview round robin. The preview uses the season’s entered teams. Show Group only when assignments exist. A single-team group offers a way back to All teams. Display the round count, game total, games per team and byes above the cards. Label home and away columns explicitly and identify the resting team by name. Back returns to the original form with edits intact. Only Share draft opens the native share sheet.
