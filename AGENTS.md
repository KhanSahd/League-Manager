# LockTalk contributor guide

This monorepo contains mobile/ (Expo) and backend/ (Spring Boot). LockTalk is a working name. Start with [the roadmap](docs/ROADMAP.md), [backlog](docs/BACKLOG.md) and [audit](docs/AUDIT.md). Validate findings against current source. Historical plans can be stale.

- Optimize for one paying basketball league completing a season. Read [product](docs/PRODUCT_VISION.md) and [business assumptions](docs/BUSINESS_MODEL.md) before changing scope.
- Explain significant product, schema, platform or authorization changes and discuss them with the owner before implementation. Preserve working flows. Keep increments reviewable.
- Follow [architecture](docs/ARCHITECTURE.md), [data model](docs/DATA_MODEL.md) and [design](docs/DESIGN_SYSTEM.md). Mark proposals clearly. Update affected documents and backlog status with changes.
- Keep secrets server-side. Never log credentials, reset links, invite codes or personal payloads. Use fictional fixtures. No employer or unrelated project code.
- Enforce league and team scope in services. Test denied access across two leagues. Add forward Flyway migrations, never edit applied migrations. Protect historical records.
- In mobile/ use Expo SDK 58 with Node 22.13+ in the 22.x series. Use npm ci --legacy-peer-deps for a clean install, npm test, npm run typecheck and npm run lint for checks, npm start for Expo. Verify changed screens on device including loading, denied, empty, offline and retry states.
- In backend/ use JDK 17 and ./gradlew build with Docker running for PostgreSQL Testcontainers. Use isolated test data. Report skipped checks, results and manual verification separately. Do not deploy or contact customers without authorization.
