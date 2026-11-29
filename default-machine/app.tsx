// Puts every fresh new-thread draft on the preferred machine for its project,
// once per draft and project, through the same path the machine picker uses.
// A machine picked by hand afterwards stays picked.
import { useEffect, useRef } from "react";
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
  const applied = useRef(new Set<string>());
  const machines = typeof values?.machine === "string" ? values.machine : "";

  useEffect(() => {
    applied.current.clear();
  }, [machines]);

  useEffect(() => {
    if (!machines.trim()) return;
    for (const composer of composers) {
      if (composer.scope.kind !== "new-thread") continue;
      const selection = composer.selection;
      const projectId = selection?.projectId;
      if (!selection || !projectId) continue;
      const mark = `${composer.key}:${projectId}`;
      if (applied.current.has(mark)) continue;
      applied.current.add(mark);
      const current = hostOf(selection);
      rpc
        .call("target", { projectId })
        .then(({ hostId }) => {
          if (!hostId || hostId === current) return;
          return composer.setSelection({
            environment: { type: "host", hostId, workspace: { type: "unmanaged", path: null } },
          });
        })
        .catch((error: unknown) => console.warn("[default-machine] could not select the machine", error));
    }
  }, [composers, machines, rpc]);

  return null;
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "default-machine", component: DefaultMachine });
});
