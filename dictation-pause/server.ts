// bb-plugin-dictation-pause: while bb records dictation, the Mac you dictate on
// goes quiet (sound muted, music paused); when recording stops, both come back.
//
// The bb server may run anywhere (a Linux VPS included), so the work happens
// in host.ts on each connected machine. The composer does not say which
// machine it is on, so start goes to every connected Mac and host.ts acts only
// where the keyboard or mouse was just used.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract, rpcContract } from "./contract.js";

export { rpcContract };

// The click or shortcut that starts recording reaches host.ts well within this.
const IDLE_WINDOW_MS = 15_000;
const CALL_TIMEOUT_MS = 10_000;

export default function plugin(bb: BbPluginApi) {
  const host = bb.hosts.experimental_client({ contract: hostContract });
  // Machines that answered "not a Mac"; cleared on reload.
  const notMac = new Set<string>();
  // Start and stop can arrive back to back; handle them in order.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>) => {
    const next = queue.then(task, task);
    queue = next.catch(() => {});
    return next;
  };

  async function eachMac<T extends { macos: boolean }>(call: (hostId: string) => Promise<T>) {
    const hosts = await bb.sdk.hosts.list();
    const targets = hosts.filter((h) => h.status === "connected" && !notMac.has(h.id));
    const results = await Promise.allSettled(targets.map((h) => call(h.id)));
    return results.flatMap((result, index) => {
      const { id, name } = targets[index];
      if (result.status === "rejected") {
        bb.log.warn(`${name}: ${String(result.reason)}`);
        return [];
      }
      if (!result.value.macos) notMac.add(id);
      return [{ name, value: result.value }];
    });
  }

  const options = (hostId: string) => ({ hostId, signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });

  bb.rpc.register(rpcContract, {
    start: () =>
      serial(async () => {
        const results = await eachMac((hostId) => host.call("duck", { idleWindowMs: IDLE_WINDOW_MS }, options(hostId)));
        const ducked = results.filter((r) => r.value.ducked).map((r) => r.name);
        if (ducked.length > 0) bb.log.info(`muted for dictation: ${ducked.join(", ")}`);
        return { ducked };
      }),
    stop: () =>
      serial(async () => {
        const results = await eachMac((hostId) => host.call("restore", {}, options(hostId)));
        const restored = results.filter((r) => r.value.restored).map((r) => r.name);
        if (restored.length > 0) bb.log.info(`sound back after dictation: ${restored.join(", ")}`);
        return { restored };
      }),
  });
}
