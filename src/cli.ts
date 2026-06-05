#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { addCommand } from "./commands/add.js";
import { createCommand } from "./commands/create.js";
import { deleteCommand } from "./commands/delete.js";
import { doctorCommand } from "./commands/doctor.js";
import { listCommand } from "./commands/list.js";
import { removeCommand } from "./commands/remove.js";
import { statusCommand } from "./commands/status.js";
import { syncCommand } from "./commands/sync.js";
import type { AssetKindSingular } from "./types/index.js";
import { log } from "./utils/logger.js";

const program = new Command()
  .name("ai-core")
  .description(
    "Centralized AI registry — distribute and sync reusable AI assets across coding agents.",
  )
  .version("0.1.0");

type KindFlag = AssetKindSingular | "bundle";

/**
 * Each kind has a dedicated flag. The flag's value is the asset name when
 * provided; if the flag is present without a value (e.g. `--skill`), the
 * command falls back to an interactive picker for that kind.
 *
 * `commander` represents `--skill <name>`-style options whose declaration
 * uses `[name]` as: `string` when a value is given, `true` when the flag is
 * passed without one, and `undefined` when the flag was not passed at all.
 */
type KindFlagOpts = Partial<Record<KindFlag, string | true>>;

const KIND_FLAGS: readonly KindFlag[] = [
  "skill",
  "instruction",
  "agent",
  "mcp",
  "bundle",
] as const;

/**
 * Pull the chosen kind + name out of a flag bag. Rejects multiple kind
 * flags being set at once (e.g. `--skill foo --agent bar`) because the
 * intent would be ambiguous. Returns `{ kind: undefined }` when no kind
 * flag is present — the calling command then prompts.
 */
function extractKind(opts: KindFlagOpts): {
  kind: KindFlag | undefined;
  name: string | undefined;
} {
  const present = KIND_FLAGS.filter((k) => opts[k] !== undefined);
  if (present.length > 1) {
    throw new Error(
      `Multiple kind flags set: ${present.map((k) => "--" + k).join(", ")}. ` +
        `Pick exactly one.`,
    );
  }
  if (present.length === 0) return { kind: undefined, name: undefined };
  const kind = present[0]!;
  const value = opts[kind]!;
  return { kind, name: typeof value === "string" ? value : undefined };
}

/**
 * Attach the five kind flags to a commander command. The flag's value is
 * optional (`[name]`) so the command can either take a name directly or
 * fall back to an interactive picker when the flag is bare.
 */
function withKindFlags<T extends Command>(cmd: T): T {
  for (const kind of KIND_FLAGS) {
    cmd.option(`--${kind} [name]`, `target a ${kind}`);
  }
  return cmd;
}

withKindFlags(
  program
    .command("add")
    .description(
      "Install an asset or bundle. Pass one of --skill/--instruction/--agent/--mcp/--bundle (optionally with a name); omit the value for an interactive picker.",
    )
    .option(
      "-p, --platform <id>",
      "target platform (defaults to first declared)",
    )
    .option("-f, --force", "overwrite locally modified files", false),
).action(
  async (
    opts: KindFlagOpts & { platform?: string; force?: boolean },
  ) => {
    const { kind, name } = extractKind(opts);
    await addCommand(kind, name, {
      ...(opts.platform !== undefined ? { platform: opts.platform } : {}),
      force: !!opts.force,
    });
  },
);

withKindFlags(
  program
    .command("create")
    .description(
      "Author a new asset or bundle in the registry. Use --skill/--instruction/--agent/--mcp/--bundle. Interactive.",
    ),
).action(async (opts: KindFlagOpts) => {
  const { kind } = extractKind(opts);
  if (!kind) {
    throw new Error(
      `Pass one of: ${KIND_FLAGS.map((k) => "--" + k).join(", ")}.`,
    );
  }
  await createCommand(kind);
});

withKindFlags(
  program
    .command("delete")
    .description(
      "Delete an asset or bundle from the registry. Removes the file, registry.json entry, lock entry, and any bundle references.",
    )
    .option("-y, --yes", "skip the confirmation prompt", false),
).action(async (opts: KindFlagOpts & { yes?: boolean }) => {
  const { kind, name } = extractKind(opts);
  if (!kind || !name) {
    throw new Error(
      `Pass a kind flag with a name, e.g. \`delete --skill code-review\`.`,
    );
  }
  await deleteCommand(kind, name, { yes: !!opts.yes });
});

withKindFlags(
  program
    .command("remove")
    .description(
      "Remove an installed asset or bundle. Without --platform, removes every platform install of the asset. Omit the flag's value for an interactive picker.",
    )
    .option(
      "-p, --platform <id>",
      "remove only the install for this platform (otherwise removes all)",
    ),
).action(async (opts: KindFlagOpts & { platform?: string }) => {
  const { kind, name } = extractKind(opts);
  await removeCommand(
    kind,
    name,
    opts.platform ? { platform: opts.platform } : {},
  );
});

program
  .command("sync")
  .description("Update installed assets to match the latest registry.")
  .option("-f, --force", "overwrite locally modified files", false)
  .option("--dry-run", "show what would change without writing", false)
  .action(async (opts: { force?: boolean; dryRun?: boolean }) => {
    await syncCommand({ force: !!opts.force, dryRun: !!opts.dryRun });
  });

program
  .command("list")
  .description("Show all available assets and bundles in the registry.")
  .action(async () => {
    await listCommand();
  });

program
  .command("status")
  .description("Show installed assets and how they compare to the registry.")
  .action(async () => {
    await statusCommand();
  });

program
  .command("doctor")
  .description("Validate registry integrity — files, platforms, bundles, lock.")
  .action(async () => {
    await doctorCommand();
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  log.error(message);
  if (process.env.DEBUG && err instanceof Error && err.stack) {
    console.error(chalk.dim(err.stack));
  }
  process.exit(1);
});
