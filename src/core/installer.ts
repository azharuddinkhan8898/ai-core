import path from "node:path";
import fs from "fs-extra";
import type {
  AssetEntry,
  AssetKind,
  InstalledAsset,
  PlatformId,
  Registry,
} from "../types/index.js";
import type {
  PlatformResolver,
  ResolvedTarget,
} from "../platforms/resolver.js";
import { hashFile } from "./checksum.js";
import {
  mergeMcpEntry,
  readMcpServerEntry,
  unmergeMcpEntry,
} from "./mcpMerge.js";
import { pathExists } from "../utils/fs.js";
import {
  resolveConsumerTarget,
  resolveRegistryFile,
} from "../utils/paths.js";

export interface InstallContext {
  packageRoot: string;
  consumerRoot: string;
  platform: PlatformId;
  resolver: PlatformResolver;
  registry: Registry;
}

export interface InstallResult {
  /** Tracking record to persist in `ai-core.json`. */
  record: InstalledAsset;
  /** Absolute path the file was written to (or merged into). */
  absolutePath: string;
  /** Whether an existing target was overwritten/updated. */
  overwritten: boolean;
  /** Whether the on-disk file before install diverged from the stored checksum. */
  hadLocalModifications: boolean;
}

/**
 * Install a single asset into the consumer repo at the platform-resolved
 * target. Two modes are supported:
 *
 *  - "file":  the asset becomes its own file on disk (skills, instructions,
 *    agents, and MCPs on platforms whose `mcpPath` contains `**`).
 *  - "merge": the asset's content is merged into a shared JSON file under
 *    `servers.<name>` (MCPs on platforms whose `mcpPath` is a literal path
 *    like `.vscode/mcp.json`).
 *
 * The recorded `checksum` is always over the *source* registry file. For
 * "file" mode that matches the bytes on disk; for "merge" mode the on-disk
 * file is a superset (shared with other entries), so we use the source as
 * the stable identity.
 *
 * Idempotent: calling twice with the same inputs produces the same state.
 */
export async function installAsset(
  ctx: InstallContext,
  kind: AssetKind,
  name: string,
  entry: AssetEntry,
  options: { force?: boolean; previous?: InstalledAsset } = {},
): Promise<InstallResult> {
  const target = ctx.resolver.resolve(ctx.registry, ctx.platform, kind, name);
  const sourceAbs = resolveRegistryFile(ctx.packageRoot, entry.filePath);
  if (!(await pathExists(sourceAbs))) {
    throw new Error(
      `Registry file missing on disk: ${entry.filePath} (resolved to ${sourceAbs}).`,
    );
  }
  const targetAbs = resolveConsumerTarget(ctx.consumerRoot, target.path);

  return target.mode === "merge"
    ? await installMerge(ctx, kind, name, sourceAbs, targetAbs, target, options)
    : await installFile(ctx, sourceAbs, targetAbs, target, options);
}

async function installFile(
  ctx: InstallContext,
  sourceAbs: string,
  targetAbs: string,
  target: ResolvedTarget,
  options: { force?: boolean; previous?: InstalledAsset },
): Promise<InstallResult> {
  let hadLocalModifications = false;
  const overwritten = await pathExists(targetAbs);
  if (overwritten && options.previous) {
    const currentChecksum = await hashFile(targetAbs);
    if (currentChecksum !== options.previous.checksum) {
      hadLocalModifications = true;
      if (!options.force) {
        throw new Error(
          `Refusing to overwrite locally modified file: ${target.path}. ` +
            `Re-run with --force to discard local changes.`,
        );
      }
    }
  }

  await fs.ensureDir(path.dirname(targetAbs));
  await fs.copyFile(sourceAbs, targetAbs);

  const checksum = await hashFile(targetAbs);

  return {
    record: {
      checksum,
      platform: ctx.platform,
      installedAt: new Date().toISOString(),
      installedPath: target.path,
      installMode: "file",
    },
    absolutePath: targetAbs,
    overwritten,
    hadLocalModifications,
  };
}

async function installMerge(
  ctx: InstallContext,
  kind: AssetKind,
  name: string,
  sourceAbs: string,
  targetAbs: string,
  target: ResolvedTarget,
  options: { force?: boolean; previous?: InstalledAsset },
): Promise<InstallResult> {
  if (kind !== "mcps") {
    throw new Error(
      `Merge-mode install is only supported for MCPs. Got kind="${kind}" with template "${target.path}".`,
    );
  }

  // Local-modification check for merge mode: hash the source asset and
  // compare to the previously recorded checksum. We can't hash the target
  // file directly (it contains other servers), so the source is the
  // stable identity. Drift detection here primarily catches the case where
  // the registry asset changed; truly local edits to a server entry inside
  // the shared file are detected separately by `sync`/`status` if needed.
  const sourceChecksum = await hashFile(sourceAbs);
  let hadLocalModifications = false;
  if (options.previous && options.previous.checksum !== sourceChecksum) {
    hadLocalModifications = true;
    // Merge mode is non-destructive of other entries, so `--force` isn't
    // required to update — we'll just overwrite this server's slot.
  }

  const overwritten = await pathExists(targetAbs);
  const serverEntry = await readMcpServerEntry(sourceAbs);
  await mergeMcpEntry(targetAbs, name, serverEntry);

  return {
    record: {
      checksum: sourceChecksum,
      platform: ctx.platform,
      installedAt: new Date().toISOString(),
      installedPath: target.path,
      installMode: "merge",
    },
    absolutePath: targetAbs,
    overwritten,
    hadLocalModifications,
  };
}

/**
 * Uninstall a previously-installed asset. For "file" installs, removes the
 * file and walks up cleaning empty parent directories. For "merge" installs,
 * removes only the asset's entry from the shared file; if that empties the
 * file, the file is removed and empty parent directories are cleaned up.
 *
 * Returns `false` only if there was nothing to clean up (file already gone).
 */
export async function uninstallAsset(
  consumerRoot: string,
  name: string,
  record: InstalledAsset,
): Promise<boolean> {
  const targetAbs = resolveConsumerTarget(consumerRoot, record.installedPath);

  if (record.installMode === "merge") {
    const fileRemainsAfter = await unmergeMcpEntry(targetAbs, name);
    if (!fileRemainsAfter) cleanupEmptyParents(consumerRoot, targetAbs);
    return true;
  }

  // Default: file mode.
  if (!(await pathExists(targetAbs))) return false;
  await fs.remove(targetAbs);
  await cleanupEmptyParents(consumerRoot, targetAbs);
  return true;
}

async function cleanupEmptyParents(
  consumerRoot: string,
  fileAbs: string,
): Promise<void> {
  let dir = path.dirname(fileAbs);
  while (dir !== consumerRoot && dir.startsWith(consumerRoot)) {
    const entries = await fs.readdir(dir).catch(() => null);
    if (!entries || entries.length > 0) break;
    await fs.rmdir(dir).catch(() => undefined);
    dir = path.dirname(dir);
  }
}
