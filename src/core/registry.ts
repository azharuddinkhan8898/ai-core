import path from "node:path";
import { registrySchema } from "../schemas/registry.js";
import type {
  AssetEntry,
  AssetKind,
  Registry,
} from "../types/index.js";
import { readJson, writeJson } from "../utils/fs.js";
import { getPackageRoot, REGISTRY_FILENAME } from "../utils/paths.js";

/**
 * Load and validate the registry that ships with this package.
 *
 * Validation happens via Zod so that a malformed registry produces a clear
 * error message at startup rather than a downstream `undefined` access.
 */
export async function loadRegistry(packageRoot?: string): Promise<Registry> {
  const root = packageRoot ?? getPackageRoot();
  const raw = await readJson<unknown>(path.join(root, REGISTRY_FILENAME));
  const parsed = registrySchema.parse(raw);
  return parsed as Registry;
}

/** Look up an asset by kind + name, returning `undefined` if absent. */
export function findAsset(
  registry: Registry,
  kind: AssetKind,
  name: string,
): AssetEntry | undefined {
  return registry[kind][name];
}

/** Persist a registry back to disk. Used by `create`/`remove`-style writers. */
export async function writeRegistry(
  packageRoot: string,
  registry: Registry,
): Promise<void> {
  await writeJson(path.join(packageRoot, REGISTRY_FILENAME), registry);
}

/** All `(kind, name, entry)` tuples — convenient for iteration. */
export function* iterateAssets(
  registry: Registry,
): Generator<{ kind: AssetKind; name: string; entry: AssetEntry }> {
  const kinds: AssetKind[] = ["skills", "instructions", "agents", "mcps"];
  for (const kind of kinds) {
    for (const [name, entry] of Object.entries(registry[kind])) {
      yield { kind, name, entry };
    }
  }
}
