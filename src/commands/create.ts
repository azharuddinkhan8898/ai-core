import path from "node:path";
import { Separator, checkbox, input } from "@inquirer/prompts";
import chalk from "chalk";
import fs from "fs-extra";
import { loadRegistry, writeRegistry } from "../core/registry.js";
import {
  agentTemplate,
  instructionTemplate,
  mcpTemplate,
  skillTemplate,
} from "../templates/assets.js";
import type {
  AssetEntry,
  AssetKind,
  AssetKindSingular,
  BundleEntry,
  Registry,
} from "../types/index.js";
import { ASSET_KINDS, SINGULAR_TO_PLURAL } from "../types/index.js";
import { pickTemplate, renderTarget } from "../platforms/resolver.js";
import { log } from "../utils/logger.js";
import { getPackageRoot, resolveRegistryFile } from "../utils/paths.js";
import { pathExists } from "../utils/fs.js";

/**
 * `ai-core create <kind>` — interactively author a new asset.
 *
 * For asset kinds (skill/instruction/agent/mcp): walks the user through
 * name/description/platform selection, writes a file under `registry/`
 * with appropriate frontmatter, registers the asset in `registry.json`.
 *
 * For `bundle`: prompts for name/description and lets the user pick a set
 * of existing assets grouped by kind. No files are written — bundles are
 * pure references into the registry.
 *
 * The operation refuses to overwrite an existing asset/bundle of the same
 * name — the user must `delete` it first.
 */
export async function createCommand(
  kindSingular: AssetKindSingular | "bundle",
): Promise<void> {
  const packageRoot = getPackageRoot();
  const registry = await loadRegistry(packageRoot);

  if (kindSingular === "bundle") {
    await createBundle(packageRoot, registry);
    return;
  }

  await createAsset(kindSingular, packageRoot, registry);
}

async function createAsset(
  kindSingular: AssetKindSingular,
  packageRoot: string,
  registry: Registry,
): Promise<void> {
  const kind = SINGULAR_TO_PLURAL[kindSingular];

  log.heading(`Create a new ${kindSingular}`);

  const name = await promptName(kindSingular, registry, kind);
  const description = await promptDescription();
  const kindSpecific = await promptKindSpecific(kindSingular);

  // Build the registry entry. Install paths are derived from each platform's
  // template in registry.platforms, so there is no per-asset `targetPath`.
  const filePath = computeFilePath(kind, name);
  const entry: AssetEntry = { filePath, description };

  // Render and write the asset file.
  const fileContents = render(kind, kindSpecific, { name, description });
  const fileAbs = resolveRegistryFile(packageRoot, filePath);
  if (await pathExists(fileAbs)) {
    throw new Error(`File already exists on disk: ${filePath}`);
  }
  await fs.ensureDir(path.dirname(fileAbs));
  await fs.writeFile(fileAbs, fileContents, "utf8");

  // Register and persist registry.json. The lock is intentionally NOT
  // updated here — the asset will earn its first 1.0.0 entry the next time
  // `npm run build:lock` runs (typically after the author edits the file).
  // Otherwise the user's first real save would auto-bump to 1.0.1.
  registry[kind][name] = entry;
  await writeRegistry(packageRoot, registry);

  log.success(`${chalk.bold(`${kind}/${name}`)} created.`);
  log.dim(`  file:    ${filePath}`);

  // Preview where this asset will land on each declared platform, so the
  // author can sanity-check the registry's templates resolved as expected.
  const previews = Object.entries(registry.platforms).map(([id, desc]) => {
    const template = pickTemplate(desc, kind);
    const target = renderTarget(template, name);
    const suffix = target.mode === "merge" ? " (merged)" : "";
    return `${id} → ${target.path}${suffix}`;
  });
  log.dim(`  targets: ${previews.join(", ")}`);
  log.info("");
  log.dim(`Next: edit ${filePath}, then run \`npm run build:lock\` to publish it as 1.0.0.`);
}

async function createBundle(
  packageRoot: string,
  registry: Registry,
): Promise<void> {
  log.heading("Create a new bundle");

  const name = await input({
    message: "bundle name (kebab-case):",
    required: true,
    validate(raw) {
      const v = raw.trim();
      if (!v) return "Name is required.";
      if (!NAME_PATTERN.test(v)) {
        return "Use lowercase letters, digits, and hyphens (e.g. frontend).";
      }
      if (registry.bundles[v]) {
        return `A bundle named "${v}" already exists.`;
      }
      return true;
    },
  }).then((s) => s.trim());

  const description = await promptDescription();

  const selected = await promptBundleAssets(registry);
  if (selected.length === 0) {
    throw new Error("A bundle must include at least one asset.");
  }

  const files: BundleEntry["files"] = {};
  for (const { kind, name: assetName } of selected) {
    (files[kind] ??= []).push(assetName);
  }

  registry.bundles[name] = { description, files };
  await writeRegistry(packageRoot, registry);

  log.success(`${chalk.bold(`bundles/${name}`)} created.`);
  const summary = ASSET_KINDS.map((k) => {
    const list = files[k];
    return list && list.length > 0 ? `${list.length} ${k}` : null;
  })
    .filter((s): s is string => s !== null)
    .join(", ");
  log.dim(`  contents: ${summary}`);
}

async function promptBundleAssets(
  registry: Registry,
): Promise<Array<{ kind: AssetKind; name: string }>> {
  const choices: Array<
    Separator | { name: string; value: { kind: AssetKind; name: string } }
  > = [];

  let hasAny = false;
  for (const kind of ASSET_KINDS) {
    const names = Object.keys(registry[kind]).sort();
    if (names.length === 0) continue;
    if (hasAny) choices.push(new Separator(" "));
    choices.push(new Separator(chalk.bold.cyan(kind)));
    for (const assetName of names) {
      const desc = registry[kind][assetName]?.description;
      choices.push({
        name: desc
          ? `${assetName} ${chalk.dim(`— ${truncate(desc, 80)}`)}`
          : assetName,
        value: { kind, name: assetName },
      });
    }
    hasAny = true;
  }

  if (!hasAny) {
    throw new Error(
      "Registry has no assets yet. Create some with `create skill|instruction|agent|mcp` first.",
    );
  }

  return checkbox({
    message:
      "select assets to include (space to toggle, a to select all, enter to confirm):",
    pageSize: 20,
    loop: false,
    choices,
    required: true,
    validate(items) {
      return items.length > 0 || "Select at least one asset.";
    },
  });
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

// -- prompts ---------------------------------------------------------------

const NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

async function promptName(
  kindSingular: AssetKindSingular,
  registry: Registry,
  kind: AssetKind,
): Promise<string> {
  return input({
    message: `${kindSingular} name (kebab-case):`,
    required: true,
    validate(raw) {
      const v = raw.trim();
      if (!v) return "Name is required.";
      if (!NAME_PATTERN.test(v)) {
        return "Use lowercase letters, digits, and hyphens (e.g. code-review).";
      }
      if (registry[kind][v]) {
        return `A ${kindSingular} named "${v}" already exists.`;
      }
      return true;
    },
  }).then((s) => s.trim());
}

async function promptDescription(): Promise<string> {
  return input({
    message: "description (one line, shown in `list` / `status`):",
    required: true,
    validate(raw) {
      const v = raw.trim();
      if (v.length < 5) return "Description is too short.";
      if (v.length > 240) return "Description should be under 240 characters.";
      return true;
    },
  }).then((s) => s.trim());
}

interface KindSpecific {
  applyTo?: string;
  displayName?: string;
  command?: string;
}

async function promptKindSpecific(
  kindSingular: AssetKindSingular,
): Promise<KindSpecific> {
  switch (kindSingular) {
    case "skill":
      return {};
    case "instruction": {
      const applyTo = await input({
        message: "applyTo glob (e.g. src/**/*.ts, ** for everything):",
        default: "**",
        validate(raw) {
          return raw.trim().length > 0 || "applyTo is required.";
        },
      });
      return { applyTo: applyTo.trim() };
    }
    case "agent": {
      const displayName = await input({
        message: "agent display name (Title Case, e.g. Software Engineer):",
        required: true,
        validate(raw) {
          const v = raw.trim();
          return v.length > 0 || "Display name is required.";
        },
      });
      return { displayName: displayName.trim() };
    }
    case "mcp": {
      const command = await input({
        message: "launch command (e.g. npx):",
        default: "npx",
        validate(raw) {
          return raw.trim().length > 0 || "Command is required.";
        },
      });
      return { command: command.trim() };
    }
  }
}

// -- file rendering --------------------------------------------------------

function computeFilePath(kind: AssetKind, name: string): string {
  switch (kind) {
    case "skills":
      return `/registry/skills/${name}/SKILL.md`;
    case "instructions":
      return `/registry/instructions/${name}.instructions.md`;
    case "agents":
      return `/registry/agents/${name}.agent.md`;
    case "mcps":
      return `/registry/mcps/${name}.json`;
  }
}

function render(
  kind: AssetKind,
  ks: KindSpecific,
  base: { name: string; description: string },
): string {
  switch (kind) {
    case "skills":
      return skillTemplate(base);
    case "instructions":
      return instructionTemplate({ ...base, applyTo: ks.applyTo ?? "**" });
    case "agents":
      return agentTemplate({
        ...base,
        displayName: ks.displayName ?? base.name,
      });
    case "mcps":
      return mcpTemplate({ ...base, command: ks.command ?? "npx" });
  }
}
