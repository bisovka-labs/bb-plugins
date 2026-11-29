// Puts every fresh new-thread draft on the configured machine, once per
// draft and project, through the same path the machine picker uses. A
// machine picked by hand afterwards stays picked.
import { useEffect, useRef, useState } from "react";
import { definePluginApp, useComposers, useRpc, useSettings } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

type Selection = NonNullable<ReturnType<typeof useComposers>[number]["selection"]>;

function hostOf(selection: Selection): string | undefined {
  const env = selection.environment;
  return env && env.type === "host" ? env.hostId : undefined;
}

function DefaultMachine() {
  const rpc = useRpc<typeof rpcContract>();
  const { values } = useSettings();
  const composers = useComposers();
  const [hostId, setHostId] = useState<string | null>(null);
  const applied = useRef(new Set<string>());

  const machine = typeof values?.machine === "string" ? values.machine : "";
  useEffect(() => {
    let live = true;
    rpc.call("target", null).then(
      (r) => live && setHostId(r.hostId),
      () => live && setHostId(null),
    );
    return () => {
      live = false;
    };
  }, [rpc, machine]);

  useEffect(() => {
    if (!hostId) return;
    for (const composer of composers) {
      if (composer.scope.kind !== "new-thread") continue;
      const selection = composer.selection;
      if (!selection?.projectId) continue;
      const mark = `${composer.key}:${selection.projectId}`;
      if (applied.current.has(mark)) continue;
      applied.current.add(mark);
      if (hostOf(selection) === hostId) continue;
      composer
        .setSelection({
          environment: { type: "host", hostId, workspace: { type: "unmanaged", path: null } },
        })
        .catch((error: unknown) => console.warn("[default-machine] could not select the machine", error));
    }
  }, [composers, hostId]);

  return null;
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "default-machine", component: DefaultMachine });
});
