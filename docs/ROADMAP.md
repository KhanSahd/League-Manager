# LockTalk roadmap · proposed for review

[Audit](AUDIT.md) · [Product goals](PRODUCT_VISION.md) · [Sprint backlog](BACKLOG.md) · [Architecture](ARCHITECTURE.md) · [Data model](DATA_MODEL.md) · [Design](DESIGN_SYSTEM.md) · [Business assumptions](BUSINESS_MODEL.md)

The [original roadmap](ROADMAP_2026-08.md) records earlier phases and commits. Its opening diagnosis predates seasons, invitations and CI. Use the audit as the current baseline. The sequence below is a recommendation pending discussion.

## 1 · Establish trust and publish the first game

Keep the existing stack. Fix sensitive logging, API handling, session recovery and permission mismatches. Prove a commissioner can schedule a game for two teams and a member can find it after reopening the app. Start discovery alongside implementation. A manual fixture tests the data contract and mobile experience before investing in a generator.

## 2 · Operate one paid season

1. Run a week. Reschedule, cancel, enter and correct results. Derive standings with agreed tiebreaks. Publish a shareable schedule and standings early to reduce repeated player questions. Track changes and notify affected teams.
2. Open registration. Reuse returning players, delegate captains, collect waivers and reconcile fees. Prioritize desktop bulk entry or CSV import if the pilot already has fixtures. Add division support, court conflicts and round-robin generation according to the operator’s process.
3. Rehearse a season with fictional data including forfeits, refunds, postponement, playoffs if required, basic box scores, export and rollover. Verify recovery, access controls, backups, support ownership and public visibility. Agree paid scope before onboarding real participants.
4. Run the paid season. Review support time and exceptions weekly. Close with accepted standings, reconciled registrations, historical access and a renewal conversation.

## 3 · Differentiate

Pilot a tablet event log, corrections and replay before live distribution. Add shot charts, career cards and highlights once data is trustworthy. Prioritize the live draft only if recruiting leagues actually draft.

## 4 · Repeat and expand

Use renewal evidence to choose subscriptions, organization administration, branded sites, sponsorships and tournaments. Add a second sport after validating repeated demand and isolating its rule differences.
