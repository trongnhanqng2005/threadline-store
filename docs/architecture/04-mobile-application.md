# Mobile customer application

## Scope and boundaries

The customer app lives in `mobile/` and uses Expo SDK 58, React Native, TypeScript and Expo Router. It targets Android and iOS with native navigation, safe-area handling, touch-sized controls and the existing Editorial Neutral brand tokens. Admin workflows remain in the web application.

The mobile app is an API client. It uses the existing `/api/v1` customer endpoints, backend validation and persisted database state. It does not introduce a mobile-specific backend, duplicate business rules, or write directly to the database. A backend change requires a separately reviewed, backward-compatible API need.

## App structure and state

- Expo Router owns the route tree. `(tabs)` contains Explore, Catalog, Cart and Account; product, authentication, profile, address, checkout and order routes are native stack screens.
- TanStack Query owns remote catalog, account, cart, checkout, order and payment data. Mutations do not retry automatically. The backend remains the authority for price, stock, quote, order and payment status.
- `StyleSheet` and `src/theme/tokens.ts` provide the native visual system. Lucide React Native provides icons. Zustand is not used.
- Guest cart lines and their stable pending sync key use AsyncStorage. A signed-in customer's cart is server-owned; guest lines merge through the existing idempotent sync API and are cleared only after a matching successful snapshot.

## Authentication and session lifecycle

Access tokens are stored in Expo SecureStore and never in AsyncStorage, query keys, or logs. On startup, the app restores the token and calls the existing current-user endpoint before treating the customer as authenticated. A network failure preserves the stored session and offers a retry; `401`, locked-account `403`, or a non-customer role clears the relevant local session. Logout clears local credentials even when the network request fails. Query data is cleared when the authenticated token changes or the session ends.

The existing API has no refresh-token or server-side revoke endpoint. Mobile therefore uses the current access-token contract and expiry supplied by the API. The login `remember_me` choice retains its existing backend TTL meaning; SecureStore protects either retained token with the platform keystore/keychain. A client-side clear is not represented as server-side token revocation.

## Checkout and PayOS

Checkout requests a fresh backend quote and requires review if the quote changes. COD and PayOS orders use existing order endpoints. An uncertain order-creation response is not automatically resubmitted. PayOS opens in the system browser and the app refreshes payment/order state when it returns to the foreground. The app does not treat browser return parameters as proof of settlement.

The backend currently configures deployment-wide HTTPS PayOS return/cancel URLs and does not accept a mobile callback selector. The app does not send arbitrary callback URLs or change those Web settings. The `threadline://` scheme supports app-owned product/order navigation; verified iOS Universal Links and Android App Links need domain association files and control of the production domain before they can be enabled.

## API environment

Set `EXPO_PUBLIC_API_BASE_URL` to an absolute HTTP(S) API base ending in `/api/v1`. `.env.example` is a template only; local `.env*.local` files are ignored and must contain no server credentials. Production app builds require HTTPS. Android local testing may use `http://127.0.0.1:<port>/api/v1` with `adb reverse tcp:<port> tcp:<port>`; this loopback value is for a local test build and must not be used as a store endpoint.

When Web and API use separate hosts, set `EXPO_PUBLIC_STOREFRONT_ORIGIN` to the origin serving the seed assets under `/images/`. Uploaded product images under `/uploads/` use the API origin. For the local guarded API, serve `frontend/public` on a separate loopback port and forward that port to MuMu as well.

## Local development and checks

From `mobile/`:

```powershell
npm ci
npm run typecheck
npm test -- --runInBand
npm run test:contracts
npm run lint
npm run doctor
```

For Android, install the official Android SDK Platform-Tools and only the platform, Build Tools, NDK and CMake versions required by the generated Expo project. Expo SDK 58 uses Android API 37, Build Tools 37.0.0 and NDK 27.1.12297006. On Windows, `expo-build-properties` selects CMake 3.31.6 to avoid Ninja path-length failures in native modules; other hosts keep the SDK default. Run `npx expo prebuild --platform android` and `npx expo run:android --device <adb-serial>` for a debug build with Metro. The project does not require Android Studio or an Android emulator image.

For MuMu Player, enable its ADB setting and use the reported port. MuMu 12 commonly listens on `127.0.0.1:7555`; verify with `adb devices -l`, then select the exact serial for all commands. Use `adb reverse` for the local API and Metro ports. `adb install -r` updates an existing package without clearing app data. Never use `pm clear`, uninstall, factory reset, or data wipe as part of these checks.

Integration and user flows that write data may run only against the guarded `threadline_store_test` API. Verify both API readiness and effective database target as documented in [operations](../operations/README.md). Development API smoke checks are read-only. Use `PAYOS_DRIVER=mock` only in the guarded test process; never send test traffic to PayOS.

## Build and platform limits

`eas.json` defines internal preview and production profiles, plus an iOS Simulator profile. EAS cloud builds require an authenticated Expo account and an EAS project. Use macOS with Xcode or the EAS `ios-simulator` profile to verify native iOS compilation. The locally signed x86_64 debug APK requires Metro and a reachable API. The internal preview or production bundle needs an HTTPS API endpoint and the appropriate signing setup.

For a preview rollback, stop distribution of the affected build and rebuild the previous reviewed mobile revision. Keep Web available to customers during the rollback. No backend migration or API rollback is part of this mobile change.

## Verification boundaries

Jest/RNTL and API contract tests cover client logic and UI units. GitHub Actions runs the mobile gates and exports Hermes bundles for both platforms. Native verification records the APK/build command, ADB serial, runtime API target, screen evidence, Logcat findings and test database proof separately.

With Metro and the guarded API running, use `maestro --device <adb-serial> test mobile/e2e/catalog-smoke.yaml` from the repository root. The flow starts the app without clearing state, opens a seeded product by deep link, checks the price and returns to the catalog. Record the Maestro result separately from ADB-driven checkout and payment checks.

Record unavailable iOS, EAS, accessibility and payment-provider checks as `NOT RUN` or `NOT VERIFIED`.
