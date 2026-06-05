/**
 * Public type surface for ai-core.
 *
 * These types model the registry, lock file, and consumer tracker.
 * They are the canonical contract — the Zod schemas in `src/schemas/`
 * are derived to validate them at runtime.
 */

export type AssetKind = "skills" | "instructions" | "agents" | "mcps";

export const ASSET_KINDS: readonly AssetKind[] = [
  "skills",
  "instructions",
  "agents",
  "mcps",
] as const;

/** Singular form used by CLI commands: `add skill <name>`. */
export type AssetKindSingular = "skill" | "instruction" | "agent" | "mcp";

export const SINGULAR_TO_PLURAL: Record<AssetKindSingular, AssetKind> = {
  skill: "skills",
  instruction: "instructions",
  agent: "agents",
  mcp: "mcps",
};

export const PLURAL_TO_SINGULAR: Record<AssetKind, AssetKindSingular> = {
  skills: "skill",
  instructions: "instruction",
  agents: "agent",
  mcps: "mcp",
};

/**
 * Identifier of an installation target (Copilot, Claude, Cursor, ...).
 *
 * Kept as `string` rather than a closed union so external platform plugins
 * can introduce new platforms without modifying this file.
 */
export type PlatformId = string;

/**
 * A platform descriptor declared in the registry. The `*Path` fields are
 * templates: `**` is replaced with the asset name at install time. Used by
 * the resolver to derive each asset's install path from a single place.
 *
 * Per-file kinds (skills, instructions, agents) MUST contain `**`. The MCP
 * kind is special: if `mcpPath` has no `**`, all MCPs are merged into the
 * single shared file at that path under `servers.<name>`.
 */
export interface PlatformDescriptor {
  displayName: string;
  /** Conventional root directory under the consumer repo (informational). */
  rootDir?: string;
  skillPath: string;
  instructionPath: string;
  agentPath: string;
  mcpPath: string;
}

/**
 * A single AI asset entry in the registry.
 *
 * `filePath` is relative to the package root (leading "/" allowed and stripped).
 * The install location on each platform is derived from the platform's
 * `*Path` template — see `PlatformDescriptor`. There is no per-asset
 * target-path override; conventions live in one place.
 */
export interface AssetEntry {
  filePath: string;
  description?: string;
  /** Optional metadata for future extensibility (tags, dependencies, etc.). */
  metadata?: Record<string, unknown>;
}

/**
 * Bundles reference assets by *name*, not by file path. This keeps the
 * registry DRY: a bundle is a curated set of canonical entries, never a
 * duplicated path list.
 */
export interface BundleEntry {
  description?: string;
  files: Partial<Record<AssetKind, string[]>>;
}

export interface Registry {
  name: string;
  version: string;
  description?: string;
  schemaVersion: number;
  platforms: Record<PlatformId, PlatformDescriptor>;
  skills: Record<string, AssetEntry>;
  instructions: Record<string, AssetEntry>;
  agents: Record<string, AssetEntry>;
  mcps: Record<string, AssetEntry>;
  bundles: Record<string, BundleEntry>;
}

/**
 * Lock file: snapshot of the version + checksum of every asset.
 * Rebuilt by `npm run build:lock` and shipped with the package.
 */
export interface LockEntry {
  version: string;
  checksum: string;
}

export interface Lockfile {
  schemaVersion: number;
  skills: Record<string, LockEntry>;
  instructions: Record<string, LockEntry>;
  agents: Record<string, LockEntry>;
  mcps: Record<string, LockEntry>;
}

/**
 * Per-asset tracking record in a consumer project's `ai-core.json`.
 *
 * `platform` is recorded so `sync` and `remove` know which target path to
 * touch even if the consumer later changes their preferred platform.
 */
export interface InstalledAsset {
  checksum: string;
  platform: PlatformId;
  installedAt: string;
  /** Path the file was written to, relative to the consumer repo root. */
  installedPath: string;
  /**
   * How the install relates to `installedPath`:
   *  - "file"  → the file at `installedPath` IS this asset.
   *  - "merge" → this asset's content is one entry inside the shared file
   *    at `installedPath` (currently only MCPs). The entry key is the asset
   *    name; `checksum` is over the *source* asset, not the on-disk merged file.
   *
   * Optional for backward compatibility — absent means "file" (legacy default).
   */
  installMode?: "file" | "merge";
  /** True if the consumer has locally modified the file since install. */
  modified?: boolean;
}

export interface InstalledBundle {
  installedAt: string;
  platform: PlatformId;
  assets: Partial<Record<AssetKind, string[]>>;
}

/**
 * Per-asset installs are nested by platform so a single asset can be
 * installed for multiple platforms in the same consumer repo (e.g. both
 * copilot and claude). Access pattern:
 *
 *   tracker.installed.skills["code-review"]["claude"]  // → InstalledAsset
 *
 * This shape was introduced in `schemaVersion: 2`. Older trackers with a
 * flat shape are migrated transparently on load.
 */
export type InstalledAssetByPlatform = Record<PlatformId, InstalledAsset>;

export interface ConsumerTracker {
  schemaVersion: number;
  registry: {
    name: string;
    version: string;
  };
  installed: {
    skills: Record<string, InstalledAssetByPlatform>;
    instructions: Record<string, InstalledAssetByPlatform>;
    agents: Record<string, InstalledAssetByPlatform>;
    mcps: Record<string, InstalledAssetByPlatform>;
  };
  bundles: Record<string, InstalledBundle>;
}
