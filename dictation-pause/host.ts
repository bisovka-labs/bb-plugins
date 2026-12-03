// Runs on each Mac through its bb daemon. The server cannot tell which machine
// the recording composer is on, so it asks every Mac, and a Mac acts only when
// its keyboard or mouse was touched a moment ago: that is the one where the
// mic button or the dictation shortcut was just pressed.
//
// duck mutes the output and pauses Now Playing (Spotify, Music, a browser tab)
// through media-control (brew install media-control) when it is installed.
// What it changed goes to a file, so restore undoes exactly that even after
// the worker was stopped in between.
//
// Speed: a fresh osascript costs ~150 ms, so one osascript stays running and
// takes commands on stdin (~2 ms each), and the worker is kept alive (warm)
// so a dictation never waits for a cold start.
import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { experimental_defineHostEntry, type ExperimentalHostWorkerLease } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./contract.js";

const run = promisify(execFile);
const MEDIA_CONTROL = ["/opt/homebrew/bin/media-control", "/usr/local/bin/media-control"].find((path) => existsSync(path));
// A duck older than this is left over from a crash or a lost stop.
const STALE_MS = 30 * 60 * 1000;
const isMac = process.platform === "darwin";

type Ducked = { at: number; wasMuted: boolean; paused: boolean };

// One line in, one line out. "mute" answers whether the output was muted before.
const VOLUME_SCRIPT = `
ObjC.import("Foundation");
const app = Application.currentApplication();
app.includeStandardAdditions = true;
const input = $.NSFileHandle.fileHandleWithStandardInput;
const output = $.NSFileHandle.fileHandleWithStandardOutput;
const say = (text) => output.writeData($(text + "\\n").dataUsingEncoding($.NSUTF8StringEncoding));
const answer = (command) => {
  if (command === "mute") {
    const was = app.getVolumeSettings().outputMuted;
    if (!was) app.setVolume(null, { outputMuted: true });
    return was ? "was-muted" : "muted";
  }
  if (command === "unmute") { app.setVolume(null, { outputMuted: false }); return "ok"; }
  if (command === "ping") { app.getVolumeSettings(); return "pong"; }
  return "unknown";
};
let buffer = "";
for (;;) {
  const data = input.availableData;
  if (Number(data.length) === 0) break;
  buffer += $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
  for (let end = buffer.indexOf("\\n"); end >= 0; end = buffer.indexOf("\\n")) {
    const command = buffer.slice(0, end);
    buffer = buffer.slice(end + 1);
    try { say(answer(command)); } catch (error) { say("error " + error); }
  }
}`;

class VolumeHelper {
  private child: ChildProcessWithoutNullStreams | null = null;
  private waiting: Array<{ resolve: (line: string) => void; reject: (error: Error) => void }> = [];
  private buffer = "";

  private start() {
    const child = spawn("osascript", ["-l", "JavaScript", "-e", VOLUME_SCRIPT]);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      this.buffer += chunk;
      for (let end = this.buffer.indexOf("\n"); end >= 0; end = this.buffer.indexOf("\n")) {
        const line = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 1);
        this.waiting.shift()?.resolve(line);
      }
    });
    child.on("error", () => this.reset(child, "volume helper failed to start"));
    child.on("exit", () => this.reset(child, "volume helper exited"));
    this.child = child;
    return child;
  }

  private reset(child: ChildProcessWithoutNullStreams, reason: string) {
    if (this.child !== child) return;
    this.child = null;
    this.buffer = "";
    for (const waiter of this.waiting.splice(0)) waiter.reject(new Error(reason));
  }

  async send(command: "mute" | "unmute" | "ping") {
    const child = this.child ?? this.start();
    const line = await new Promise<string>((resolve, reject) => {
      this.waiting.push({ resolve, reject });
      child.stdin.write(`${command}\n`);
    });
    if (line.startsWith("error")) throw new Error(line);
    return line;
  }

  close() {
    this.child?.kill();
    this.child = null;
  }
}

const helper = new VolumeHelper();
let lease: ExperimentalHostWorkerLease | null = null;

/** Fallback when the long-running helper is broken: one osascript per call. */
async function volume(command: "mute" | "unmute", signal: AbortSignal) {
  try {
    return await helper.send(command);
  } catch {
    const script =
      command === "mute"
        ? 'set was to output muted of (get volume settings)\nif not was then set volume with output muted\nif was then return "was-muted"\nreturn "muted"'
        : 'set volume without output muted\nreturn "ok"';
    const { stdout } = await run("osascript", ["-e", script], { timeout: 5000, signal });
    return stdout.trim();
  }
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

function readState(path: string) {
  return readFile(path, "utf8")
    .then((text) => JSON.parse(text) as Ducked)
    .catch(() => null);
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    warm: async (_input, context) => {
      if (!isMac) return { macos: false };
      if (!lease) {
        lease = context.experimental_retainWorker();
        context.lifecycle.signal.addEventListener("abort", () => {
          helper.close();
          void lease?.dispose();
          lease = null;
        });
      }
      await helper.send("ping").catch(() => {});
      return { macos: true };
    },
    duck: async ({ idleWindowMs }, context) => {
      if (!isMac) return { macos: false, ducked: false };
      const statePath = join(context.experimental_paths.dataDir, "ducked.json");
      const [previous, idle] = await Promise.all([readState(statePath), idleMs(context.signal)]);
      if (previous && Date.now() - previous.at < STALE_MS) return { macos: true, ducked: true };
      if (idle > idleWindowMs) return { macos: true, ducked: false };

      // Sound first: muting is what the ear notices, the pause can follow.
      const wasMuted = (await volume("mute", context.signal)) === "was-muted";
      const state: Ducked = { at: Date.now(), wasMuted, paused: false };
      await writeFile(statePath, JSON.stringify(state));
      if (await isPlaying(context.signal).catch(() => false)) {
        await run(MEDIA_CONTROL!, ["pause"], { timeout: 5000, signal: context.signal });
        await writeFile(statePath, JSON.stringify({ ...state, paused: true }));
      }
      return { macos: true, ducked: true };
    },
    restore: async (_input, context) => {
      if (!isMac) return { macos: false, restored: false };
      const statePath = join(context.experimental_paths.dataDir, "ducked.json");
      const state = await readState(statePath);
      if (!state) return { macos: true, restored: false };
      await rm(statePath, { force: true });
      await Promise.all([
        state.wasMuted ? null : volume("unmute", context.signal),
        state.paused && MEDIA_CONTROL ? run(MEDIA_CONTROL, ["play"], { timeout: 5000, signal: context.signal }) : null,
      ]);
      return { macos: true, restored: true };
    },
  },
});
