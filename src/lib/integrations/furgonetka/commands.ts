import { createHash } from "node:crypto";
import { z } from "zod";
import {
  type FurgonetkaClient,
  FurgonetkaApiError,
  type FurgonetkaFieldError,
} from "@/lib/integrations/furgonetka/client";

// Furgonetka commands are `PUT /<x>-command/{uuid}` with a UUID we choose, read back with GET.
// A repeated PUT under the same UUID is refused with `commandExists` and never runs twice, so a
// UUID derived from what the command does makes every retry safe.

export function commandUuid(...parts: string[]): string {
  const hex = createHash("sha256").update(parts.join("\u0000")).digest("hex");
  // Formatted as a version 4, variant 1 UUID, which is what the API validates.
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${((parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

const commandStatusSchema = z
  .object({
    status: z.enum(["queueing", "running", "successful", "partial_success", "error", "cancelled"]),
    errors: z
      .array(z.object({ path: z.string().catch(""), code: z.string().catch("") }))
      .nullable()
      .catch(null),
  })
  .loose();

export type CommandResult = z.infer<typeof commandStatusSchema> & Record<string, unknown>;

// A command the broker ran and refused, e.g. a carrier rejecting the parcel.
export class FurgonetkaCommandError extends Error {
  constructor(
    readonly command: string,
    readonly status: string,
    readonly fieldErrors: readonly FurgonetkaFieldError[],
  ) {
    const details = fieldErrors.map((error) => `${error.path}:${error.code}`).join(", ");
    super(`Furgonetka ${command} ${status}${details ? ` (${details})` : ""}`);
    this.name = "FurgonetkaCommandError";
  }
}

export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Commands finish in one to five seconds on the sandbox.
const pollDelaysMs = [500, 1000, 1000, 2000, 2000, 3000, 3000, 5000, 5000];

export async function runCommand(
  client: FurgonetkaClient,
  { command, uuid, body, sleep }: { command: string; uuid: string; body: unknown; sleep: Sleep },
): Promise<CommandResult> {
  const path = `/${command}/${uuid}`;
  try {
    await client.json("PUT", path, { version: 1, body });
  } catch (error) {
    // Sent before, e.g. by a retry after a timeout: read the result of that run.
    if (!(error instanceof FurgonetkaApiError && error.hasCode("commandExists"))) {
      throw error;
    }
  }

  for (const delay of [0, ...pollDelaysMs]) {
    if (delay > 0) {
      await sleep(delay);
    }
    const result = commandStatusSchema.parse(await client.json("GET", path, { version: 1 }));
    if (result.status === "successful") {
      return result;
    }
    if (result.status !== "queueing" && result.status !== "running") {
      throw new FurgonetkaCommandError(command, result.status, result.errors ?? []);
    }
  }
  throw new FurgonetkaCommandError(command, "timeout", []);
}
