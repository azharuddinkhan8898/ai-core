/**
 * Library entry point. Anything exported here is part of the public API
 * for programmatic consumers (e.g. a future remote-registry server, or a
 * GUI built on top of the registry).
 */

export * from "./types/index.js";
export { hashFile, hashBuffer, hashString } from "./core/checksum.js";
export { bump } from "./core/versioning.js";
export { loadRegistry, findAsset, iterateAssets } from "./core/registry.js";
export {
  loadLockfile,
  writeLockfile,
  emptyLockfile,
  getLockEntry,
  setLockEntry,
  deleteLockEntry,
} from "./core/lockfile.js";
export {
  loadTracker,
  writeTracker,
  emptyTracker,
  recordInstall,
  recordBundle,
  removeInstall,
  removeBundle,
} from "./core/tracker.js";
export { installAsset, uninstallAsset } from "./core/installer.js";
export { PlatformResolver } from "./platforms/resolver.js";
export { BUILTIN_PLATFORMS } from "./platforms/platforms.js";
export type { PlatformPlugin } from "./platforms/types.js";
export { registrySchema } from "./schemas/registry.js";
export { lockfileSchema } from "./schemas/lockfile.js";
export { trackerSchema } from "./schemas/tracker.js";
