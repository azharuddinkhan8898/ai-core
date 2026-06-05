import chalk from "chalk";
import { hashFile } from "../core/checksum.js";
import { getLockEntry } from "../core/lockfile.js";
import { iterateAssets } from "../core/registry.js";
import type { AssetKind, Registry } from "../types/index.js";
import { ASSET_KINDS } from "../types/index.js";
import { pathExists } from "../utils/fs.js";
import { resolveRegistryFile } from "../utils/paths.js";
import { log } from "../utils/logger.js";
import { buildContext, type CommandContext } from "./_context.js";

interface Issue {
  level: "error" | "warning";
  message: string;
}

/**
 * Validate registry integrity end-to-end:
 *
 *  - every declared asset file exists on disk
 *  - every declared platform has the four `*Path` templates
 *  - per-file kinds (skills/instructions/agents) have a `**` placeholder
 *  - every declared platform has a resolver plugin registered
 *  - every bundle references an existing asset by name
 *  - every lock entry matches a registry asset
 *  - every on-disk checksum matches the lock-file checksum
 *
 * Exits with non-zero if any errors are found, so doctor can run in CI.
 */
export async function doctorCommand(): Promise<void> {
  const ctx = await buildContext();
  const issues: Issue[] = [];

  await checkRegistryFiles(ctx, issues);
  checkPlatformTemplates(ctx, issues);
  checkBundles(ctx.registry, issues);
  await checkLockfile(ctx, issues);

  for (const i of issues) {
    if (i.level === "error") log.error(i.message);
    else log.warn(i.message);
  }

  const errors = issues.filter((i) => i.level === "error").length;
  const warnings = issues.filter((i) => i.level === "warning").length;

  log.info("");
  if (errors === 0 && warnings === 0) {
    log.success("Registry is healthy. No issues found.");
  } else {
    log.heading("summary");
    log.info(`  ${chalk.red(errors)} error(s), ${chalk.yellow(warnings)} warning(s)`);
  }

  if (errors > 0) process.exitCode = 1;
}

async function checkRegistryFiles(
  ctx: CommandContext,
  issues: Issue[],
): Promise<void> {
  for (const { kind, name, entry } of iterateAssets(ctx.registry)) {
    const abs = resolveRegistryFile(ctx.packageRoot, entry.filePath);
    if (!(await pathExists(abs))) {
      issues.push({
        level: "error",
        message: `${kind}/${name}: filePath does not exist on disk (${entry.filePath})`,
      });
    }
  }
}

/**
 * Validate that every declared platform has the four `*Path` templates,
 * that per-file kinds contain `**`, and that the platform has a resolver
 * plugin registered (otherwise `add -p <id>` would fail with "unknown
 * platform").
 */
function checkPlatformTemplates(
  ctx: CommandContext,
  issues: Issue[],
): void {
  const knownPlugins = new Set(ctx.resolver.ids());
  for (const [id, desc] of Object.entries(ctx.registry.platforms)) {
    if (!knownPlugins.has(id)) {
      issues.push({
        level: "warning",
        message: `platforms/${id}: declared in registry but no resolver plugin is registered`,
      });
    }
    const perFile: ReadonlyArray<["skillPath" | "instructionPath" | "agentPath", AssetKind]> = [
      ["skillPath", "skills"],
      ["instructionPath", "instructions"],
      ["agentPath", "agents"],
    ];
    for (const [key, kind] of perFile) {
      const template = desc[key];
      if (!template.includes("**")) {
        issues.push({
          level: "error",
          message: `platforms/${id}.${key}: must contain "**" placeholder (every ${kind.replace(/s$/, "")} needs its own file)`,
        });
      }
    }
    // mcpPath may or may not contain `**`; absence triggers merge mode,
    // which is valid. No check needed beyond schema validation.
  }
}

function checkBundles(registry: Registry, issues: Issue[]): void {
  for (const [bundleName, bundle] of Object.entries(registry.bundles)) {
    for (const kind of ASSET_KINDS) {
      for (const assetName of bundle.files[kind] ?? []) {
        if (!registry[kind][assetName]) {
          issues.push({
            level: "error",
            message: `bundle/${bundleName}: references missing ${kind}/${assetName}`,
          });
        }
      }
    }
  }
}

async function checkLockfile(ctx: CommandContext, issues: Issue[]): Promise<void> {
  const kinds: AssetKind[] = ["skills", "instructions", "agents", "mcps"];
  // Lock entries referencing nonexistent assets.
  for (const kind of kinds) {
    for (const name of Object.keys(ctx.lock[kind])) {
      if (!ctx.registry[kind][name]) {
        issues.push({
          level: "warning",
          message: `lock: ${kind}/${name} present in registry-lock.json but not in registry.json`,
        });
      }
    }
  }
  // Checksum drift between disk and lock.
  for (const { kind, name, entry } of iterateAssets(ctx.registry)) {
    const lockEntry = getLockEntry(ctx.lock, kind, name);
    if (!lockEntry) {
      issues.push({
        level: "warning",
        message: `lock: ${kind}/${name} is missing from registry-lock.json — run \`npm run build:lock\``,
      });
      continue;
    }
    const abs = resolveRegistryFile(ctx.packageRoot, entry.filePath);
    if (!(await pathExists(abs))) continue;
    const actual = await hashFile(abs);
    if (actual !== lockEntry.checksum) {
      issues.push({
        level: "error",
        message: `lock: ${kind}/${name} checksum drift — registry-lock.json is stale (run build:lock)`,
      });
    }
  }
}
