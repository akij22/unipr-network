import { labs } from "../content/labs";
import { expect, it } from "vitest";
import { createSession } from "./session";
import { fixture } from "../../tests/fixtures/networks";
import { memoryJournal } from "../../tests/helpers/memory-journal";
import type { SessionCommand, Projection } from "./messages";
function harness() {
  const session = createSession(fixture("routed"), 1, memoryJournal());
  let id = 0;
  return {
    session,
    send: (command: SessionCommand, op: string | null = "op") =>
      session.handle({
        requestId: ++id,
        revision: 1,
        operationId: op,
        command,
      }),
  };
}
it("restores complete observed state without rerunning the engine", async () => {
  const h = harness();
  await h.send({
    type: "start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
  });
  const snapshots: Projection[] = [];
  for (let n = 0; n < 200; n++) {
    const r = await h.send({ type: "next" });
    expect(r.ok).toBe(true);
    if (!r.ok) break;
    snapshots.push(r.value);
    if (r.value.status !== "active") break;
  }
  expect(snapshots.at(-1)?.status).toBe("completed");
  expect(snapshots[0].total).toBeNull();
  const target = snapshots.find((s) => Object.keys(s.state.arp).length > 0)!;
  const rewind = await h.send({ type: "seek", index: target.cursor });
  expect(rewind.ok && rewind.value.state).toEqual(target.state);
  expect(
    await h.send(
      {
        type: "start",
        operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
      },
      "new",
    ),
  ).toMatchObject({ ok: false, issue: { code: "HISTORY_NOT_AT_FRONTIER" } });
  const replay = await h.send({ type: "next" });
  expect(replay.ok && replay.value.event).toEqual(
    snapshots[target.cursor].event,
  );
});
it("rejects stale revisions and duplicate requests", async () => {
  const h = harness();
  await h.send({ type: "reset" }, null);
  expect(
    await h.session.handle({
      requestId: 1,
      revision: 1,
      operationId: null,
      command: { type: "reset" },
    }),
  ).toMatchObject({ ok: false, issue: { code: "STALE_REQUEST" } });
  expect(
    await h.session.handle({
      requestId: 2,
      revision: 0,
      operationId: null,
      command: { type: "reset" },
    }),
  ).toMatchObject({ ok: false, issue: { code: "STALE_REVISION" } });
});
it("stops safely when the journal cannot be written", async () => {
  const journal = memoryJournal();
  journal.append = async () => {
    throw new Error("quota");
  };
  const session = createSession(fixture("lan"), 1, journal);
  await session.handle({
    requestId: 1,
    revision: 1,
    operationId: "x",
    command: {
      type: "start",
      operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
    },
  });
  const result = await session.handle({
    requestId: 2,
    revision: 1,
    operationId: "x",
    command: { type: "next" },
  });
  expect(result).toMatchObject({
    ok: true,
    value: { status: "resource-error", frontier: 0 },
  });
});
it("restores an explicitly unassigned DHCP client while replaying a second acquisition", async () => {
  const session = createSession(fixture("dhcp"), 1, memoryJournal());
  let id = 0,
    op = "first";
  const send = (command: SessionCommand) =>
    session.handle({ requestId: ++id, revision: 1, operationId: op, command });
  for (let run = 0; run < 2; run++) {
    await send({ type: "start", operation: { kind: "dhcp", hostId: "a" } });
    for (let i = 0; i < 100; i++) {
      const r = await send({ type: "next" });
      if (r.ok && r.value.status !== "active") break;
    }
    if (run === 0) op = "second";
  }
  const restored = await send({ type: "seek", index: 1 });
  expect(restored.ok && restored.value.state.dhcpClients.a).toBeNull();
});
it("does not let a delayed start replace a newer loaded network", async () => {
  const journal = memoryJournal(),
    original = journal.initialize;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  journal.initialize = async (id, state) => {
    if (id === "old") await gate;
    await original(id, state);
  };
  const session = createSession(fixture("lan"), 1, journal);
  const old = session.handle({
    requestId: 1,
    revision: 1,
    operationId: "old",
    command: {
      type: "start",
      operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
    },
  });
  await Promise.resolve();
  await session.handle({
    requestId: 2,
    revision: 2,
    operationId: null,
    command: { type: "load", network: fixture("routed") },
  });
  release();
  expect(await old).toMatchObject({
    ok: false,
    issue: { code: "STALE_REVISION" },
  });
  const fresh = await session.handle({
    requestId: 3,
    revision: 2,
    operationId: "new",
    command: {
      type: "start",
      operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
    },
  });
  expect(fresh).toMatchObject({
    ok: true,
    value: { operationId: "new", status: "active" },
  });
});

it("follows the Switched LAN brief through ARP, switch learning and a cached ping", async () => {
  const lab = labs.find((entry) => entry.id === "switched-lan")!;
  if (lab.kind !== "preset") throw new Error("Expected a preset");
  expect(lab.steps.join(" ")).toContain("192.168.1.20");
  const session = createSession(lab.network, 1, memoryJournal());
  let requestId = 0;
  async function ping(operationId: string) {
    const send = (command: SessionCommand) =>
      session.handle({ requestId: ++requestId, revision: 1, operationId, command });
    const operation = { kind: "ping", sourceId: "host-1", destination: "192.168.1.20" } as const;
    expect(await send({ type: "start", operation })).toMatchObject({ ok: true });
    const events = [];
    for (let i = 0; i < 100; i++) {
      const result = await send({ type: "next" });
      if (!result.ok) throw new Error(result.issue.code);
      events.push(result.value.event?.kind);
      if (result.value.status !== "active") {
        expect(result.value.status).toBe("completed");
        return { events, state: result.value.state };
      }
    }
    throw new Error("Ping did not complete");
  }
  const first = await ping("first");
  expect(first.events).toContain("arp.request");
  expect(first.events).toContain("icmp.echoReply");
  expect(first.state.arp["host-1/eth0/192.168.1.20"]).toBe("02:00:00:00:00:02");
  expect(first.state.mac).toEqual({
    "switch-1/02:00:00:00:00:01": "p1",
    "switch-1/02:00:00:00:00:02": "p2",
  });
  expect((await ping("repeat")).events).not.toContain("arp.request");
});

it("bounds verification work without using the live journal or changing the active operation", async () => {
  const lab = labs.find((entry) => entry.id === "missing-default-gateway")!;
  if (lab.kind !== "challenge") throw new Error("Expected a challenge");
  const journal = memoryJournal();
  const session = createSession(lab.network, 1, journal, 1);
  const identity = { revision: 1, operationId: "manual" };
  await session.handle({
    ...identity,
    requestId: 1,
    command: {
      type: "start",
      operation: {
        kind: "ping",
        sourceId: "host-1",
        destination: "192.168.1.1",
      },
    },
  });
  const before = await journal.read("manual", 0, 100);
  const command = {
    type: "verify",
    labId: lab.id,
    network: lab.network,
    verification: lab.verification,
  } as const;
  expect(
    await session.handle({ ...identity, requestId: 2, command }),
  ).toMatchObject({
    ok: true,
    value: { kind: "resource", message: expect.stringMatching(/limit/i) },
  });
  expect(await journal.read("manual", 0, 100)).toEqual(before);
  expect(
    await session.handle({
      ...identity,
      requestId: 3,
      command,
      operationId: "stale",
    }),
  ).toMatchObject({ ok: false, issue: { code: "STALE_OPERATION" } });
  expect(
    await session.handle({
      ...identity,
      requestId: 4,
      command: { type: "next" },
    }),
  ).toMatchObject({
    ok: true,
    value: { cursor: 1, operationId: "manual", status: "active" },
  });
});
