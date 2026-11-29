# Default Machine

New threads start on a chosen machine instead of the machine that runs the bb
server.

bb's new-thread composer starts on the machine whose app you are in, and
otherwise on the server's machine. After the server moves to a host without
your checkouts, a thread started from a phone or a browser opens there with
no environment. This plugin selects the configured machine in each new-thread
draft once, through the composer's own picker path, so a machine picked by
hand afterwards stays picked.

## Settings

| Key | Meaning |
|---|---|
| `machine` | Machine name or id from `bb machine list`. Empty: bb's default. |

```sh
bb plugin config default-machine set machine "<machine name>"
```

## Install

```sh
bb plugin install ./default-machine --yes
```
