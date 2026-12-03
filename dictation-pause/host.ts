// Runs on each Mac through its bb daemon. The server cannot tell which machine
// the recording composer is on, so it asks every Mac, and a Mac acts only when
// its keyboard or mouse was touched a moment ago: that is the one where the
// mic button or the dictation shortcut was just pressed.
//
// duck mutes the output and pauses Now Playing (Spotify, Music, a browser tab)
// through media-control (brew install media-control) when it is installed.
// What it changed goes to a file, so restore undoes exactly that even after
// the worker was stopped in between.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./contract.js";

const run = promisify(execFile);
const MEDIA_CONTROL = ["/opt/homebrew/bin/media-control", "/usr/local/bin/media-control"].find((path) => existsSync(path));
// A duck older than this is left over from a crash or a lost stop.
const STALE_MS = 30 * 60 * 1000;

type Ducked = { at: number; wasMuted: boolean; paused: boolean };

const isMac = process.platform === "darwin";

async function osascript(script: string, signal: AbortSignal) {
  const { stdout } = await run("osascript", ["-e", script], { timeout: 5000, signal });
  return stdout.trim();
}

/** Milliseconds since the last keyboard, mouse or trackpad event on this Mac. */
async function idleMs(signal: AbortSignal) {
  const { stdout } = await run("ioreg", ["-c", "IOHIDSystem", "-d", "4"], { timeout: 5000, signal, maxBuffer: 4 << 20 });
  const match = /"HIDIdleTime" = (\d+)/.exec(stdout);
  return match ? Number(match[1]) / 1e6 : Number.POSITIVE_INFINITY;
}

async function isPlaying(signal: AbortSignal) {
  if (!MEDIA_CONTROL) return false;
  const { stdout } = await run(MEDIA_CONTROL, ["get", "--no-artwork"], { timeout: 5000, signal });
  const info = JSON.parse(stdout) as { playing?: boolean } | null;
  return info?.playing === true;
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    duck: async ({ idleWindowMs }, context) => {
      if (!isMac) return { macos: false, ducked: false };
      const statePath = join(context.experimental_paths.dataDir, "ducked.json");
      const previous = await readFile(statePath, "utf8")
        .then((text) => JSON.parse(text) as Ducked)
        .catch(() => null);
      if (previous && Date.now() - previous.at < STALE_MS) return { macos: true, ducked: true };
      if ((await idleMs(context.signal)) > idleWindowMs) return { macos: true, ducked: false };

      const wasMuted = (await osascript("output muted of (get volume settings)", context.signal)) === "true";
      // Pause before muting, so the track stops where it was heard last.
      const paused = await isPlaying(context.signal).catch(() => false);
      if (paused) await run(MEDIA_CONTROL!, ["pause"], { timeout: 5000, signal: context.signal });
      if (!wasMuted) await osascript("set volume with output muted", context.signal);
      const state: Ducked = { at: Date.now(), wasMuted, paused };
      await writeFile(statePath, JSON.stringify(state));
      return { macos: true, ducked: true };
    },
    restore: async (_input, context) => {
      if (!isMac) return { macos: false, restored: false };
      const statePath = join(context.experimental_paths.dataDir, "ducked.json");
      const state = await readFile(statePath, "utf8")
        .then((text) => JSON.parse(text) as Ducked)
        .catch(() => null);
      if (!state) return { macos: true, restored: false };
      await rm(statePath, { force: true });
      if (!state.wasMuted) await osascript("set volume without output muted", context.signal);
      if (state.paused && MEDIA_CONTROL) await run(MEDIA_CONTROL, ["play"], { timeout: 5000, signal: context.signal });
      return { macos: true, restored: true };
    },
  },
});
