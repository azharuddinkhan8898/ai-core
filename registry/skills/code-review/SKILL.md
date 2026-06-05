---
name: code-review
description: "Review code changes for quality, security, performance, and adherence to React Native project conventions. Produces structured feedback with prioritized findings."
---

# Code Review

Perform a structured code review following the project's review standards.

Ask for the following if not provided:

1. **Scope** — Which files or PR to review.
2. **Focus** — General review, security-focused, performance-focused, or architecture-focused.

## Requirements

- Follow review standards from `.github/instructions/code-review.instructions.md`.
- Categorize findings as CRITICAL, IMPORTANT, or SUGGESTION.
- Check for:
  - Security issues (hardcoded secrets, missing validation, insecure storage).
  - Redux convention compliance (selector naming, thunk patterns, state shape).
  - Testing coverage for new functionality.
  - Performance concerns (list rendering, unnecessary re-renders, large computations).
  - Navigation correctness (route registration, param validation).
  - Contentful content integration (no hardcoded strings).
  - Naming convention adherence.
- Provide specific, actionable feedback with code suggestions when applicable.
- Acknowledge well-written code and smart patterns.
- Group related findings together.
- Produce a summary with counts of findings by priority level.
