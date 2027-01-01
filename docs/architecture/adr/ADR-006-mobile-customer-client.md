# ADR-006: Native mobile customer client

- Status: Accepted
- Date: 2026-12-31
- Decision owners: Threadline Store product and engineering

## Context

Threadline needs Android and iOS customer purchase flows with parity to the existing Web customer API. The Web app and admin remain in place. Mobile must reuse backend authentication, business rules, database state and PayOS configuration, while providing native navigation and secure session persistence.

## Decision

Create `mobile/` as a React Native app using stable Expo SDK packages, Expo Router, TypeScript, TanStack Query, React Native `StyleSheet`, shared design tokens, Lucide React Native and SecureStore. Keep remote state and business decisions on the backend. Use AsyncStorage only for a guest cart and its idempotent sync snapshot. Do not add Zustand until a concrete client-state need appears.

Use the existing customer API without backend changes. SecureStore holds the current access token; the app verifies a restored token with the existing current-user endpoint. Keep `remember_me` tied to existing backend TTL behavior. Treat PayOS return as a resume signal and fetch payment/order status from the API. Keep configured Web PayOS HTTPS callbacks until a reviewed backend contract and production domain association support a mobile callback.

Use Expo prebuild and EAS profiles for reproducible native projects and builds. Local Windows Android builds may select CMake 3.31.6 via `expo-build-properties` to support native-module paths; non-Windows EAS builders keep their default CMake version.

## Alternatives considered

1. **Responsive WebView or a browser wrapper** — rejected because it does not provide the agreed native navigation, platform controls, secure storage, and native testing surface.
2. **A separate mobile backend or mobile-specific business logic** — rejected because it would split price, stock, auth, order and payment authority and increase regression risk for the Web client.
3. **Persist access tokens in AsyncStorage** — rejected because it does not use the platform-protected storage requested for authentication.
4. **Change PayOS callbacks to an app scheme or accept arbitrary return URLs** — rejected because current callbacks are deployment-wide HTTPS configuration and return values are not payment evidence.

## Consequences

- Existing customer APIs and the Web app remain the source of truth; admin stays Web-only.
- The current backend has no refresh/revoke endpoint, so SecureStore persistence does not add refresh-token rotation or server-side revocation.
- Verified Universal/App Links and a mobile PayOS return require production-domain ownership and a separately reviewed association/callback design.
- EAS credentials/project configuration and macOS/Xcode are required for cloud EAS/iOS build evidence. Local Android proof alone cannot satisfy iOS verification.
- Windows local builds need the documented CMake version and the Android SDK components; no Android Studio or emulator image is required for MuMu.
