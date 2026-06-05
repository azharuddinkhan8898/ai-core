import chalk from "chalk";
import ora from "ora";
import { installAsset } from "../core/installer.js";
import { findAsset } from "../core/registry.js";
import {
  loadTracker,
  recordBundle,
  recordInstall,
  writeTracker,
} from "../core/tracker.js";
import type {
  AssetKind,
  AssetKindSingular,
  PlatformId,
} from "../types/index.js";
import { SINGULAR_TO_PLURAL } from "../types/index.js";
import { log } from "../utils/logger.js";
import { buildContext, resolvePlatform } from "./_context.js";
import {
  pickAssetsToAdd,
  pickBundlesToAdd,
  pickKind,
} from "./_interactive.js";

export interface AddOptions {
  platform?: string;
  force?: boolean;
}

/**
 * `ai-core add [kind] [name]`
 *
 * - `add skill code-review`   → install one asset (existing behavior).
 * - `add skill`               → prompt for which skill(s) to install.
 * - `add bundle`              → prompt for which bundle(s) to install.
 * - `add`                     → prompt for the kind, then for the items.
 *
 * Multi-select prompts let the user install several at once. Each pick is
 * installed independently for the resolved platform.
 */
export async function addCommand(
  kind: AssetKindSingular | "bundle" | undefined,
  name: string | undefined,
  options: AddOptions,
): Promise<void> {
  const ctx = await buildContext();
  const platform = resolvePlatform(ctx, options.platform);
  const tracker = await loadTracker(
    ctx.consumerRoot,
    ctx.registry.name,
    ctx.registry.version,
  );

  const resolvedKind = kind ?? (await pickKind("add"));

  if (resolvedKind === "bundle") {
    const names = name
      ? [name]
      : await pickBundlesToAdd(ctx.registry);
    for (const n of names) {
      await addBundle(n, platform, options, ctx, tracker);
    }
  } else {
    const pluralKind = SINGULAR_TO_PLURAL[resolvedKind];
    const names = name
      ? [name]
      : await pickAssetsToAdd(pluralKind, ctx.registry);
    for (const n of names) {
      await addSingle(pluralKind, n, platform, options, ctx, tracker);
    }
  }

  await writeTracker(ctx.consumerRoot, tracker);
}

async function addSingle(
  kind: AssetKind,
  name: string,
  platform: PlatformId,
  options: AddOptions,
  ctx: Awaited<ReturnType<typeof buildContext>>,
  tracker: Awaited<ReturnType<typeof loadTracker>>,
): Promise<void> {
  const entry = findAsset(ctx.registry, kind, name);
  if (!entry) {
    throw new Error(
      `No ${kind.replace(/s$/, "")} named "${name}" in the registry.`,
    );
  }

  const spinner = ora(`Installing ${kind}/${name} for ${platform}…`).start();
  try {
    const previous = tracker.installed[kind][name]?.[platform];
    const result = await installAsset(
      { ...ctx, platform },
      kind,
      name,
      entry,
      { force: options.force, previous },
    );
    recordInstall(tracker, kind, name, platform, result.record);
    spinner.succeed(
      `${chalk.bold(`${kind}/${name}`)} → ${chalk.dim(result.record.installedPath)}` +
        (result.overwritten ? chalk.yellow(" (overwritten)") : ""),
    );
  } catch (err) {
    spinner.fail(`Failed to install ${kind}/${name}`);
    throw err;
  }
}

async function addBundle(
  name: string,
  platform: PlatformId,
  options: AddOptions,
  ctx: Awaited<ReturnType<typeof buildContext>>,
  tracker: Awaited<ReturnType<typeof loadTracker>>,
): Promise<void> {
  const bundle = ctx.registry.bundles[name];
  if (!bundle) {
    throw new Error(`No bundle named "${name}" in the registry.`);
  }

  log.heading(`Installing bundle "${name}" for ${platform}`);
  const installedByKind: Partial<Record<AssetKind, string[]>> = {};
  const kinds: AssetKind[] = ["skills", "instructions", "agents", "mcps"];

  for (const kind of kinds) {
    const names = bundle.files[kind] ?? [];
    for (const assetName of names) {
      await addSingle(kind, assetName, platform, options, ctx, tracker);
      (installedByKind[kind] ??= []).push(assetName);
    }
  }

  recordBundle(tracker, name, {
    installedAt: new Date().toISOString(),
    platform,
    assets: installedByKind,
  });
  log.success(`Bundle "${name}" installed.`);
}
