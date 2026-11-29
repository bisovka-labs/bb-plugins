---
name: default-machine
description: Explains and configures the Default Machine plugin, which makes new bb threads start on a preferred machine instead of the bb server's machine. Use when new threads open on the wrong machine or with an empty environment.
---

# Default Machine

The plugin's `machine` setting is an ordered, comma-separated list of machine
names or ids. Each new-thread draft starts on the first listed machine that is
connected and has a checkout of the project. It is applied once per draft and
project, so a machine the user picks by hand stays picked.

- Show the setting: `bb plugin config default-machine`
- Change it: `bb plugin config default-machine set machine "<first>, <fallback>"`
  (names and ids from `bb machine list`)
- Turn it off: `bb plugin config default-machine unset machine`
- A project gets a checkout on a machine with
  `bb project source add <projectId> --machine <machine> --path <dir>`.

An open bb window picks up a changed setting on its next render; reload the
page if a draft was already set up.
