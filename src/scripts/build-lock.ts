/**
 * Build (or refresh) `registry-lock.json` based on the current contents of
 * `registry/`. Intended to run as part of `prepublishOnly`.
 *
 * Rules:
 *  - For every asset, compute SHA-256 of the file on disk.
 *  - If the lock has no entry, create one at version 1.0.0.
 *  - If the checksum matches the existing lock entry, leave it alone.
 *  - If the checksum changed, bump the patch version and update.
 *  - If an asset was removed from the registry, drop its lock entry.
 */
import { hashFile } from "../core/checksum.js";
import { loadLockfile, writeLockfile } from "../core/lockfile.js";
import { loadRegistry, iterateAssets } from "../core/registry.js";
import { bump } from "../core/versioning.js";
import type { AssetKind } from "../types/index.js";
import { pathExists } from "../utils/fs.js";
import { getPackageRoot, resolveRegistryFile } from "../utils/paths.js";
import { log } from "../utils/logger.js";

async function main(): Promise<void> {
  const packageRoot = getPackageRoot();
  const registry = await loadRegistry(packageRoot);
  const lock = await loadLockfile(packageRoot);

  const seen = new Set<string>();
  let created = 0;
  let updated = 0;
  let unchanged = 0;

  for (const { kind, name, entry } of iterateAssets(registry)) {
    const abs = resolveRegistryFile(packageRoot, entry.filePath);
    if (!(await pathExists(abs))) {
      log.warn(`Skipping ${kind}/${name}: file missing (${entry.filePath})`);
      continue;
    }
    const checksum = await hashFile(abs);
    const existing = lock[kind][name];
    seen.add(`${kind}/${name}`);

    if (!existing) {
      lock[kind][name] = { version: "1.0.0", checksum };
      created++;
      log.success(`+ ${kind}/${name} → 1.0.0`);
    } else if (existing.checksum !== checksum) {
      const next = bump(existing.version, "patch");
      lock[kind][name] = { version: next, checksum };
      updated++;
      log.success(`~ ${kind}/${name} → ${existing.version} → ${next}`);
    } else {
      unchanged++;
    }
  }

  // Prune lock entries whose asset has disappeared.
  let pruned = 0;
  const kinds: AssetKind[] = ["skills", "instructions", "agents", "mcps"];
  for (const kind of kinds) {
    for (const name of Object.keys(lock[kind])) {
      if (!seen.has(`${kind}/${name}`)) {
        delete lock[kind][name];
        pruned++;
        log.warn(`- ${kind}/${name} removed from lock (no longer in registry)`);
      }
    }
  }

  await writeLockfile(packageRoot, lock);
  log.info("");
  log.success(
    `Lock written. ${created} new, ${updated} bumped, ${unchanged} unchanged, ${pruned} pruned.`,
  );
}

main().catch((err: unknown) => {
  log.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
