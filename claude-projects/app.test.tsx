// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { isClaudeUrl, PROJECTS_URL } from "./url";

const app = await loadPluginApp(() => import("./app"));
const page = app.navPanels[0]!;

afterEach(() => {
  delete (window as { bbDesktop?: unknown }).bbDesktop;
});

it("opens Projects by itself once in bb Desktop", () => {
  (window as { bbDesktop?: unknown }).bbDesktop = {};
  const openUrl = vi.fn(() => true);
  const slot = renderSlot(page, { subPath: "" }, { openUrl });
  expect(openUrl.mock.calls).toEqual([[PROJECTS_URL]]);
  slot.lifecycle.unmount();
});

it("waits for a click in a web or mobile browser", () => {
  const openUrl = vi.fn(() => true);
  const slot = renderSlot(page, { subPath: "" }, { openUrl });
  expect(openUrl).not.toHaveBeenCalled();
  slot.getByText("Open Projects").click();
  expect(openUrl).toHaveBeenCalledOnce();
  slot.lifecycle.unmount();
});

it("returns to a claude.ai tab that is already open", () => {
  (window as { bbDesktop?: unknown }).bbDesktop = {};
  const openUrl = vi.fn(() => true);
  const selectTab = vi.fn(() => true);
  const slot = renderSlot(page, { subPath: "" }, {
    openUrl,
    experimental_panel: { selectTab },
    experimental_panelTabs: {
      open: true,
      selectedKey: null,
      tabs: [{
        key: "b1", title: "Claude", status: null, closable: true,
        detail: { kind: "browser", url: "https://claude.ai/code/projects/x" },
      }],
    },
  } as never);
  expect(selectTab).toHaveBeenCalledWith("b1");
  expect(openUrl).not.toHaveBeenCalled();
  slot.lifecycle.unmount();
});

it("matches only claude.ai itself", () => {
  expect(isClaudeUrl("https://claude.ai/login?x=1")).toBe(true);
  expect(isClaudeUrl("https://claude.ai.evil.test/")).toBe(false);
  expect(isClaudeUrl("about:blank")).toBe(false);
});
