# ai-core

> Centralized AI registry and distribution system for reusable AI assets — skills, instructions, agents, and MCP configs — across coding agents like GitHub Copilot, Claude Code, Cursor, and Windsurf.

`ai-core` lets a team curate AI assets once, version them automatically, and install them into any number of consumer repositories with one command. Each consumer repo keeps a tracking file so updates can be synced over time.

---

## Why

Teams adopting AI coding assistants end up with the same problems again and again:

- Skills, instructions, and agents are copy-pasted across repos and drift.
- There is no single source of truth for "what does our org expect from an AI assistant?"
- Different agents (Copilot, Claude, Cursor) want files in different locations.
- There is no way to know which version of which instruction is installed where.

`ai-core` solves these by making AI assets a versioned, installable artifact distributed through npm — the way teams already distribute shared code.

---

## Install

```bash
npm i -D ai-core
# or run ad-hoc:
npx ai-core <command>
```

Requires Node 20+.

---

## Quick start (consumer side)

In any project, add a single asset:

```bash
npx ai-core add --skill code-review -p claude
```

Add a curated bundle (a named group of assets):

```bash
npx ai-core add --bundle frontend -p copilot
```

Don't know the name? Drop the value and pick interactively:

```bash
npx ai-core add --skill          # multi-select from all skills in the registry
npx ai-core add                  # pick a kind first, then items
```

See what's installed:

```bash
npx ai-core status
```

Sync to the latest published versions:

```bash
npx ai-core sync
```

Validate the registry:

```bash
npx ai-core doctor
```

---

## CLI reference

Every command that targets a specific kind uses a flag for the kind. The flag's value is the asset name; omit the value to get an interactive picker.

### Consumer-side commands

| Command | Purpose |
| --- | --- |
| `add --<kind> [name]` | Install an asset (`--skill`, `--instruction`, `--agent`, `--mcp`) or a `--bundle`. Omit the value to multi-select interactively. Omit the flag entirely to pick a kind first. |
| `remove --<kind> [name]` | Remove an installed asset or bundle. Same interactive fallback. Without `--platform`, removes every platform install of that asset. |
| `sync` | Update installed assets to match the latest registry. |
| `list` | Show every asset and bundle in the registry. |
| `status` | Show what's installed locally and which entries are outdated/modified. |
| `doctor` | Validate registry integrity. Exits non-zero on errors — safe for CI. |

### Producer-side commands (run in the registry repo)

| Command | Purpose |
| --- | --- |
| `create --<kind>` | Interactively author a new asset (`--skill`, `--instruction`, `--agent`, `--mcp`) or `--bundle`. Generates a templated file under `registry/`, registers it in `registry.json`. |
| `delete --<kind> <name>` | Delete an asset or bundle from the registry. Removes the file, the `registry.json` entry, the lock entry, and any bundle references. |

### Flags

| Flag | Applies to | Effect |
| --- | --- | --- |
| `-p, --platform <id>` | `add`, `remove` | Pick the target platform. Defaults to the first one declared in `registry.json`. For `remove`, scopes the removal to one platform. |
| `-f, --force` | `add`, `sync` | Overwrite files that have been locally modified. |
| `--dry-run` | `sync` | Print the plan without writing anything. |
| `-y, --yes` | `delete` | Skip the confirmation prompt. |

---

## Architecture

```
ai-core/
├── registry.json          ← canonical index of every asset and bundle
├── registry-lock.json          ← auto-generated: version + SHA-256 per asset
├── registry/              ← the raw asset files (only AI content lives here)
│   ├── skills/<name>/SKILL.md
│   ├── instructions/<name>.md
│   ├── agents/<name>.md
│   └── mcps/<name>.json
└── src/                   ← TypeScript implementation
    ├── cli.ts             ← entry point
    ├── commands/          ← one file per CLI subcommand
    ├── core/              ← checksum, registry, lockfile, tracker, installer, versioning
    ├── platforms/         ← platform-plugin system (resolver + built-ins)
    ├── schemas/           ← Zod validators for every JSON shape
    ├── types/             ← canonical TypeScript types
    ├── utils/             ← fs, paths, logger
    └── scripts/build-lock.ts ← refreshes registry-lock.json during publish
```

### The three JSON files

1. **`registry.json`** — hand-authored. The catalog of available assets and bundles, plus per-platform target paths.
2. **`registry-lock.json`** — generated. Records the version and SHA-256 checksum of every asset on every build, so consumers can detect upstream changes deterministically.
3. **`ai-core.json`** (in each consumer repo) — generated. Tracks which assets are installed, on which platforms, and their checksums at install time. The checksum is what `sync` and `status` use to detect when the registry has moved on — consumers can't pin to a specific version, so no version is recorded here.

### Versioning

On every `npm run build:lock`:

1. Each registry asset is hashed (SHA-256 with normalized line endings, so Windows and Unix produce the same hash).
2. If the checksum matches the existing lock entry → leave it alone.
3. If the checksum changed → bump the patch version and update the entry.
4. If an asset is missing from `registry.json` → drop its lock entry.

Minor and major bumps are reserved for manual overrides via the `bump()` helper, exposed for future tooling.

### Sync algorithm

`sync` looks at every installed asset in the consumer's `ai-core.json` and classifies it as:

- **up-to-date** — checksums match, no action.
- **outdated** — the lock checksum no longer matches what was installed; will reinstall.
- **modified** — the file on disk differs from what was installed. `sync` will refuse to overwrite unless `--force`.
- **missing** — installed record exists but the file is gone; reinstalled automatically.
- **orphan** — asset is gone from the registry. Surfaced but not deleted (`remove` is explicit).

### Platform plugins

Where each asset lands on the consumer side is driven by **per-platform path templates** declared in `registry.json`:

```json
"platforms": {
  "claude": {
    "displayName": "Claude Code",
    "skillPath":       ".claude/skills/**/SKILL.md",
    "instructionPath": ".claude/instructions/**.md",
    "agentPath":       ".claude/agents/**.md",
    "mcpPath":         ".vscode/mcp.json"
  }
}
```

`**` is replaced with the asset name at install time. Per-file kinds (skills, instructions, agents) must include `**`. If `mcpPath` has no `**`, the tool switches to **merge mode** — each MCP is merged into the shared file under `servers.<name>` instead of being copied as its own file. Adding a new platform is one block; every existing asset works automatically.

The built-in `PlatformPlugin` layer carries identity and display metadata only. Registering a custom platform is a matter of declaring it both in the registry (for the templates) and in the resolver (for the display name):

```ts
import { PlatformResolver, type PlatformPlugin } from "ai-core";

const myPlugin: PlatformPlugin = {
  id: "windsurf-custom",
  displayName: "Windsurf (org convention)",
};

const resolver = new PlatformResolver();
resolver.register(myPlugin);
```

---

## Authoring assets

### Add a new skill (or instruction / agent / MCP)

The `create` command handles everything — prompts for name + description, generates the file with templated frontmatter, and registers the entry in `registry.json`. No manual JSON editing required.

```bash
npx ai-core create --skill
? skill name (kebab-case):  my-skill
? description:              What this skill does.

✓ skills/my-skill created.
  file:    /registry/skills/my-skill/SKILL.md
  targets: claude → .claude/skills/my-skill/SKILL.md,
           copilot → .github/skills/my-skill/SKILL.md
```

Edit the body of the generated file, then refresh the lock:

```bash
npm run build:lock
```

This bumps the version automatically when the content changes. Target paths come from the platform templates in `registry.platforms` — they are *not* declared per asset.

### Add a bundle

Bundles reference assets *by name*, not by path — this keeps the registry DRY. Use the interactive picker:

```bash
npx ai-core create --bundle
? bundle name (kebab-case):  frontend
? description:               Frontend engineer starter pack.
? select assets to include   (multi-select, grouped by kind)
```

Or hand-author in `registry.json`:

```json
"bundles": {
  "frontend": {
    "description": "Frontend engineer starter pack.",
    "files": {
      "skills":       ["setup-component", "write-tests"],
      "instructions": ["react-native", "redux"],
      "agents":       ["software-engineer"]
    }
  }
}
```

### Delete an asset

```bash
npx ai-core delete --skill my-skill        # asks for confirmation
npx ai-core delete --bundle frontend -y    # skip confirmation
```

Removes the file, the registry entry, the lock entry, and any bundle references that pointed at the asset.

---

## Programmatic API

Everything the CLI does is exposed as a library:

```ts
import {
  loadRegistry,
  loadTracker,
  installAsset,
  PlatformResolver,
} from "ai-core";

const packageRoot = /* path to the ai-core package root */;
const registry    = await loadRegistry(packageRoot);
const tracker     = await loadTracker(process.cwd(), registry.name, registry.version);

const result = await installAsset(
  {
    packageRoot,
    consumerRoot: process.cwd(),
    platform:     "claude",
    resolver:     new PlatformResolver(),
    registry,
  },
  "skills",
  "code-review",
  registry.skills["code-review"]!,
);
```

The Zod schemas (`registrySchema`, `lockfileSchema`, `trackerSchema`) are also exported so external tooling can validate registry forks or remote registries.

---

## Scalability & roadmap

The data model was chosen so the following can be added without breaking changes:

- **Remote registries** — `loadRegistry()` already takes a root; swap it for an HTTP fetcher and add an auth header.
- **Registry inheritance** — `schemaVersion` on every JSON file lets future formats coexist.
- **Asset dependencies** — `AssetEntry.metadata` is `Record<string, unknown>`; a `dependsOn` field can be layered in.
- **Marketplace / discovery** — `description` is required-ish on assets and bundles; richer metadata (tags, categories) plugs into `metadata`.
- **Auto-update channels** — `bump()` already supports `patch | minor | major`; tag-prefixed channels can wrap it.
- **Per-platform-per-project installs** — landed in tracker `schemaVersion: 2`: installs are keyed by `kind/name/platform`, so a single asset can be installed for multiple platforms in one consumer repo.

---

## Development

```bash
npm install
npm run typecheck     # tsc --noEmit
npm run build         # tsc → dist/
npm run build:lock    # refresh registry-lock.json from registry/
npm run dev -- list   # run the CLI without compiling
```

`prepack` runs `build:lock` then `build` automatically — so both `npm pack` and `npm publish` always emit a fresh `registry-lock.json` and a freshly compiled `dist/`. `prepare` keeps `dist/` up to date during local development and after `npm link`.

---

## License

MIT.
