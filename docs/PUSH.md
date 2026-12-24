# Sprint 2E · game push notifications

## Member experience

Open Home → Game updates → Push notifications. Alerts start off. Choose **All league games** or **One team**, save, and grant OS permission. This choice applies to games in every season of this league on this device. Choosing **Off** and saving removes this league only. The temporary Game updates filter and Mark all read are independent.

A new game, edit, reschedule, cancellation, final score or correction queues one generic alert per matching subscription, including the author if subscribed. Matchup edits include outgoing and incoming teams. Tapping a notification asks the API for the current game before showing details. Alert content hides scores, reasons, names and locations.

## Development setup

1. Use Node 22.13+ in the 22.x series in mobile. Install with `npm ci --legacy-peer-deps`. The SDK 58 packages, notifications plugin and development profile are checked in. `npm start` targets Expo Go for ordinary in-app testing. The push settings there explain why delivery is unavailable.
2. The app is linked to [@sahdkhan/locktalk](https://expo.dev/accounts/sahdkhan/projects/locktalk) and uses the iOS bundle identifier `com.sahdkhan.locktalk`. Verify with `npx eas-cli@28.5.0 project:info` from mobile. Use the same CLI version for the commands below when the global CLI is older. The root .easignore excludes Git history, the backend and local environments from the cloud archive. Choose an Android package before signing for Android. Use a trusted HTTPS test API for EXPO_PUBLIC_API_URL. Never store signing keys or a provider access token in the mobile project.
3. For iOS, confirm an [active Apple Developer membership](https://developer.apple.com/help/account/membership/renewal/) and register the test iPhone with `eas device:create` and configure APNs credentials and provisioning for that app identifier through EAS. For Android, configure Firebase for the package, supply android.googleServicesFile through build configuration, and upload the FCM v1 service account through EAS credentials. Keep credentials out of source control. Follow [Expo setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).
4. With authorization for remote builds, run `eas build --profile development --platform ios` or the Android equivalent. When prompted, enable push notifications and reuse a valid team APNs key or create a new one if necessary. Do not revoke existing keys used by other apps. Install the build on the registered phone and follow [Apple Developer Mode setup](https://docs.expo.dev/guides/ios-developer-mode/). Run `npm run start:dev` to connect to Metro. Changes to native packages and credentials may require a fresh build.
5. Apply Flyway through V9 on an isolated backend. Set PUSH_ENABLED=true only when ready to deliver to consenting test devices. The default is false. For Expo enhanced push security, configure PUSH_EXPO_ACCESS_TOKEN in the backend secret store and enable token enforcement in Expo. Never include it in EXPO_PUBLIC variables. Restart the API. Do not use production data for this check.

## Verification on signed builds

- Start with permission denied and verify settings recovery. Try offline save, reconnect and retry. Confirm reopening settings restores the choice.
- Use separate commissioner and player devices. Subscribe the player to one team. Schedule a game for two other teams, then move the selected team into and back out of the game. Expect no initial push and one per change. Change to all games and repeat. Check cancellation, finalization and correction on separate eligible fixtures.
- Test foreground, background and terminated delivery. Tap after switching leagues. Expect the current fixture. Switch accounts or remove membership and confirm the previous game's details cannot open. Check other leagues and devices after disabling one subscription.
- Test permission revocation, token rotation and online sign-out. Confirm a second login does not silently opt in. Sign-out clears local credentials immediately and attempts device removal using the outgoing session. Offline logout or an expired session may leave generic notifications enabled until re-registration, removal or expiry. On a shared phone turn off alerts online before signing out, or disable OS notifications.
- Inspect only aggregate counts, such as `select outcome, count(*) from push_delivery group by outcome`. Never print tokens or provider bodies. Provider acceptance and successful APNs or FCM handoff do not establish display on the phone.

## Operations

The enabled worker claims one job at a time with a two-minute lease and sends outside the game transaction. Up to five attempts use 1, 2, 4 and 8 minute delays. Sends stop after one hour. Expo tickets move to receipt polling after 15 minutes. Missing receipts retry separately for up to five attempts, with a 23-hour limit. See [Expo delivery guidance](https://docs.expo.dev/push-notifications/sending-notifications/). Invalid devices are removed only when the failed token generation still matches. Delivery records and their tap targets expire after seven days. Devices expire after 90 days without refresh. Cleanup runs hourly on enabled workers.

A retry after an ambiguous network failure can duplicate a push. The schedule and history remain authoritative. Disabling PUSH_ENABLED on all instances stops new registrations and jobs and pauses the worker. Existing preferences remain. Unexpired pending work may resume if enabled again. Existing alerts can still be opened while authorized. Monitor provider failures and queue age before scaling beyond the pilot.
