// "Claude Projects" in bb's navigation: the live claude.ai page in bb's own
// browser panel. claude.ai refuses iframes (X-Frame-Options), so the page
// itself is a bb Browser tab and this component only opens or refocuses it.
import { useCallback, useEffect, useRef } from "react";
import {
  definePluginApp,
  experimental_useAppPanel,
  experimental_usePanelTabs,
  useBbNavigate,
} from "@get-bb/plugin-sdk/app";
import { isClaudeUrl, PROJECTS_URL } from "./url";

// Outside bb Desktop a new tab needs a click, or the browser blocks it.
const isDesktopApp = () => "bbDesktop" in window;

function ProjectsPage() {
  const panel = experimental_useAppPanel();
  const navigate = useBbNavigate();
  const { tabs } = experimental_usePanelTabs();
  const existing = tabs.find(
    (tab) => tab.detail.kind === "browser" && isClaudeUrl(tab.detail.url),
  );
  const open = useCallback(() => {
    if (existing && panel.selectTab(existing.key)) return true;
    return navigate.openUrl(PROJECTS_URL);
  }, [existing, panel, navigate]);

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !isDesktopApp()) return;
    opened.current = open();
  }, [open]);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-5">
      <div className="mx-auto w-full max-w-md space-y-4 text-sm">
        <p>
          Projects is Claude&apos;s own page on claude.ai. In bb Desktop it opens
          in the browser panel; on a phone it opens in the browser or the Claude app.
        </p>
        <button
          type="button"
          onClick={open}
          className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {existing ? "Show Projects" : "Open Projects"}
        </button>
        <p className="text-muted-foreground">
          The first time, sign in to claude.ai in the panel. bb&apos;s browser keeps
          the session, separate from your other browsers.
        </p>
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.navPanel({
    id: "projects",
    title: "Claude Projects",
    icon: "FolderOpen",
    path: "projects",
    component: ProjectsPage,
  });
  app.commands.register({
    id: "open",
    title: "Claude Projects: open beside this page",
    run: ({ navigate, panel }) => {
      const existing = panel
        .getTabs()
        .tabs.find((tab) => tab.detail.kind === "browser" && isClaudeUrl(tab.detail.url));
      if (existing && panel.selectTab(existing.key)) return;
      navigate.openUrl(PROJECTS_URL);
    },
  });
});
