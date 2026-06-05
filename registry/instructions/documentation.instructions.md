---
applyTo: "**"
description: "Documentation standards for the React Native app — covers inline comments, README updates, and component documentation."
---

# Documentation Standards

Apply the repository-wide guidance from `../copilot-instructions.md` to all code.

## General Principles

- Code should be self-documenting through clear naming and simple structure.
- Add comments only when the logic is non-obvious or the reasoning behind a decision needs explanation.
- Do not add JSDoc or docstrings to every function — focus on public APIs, complex utilities, and non-trivial business logic.

## Inline Comments

- Explain _why_, not _what_ — the code shows what; comments explain intent.
- Use `// TODO:` with a ticket reference for deferred work.
- Use `// HACK:` or `// WORKAROUND:` to flag code that works around a known issue.
- Remove stale comments during refactors.

## Component Documentation

- Screen components should have a brief comment at the top if the screen's purpose is not obvious from its name.
- Document props only when their purpose or expected shape is non-trivial.
- Contentful page keys should reference the route constant they map to.

## Redux Documentation

- New action types should have a brief comment if the purpose is not clear from the name.
- New selectors in `src/redux/selectors.js` should follow the `get<Feature><Property>` naming — the name is the documentation.
- Document migration functions in `store.js` when changing persisted state shape.

## README Updates

- Update [README.md](../../README.md) when adding major features, changing setup steps, or modifying build commands.
- Keep the architecture diagram in `copilot-instructions.md` current when adding new top-level directories.

## Commit Messages

- Follow the Angular/semantic-commit convention: `<type>(<scope>): <short summary>`.
- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`.
- The summary should be imperative mood, lowercase, no period.
