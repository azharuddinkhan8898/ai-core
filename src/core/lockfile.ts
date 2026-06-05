import path from "node:path";
import { lockfileSchema } from "../schemas/lockfile.js";
import type { AssetKind, Lockfile, LockEntry } from "../types/index.js";
import { pathExists, readJson, writeJson } from "../utils/fs.js";
import { LOCKFILE_FILENAME } from "../utils/paths.js";

/**
 * Load the lock file shipped with the package. If the file does not yet
 * exist (e.g. first build of a fresh checkout) we return an empty lock.
 */
export async function loadLockfile(packageRoot: string): Promise<Lockfile> {
  const filePath = path.join(packageRoot, LOCKFILE_FILENAME);
  if (!(await pathExists(filePath))) {
    return emptyLockfile();
  }
  const raw = await readJson<unknown>(filePath);
  return lockfileSchema.parse(raw) as Lockfile;
}

export async function writeLockfile(
  packageRoot: string,
  lock: Lockfile,
): Promise<void> {
  await writeJson(path.join(packageRoot, LOCKFILE_FILENAME), lock);
}

export function emptyLockfile(): Lockfile {
  return {
    schemaVersion: 1,
    skills: {},
    instructions: {},
    agents: {},
    mcps: {},
  };
}

export function getLockEntry(
  lock: Lockfile,
  kind: AssetKind,
  name: string,
): LockEntry | undefined {
  return lock[kind][name];
}

export function setLockEntry(
  lock: Lockfile,
  kind: AssetKind,
  name: string,
  entry: LockEntry,
): void {
  lock[kind][name] = entry;
}

export function deleteLockEntry(
  lock: Lockfile,
  kind: AssetKind,
  name: string,
): void {
  delete lock[kind][name];
}
