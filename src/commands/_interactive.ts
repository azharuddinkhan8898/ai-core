import { checkbox, select } from "@inquirer/prompts";
import chalk from "chalk";
import type {
  AssetEntry,
  AssetKind,
  AssetKindSingular,
  ConsumerTracker,
  PlatformId,
  Registry,
} from "../types/index.js";
import { SINGULAR_TO_PLURAL } from "../types/index.js";

const SINGULAR_KINDS: readonly AssetKindSingular[] = [
  "skill",
  "instruction",
  "agent",
  "mcp",
];

/**
 * Single-select picker for "what kind of asset?" Used by `add`/`remove`
 * when the user invokes the command with no positional arguments.
 *
 * `mode` controls whether the bundle option is shown — both flows support
 * bundles, but listing it explicitly makes the prompt copy unambiguous.
 */
export async function pickKind(
  mode: "add" | "remove",
): Promise<AssetKindSingular | "bundle"> {
  const verb = mode === "add" ? "add" : "remove";
  return select({
    message: `What would you like to ${verb}?`,
    choices: [
      ...SINGULAR_KINDS.map((k) => ({ name: k, value: k })),
      { name: "bundle", value: "bundle" as const },
    ],
  });
}

/**
 * Multi-select from the *registry* — used by `add` to pick which assets of a
 * given kind to install. Each row shows the name and (if present) the
 * description. Returns the selected names.
 */
export async function pickAssetsToAdd(
  kind: AssetKind,
  registry: Registry,
): Promise<string[]> {
  const entries = Object.entries(registry[kind]);
  if (entries.length === 0) {
    throw new Error(`No ${kind} in the registry.`);
  }
  return checkbox({
    message: `Which ${kind} to add? (space to toggle, a to select all, enter to confirm)`,
    pageSize: 20,
    loop: false,
    required: true,
    choices: entries.map(([name, entry]) => ({
      name: describe(name, entry),
      value: name,
    })),
    validate(items) {
      return items.length > 0 || "Select at least one.";
    },
  });
}

/** Multi-select bundles from the registry. */
export async function pickBundlesToAdd(registry: Registry): Promise<string[]> {
  const entries = Object.entries(registry.bundles);
  if (entries.length === 0) {
    throw new Error("No bundles in the registry.");
  }
  return checkbox({
    message: "Which bundle(s) to add? (space to toggle, enter to confirm)",
    pageSize: 20,
    loop: false,
    required: true,
    choices: entries.map(([name, b]) => ({
      name: b.description
        ? `${name} ${chalk.dim(`— ${truncate(b.description, 80)}`)}`
        : name,
      value: name,
    })),
    validate(items) {
      return items.length > 0 || "Select at least one.";
    },
  });
}

/**
 * Multi-select from the *tracker* — used by `remove` to pick which installed
 * assets to remove. Each row shows the asset name + the platforms it's
 * installed on. Returns the selected names.
 */
export async function pickAssetsToRemove(
  kind: AssetKind,
  tracker: ConsumerTracker,
): Promise<string[]> {
  const entries = Object.entries(tracker.installed[kind]);
  if (entries.length === 0) {
    throw new Error(`No ${kind} are installed.`);
  }
  return checkbox({
    message: `Which ${kind} to remove?`,
    pageSize: 20,
    loop: false,
    required: true,
    choices: entries.map(([name, byPlatform]) => ({
      name: `${name} ${chalk.dim(`[${Object.keys(byPlatform).join(", ")}]`)}`,
      value: name,
    })),
    validate(items) {
      return items.length > 0 || "Select at least one.";
    },
  });
}

/** Multi-select bundles that the consumer has installed. */
export async function pickBundlesToRemove(
  tracker: ConsumerTracker,
): Promise<string[]> {
  const entries = Object.entries(tracker.bundles);
  if (entries.length === 0) {
    throw new Error("No bundles are installed.");
  }
  return checkbox({
    message: "Which bundle(s) to remove?",
    pageSize: 20,
    loop: false,
    required: true,
    choices: entries.map(([name, b]) => ({
      name: `${name} ${chalk.dim(`(installed on ${b.platform})`)}`,
      value: name,
    })),
    validate(items) {
      return items.length > 0 || "Select at least one.";
    },
  });
}

/**
 * Optional helper: ask the user for a platform when running interactively
 * and the `-p` flag was not provided. Returns the first declared platform
 * if the user just hits enter on the default.
 */
export async function pickPlatform(
  registry: Registry,
): Promise<PlatformId> {
  const ids = Object.keys(registry.platforms);
  if (ids.length === 0) throw new Error("Registry declares no platforms.");
  if (ids.length === 1) return ids[0]!;
  return select({
    message: "Which platform?",
    choices: ids.map((id) => ({
      name: `${id} ${chalk.dim(`(${registry.platforms[id]!.displayName})`)}`,
      value: id,
    })),
    default: ids[0],
  });
}

function describe(name: string, entry: AssetEntry): string {
  return entry.description
    ? `${name} ${chalk.dim(`— ${truncate(entry.description, 80)}`)}`
    : name;
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

/** Map a singular kind to its plural form — re-exported for command call sites. */
export function pluralOf(kind: AssetKindSingular): AssetKind {
  return SINGULAR_TO_PLURAL[kind];
}
