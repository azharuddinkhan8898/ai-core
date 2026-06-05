import chalk from "chalk";
import { hashFile } from "../core/checksum.js";
import { getLockEntry } from "../core/lockfile.js";
import { findAsset } from "../core/registry.js";
import { loadTracker } from "../core/tracker.js";
import { ASSET_KINDS } from "../types/index.js";
import { pathExists } from "../utils/fs.js";
import { resolveConsumerTarget } from "../utils/paths.js";
import { log } from "../utils/logger.js";
import { buildContext } from "./_context.js";

/**
 * Show what's installed in the consumer project and how it compares to the
 * registry. Pure read-only — no files are written. Each (asset, platform)
 * pair gets its own row, so an asset installed for both copilot and claude
 * shows two lines.
 *
 * Drift is detected via checksum, not version: consumers can't pin or roll
 * back to a specific version anyway, so the lock's version is just noise
 * on the consumer side.
 */
export async function statusCommand(): Promise<void> {
  const ctx = await buildContext();
  const tracker = await loadTracker(
    ctx.consumerRoot,
    ctx.registry.name,
    ctx.registry.version,
  );

  log.heading(
    `${ctx.registry.name}@${ctx.registry.version} (installed via ${tracker.registry.version})`,
  );

  let total = 0;
  let outdated = 0;
  let modified = 0;
  let missing = 0;
  let orphans = 0;

  for (const kind of ASSET_KINDS) {
    const entries = Object.entries(tracker.installed[kind]);
    if (entries.length === 0) continue;
    log.info("");
    log.heading(kind);
    for (const [name, byPlatform] of entries) {
      const entry = findAsset(ctx.registry, kind, name);
      const lock = entry ? getLockEntry(ctx.lock, kind, name) : undefined;

      for (const [platform, installed] of Object.entries(byPlatform)) {
        total++;
        if (!entry) {
          orphans++;
          log.info(
            `  ${chalk.bold(name)} ${chalk.dim(`[${platform}]`)} ${chalk.gray("orphan (removed from registry)")}`,
          );
          continue;
        }

        const targetAbs = resolveConsumerTarget(
          ctx.consumerRoot,
          installed.installedPath,
        );
        const exists = await pathExists(targetAbs);

        const tags: string[] = [];
        if (!exists) {
          missing++;
          tags.push(chalk.red("missing"));
        } else if (installed.installMode !== "merge") {
          // File mode: hash the on-disk file directly; for merge mode the
          // target file is a shared superset, so file-level diff is meaningless.
          const onDisk = await hashFile(targetAbs);
          if (onDisk !== installed.checksum) {
            modified++;
            tags.push(chalk.magenta("modified"));
          }
        }
        if (lock && lock.checksum !== installed.checksum) {
          outdated++;
          tags.push(chalk.yellow("outdated"));
        }
        if (tags.length === 0) tags.push(chalk.green("ok"));

        log.info(
          `  ${chalk.bold(name)} [${chalk.dim(platform)}] ${tags.join(" ")}`,
        );
      }
    }
  }

  log.info("");
  log.heading("summary");
  log.info(
    `  ${total} install(s) · ${chalk.green(total - outdated - modified - missing - orphans)} ok · ${chalk.yellow(outdated)} outdated · ${chalk.magenta(modified)} modified · ${chalk.red(missing)} missing · ${chalk.gray(orphans)} orphan`,
  );

  const bundles = Object.entries(tracker.bundles);
  if (bundles.length > 0) {
    log.info("");
    log.heading("bundles");
    for (const [name, b] of bundles) {
      log.info(
        `  ${chalk.bold(name)} ${chalk.dim(`installed ${b.installedAt} on ${b.platform}`)}`,
      );
    }
  }
}
