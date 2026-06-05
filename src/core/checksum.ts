import { createHash } from "node:crypto";
import fs from "fs-extra";

/**
 * Compute a deterministic SHA-256 hash of a file's contents.
 *
 * We normalize line endings (CRLF → LF) before hashing so that a checkout
 * on Windows does not appear "modified" relative to one on macOS/Linux.
 * The trailing newline is preserved — adding/removing one is a real change.
 */
export async function hashFile(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath);
  return hashBuffer(buf);
}

export function hashBuffer(buf: Buffer): string {
  const normalized = buf.toString("utf8").replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function hashString(s: string): string {
  return createHash("sha256")
    .update(s.replace(/\r\n/g, "\n"), "utf8")
    .digest("hex");
}
