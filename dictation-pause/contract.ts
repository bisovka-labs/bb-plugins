import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** app.tsx → server.ts: the composer started or stopped recording. */
export const rpcContract = defineRpcContract({
  start: { input: z.null(), output: z.object({ ducked: z.array(z.string()) }) },
  stop: { input: z.null(), output: z.object({ restored: z.array(z.string()) }) },
});

const duckResult = z
  .object({
    // false on a machine that is not a Mac; the server stops asking it.
    macos: z.boolean(),
    ducked: z.boolean(),
  })
  .strict();

/** server.ts → host.ts, sent to every connected machine. */
export const hostContract = defineRpcContract({
  // Start the volume helper and keep the worker running, so duck is instant.
  warm: {
    input: z.object({}).strict(),
    output: z.object({ macos: z.boolean() }).strict(),
  },
  // Mute sound and pause playback, but only on the Mac someone is using right now.
  duck: {
    input: z.object({ idleWindowMs: z.number().int().min(1000).max(120_000) }).strict(),
    output: duckResult,
  },
  // Undo what duck did on this Mac, if anything.
  restore: {
    input: z.object({}).strict(),
    output: z.object({ macos: z.boolean(), restored: z.boolean() }).strict(),
  },
});
