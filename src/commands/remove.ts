import chalk from "chalk";
import ora from "ora";
import { uninstallAsset } from "../core/installer.js";
import {
  loadTracker,
  removeAllInstalls,
  removeBundle,
  removeInstall,
  writeTracker,
} from "../core/tracker.js";
import type {
  AssetKind,
  AssetKindSingular,
  InstalledAsset,
} from "../types/index.js";
import { SINGULAR_TO_PLURAL } from "../types/index.js";
import { log } from "../utils/logger.js";
import { buildContext } from "./_context.js";
import {
  pickAssetsToRemove,
  pickBundlesToRemove,
  pickKind,
} from "./_interactive.js";

export interface RemoveOptions {
  platform?: string;
}

/**
 * `ai-core remove [kind] [name]`
 *
 * - `remove skill code-review`        → remove one asset (all platforms).
 * - `remove skill code-review -p ...` → remove only that platform install.
 * - `remove skill`                    → prompt for which installed skill(s) to remove.
 * - `remove bundle`                   → prompt for which installed bundle(s) to remove.
 * - `remove`                          → prompt for kind, then for items.
 */
export async function removeCommand(
  kind: AssetKindSingular | "bundle" | undefined,
  name: string | undefined,
  options: RemoveOptions,
): Promise<void> {
  const ctx = await buildContext();
  const tracker = await loadTracker(
    ctx.consumerRoot,
    ctx.registry.name,
    ctx.registry.version,
  );

  const resolvedKind = kind ?? (await pickKind("remove"));

  if (resolvedKind === "bundle") {
    const names = name ? [name] : await pickBundlesToRemove(tracker);
    for (const n of names) {
      await removeOneBundle(n, ctx, tracker);
    }
  } else {
    const pluralKind = SINGULAR_TO_PLURAL[resolvedKind];
    const names = name
      ? [name]
      : await pickAssetsToRemove(pluralKind, tracker);
    for (const n of names) {
      await removeOne(pluralKind, n, options, ctx, tracker);
    }
  }

  await writeTracker(ctx.consumerRoot, tracker);
}

async function removeOneBundle(
  name: string,
  ctx: Awaited<ReturnType<typeof buildContext>>,
  tracker: Awaited<ReturnType<typeof loadTracker>>,
): Promise<void> {
  const bundle = removeBundle(tracker, name);
  if (!bundle) {
    log.warn(`Bundle "${name}" is not installed.`);
    return;
  }
  log.heading(`Removing bundle "${name}"`);
  const kinds: AssetKind[] = ["skills", "instructions", "agents", "mcps"];
  for (const k of kinds) {
    for (const assetName of bundle.assets[k] ?? []) {
      const record = removeInstall(tracker, k, assetName, bundle.platform);
      if (record) await uninstallFile(ctx.consumerRoot, k, assetName, record);
      else
        log.warn(
          `${k}/${assetName} for ${bundle.platform} is not installed — skipping.`,
        );
    }
  }
  log.success(`Bundle "${name}" removed.`);
}

async function removeOne(
  kind: AssetKind,
  name: string,
  options: RemoveOptions,
  ctx: Awaited<ReturnType<typeof buildContext>>,
  tracker: Awaited<ReturnType<typeof loadTracker>>,
): Promise<void> {
  if (options.platform) {
    const record = removeInstall(tracker, kind, name, options.platform);
    if (!record) {
      log.warn(
        `${kind}/${name} is not installed for ${options.platform} — skipping.`,
      );
      return;
    }
    await uninstallFile(ctx.consumerRoot, kind, name, record);
    return;
  }

  const records = removeAllInstalls(tracker, kind, name);
  if (records.length === 0) {
    log.warn(`${kind}/${name} is not installed — skipping.`);
    return;
  }
  for (const record of records) {
    await uninstallFile(ctx.consumerRoot, kind, name, record);
  }
}

async function uninstallFile(
  consumerRoot: string,
  kind: AssetKind,
  name: string,
  record: InstalledAsset,
): Promise<void> {
  const label = `${kind}/${name} (${record.platform})`;
  const spinner = ora(`Removing ${label}…`).start();
  try {
    const removed = await uninstallAsset(consumerRoot, name, record);
    if (removed) spinner.succeed(`${chalk.bold(label)} removed.`);
    else spinner.warn(`${chalk.bold(label)} was already missing.`);
  } catch (err) {
    spinner.fail(`Failed to remove ${label}`);
    throw err;
  }
}
