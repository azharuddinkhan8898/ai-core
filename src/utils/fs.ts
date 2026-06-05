import path from "node:path";
import fs from "fs-extra";

/**
 * Read a JSON file and parse it. Throws a contextual error on parse failure
 * so the caller knows which file produced the syntax error.
 */
export async function readJson<T>(filePath: string): Promise<T> {
  const raw = await fs.readFile(filePath, "utf8");
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse JSON at ${filePath}: ${reason}`);
  }
}

/**
 * Write a JSON file atomically with stable 2-space formatting and a trailing
 * newline. We write to a temp file in the same directory and rename so that
 * a crash mid-write cannot leave a partial file.
 */
export async function writeJson(filePath: string, data: unknown): Promise<void> {
  await fs.ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.tmp-${process.pid}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(tmp, filePath);
}

export async function pathExists(p: string): Promise<boolean> {
  return fs.pathExists(p);
}
