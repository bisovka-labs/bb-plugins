export const PROJECTS_URL = "https://claude.ai/code/projects/browse";

/** A tab already on claude.ai (a project, a thread, the sign-in page) is reused. */
export function isClaudeUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname === "claude.ai";
  } catch {
    return false;
  }
}
