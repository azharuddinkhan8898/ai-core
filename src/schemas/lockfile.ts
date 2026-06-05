import { z } from "zod";

const lockEntrySchema = z.object({
  version: z.string().min(1),
  checksum: z.string().min(1),
});

export const lockfileSchema = z.object({
  schemaVersion: z.number().int().positive().default(1),
  skills: z.record(z.string(), lockEntrySchema).default({}),
  instructions: z.record(z.string(), lockEntrySchema).default({}),
  agents: z.record(z.string(), lockEntrySchema).default({}),
  mcps: z.record(z.string(), lockEntrySchema).default({}),
});

export type LockfileParsed = z.output<typeof lockfileSchema>;
