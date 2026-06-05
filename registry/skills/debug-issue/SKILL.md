---
name: debug-issue
description: "Systematically diagnose and fix bugs in the mobile React Native app — covers error analysis, root cause investigation, fix implementation, and regression verification."
---

# Debug Issue

Systematically identify, analyze, and resolve a bug.

Ask for the following if not provided:

1. **Symptom** — What is the observed behavior? Error message, stack trace, or visual glitch.
2. **Expected behavior** — What should happen instead.
3. **Reproduction steps** — How to trigger the bug.
4. **Platform** — iOS, Android, or both.

## Debugging Process

### 1. Reproduce

- Run the app or tests to confirm the issue.
- Capture exact error messages and stack traces.
- Identify whether the issue is platform-specific.

### 2. Investigate

- Trace the code execution path from the symptom back to the root cause.
- Check Redux state, navigation params, and service responses.
- Use `crashlytics().log()` output and console logs for diagnostics.
- Search for recent changes in the affected area using git history.
- Check for common patterns: null/undefined access, stale closure, missing cleanup, race conditions in async thunks.

### 3. Fix

- Make targeted, minimal changes that address the root cause.
- Follow project conventions — dispatch errors via `updateErrors`, handle loading with `controlLoading`.
- Add defensive checks only where they prevent the specific failure.

### 4. Verify

- Run the relevant test suite: `npm test`.
- Verify the fix on both platforms if applicable.
- Add or update tests to cover the bug scenario and prevent regression.
- Run `npm run lint` to ensure no lint violations.

### 5. Report

- Summarize the root cause and fix.
- Note any related areas that may need attention.
