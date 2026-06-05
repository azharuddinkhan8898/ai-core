import { loadLockfile } from "../core/lockfile.js";
import { loadRegistry } from "../core/registry.js";
import { PlatformResolver } from "../platforms/resolver.js";
import type { Lockfile, PlatformId, Registry } from "../types/index.js";
import { getConsumerRoot, getPackageRoot } from "../utils/paths.js";

export interface CommandContext {
  packageRoot: string;
  consumerRoot: string;
  registry: Registry;
  lock: Lockfile;
  resolver: PlatformResolver;
}

/**
 * Build a CommandContext shared by every CLI subcommand. Centralizing this
 * keeps platform/registry loading consistent and makes commands easy to test
 * by injecting a hand-rolled context.
 */
export async function buildContext(): Promise<CommandContext> {
  const packageRoot = getPackageRoot();
  const consumerRoot = getConsumerRoot();
  const [registry, lock] = await Promise.all([
    loadRegistry(packageRoot),
    loadLockfile(packageRoot),
  ]);
  return {
    packageRoot,
    consumerRoot,
    registry,
    lock,
    resolver: new PlatformResolver(),
  };
}

export function resolvePlatform(
  ctx: CommandContext,
  requested: string | undefined,
): PlatformId {
  if (requested) {
    if (!ctx.resolver.has(requested)) {
      throw new Error(
        `Unknown platform "${requested}". Known: ${ctx.resolver
          .ids()
          .join(", ")}.`,
      );
    }
    return requested;
  }
  // Default platform: first one declared in the registry's `platforms`.
  const ids = Object.keys(ctx.registry.platforms);
  if (ids.length === 0) {
    throw new Error("Registry declares no platforms.");
  }
  return ids[0]!;
}
