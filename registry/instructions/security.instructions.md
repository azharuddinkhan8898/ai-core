## <!-- Adapted for React Native mobile context -->

applyTo: "\*\*"
description: "Security guidelines for the React Native app — covers OWASP mobile risks, credential handling, API security, and secure storage."

---

# Security Guidelines

Apply the repository-wide guidance from `../copilot-instructions.md` to all code.

## Credential & Secret Management

- Never hardcode API keys, tokens, passwords, or secrets in source code.
- Environment variables are loaded via `react-native-dotenv` in `src/config/dev.js` — use that mechanism.
- Auth tokens are stored in the system keychain via `react-native-keychain` — never persist tokens in AsyncStorage, logs, or Redux state that could be leaked.
- OAuth tokens have a 10-second expiry offset managed in `src/services/auth.js`.

## Input Validation

- Validate all user input at the boundary before dispatching to Redux or sending to APIs.
- Use Formik validation schemas for form screens.
- Sanitize any dynamic content before rendering — never use `dangerouslySetInnerHTML` or equivalent patterns.

## API Security

- All network calls must go over HTTPS — never downgrade or disable TLS verification.
- GraphQL calls go through `src/services/graphql/` which injects auth tokens automatically.
- Do not log request/response bodies containing PII or tokens — use `crashlytics().log()` for non-sensitive diagnostics only.
- Implement proper error handling for API failures — dispatch errors to Redux via `updateErrors`, never expose raw server errors to the user.

## Authentication & Authorization

- Auth flow is managed in `src/services/auth.js` using OAuth2 with PKCE.
- Never bypass or disable authentication checks.
- Use `ActivationMiddleware` to guard activation flow screens — it auto-redirects unauthenticated users.
- Token refresh logic must not be altered without thorough review.

## Data Protection

- Sensitive user data (PII, payment info) must not be logged, persisted in plain text, or exposed in error messages.
- Use `react-native-aes-crypto` for any local encryption needs.
- Redux slices containing sensitive data should not be persisted — add them to `persistConfig.blacklist` in the store.

## Deep Linking

- Validate deep link parameters before processing — never trust URL parameters as safe.
- Deep link config is centralized in `src/config/dev.js` (`deepLinkConfig`).

## Dependency Security

- Run `npm audit` regularly to check for known vulnerabilities.
- Patch vulnerable transitive dependencies via `patches/` directory using `patch-package`.
- Do not add new dependencies without evaluating their security posture and maintenance status.

## Common Mobile Security Risks

- Disable debug logging and verbose error output in release builds.
- Do not embed secrets in JavaScript bundles — they can be extracted from APK/IPA files.
- Use biometric authentication (`expo-local-authentication`, `react-native-biometrics`) as a second factor where supported, not as a sole authentication mechanism.
- Be cautious with clipboard operations (`@react-native-clipboard/clipboard`) — sensitive data should not linger on the clipboard.
