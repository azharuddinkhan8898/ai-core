---
name: write-tests
description: "Generate Jest + React Testing Library tests for screens, components, hooks, Redux thunks, and utility functions in the mobile React Native app."
---

# Write Tests

Generate tests following the project's established testing patterns and conventions.

Ask for the following if not provided:

1. **Target** — File path or component/function name to test.
2. **Test type** — Unit, integration, or behavioral?
3. **Focus areas** — Specific behaviors, edge cases, or interactions to cover.

## Requirements

- Follow testing standards from `.github/instructions/testing.instructions.md`.
- Place tests in the correct directory mirroring `src/` structure.
- Use `@testing-library/react-native` for component/screen tests.
- Use descriptive test names: `should [expected behavior] when [condition]`.
- Follow Arrange–Act–Assert pattern.
- Mock Redux store, navigation, and services at the module level.
- Mock `usePageContents` to return the expected content shape.
- Use `jest.fn()` for callbacks and assert they were called with expected arguments.
- Reset mocks in `beforeEach`.
- Use `waitFor` for async assertions — avoid arbitrary timeouts.
- Cover happy path, error cases, and meaningful edge cases.
- Do not write snapshot tests unless explicitly requested.
- Run tests with `npm test` to verify they pass before completion.
