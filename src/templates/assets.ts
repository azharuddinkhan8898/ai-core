/**
 * Boilerplate generators for each asset kind. The output is intentionally
 * minimal — just enough frontmatter + a heading + a hint — so the author
 * can immediately fill in the body without deleting noise.
 */

export interface SkillTemplateInput {
  name: string;
  description: string;
}

export function skillTemplate(input: SkillTemplateInput): string {
  return `---
name: ${input.name}
description: ${quote(input.description)}
---

# ${toTitle(input.name)}

<!-- Describe what this skill does and when to invoke it. -->
`;
}

export interface InstructionTemplateInput {
  name: string;
  description: string;
  applyTo: string;
}

export function instructionTemplate(input: InstructionTemplateInput): string {
  return `---
applyTo: ${quote(input.applyTo)}
description: ${quote(input.description)}
---

# ${toTitle(input.name)}

<!-- Conventions or rules to apply to files matched by \`applyTo\`. -->
`;
}

export interface AgentTemplateInput {
  name: string;
  displayName: string;
  description: string;
}

export function agentTemplate(input: AgentTemplateInput): string {
  return `---
name: ${quote(input.displayName)}
description: ${quote(input.description)}
tools: []
---

# ${input.displayName}

<!-- Describe the agent's role, operating principles, and outputs. -->
`;
}

export interface McpTemplateInput {
  name: string;
  description: string;
  command: string;
}

export function mcpTemplate(input: McpTemplateInput): string {
  const body = {
    name: input.name,
    description: input.description,
    command: input.command,
    args: [] as string[],
  };
  return JSON.stringify(body, null, 2) + "\n";
}

function quote(s: string): string {
  // YAML-safe double-quoted scalar: escape backslashes and quotes only.
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function toTitle(kebab: string): string {
  return kebab
    .split(/[-_]/)
    .map((p) => (p.length === 0 ? p : p[0]!.toUpperCase() + p.slice(1)))
    .join(" ");
}
