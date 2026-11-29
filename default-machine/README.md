# Default Machine

New threads start on your preferred machine instead of the machine that runs
the bb server.

bb's new-thread composer starts on the machine whose app you are in, and
otherwise on the server's machine. After the server moves to a host without
your checkouts, a thread started from a phone or a browser opens there with
no environment. This plugin takes an ordered list of machines and, in each
new-thread draft, selects the first one that is connected and has a checkout
of the project. It does so once per draft and project, through the composer's
own picker path, so a machine picked by hand afterwards stays picked.

## Settings

| Key | Meaning |
|---|---|
| `machine` | Machine names or ids from `bb machine list`, comma-separated, in priority order. Empty: bb's default. |

```sh
bb plugin config default-machine set machine "<first machine>, <fallback machine>"
```

## Install

```sh
bb plugin install ./default-machine --yes
```

## Test

```sh
node --test pick.test.ts
```
