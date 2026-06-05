import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";

/**
 * Resolve the root of the ai-core package.
 *
 * When the CLI runs from `dist/cli.js`, the package root is one directory up.
 * When developing with `tsx src/cli.ts`, it is also one level up from `src/`.
 * Both layouts mean: walk up from this file until we find a `registry.json`.
 */
export function getPackageRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  let dir = here;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "registry.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `Unable to locate ai-core package root from ${here}. ` +
      `Expected to find registry.json in an ancestor directory.`,
  );
}

/** Resolve the consumer project root. Currently: `process.cwd()`. */
export function getConsumerRoot(): string {
  return process.cwd();
}

/**
 * Convert a registry `filePath` (which may begin with `/`) into an absolute
 * path under the package root. The leading slash is a convention indicating
 * "relative to the registry package," not the filesystem root.
 */
export function resolveRegistryFile(
  packageRoot: string,
  filePath: string,
): string {
  const normalized = filePath.replace(/^\/+/, "");
  return path.join(packageRoot, normalized);
}

/** Resolve a consumer-side target path safely under the consumer root. */
export function resolveConsumerTarget(
  consumerRoot: string,
  targetPath: string,
): string {
  const normalized = targetPath.replace(/^\/+/, "");
  const abs = path.resolve(consumerRoot, normalized);
  // Defence-in-depth: target paths must stay under the consumer root.
  const rel = path.relative(consumerRoot, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(
      `Unsafe target path "${targetPath}" — would escape consumer root.`,
    );
  }
  return abs;
}

export const TRACKER_FILENAME = "ai-core.json";
export const REGISTRY_FILENAME = "registry.json";
export const LOCKFILE_FILENAME = "registry-lock.json";
