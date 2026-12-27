---
name: claude-projects
description: Claude Projects (claude.ai coordinator and threads) from bb, through the claude-projects plugin. Use when the user asks to open, read or hand work to a Claude Project, or why it does not open in bb.
---

# Claude Projects in bb

The plugin adds the **Claude Projects** sidebar page and a palette command. Both open
`https://claude.ai/code/projects/browse` in bb Desktop's browser panel. It has no CLI,
settings or data of its own.

- These are not `bb project`s, and their threads are not bb threads: `bb thread` cannot see them.
- There is no public API, and the Claude Code CLI cannot open them. To read or message a
  project, drive the page in a browser where the user is signed in. Never copy the
  claude.ai session cookie into a script or an MCP server.
- Messages, new projects and threads spend the user's Claude plan, and threads can push
  branches and open pull requests: do these only when the user asks.
- Sign-in page instead of projects: the user signs in once in bb's browser panel.
- Page opens in an external browser: bb's link preference is set to external.
- Docs: https://code.claude.com/docs/en/claude-projects
