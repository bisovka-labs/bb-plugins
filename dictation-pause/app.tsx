// Watches bb's composer for an active voice recording. While bb records, the
// composer shows a "Cancel recording" button; once recording stops it turns
// into "Cancel transcription" or disappears. That covers the mic button,
// keyboard shortcuts and every composer in the window.
//
// A click on the mic button starts the mute right away instead of waiting for
// the recorder to come up; if recording does not start after all (no mic
// permission, an error), the sound comes back.
import { useEffect } from "react";
import { definePluginApp, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./contract";

const RECORDING = 'button[aria-label="Cancel recording"]';
const MIC_BUTTON = 'button[aria-label="Start voice input"]';
// How long a mic click may take to turn into a recording.
const START_GRACE_MS = 5000;

function DictationPause() {
  const rpc = useRpc<typeof rpcContract>();

  useEffect(() => {
    // "start" has been sent and "stop" has not.
    let ducked = false;
    let recording = false;
    let frame = 0;
    let grace: ReturnType<typeof setTimeout> | undefined;
    const call = (method: "start" | "stop") =>
      rpc.call(method, null).catch((error: unknown) => console.warn(`[dictation-pause] ${method} failed`, error));
    const duck = (on: boolean) => {
      if (on === ducked) return;
      ducked = on;
      void call(on ? "start" : "stop");
    };

    const sync = () => {
      frame = 0;
      const now = document.querySelector(RECORDING) !== null;
      if (now === recording) return;
      recording = now;
      clearTimeout(grace);
      duck(now);
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || recording) return;
      if (!(event.target instanceof Element) || !event.target.closest(MIC_BUTTON)) return;
      duck(true);
      clearTimeout(grace);
      grace = setTimeout(() => {
        if (!recording) duck(false);
      }, START_GRACE_MS);
    };

    const observer = new MutationObserver(() => {
      frame ||= requestAnimationFrame(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-label"] });
    // Capture phase: runs before bb's own handler swaps the button out.
    document.addEventListener("click", onClick, true);
    sync();

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      cancelAnimationFrame(frame);
      clearTimeout(grace);
      duck(false);
    };
  }, [rpc]);

  return null;
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "dictation-pause", component: DictationPause });
});
