---
name: generate-docs
description: "Generate or update documentation for screens, components, services, or Redux modules in the mobile React Native app."
---

# Generate Docs

Generate or update documentation for the specified code area.

Ask for the following if not provided:

1. **Target** — File, module, or area to document.
2. **Type** — Inline comments, README section, or architectural overview.
3. **Audience** — New developers onboarding, or experienced team members.

## Requirements

- Follow documentation standards from `.github/instructions/documentation.instructions.md`.
- Keep documentation concise — explain _why_, not _what_.
- For screens: document the user flow, Redux dependencies, and Contentful content keys.
- For services: document the API contract, error handling approach, and caching behavior.
- For Redux modules: document the state shape, key selectors, and thunk side effects.
- For utilities: document parameters, return values, and edge cases only when non-obvious.
- Use inline comments for code-level documentation.
- Update `copilot-instructions.md` architecture section if adding new top-level directories.
- Follow commit message conventions when committing documentation changes: `docs(scope): description`.
