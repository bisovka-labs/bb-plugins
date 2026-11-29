import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMachines, pickHost } from "./server.ts";

const hosts = [
  { id: "host_a", name: "server-box", status: "connected" },
  { id: "host_b", name: "Desk Mac", status: "connected" },
  { id: "host_c", name: "Laptop", status: "disconnected" },
];

test("parses a comma or newline separated list", () => {
  assert.deepEqual(parseMachines(" server-box, Desk Mac\nhost_c ,, "), ["server-box", "Desk Mac", "host_c"]);
  assert.deepEqual(parseMachines(""), []);
});

test("takes the first listed machine that has the project", () => {
  const wanted = ["server-box", "Desk Mac"];
  assert.equal(pickHost(wanted, hosts, new Set(["host_a", "host_b"])), "host_a");
  assert.equal(pickHost(wanted, hosts, new Set(["host_b"])), "host_b");
});

test("skips disconnected and unknown machines", () => {
  assert.equal(pickHost(["Laptop", "nope", "host_b"], hosts, new Set(["host_b", "host_c"])), "host_b");
});

test("returns null when no listed machine has the project", () => {
  assert.equal(pickHost(["server-box"], hosts, new Set(["host_b"])), null);
});
