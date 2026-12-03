# Dictation Pause

While bb records dictation, the Mac you are dictating on goes quiet: its sound
is muted and whatever plays in Now Playing (Spotify, Music, a browser tab) is
paused. When the recording stops, both come back. A Mac that was already muted
stays muted, and only music this plugin paused starts again.

## How it works

- `app.tsx` mutes on the click on the mic button itself, then follows bb's
  "Cancel recording" button, so shortcuts and every window count too. If a
  click does not turn into a recording within 5 seconds, the sound comes back.
- `server.ts` sends `start`/`stop` to every connected machine through the
  plugin's host entry. The bb server can run anywhere, a Linux VPS included.
- `host.ts` acts only on a Mac whose keyboard or mouse was used in the last
  15 seconds, which is the Mac where recording was just started. It mutes the
  output with `osascript` and records what it changed in the plugin's data
  directory, so `stop` undoes exactly that. Machines that are not Macs answer
  "not a Mac" and are skipped from then on.
- To be instant, each Mac keeps one `osascript` running that takes commands on
  stdin (about 2 ms instead of 150 ms per call), and the server keeps every
  Mac's plugin worker alive, re-warming it every 2 minutes.

## Requirements

- bb daemon on each Mac (any enrolled machine).
- Pausing music needs `media-control` (`brew install media-control`); without
  it only the sound is muted.

No settings and no CLI command.
