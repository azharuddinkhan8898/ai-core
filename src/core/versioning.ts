export type BumpKind = "patch" | "minor" | "major";

/**
 * Parse a semver-ish version string into its components.
 * We deliberately accept and emit only `MAJOR.MINOR.PATCH` — pre-release
 * tags are out of scope for the AI asset version system.
 */
function parse(version: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) {
    throw new Error(
      `Invalid asset version "${version}". Expected MAJOR.MINOR.PATCH.`,
    );
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Bump a version string. Default is patch — the lock-file builder uses this
 * to auto-increment when content changes. Minor/major bumps are reserved
 * for manual overrides in future tooling.
 */
export function bump(version: string, kind: BumpKind = "patch"): string {
  const [maj, min, patch] = parse(version);
  switch (kind) {
    case "major":
      return `${maj + 1}.0.0`;
    case "minor":
      return `${maj}.${min + 1}.0`;
    case "patch":
      return `${maj}.${min}.${patch + 1}`;
  }
}

