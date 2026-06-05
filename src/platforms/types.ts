import type { PlatformId } from "../types/index.js";

/**
 * A platform plugin: identity and display metadata. Path resolution is no
 * longer the plugin's concern — it is centralized via the registry's
 * platform descriptors (skillPath, instructionPath, agentPath, mcpPath
 * templates). The plugin layer remains so future platforms can extend with
 * platform-specific behavior beyond path conventions (e.g. install hooks).
 */
export interface PlatformPlugin {
  id: PlatformId;
  displayName: string;
}
