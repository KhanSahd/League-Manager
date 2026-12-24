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

Roster shows the active season. Owners, admins and the assigned team manager can add players and select them for removal. Review lists names before confirmation. Each successful removal clears only that selection, so a partial failure can be retried without repeating completed removals. A player’s league record survives roster removal. Team deletion is a separate action with an all-seasons warning.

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
