import chalk from "chalk";
import ora from "ora";
import { hashFile } from "../core/checksum.js";
import { installAsset } from "../core/installer.js";
import { getLockEntry } from "../core/lockfile.js";
import { findAsset } from "../core/registry.js";
import {
  loadTracker,
  recordInstall,
  writeTracker,
} from "../core/tracker.js";
import type {
  AssetKind,
  ConsumerTracker,
  PlatformId,
} from "../types/index.js";
import { ASSET_KINDS } from "../types/index.js";
import { pathExists } from "../utils/fs.js";
import { resolveConsumerTarget } from "../utils/paths.js";
import { log } from "../utils/logger.js";
import { buildContext, type CommandContext } from "./_context.js";

export interface SyncOptions {
  force?: boolean;
  dryRun?: boolean;
}

type ChangeKind = "outdated" | "missing" | "modified" | "up-to-date" | "orphan";

interface AssetDiff {
  kind: AssetKind;
  name: string;
  platform: PlatformId;
  change: ChangeKind;
}

/**
 * `sync` is the heart of the consumer-side workflow:
 *
 *  1. For each (asset, platform) install, compare the lock-file checksum
 *     against what's on disk and what the consumer last installed.
 *  2. If the registry checksum has changed since install, re-install — but
 *     refuse to overwrite a file the consumer has locally modified unless
 *     --force is passed.
 *  3. If an asset has been removed from the registry, mark it orphan
 *     (we don't auto-delete; the consumer must run `remove` explicitly).
 *
 * Each (asset, platform) is treated independently, so a single asset
 * installed for both copilot and claude is synced separately on each.
 */
export async function syncCommand(options: SyncOptions): Promise<void> {
  const ctx = await buildContext();
  const tracker = await loadTracker(
    ctx.consumerRoot,
    ctx.registry.name,
    ctx.registry.version,
  );

  const diffs = await computeDiffs(ctx, tracker);
  const actionable = diffs.filter((d) => d.change !== "up-to-date");

  if (actionable.length === 0) {
    log.success("All installed assets are up-to-date.");
    return;
  }

  log.heading("Sync plan");
  for (const d of actionable) {
    const label = formatChange(d.change);
    log.info(
      `  ${label} ${chalk.bold(`${d.kind}/${d.name}`)} ${chalk.dim(`[${d.platform}]`)}`,
    );
  }

  if (options.dryRun) {
    log.dim("\n--dry-run set; no changes written.");
    return;
  }

  for (const d of actionable) {
    if (d.change === "orphan" || d.change === "up-to-date") continue;
    await applyDiff(ctx, tracker, d, options.force ?? false);
  }

  await writeTracker(ctx.consumerRoot, tracker);
  log.success("Sync complete.");
}

async function computeDiffs(
  ctx: CommandContext,
  tracker: ConsumerTracker,
): Promise<AssetDiff[]> {
  const diffs: AssetDiff[] = [];
  for (const kind of ASSET_KINDS) {
    for (const [name, byPlatform] of Object.entries(tracker.installed[kind])) {
      const entry = findAsset(ctx.registry, kind, name);
      const lockEntry = entry ? getLockEntry(ctx.lock, kind, name) : undefined;

      for (const [platform, installed] of Object.entries(byPlatform)) {
        if (!entry) {
          diffs.push({ kind, name, platform, change: "orphan" });
          continue;
        }

        const targetAbs = resolveConsumerTarget(
          ctx.consumerRoot,
          installed.installedPath,
        );
        const exists = await pathExists(targetAbs);

        if (!exists) {
          diffs.push({ kind, name, platform, change: "missing" });
          continue;
        }

        // Merge mode: skip on-disk hashing — the shared file is a superset
        // and never matches the source checksum directly. Drift is detected
        // purely by comparing the stored source-checksum to the current lock.
        const locallyModified =
          installed.installMode === "merge"
            ? false
            : (await hashFile(targetAbs)) !== installed.checksum;
        const upstreamChanged =
          lockEntry !== undefined && lockEntry.checksum !== installed.checksum;

        if (upstreamChanged) {
          diffs.push({
            kind,
            name,
            platform,
            change: locallyModified ? "modified" : "outdated",
          });
        } else if (locallyModified) {
          diffs.push({ kind, name, platform, change: "modified" });
        } else {
          diffs.push({ kind, name, platform, change: "up-to-date" });
        }
      }
    }
  }
  return diffs;
}

async function applyDiff(
  ctx: CommandContext,
  tracker: ConsumerTracker,
  diff: AssetDiff,
  force: boolean,
): Promise<void> {
  const entry = findAsset(ctx.registry, diff.kind, diff.name);
  if (!entry) return;

  const previous = tracker.installed[diff.kind][diff.name]![diff.platform]!;
  const spinner = ora(
    `Updating ${diff.kind}/${diff.name} [${diff.platform}]…`,
  ).start();
  try {
    const result = await installAsset(
      { ...ctx, platform: diff.platform },
      diff.kind,
      diff.name,
      entry,
      { force: force || diff.change === "missing", previous },
    );
    recordInstall(tracker, diff.kind, diff.name, diff.platform, result.record);
    spinner.succeed(
      `${chalk.bold(`${diff.kind}/${diff.name}`)} ${chalk.dim(`[${diff.platform}]`)} updated`,
    );
  } catch (err) {
    spinner.fail(`Failed to update ${diff.kind}/${diff.name} [${diff.platform}]`);
    if (err instanceof Error && err.message.includes("locally modified")) {
      log.warn(
        `  Local modifications detected. Re-run \`sync --force\` to overwrite.`,
      );
      return;
    }
    throw err;
  }
}

function formatChange(change: ChangeKind): string {
  switch (change) {
    case "outdated":
      return chalk.yellow("outdated");
    case "missing":
      return chalk.red("missing on disk");
    case "modified":
      return chalk.magenta("locally modified");
    case "orphan":
      return chalk.gray("orphan (no longer in registry)");
    case "up-to-date":
      return chalk.green("up-to-date");
  }
}
