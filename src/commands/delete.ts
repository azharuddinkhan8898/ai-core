import path from "node:path";
import { confirm } from "@inquirer/prompts";
import chalk from "chalk";
import fs from "fs-extra";
import {
  deleteLockEntry,
  loadLockfile,
  writeLockfile,
} from "../core/lockfile.js";
import { loadRegistry, writeRegistry } from "../core/registry.js";
import type { AssetKindSingular, Registry } from "../types/index.js";
import { ASSET_KINDS, SINGULAR_TO_PLURAL } from "../types/index.js";
import { log } from "../utils/logger.js";
import { pathExists } from "../utils/fs.js";
import { getPackageRoot, resolveRegistryFile } from "../utils/paths.js";

export interface DeleteOptions {
  yes?: boolean;
}

/**
 * `ai-core delete <kind> <name>` — remove an asset authored in the
 * registry. Inverse of `create`. Deletes:
 *   1. The file on disk under `registry/` (and any empty parent directory)
 *   2. The entry from `registry.json`
 *   3. The entry from `registry-lock.json` (if present)
 *   4. References from any bundles (kept valid; warns which bundles changed)
 *
 * Interactive confirmation by default. Pass `--yes` to skip the prompt.
 */
export async function deleteCommand(
  kindSingular: AssetKindSingular | "bundle",
  name: string,
  options: DeleteOptions,
): Promise<void> {
  const packageRoot = getPackageRoot();
  const registry = await loadRegistry(packageRoot);

  if (kindSingular === "bundle") {
    await deleteBundle(packageRoot, registry, name, options);
    return;
  }

  const kind = SINGULAR_TO_PLURAL[kindSingular];
  const entry = registry[kind][name];
  if (!entry) {
    throw new Error(`No ${kindSingular} named "${name}" in the registry.`);
  }

  const bundlesReferencing = Object.entries(registry.bundles)
    .filter(([, b]) => (b.files[kind] ?? []).includes(name))
    .map(([n]) => n);

  log.heading(`Delete ${kind}/${name}`);
  log.dim(`  file:    ${entry.filePath}`);
  if (entry.description) log.dim(`  desc:    ${entry.description}`);
  if (bundlesReferencing.length > 0) {
    log.warn(
      `Referenced by bundle(s): ${bundlesReferencing
        .map((b) => chalk.bold(b))
        .join(", ")} — references will be removed.`,
    );
  }

  if (!options.yes) {
    const ok = await confirm({
      message: `Permanently delete ${chalk.bold(`${kind}/${name}`)} from the registry?`,
      default: false,
    });
    if (!ok) {
      log.dim("Aborted.");
      return;
    }
  }

  // 1. Remove the file on disk and walk back up to clean empty parent dirs,
  //    but stop at `registry/` so we never remove that top-level folder.
  const fileAbs = resolveRegistryFile(packageRoot, entry.filePath);
  const registryRoot = path.join(packageRoot, "registry");
  if (await pathExists(fileAbs)) {
    await fs.remove(fileAbs);
    let dir = path.dirname(fileAbs);
    while (dir.startsWith(registryRoot) && dir !== registryRoot) {
      const remaining = await fs.readdir(dir).catch(() => null);
      if (!remaining || remaining.length > 0) break;
      await fs.rmdir(dir).catch(() => undefined);
      dir = path.dirname(dir);
    }
  } else {
    log.warn(`File was already missing on disk: ${entry.filePath}`);
  }

  // 2. Remove the registry entry.
  delete registry[kind][name];

  // 3. Strip references from every bundle. Drop empty `files` arrays so the
  //    JSON stays tidy — but keep the bundle itself even if it ends up empty;
  //    deleting a bundle is the user's call, not ours.
  for (const bundle of Object.values(registry.bundles)) {
    for (const k of ASSET_KINDS) {
      const list = bundle.files[k];
      if (!list) continue;
      const next = list.filter((n) => !(k === kind && n === name));
      if (next.length === 0) delete bundle.files[k];
      else bundle.files[k] = next;
    }
  }

  await writeRegistry(packageRoot, registry);

  // 4. Drop the lock entry if it had one. Persist only if it changed.
  const lock = await loadLockfile(packageRoot);
  if (lock[kind][name]) {
    deleteLockEntry(lock, kind, name);
    await writeLockfile(packageRoot, lock);
  }

  log.success(`${chalk.bold(`${kind}/${name}`)} deleted.`);
  if (bundlesReferencing.length > 0) {
    log.dim(
      `  cleaned references in: ${bundlesReferencing.join(", ")}`,
    );
  }
}

/**
 * Delete a bundle. Bundles are pure references, so deletion is straightforward:
 * remove the entry from `registry.bundles` and persist. No files are touched,
 * no lock entries are involved (bundles have none), and the underlying assets
 * are left in place — only the grouping is removed.
 */
async function deleteBundle(
  packageRoot: string,
  registry: Registry,
  name: string,
  options: DeleteOptions,
): Promise<void> {
  const bundle = registry.bundles[name];
  if (!bundle) {
    throw new Error(`No bundle named "${name}" in the registry.`);
  }

  const counts = ASSET_KINDS.map((k) => {
    const list = bundle.files[k];
    return list && list.length > 0 ? `${list.length} ${k}` : null;
  })
    .filter((s): s is string => s !== null)
    .join(", ");

  log.heading(`Delete bundle/${name}`);
  if (bundle.description) log.dim(`  desc:     ${bundle.description}`);
  log.dim(`  contents: ${counts || "(empty)"}`);
  log.dim(`  note:     referenced assets are not deleted — only the bundle is.`);

  if (!options.yes) {
    const ok = await confirm({
      message: `Delete bundle ${chalk.bold(name)} from the registry?`,
      default: false,
    });
    if (!ok) {
      log.dim("Aborted.");
      return;
    }
  }

  delete registry.bundles[name];
  await writeRegistry(packageRoot, registry);

  log.success(`${chalk.bold(`bundles/${name}`)} deleted.`);
}
