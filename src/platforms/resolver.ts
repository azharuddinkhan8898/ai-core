import type {
  AssetKind,
  PlatformDescriptor,
  PlatformId,
  Registry,
} from "../types/index.js";
import { BUILTIN_PLATFORMS } from "./platforms.js";
import type { PlatformPlugin } from "./types.js";

/**
 * Result of resolving an asset's target location on a platform.
 *
 *  - `mode: "file"`  → the asset is written to its own file at `path`.
 *  - `mode: "merge"` → multiple assets of the same kind share the file at
 *    `path`; on install, the asset's content is merged into a parent JSON
 *    structure under its name. Used for MCP servers that share a single
 *    config file (e.g. `.vscode/mcp.json`).
 */
export type ResolvedTarget =
  | { mode: "file"; path: string }
  | { mode: "merge"; path: string };

/**
 * Registry of platform plugins. Path resolution is driven by the registry's
 * platform descriptors — see `PlatformDescriptor.{skill,instruction,agent,mcp}Path`.
 * The plugin layer only carries identity and display metadata.
 */
export class PlatformResolver {
  private readonly plugins = new Map<PlatformId, PlatformPlugin>();

  constructor(plugins: readonly PlatformPlugin[] = BUILTIN_PLATFORMS) {
    for (const p of plugins) this.plugins.set(p.id, p);
  }

  register(plugin: PlatformPlugin): void {
    this.plugins.set(plugin.id, plugin);
  }

  has(id: PlatformId): boolean {
    return this.plugins.has(id);
  }

  ids(): PlatformId[] {
    return Array.from(this.plugins.keys());
  }

  get(id: PlatformId): PlatformPlugin {
    const p = this.plugins.get(id);
    if (!p) {
      throw new Error(
        `Unknown platform "${id}". Known platforms: ${this.ids().join(", ")}.`,
      );
    }
    return p;
  }

  /**
   * Resolve the consumer-relative target for an asset on a platform.
   *
   * Looks up the platform's template (e.g. `skillPath`), and:
   *  - If the template contains `**`, replaces it with the asset name and
   *    returns `{ mode: "file" }`.
   *  - If the template has no `**`, returns `{ mode: "merge" }` — the asset
   *    is to be merged into the shared file at that path.
   *
   * Throws if the platform isn't declared in the registry.
   */
  resolve(
    registry: Registry,
    platform: PlatformId,
    kind: AssetKind,
    name: string,
  ): ResolvedTarget {
    const descriptor = registry.platforms[platform];
    if (!descriptor) {
      throw new Error(
        `Platform "${platform}" is not declared in registry.platforms.`,
      );
    }
    const template = pickTemplate(descriptor, kind);
    return renderTarget(template, name);
  }
}

/** Public for use by `doctor` and the `create` command. */
export function pickTemplate(
  descriptor: PlatformDescriptor,
  kind: AssetKind,
): string {
  switch (kind) {
    case "skills":
      return descriptor.skillPath;
    case "instructions":
      return descriptor.instructionPath;
    case "agents":
      return descriptor.agentPath;
    case "mcps":
      return descriptor.mcpPath;
  }
}

/**
 * Apply the `**` substitution. The asset name slots in literally — names
 * are validated to be kebab-case at create time, so there's no escaping
 * concern.
 */
export function renderTarget(template: string, name: string): ResolvedTarget {
  if (template.includes("**")) {
    return { mode: "file", path: template.replaceAll("**", name) };
  }
  return { mode: "merge", path: template };
}
