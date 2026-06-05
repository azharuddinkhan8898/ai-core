import { z } from "zod";

const platformDescriptorSchema = z.object({
  displayName: z.string().min(1),
  rootDir: z.string().optional(),
  skillPath: z.string().min(1),
  instructionPath: z.string().min(1),
  agentPath: z.string().min(1),
  mcpPath: z.string().min(1),
});

const assetEntrySchema = z.object({
  filePath: z.string().min(1),
  description: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const bundleEntrySchema = z.object({
  description: z.string().optional(),
  files: z
    .object({
      skills: z.array(z.string()).optional(),
      instructions: z.array(z.string()).optional(),
      agents: z.array(z.string()).optional(),
      mcps: z.array(z.string()).optional(),
    })
    .strict(),
});

export const registrySchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().optional(),
  schemaVersion: z.number().int().positive(),
  platforms: z.record(z.string(), platformDescriptorSchema),
  skills: z.record(z.string(), assetEntrySchema).default({}),
  instructions: z.record(z.string(), assetEntrySchema).default({}),
  agents: z.record(z.string(), assetEntrySchema).default({}),
  mcps: z.record(z.string(), assetEntrySchema).default({}),
  bundles: z.record(z.string(), bundleEntrySchema).default({}),
});

export type RegistryInput = z.input<typeof registrySchema>;
export type RegistryParsed = z.output<typeof registrySchema>;
