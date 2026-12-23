# Mobile design direction · proposed

Home.tsx and Login.tsx use a navy gradient. LeaguesScreen.tsx mixes THEME.light and ui/theme. Teams and Roster rely on older styles and edit icons. The drawer hides the main workflow and the league landing screen repeats a greeting. Keep reusable Button, Input, Header and EmptyState components where they meet accessibility checks.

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

## Proposed tokens

| Role | Light | Dark |
|---|---|---|
| Canvas | #F6F7F9 | #0B1017 |
| Surface | #FFFFFF | #151D28 |
| Text | #101828 | #F5F7FA |
| Secondary text | #475467 | #B7C3D4 |
| Action fill / label | #B83208 / #FFFFFF | #FF885C / #101828 |

Use one semantic token source for NativeWind, navigation and custom components. Respect system theme. Reserve team hues for marks and narrow accents. Pair status color with text. Use system sans first, bold 32 for matchup, tabular 40 for scores, 20 headings, 16 body, 14 metadata. Support text scaling and long names. Use 4/8/12/16/24/32 spacing, 16 page insets, 12 radius, one icon family and 48-unit targets.

## Interaction checks

- Skeletons preserve layout. Distinguish no data, permission denied, failed request and cached offline data. Label last refresh, preserve failed form entries, offer retry and announce success.
- Check both themes, screen reader order, 200% text, reduced motion and keyboard focus. Target 4.5 to 1 normal text contrast. Label icons and read a fixture as one meaningful sentence.
- Desktop places a week grid beside an editor with conflict feedback. Tablet keeps score, clock and undo pinned. Select shooter, tap court, choose make/miss and optionally assist. Provide non-spatial shot zones and confirm corrections in the event log.
