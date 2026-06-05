# ai-core

*A tool I built that turns our AI setup — skills, instructions, agents, MCP configs — into a single versioned package we can install into any repo with one command.*

---

## What I Built

I built **ai-core**: a centralized registry and distribution system for the AI assets a team relies on — the **skills, instructions, agents, and MCP configs** that shape how coding assistants (GitHub Copilot, Claude Code, Cursor, Windsurf) behave.

The idea is simple: **curate these assets once, version them automatically, and install them into any number of repositories with a single command** — distributed through npm, exactly the way teams already share code. Every consumer repo keeps a small tracking file, so updates can be synced over time and you always know what's installed where.

Think of it as a package manager, but for the rules, prompts, and tools that make an AI assistant good at *our* codebase.

---

## The Problem It Solves

Teams adopting AI coding assistants hit the same wall again and again:

- **Drift.** Skills, instructions, and agent definitions get copy-pasted from repo to repo, then quietly diverge. No two projects are configured the same way.
- **No source of truth.** There's no single answer to "what does our org expect from an AI assistant?" Each repo reinvents it.
- **Every agent is different.** Copilot wants files in `.github/`, Claude wants them in `.claude/`, Cursor and Windsurf want something else. The same instruction has to live in four places, in four shapes.
- **No versioning.** Nobody can tell which version of which instruction is installed in which repo, or whether it's out of date.

ai-core makes AI assets a **versioned, installable artifact** — so they're managed like the rest of our shared code instead of scattered, hand-copied files that rot.

---

## What It Does

From any project, a developer adds an asset with one command:

```bash
npx ai-core add --skill code-review -p claude
```

Or installs a curated **bundle** — a named group of assets, e.g. a "frontend starter pack":

```bash
npx ai-core add --bundle frontend -p copilot
```

Don't know the name? Omit it and pick interactively from everything in the registry. The everyday commands are:

| Command | What it does |
|---------|--------------|
| `add --<kind> [name]` | Install a skill, instruction, agent, MCP, or a whole bundle |
| `remove --<kind> [name]` | Remove an installed asset |
| `sync` | Update everything installed to the latest published versions |
| `status` | Show what's installed locally and what's outdated or modified |
| `list` | Browse every asset and bundle in the registry |
| `doctor` | Validate the registry — exits non-zero, so it's safe to run in CI |

On the **producer side** (in the registry repo itself), `create` interactively authors a new asset — it prompts for a name and description, generates a templated file, and registers it automatically, so there's no hand-editing of JSON.

---

## How It Works Behind The Scenes

The whole system is driven by **three JSON files** and a **platform plugin layer**.

```
   PRODUCER (the registry repo)                 CONSUMER (any project)
  ┌───────────────────────────┐
  │  registry/                 │   npx ai-core add / sync
  │   skills/ instructions/    │  ───────────────────────────▶  ┌────────────────────┐
  │   agents/ mcps/            │                                 │  .claude/ .github/  │
  ├───────────────────────────┤   resolves per-platform path     │  .vscode/mcp.json   │
  │  registry.json   (catalog) │   templates, copies/merges       │  …                  │
  │  registry-lock.json (hashes)│ ─────────────────────────────▶  ├────────────────────┤
  └───────────────────────────┘                                 │  ai-core.json       │
                                                                  │  (tracks installs)  │
                                                                  └────────────────────┘
```

### 1. The three JSON files

- **`registry.json`** — hand-authored. The catalog of every available asset and bundle, plus the per-platform target paths.
- **`registry-lock.json`** — generated. Records the **version and SHA-256 checksum** of every asset on every build, so consumers can detect upstream changes deterministically.
- **`ai-core.json`** — lives in each consumer repo, generated. Tracks which assets are installed, on which platforms, and their checksum at install time. That checksum is how `sync` and `status` know when the registry has moved on.

### 2. Automatic versioning by checksum

I didn't want anyone to hand-manage version numbers. On every build, each asset is hashed (SHA-256, with normalized line endings so Windows and Unix produce the same hash). If the content changed, the patch version bumps automatically; if it didn't, it's left alone; if an asset was removed, its entry is dropped. Versions track reality without anyone thinking about it.

### 3. The sync algorithm

`sync` looks at everything installed in a consumer repo and classifies each asset:

- **up-to-date** — checksums match, nothing to do.
- **outdated** — the registry moved on; reinstall.
- **modified** — the local file was hand-edited; `sync` refuses to clobber it unless `--force`.
- **missing** — the record exists but the file is gone; reinstalled automatically.
- **orphan** — the asset was removed from the registry; surfaced but never silently deleted.

This makes updates safe: nothing local is destroyed by accident, and drift is always visible.

### 4. Platform plugins (the "works with any agent" part)

The trick that lets one asset serve four different AI tools is **per-platform path templates** declared in `registry.json`:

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

`**` is swapped for the asset name at install time. So the *same* source file lands in the right place for Copilot, Claude, Cursor, or Windsurf — and **adding a new agent is one block of config**; every existing asset works with it instantly. For MCP configs, when the target path is a shared file, the tool switches to **merge mode** and merges each MCP into that file instead of overwriting it.

### Architecture at a glance

- **Stack:** TypeScript + Node.js (20+), Commander CLI, Zod for validation, Inquirer for the interactive pickers.
- **Design:** one file per CLI command; a small `core/` layer for checksum, registry, lockfile, tracker, installer, and versioning; a pluggable `platforms/` layer.
- **Safety:** every JSON shape is validated by a Zod schema; `doctor` makes that runnable in CI.
- **Also a library:** everything the CLI does is exported programmatically (`loadRegistry`, `installAsset`, `PlatformResolver`, the schemas), so other tooling can build on it.

---

## Setup

For a consumer, it's a single install — then it's all one-line commands:

```bash
npm i -D ai-core      # or run ad-hoc with npx
npx ai-core add --bundle frontend -p claude
npx ai-core status
npx ai-core sync
```

No infrastructure to host. The registry ships as an npm package; consumers pull from it like any other dependency.

---

## What It Adds

- **One source of truth.** Our AI assets are curated and versioned in one place instead of copy-pasted and drifting across repos.
- **Works with every agent.** Author an asset once; it installs correctly for Copilot, Claude, Cursor, and Windsurf — and any new agent is a one-block addition.
- **Safe, visible updates.** `sync` and `status` use checksums to show exactly what's outdated or locally modified, and never silently overwrite someone's edits.
- **Effortless versioning.** Versions bump automatically from content changes — no manual bookkeeping.
- **Fast onboarding.** A new repo (or a new joiner) gets the team's whole AI setup with a single `add --bundle` command.
- **Extensible by design.** The data model already leaves room for remote registries, asset dependencies, and discovery/marketplace metadata without breaking changes.

> *Note:* the [design-system-mcp](../design-system-mcp) project is itself one of the assets ai-core distributes — ai-core is the pipeline that gets tools like it into every repo, configured correctly for whichever AI assistant the team uses.

---

## In One Sentence

*I made our AI assistant configuration — its skills, rules, agents, and tools — into a single versioned package that installs into any repo, for any AI agent, with one command, and stays in sync over time.*
