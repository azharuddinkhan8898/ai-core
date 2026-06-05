## <!-- Adapted for React Native mobile development -->

applyTo: "\*\*"
description: "Code review standards for the React Native app — covers review priorities, checklists, and comment conventions."

---

# Code Review Standards

Apply the repository-wide guidance from `../copilot-instructions.md` to all reviews.

## Review Priorities

### CRITICAL (Block merge)

- Security vulnerabilities: exposed secrets, missing auth checks, insecure storage.
- Correctness: logic errors, data corruption risks, race conditions in async flows.
- Breaking changes: navigation route changes without migration, Redux state shape changes without persistence migration.
- Data loss: incorrect Redux reset patterns, missing cleanup.

### IMPORTANT (Requires discussion)

- Missing test coverage for critical paths (auth, payments, activation).
- Performance regressions: N+1 dispatches, unnecessary re-renders in lists, large synchronous computations.
- Architecture violations: bypassing Redux for cross-screen state, direct `store.getState()` in components, inline selectors.
- Missing Contentful content keys for new screens.

### SUGGESTION (Non-blocking)

- Naming improvements for clarity.
- Simplification of complex conditionals or deeply nested JSX.
- Minor style inconsistencies.
- Missing memoization for expensive computations.

## Review Checklist

### Code Quality

- [ ] Follows existing naming conventions (PascalCase components, camelCase utils, SCREAMING_SNAKE_CASE constants).
- [ ] Functions are focused and reasonably sized.
- [ ] No code duplication — reuse existing utilities from `src/common/`.
- [ ] No commented-out code or TODOs without ticket references.

### Redux

- [ ] New selectors follow `get<Feature><Property>` naming in `src/redux/selectors.js`.
- [ ] Thunks handle loading (`controlLoading`) and errors (`updateErrors`) properly.
- [ ] State shape changes include a persistence migration if the slice is persisted.
- [ ] No direct `store.getState()` usage in components.

### Security

- [ ] No hardcoded secrets, tokens, or PII in code or logs.
- [ ] API tokens injected via service layer, not manually.
- [ ] Input validation on user-facing forms.

### Testing

- [ ] New functionality has appropriate test coverage.
- [ ] Tests are behavioral, not tied to implementation details.
- [ ] Mocks are reset between tests.

### Performance

- [ ] No `.map()` rendering in ScrollView for large lists — use FlatList.
- [ ] No inline object literals in list item props.
- [ ] Expensive computations are memoized.

### Navigation

- [ ] New routes added to `routeNames.js` with SCREAMING_SNAKE_CASE.
- [ ] Screen registered in the correct navigator.
- [ ] Navigation params are validated.

## Comment Convention

Use this format for review comments:

- **CRITICAL — Category: Brief title**: Detailed description with suggested fix.
- **IMPORTANT — Category: Brief title**: Explanation of impact and alternative approach.
- **SUGGESTION — Category: Brief title**: Improvement idea with rationale.

Be constructive and specific — reference exact lines and provide corrected code when applicable.
