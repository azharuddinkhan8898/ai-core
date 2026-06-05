/**
 * Merge helpers for MCP-style "shared config file" installs.
 *
 * On platforms like VS Code / Cursor, MCP servers all live in one config
 * file under `servers.<name>`. Installing or removing a single MCP means
 * editing one slot in that file rather than copying a whole file.
 *
 * The source MCP asset files (under `registry/mcps/`) carry a flat shape:
 *
 *   { "name": "design-system", "description": "...", "command": "npx",
 *     "args": [...], "env": {...}, "capabilities": {...} }
 *
 * On install, this is normalized to a VS-Code-style server entry by:
 *  - using the asset's name as the key under `servers`
 *  - dropping `name`, `description`, and any other meta fields that aren't
 *    part of the runtime server config
 *  - keeping `command`, `args`, `env`, plus anything else (defensive)
 */

import fs from "fs-extra";
import { pathExists, readJson, writeJson } from "../utils/fs.js";

interface SharedMcpFile {
  servers?: Record<string, unknown>;
  [k: string]: unknown;
}

/** Fields we recognize as metadata and strip when forming a server entry. */
const META_KEYS = new Set(["name", "description", "capabilities"]);

/**
 * Read a flat MCP asset file from `sourceAbs` and return the server entry
 * ready to be slotted under `servers.<name>` in the shared config.
 */
export async function readMcpServerEntry(
  sourceAbs: string,
): Promise<Record<string, unknown>> {
  const raw = await readJson<Record<string, unknown>>(sourceAbs);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (META_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

/** Load the shared MCP file or return an empty skeleton. */
export async function loadSharedMcpFile(
  filePath: string,
): Promise<SharedMcpFile> {
  if (!(await pathExists(filePath))) return { servers: {} };
  try {
    return await readJson<SharedMcpFile>(filePath);
  } catch {
    // Corrupted or non-JSON file — treat as empty skeleton so install
    // doesn't fail silently; the user can rerun `doctor` for diagnostics.
    return { servers: {} };
  }
}

/** Persist the shared MCP file. */
export async function writeSharedMcpFile(
  filePath: string,
  data: SharedMcpFile,
): Promise<void> {
  await writeJson(filePath, data);
}

/**
 * Install/replace `servers[name]` in the shared file at `targetAbs`.
 * Creates the file (and intermediate dirs) when missing.
 */
export async function mergeMcpEntry(
  targetAbs: string,
  name: string,
  entry: Record<string, unknown>,
): Promise<void> {
  const data = await loadSharedMcpFile(targetAbs);
  data.servers = { ...(data.servers ?? {}), [name]: entry };
  await writeSharedMcpFile(targetAbs, data);
}

/**
 * Remove `servers[name]` from the shared file at `targetAbs`. If after
 * removal `servers` is empty AND the file has no other top-level keys,
 * delete the file (and let the caller clean up empty parent dirs).
 *
 * Returns `true` if the file still exists after the operation,
 * `false` if it was removed.
 */
export async function unmergeMcpEntry(
  targetAbs: string,
  name: string,
): Promise<boolean> {
  if (!(await pathExists(targetAbs))) return false;
  const data = await loadSharedMcpFile(targetAbs);
  if (data.servers && name in data.servers) {
    delete data.servers[name];
  }
  const hasServers =
    data.servers !== undefined && Object.keys(data.servers).length > 0;
  const hasOtherKeys = Object.keys(data).some((k) => k !== "servers");
  if (!hasServers && !hasOtherKeys) {
    await fs.remove(targetAbs);
    return false;
  }
  await writeSharedMcpFile(targetAbs, data);
  return true;
}
