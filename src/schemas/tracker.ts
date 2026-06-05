import { z } from "zod";

const installedAssetSchema = z.object({
  checksum: z.string().min(1),
  platform: z.string().min(1),
  installedAt: z.string().min(1),
  installedPath: z.string().min(1),
  installMode: z.enum(["file", "merge"]).optional(),
  modified: z.boolean().optional(),
});

const installedByPlatformSchema = z.record(
  z.string(),
  installedAssetSchema,
);

const installedBundleSchema = z.object({
  installedAt: z.string().min(1),
  platform: z.string().min(1),
  assets: z
    .object({
      skills: z.array(z.string()).optional(),
      instructions: z.array(z.string()).optional(),
      agents: z.array(z.string()).optional(),
      mcps: z.array(z.string()).optional(),
    })
    .default({}),
});

export const TRACKER_SCHEMA_VERSION = 3;

export const trackerSchema = z.object({
  schemaVersion: z.number().int().positive().default(TRACKER_SCHEMA_VERSION),
  registry: z.object({
    name: z.string().min(1),
    version: z.string().min(1),
  }),
  installed: z
    .object({
      skills: z.record(z.string(), installedByPlatformSchema).default({}),
      instructions: z
        .record(z.string(), installedByPlatformSchema)
        .default({}),
      agents: z.record(z.string(), installedByPlatformSchema).default({}),
      mcps: z.record(z.string(), installedByPlatformSchema).default({}),
    })
    .default({
      skills: {},
      instructions: {},
      agents: {},
      mcps: {},
    }),
  bundles: z.record(z.string(), installedBundleSchema).default({}),
});

export type TrackerParsed = z.output<typeof trackerSchema>;

/**
 * Migrate older tracker shapes to the current `schemaVersion: 3`.
 *
 * v1 stored installs flat (`installed.skills["name"]` → InstalledAsset),
 * which meant a second `add` for the same asset on a different platform
 * silently overwrote the first. v2 nests by platform so both coexist.
 *
 * v3 drops the per-install `version` field — drift detection is now done
 * via checksum, and consumers can't pin versions anyway. v2 → v3 needs no
 * explicit migration: zod's default `.strip()` removes the unknown field
 * on parse, and the next `writeTracker` produces a clean v3 record.
 *
 * The migration runs before zod parse so the schema can stay strict.
 */
export function migrateTracker(raw: unknown): unknown {
  if (raw === null || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion === TRACKER_SCHEMA_VERSION) return obj;

  const installed = obj.installed;
  if (installed === null || typeof installed !== "object") return obj;

  const migrated: Record<string, Record<string, Record<string, unknown>>> = {
    skills: {},
    instructions: {},
    agents: {},
    mcps: {},
  };
  for (const kind of Object.keys(migrated)) {
    const bucket = (installed as Record<string, unknown>)[kind];
    if (bucket === null || typeof bucket !== "object") continue;
    for (const [name, value] of Object.entries(bucket as object)) {
      if (
        value &&
        typeof value === "object" &&
        "platform" in (value as object) &&
        typeof (value as { platform: unknown }).platform === "string"
      ) {
        const v = value as { platform: string };
        // Flat shape → wrap under the asset's platform key.
        migrated[kind]![name] = { [v.platform]: v };
      } else if (value && typeof value === "object") {
        // Already nested (defensive): keep as-is.
        migrated[kind]![name] = value as Record<string, unknown>;
      }
    }
  }

  return {
    ...obj,
    schemaVersion: TRACKER_SCHEMA_VERSION,
    installed: migrated,
  };
}
