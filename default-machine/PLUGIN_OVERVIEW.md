Start new threads on the machine that has your checkouts, even when the bb
server runs somewhere else.

## What you get

bb opens a new thread on the machine whose app you are in. From a phone, a
browser or another computer it falls back to the machine that runs the bb
server. When the server lives on a box without your projects, every new
thread starts there with an empty environment.

Default Machine picks one machine, set in its settings, for every new thread
instead. The machine picker still works: choose another machine and it stays
chosen for that draft.

## Setup

Set **Machine** to a machine name or id from `bb machine list`. Empty keeps
bb's own behaviour.
