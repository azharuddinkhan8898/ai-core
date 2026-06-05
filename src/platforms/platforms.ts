import type { PlatformPlugin } from "./types.js";

/**
 * Built-in platforms. Path conventions are NOT hardcoded here — they are
 * declared in `registry.json` under each platform's `*Path` template. New
 * platforms can be added at runtime via `PlatformResolver.register()`.
 */
export const BUILTIN_PLATFORMS: readonly PlatformPlugin[] = [
  { id: "copilot", displayName: "GitHub Copilot" },
  { id: "claude", displayName: "Claude Code" },
  { id: "cursor", displayName: "Cursor" },
  { id: "windsurf", displayName: "Windsurf" },
  { id: "aider", displayName: "Aider" },
] as const;
