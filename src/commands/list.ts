import chalk from "chalk";
import { getLockEntry } from "../core/lockfile.js";
import { iterateAssets } from "../core/registry.js";
import { log } from "../utils/logger.js";
import { buildContext } from "./_context.js";

export async function listCommand(): Promise<void> {
  const ctx = await buildContext();

  log.heading(`${ctx.registry.name}@${ctx.registry.version}`);
  if (ctx.registry.description) log.dim(ctx.registry.description);
  log.info("");

  const grouped: Record<string, string[]> = {
    skills: [],
    instructions: [],
    agents: [],
    mcps: [],
  };

  for (const { kind, name, entry } of iterateAssets(ctx.registry)) {
    const lock = getLockEntry(ctx.lock, kind, name);
    const version = lock ? chalk.dim(`v${lock.version}`) : chalk.dim("—");
    const desc = entry.description ? ` ${chalk.dim("— " + entry.description)}` : "";
    grouped[kind]!.push(`  ${chalk.bold(name)} ${version}${desc}`);
  }

  for (const [kind, lines] of Object.entries(grouped)) {
    if (lines.length === 0) continue;
    log.heading(kind);
    for (const line of lines) log.info(line);
    log.info("");
  }

  const bundleNames = Object.keys(ctx.registry.bundles);
  if (bundleNames.length > 0) {
    log.heading("bundles");
    for (const name of bundleNames) {
      const b = ctx.registry.bundles[name]!;
      const counts = Object.entries(b.files)
        .map(([k, v]) => `${(v ?? []).length} ${k}`)
        .filter((s) => !s.startsWith("0 "))
        .join(", ");
      const desc = b.description ? ` ${chalk.dim("— " + b.description)}` : "";
      log.info(`  ${chalk.bold(name)} ${chalk.dim(`(${counts})`)}${desc}`);
    }
  }

  log.info("");
  log.heading("platforms");
  for (const id of ctx.resolver.ids()) {
    log.info(`  ${chalk.bold(id)} ${chalk.dim(`— ${ctx.resolver.get(id).displayName}`)}`);
  }
}
