import path from "node:path";
import { migrateTracker, trackerSchema } from "../schemas/tracker.js";
import type {
  AssetKind,
  ConsumerTracker,
  InstalledAsset,
  InstalledBundle,
  PlatformId,
} from "../types/index.js";
import { pathExists, readJson, writeJson } from "../utils/fs.js";
import { TRACKER_FILENAME } from "../utils/paths.js";

/**
 * Load the consumer's tracking file. If missing, return a fresh one — the
 * first `add` command in a project is the natural place for it to appear.
 * Older shapes (schemaVersion 1) are migrated transparently on load.
 */
export async function loadTracker(
  consumerRoot: string,
  registryName: string,
  registryVersion: string,
): Promise<ConsumerTracker> {
  const filePath = path.join(consumerRoot, TRACKER_FILENAME);
  if (!(await pathExists(filePath))) {
    return emptyTracker(registryName, registryVersion);
  }
  const raw = await readJson<unknown>(filePath);
  const migrated = migrateTracker(raw);
  return trackerSchema.parse(migrated) as ConsumerTracker;
}

export async function writeTracker(
  consumerRoot: string,
  tracker: ConsumerTracker,
): Promise<void> {
  await writeJson(path.join(consumerRoot, TRACKER_FILENAME), tracker);
}

export function emptyTracker(name: string, version: string): ConsumerTracker {
  return {
    schemaVersion: 3,
    registry: { name, version },
    installed: { skills: {}, instructions: {}, agents: {}, mcps: {} },
    bundles: {},
  };
}

/** Record an install. Multiple platforms for the same asset coexist. */
export function recordInstall(
  tracker: ConsumerTracker,
  kind: AssetKind,
  name: string,
  platform: PlatformId,
  record: InstalledAsset,
): void {
  const bucket = (tracker.installed[kind][name] ??= {});
  bucket[platform] = record;
}

export function recordBundle(
  tracker: ConsumerTracker,
  name: string,
  bundle: InstalledBundle,
): void {
  tracker.bundles[name] = bundle;
}

/**
 * Remove a single platform install of an asset. Returns the removed record,
 * or `undefined` if it wasn't tracked. If after removal the asset has no
 * remaining platforms, the asset key itself is also pruned.
 */
export function removeInstall(
  tracker: ConsumerTracker,
  kind: AssetKind,
  name: string,
  platform: PlatformId,
): InstalledAsset | undefined {
  const bucket = tracker.installed[kind][name];
  if (!bucket) return undefined;
  const existing = bucket[platform];
  delete bucket[platform];
  if (Object.keys(bucket).length === 0) delete tracker.installed[kind][name];
  return existing;
}

/**
 * Remove every platform install of an asset. Used by `remove <kind> <name>`
 * (no `-p` flag) and by bundle removal.
 */
export function removeAllInstalls(
  tracker: ConsumerTracker,
  kind: AssetKind,
  name: string,
): InstalledAsset[] {
  const bucket = tracker.installed[kind][name];
  if (!bucket) return [];
  const records = Object.values(bucket);
  delete tracker.installed[kind][name];
  return records;
}

export function removeBundle(
  tracker: ConsumerTracker,
  name: string,
): InstalledBundle | undefined {
  const existing = tracker.bundles[name];
  delete tracker.bundles[name];
  return existing;
}
