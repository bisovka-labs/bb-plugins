// Default Machine: which machine the new-thread composer starts on.
//
// bb starts a new thread on the machine whose app you are in, and otherwise
// (a phone, a browser, another computer) on the machine that runs the bb
// server. Once the server lives on a box without your checkouts, every new
// thread opens on it with no environment. This plugin takes an ordered list
// of machines from its settings and starts each new thread on the first one
// that is connected and has a checkout of the project.
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const rpcContract = defineRpcContract({
  target: {
    input: z.object({ projectId: z.string() }),
    /** The machine to start on, or null to leave bb's own choice alone. */
    output: z.object({ hostId: z.string().nullable() }),
  },
});

/** Splits the setting into machine names or ids, in priority order. */
export function parseMachines(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type HostRef = { id: string; name: string; status: string };

/** First listed machine that is connected and holds a checkout of the project. */
export function pickHost(wanted: string[], hosts: HostRef[], sourceHostIds: Set<string>): string | null {
  for (const entry of wanted) {
    const byId = hosts.find((h) => h.id === entry);
    const byName = hosts.filter((h) => h.name === entry);
    const host = byId ?? (byName.length === 1 ? byName[0] : undefined);
    if (host && host.status === "connected" && sourceHostIds.has(host.id)) return host.id;
  }
  return null;
}

export default function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    machine: {
      type: "string",
      label: "Machines",
      description:
        "Machine names or ids from `bb machine list`, comma-separated, in priority order. A new thread starts on the first one that is connected and has the project. Empty keeps bb's own default.",
      default: "",
    },
  });

  bb.rpc.register(rpcContract, {
    target: async ({ projectId }) => {
      const wanted = parseMachines((await settings.get()).machine);
      if (wanted.length === 0) return { hostId: null };
      const [hosts, project] = await Promise.all([bb.sdk.hosts.list(), bb.sdk.projects.get({ projectId })]);
      const sourceHostIds = new Set(project.sources.map((s) => s.hostId).filter((id): id is string => Boolean(id)));
      return { hostId: pickHost(wanted, hosts, sourceHostIds) };
    },
  });
}
