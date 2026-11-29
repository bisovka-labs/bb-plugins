---
name: default-machine
description: Explains and configures the Default Machine plugin, which makes new bb threads start on a chosen machine instead of the bb server's machine. Use when new threads open on the wrong machine or with an empty environment.
---

# Default Machine

New-thread drafts start on the machine named in the plugin's `machine`
setting. It is applied once per draft and project, so a machine the user picks
by hand stays picked.

- Show the setting: `bb plugin config default-machine`
- Change it: `bb plugin config default-machine set machine "<name or id>"`
  (names and ids from `bb machine list`)
- Turn it off: `bb plugin config default-machine unset machine`

An open bb window picks up a changed setting on its next reload.
