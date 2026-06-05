## <!-- Adapted for React Native + Jest + React Testing Library -->

applyTo: "**/\*.test.js,**tests**/**"
description: "Testing standards for the React Native app — Jest + React Testing Library conventions, mocking patterns, and test organization."

---

# Testing Standards

Apply the repository-wide guidance from `../copilot-instructions.md` to all test code.

## Framework & Configuration

- **Test runner**: Jest with a 15-second async timeout.
- **Component testing**: `@testing-library/react-native` — query by text, role, or testID; avoid implementation details.
- **Three Jest configs**:
  - `jest.config.js` — default (excludes `explicit.exports` tests).
  - `jest.explicit.exports.config.js` — only `explicit.exports` tests.
  - `jest.all.config.js` — everything.

## File Organization

- Component/screen tests: `__tests__/Components/`, `__tests__/common/`, `__tests__/hooks/`.
- Service tests: colocated in `src/services/__tests__/`.
- Test file naming: `<Subject>.test.js`.
- Mock data lives in `src/mocks/`.

## Writing Tests

- Use descriptive test names: `should calculate tax when province is Quebec`.
- Follow Arrange–Act–Assert pattern.
- One logical assertion per test; multiple `expect` calls are fine if they verify the same behavior.
- Use `jest.fn()` for callbacks and spies.
- Prefer `userEvent` over `fireEvent` when available for realistic interaction simulation.

## Mocking

- Mock Redux store with `store.getState()` mock for integration tests.
- Mock navigation with `jest.mock('@react-navigation/native')` and provide `useNavigation`, `useRoute` stubs.
- Mock services at the module level: `jest.mock('../../services/someService')`.
- Mock Contentful content via `usePageContents` mock returning the expected `{ copy, buttons, error }` shape.
- Reset mocks between tests with `beforeEach(() => jest.clearAllMocks())`.

## Async Testing

- Always `await` async operations or use `waitFor` from Testing Library.
- Avoid arbitrary `setTimeout` waits — rely on Testing Library queries that wait for DOM changes.
- Use `act()` only when Testing Library helpers don't cover the update.

## What to Test

- **Screens**: Renders correctly, dispatches expected actions, navigates on user interaction.
- **Components**: Renders with given props, handles callbacks, conditional rendering.
- **Hooks**: Test via a wrapper component or `renderHook`.
- **Redux thunks**: Mock services, assert dispatched action types and payloads.
- **Utilities/common**: Pure function tests with edge cases.

## What NOT to Test

- Implementation details (internal state, private methods).
- Third-party library internals.
- Snapshot tests unless explicitly required — prefer behavioral assertions.

## Coverage

- Run `npm run coverage` for reports.
- `npm run cov` generates `json-summary` for the risk-engine.
- Focus coverage on critical paths (auth, payments, activation flow) rather than chasing 100%.
