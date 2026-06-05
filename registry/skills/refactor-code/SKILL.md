---
name: refactor-code
description: "Refactor existing code to improve readability, reduce duplication, or align with project conventions — without changing behavior."
---

# Refactor Code

Refactor targeted code while preserving existing behavior.

Ask for the following if not provided:

1. **Target** — File path or area to refactor.
2. **Goal** — What improvement is needed (readability, deduplication, convention alignment, performance).
3. **Constraints** — Any areas or behaviors that must not change.

## Requirements

- Follow all project conventions from `.github/copilot-instructions.md` and relevant instruction files.
- Make minimal, focused changes — do not refactor beyond the stated goal.
- Preserve all existing behavior — refactoring must not change functionality.
- Verify existing tests still pass after changes.
- Extract repeated logic into `src/common/` utilities or shared hooks in `src/hooks/`.
- Align naming with project conventions (PascalCase components, camelCase utils, `get<Feature><Property>` selectors).
- Move inline selectors to `src/redux/selectors.js` with proper naming.
- Replace class components with functional components if that is the refactoring goal.
- Do not introduce new dependencies for refactoring.
- Run `npm run lint` to ensure no lint violations after changes.
