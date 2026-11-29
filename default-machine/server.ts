// Default Machine: which machine the new-thread composer starts on.
//
// bb starts a new thread on the machine whose app you are in, and otherwise
// (a phone, a browser, another computer) on the machine that runs the bb
// server. Once the server lives on a box without your checkouts, every new
// thread opens on it with no environment. This plugin keeps one machine,
// chosen in its settings, as the starting point instead.
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const rpcContract = defineRpcContract({
  target: {
    input: z.null(),
    /** The configured machine's id, or null when the setting is empty or matches no machine. */
    output: z.object({ hostId: z.string().nullable() }),
  },
});

export default function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    machine: {
      type: "string",
      label: "Machine",
      description:
        "Name or id of the machine new threads start on (as in `bb machine list`). Empty keeps bb's own default.",
      default: "",
    },
  });

  bb.rpc.register(rpcContract, {
    target: async () => {
      const wanted = (await settings.get()).machine.trim();
      if (!wanted) return { hostId: null };
      const hosts = await bb.sdk.hosts.list();
      const byId = hosts.find((h) => h.id === wanted);
      const byName = hosts.filter((h) => h.name === wanted);
      const host = byId ?? (byName.length === 1 ? byName[0] : undefined);
      return { hostId: host?.id ?? null };
    },
  });
}
