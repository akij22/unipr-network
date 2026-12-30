import type { ProgressStorage } from "../storage/progress";
import { labs } from "../content/labs";
import { fail, issue, ok } from "../domain/types";
import type { DocumentRepository } from "../storage/documents";
import { expect, it, vi } from "vitest";
import { createAppController, emptyDocument } from "./controller";
import { createSession } from "../runtime/session";
import { memoryJournal } from "../../tests/helpers/memory-journal";
import { fixture } from "../../tests/fixtures/networks";
function make(
  repository?: DocumentRepository,
  getProgressStorage?: () => ProgressStorage,
) {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  return createAppController(
    { request: (r) => session.handle(r), dispose() {} },
    repository ? async () => repository : undefined,
    getProgressStorage,
  );
}
it("adds five device types and preserves network state through visual edits", async () => {
  const app = make();
  for (const kind of ["host", "router", "switch", "bridge", "hub"] as const)
    await app.dispatch({ type: "device.add", kind });
  expect(app.getSnapshot().document.network.devices).toHaveLength(5);
  const revision = app.getSnapshot().projection.revision,
    mac = app.getSnapshot().document.network.devices[0].ports[0].mac;
  await app.dispatch({ type: "device.move", id: "host-1", x: 4, z: 2 });
  await app.dispatch({ type: "device.rename", id: "host-1", name: "My host" });
  expect(app.getSnapshot().projection.revision).toBe(revision);
  expect(app.getSnapshot().document.network.devices[0].ports[0].mac).toBe(mac);
});
it("leaves the inspector closed when adding the first device", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  expect(app.getSnapshot().selection).toBeNull();
  expect(app.getSnapshot().document.network.devices.map((d) => d.id)).toEqual(["host-1"]);
});
it("clears an explicitly selected device when adding another device", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  await app.dispatch({ type: "selection.set", selection: { kind: "device", id: "host-1" } });
  expect(app.getSnapshot().selection).toEqual({ kind: "device", id: "host-1" });
  const first = structuredClone(app.getSnapshot().document.network.devices[0]);
  await app.dispatch({ type: "device.add", kind: "switch" });
  expect(app.getSnapshot().selection).toBeNull();
  expect(app.getSnapshot().document.network.devices).toHaveLength(2);
  expect(app.getSnapshot().document.network.devices[0]).toEqual(first);
  expect(app.getSnapshot().document.network.devices[1].id).toBe("switch-1");
});
it("creates a cable using two explicit port selections", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  await app.dispatch({ type: "device.add", kind: "switch" });
  await app.dispatch({ type: "connection.start" });
  await app.dispatch({
    type: "connection.choosePort",
    port: { deviceId: "host-1", portId: "eth0" },
  });
  await app.dispatch({
    type: "connection.choosePort",
    port: { deviceId: "switch-1", portId: "p1" },
  });
  expect(app.getSnapshot().document.network.links).toHaveLength(1);
  expect(app.getSnapshot().connection).toBeNull();
});
it("turning off tutorial does not assign or erase network parameters", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  await app.dispatch({ type: "tutorial.set", enabled: false });
  expect(
    app.getSnapshot().document.network.devices[0].ports[0].address,
  ).toBeNull();
});
it("runs a ping with the same historical projection in every view", async () => {
  const app = make();
  await app.dispatch({ type: "config.apply", network: fixture("lan") });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
  });
  expect(app.getSnapshot().projection.status).toBe("active");
  for (
    let n = 0;
    n < 100 && app.getSnapshot().projection.status === "active";
    n++
  )
    await app.dispatch({ type: "simulation.next" });
  expect(app.getSnapshot().projection.status).toBe("completed");
  const frontier = app.getSnapshot().projection.frontier;
  await app.dispatch({ type: "simulation.previous" });
  expect(app.getSnapshot().projection.cursor).toBe(frontier - 1);
  await app.dispatch({ type: "simulation.reset" });
  expect(app.getSnapshot().projection.state.arp).toEqual({});
});
it("does not expose or advance an old projection when loading an edited network fails", async () => {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  let refuse = false,
    starts = 0;
  const app = createAppController({
    request: async (r) => {
      if (r.command.type === "load" && refuse)
        return {
          ok: false as const,
          issue: {
            code: "WORKER_FAILURE",
            category: "resource" as const,
            deviceIds: [],
            linkIds: [],
            params: {},
          },
        };
      if (r.command.type === "start") starts++;
      return session.handle(r);
    },
    dispose() {},
  });
  await app.dispatch({ type: "config.apply", network: fixture("lan") });
  refuse = true;
  await app.dispatch({ type: "config.apply", network: fixture("routed") });
  expect(app.getSnapshot()).toMatchObject({ runtimeReady: false, dirty: true });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
  });
  expect(starts).toBe(0);
  refuse = false;
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
  });
  expect(app.getSnapshot()).toMatchObject({
    runtimeReady: true,
    projection: { status: "active" },
  });
});
it("preserves learned state and history when an unchanged configuration is applied after a visual rename", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  const document = app.getSnapshot().document;
  const n = fixture("lan");
  await app.dispatch({ type: "config.apply", network: n });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
  });
  while (app.getSnapshot().projection.status === "active")
    await app.dispatch({ type: "simulation.next" });
  const before = app.getSnapshot().projection;
  await app.dispatch({
    type: "device.rename",
    id: document.network.devices[0].id,
    name: "Renamed",
  });
  await app.dispatch({ type: "config.apply", network: structuredClone(n) });
  expect(app.getSnapshot().projection).toEqual(before);
  const invalid = structuredClone(n);
  invalid.devices[1].ports[0].address = { ip: "192.168.1.0", prefix: 24 };
  await app.dispatch({ type: "config.apply", network: invalid });
  expect(app.getSnapshot().issue?.code).toBe("INVALID_ENDPOINT_ADDRESS");
  await app.dispatch({ type: "config.apply", network: structuredClone(n) });
  expect(app.getSnapshot().issue).toBeNull();
});
it("ignores a delayed advancement response after cancellation in the same revision", async () => {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  let release!: () => void,
    hold = false;
  const app = createAppController({
    request: async (r) => {
      const result = await session.handle(r);
      if (hold && r.command.type === "next")
        await new Promise<void>((resolve) => (release = resolve));
      return result;
    },
    dispose() {},
  });
  await app.dispatch({ type: "config.apply", network: fixture("lan") });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
  });
  hold = true;
  const pending = app.dispatch({ type: "simulation.next" });
  for (let i = 0; i < 10 && !release; i++) await Promise.resolve();
  await app.dispatch({ type: "simulation.cancel" });
  expect(app.getSnapshot().projection.status).toBe("idle");
  release();
  await pending;
  expect(app.getSnapshot().projection).toMatchObject({
    status: "idle",
    cursor: 0,
    frontier: 0,
  });
});
it("does not revive an old playback loop after cancel and restart while its response was pending", async () => {
  vi.useFakeTimers();
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  let release!: () => void,
    holdNext = true;
  const app = createAppController({
    request: async (r) => {
      const result = await session.handle(r);
      if (holdNext && r.command.type === "next") {
        holdNext = false;
        await new Promise<void>((resolve) => (release = resolve));
      }
      return result;
    },
    dispose() {},
  });
  try {
    await app.dispatch({ type: "config.apply", network: fixture("lan") });
    await app.dispatch({
      type: "simulation.start",
      operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
    });
    await app.dispatch({ type: "simulation.play", enabled: true });
    for (let i = 0; i < 20 && !release; i++) await Promise.resolve();
    await app.dispatch({ type: "simulation.cancel" });
    await app.dispatch({
      type: "simulation.start",
      operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
    });
    await app.dispatch({ type: "simulation.play", enabled: true });
    await vi.advanceTimersByTimeAsync(10);
    expect(app.getSnapshot().projection.cursor).toBe(1);
    release();
    await vi.advanceTimersByTimeAsync(750);
    expect(app.getSnapshot().projection.cursor).toBe(2);
  } finally {
    app.dispose();
    vi.useRealTimers();
  }
});
it("withholds observations and retries the retained network if reopening fails at the worker load", async () => {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  let refuse = false;
  const loaded = emptyDocument();
  loaded.network = fixture("routed");
  loaded.layout = Object.fromEntries(
    loaded.network.devices.map((d, i) => [
      d.id,
      { name: d.id, x: i * 3, z: 0 },
    ]),
  );
  const app = createAppController(
    {
      request: (r) =>
        refuse && r.command.type === "load"
          ? Promise.resolve({
              ok: false as const,
              issue: {
                code: "WORKER_FAILURE",
                category: "resource" as const,
                deviceIds: [],
                linkIds: [],
                params: {},
              },
            })
          : session.handle(r),
      dispose() {},
    },
    async () => ({
      list: async () => [],
      load: async () => ({ ok: true as const, value: loaded }),
      save: async () => ({ ok: true as const, value: loaded.id }),
    }),
  );
  const current = fixture("lan");
  await app.dispatch({ type: "config.apply", network: current });
  refuse = true;
  await app.dispatch({
    type: "document.open",
    id: loaded.id,
    discardChanges: true,
  });
  expect(app.getSnapshot().document.network).toEqual(current);
  expect(app.getSnapshot().runtimeReady).toBe(false);
  refuse = false;
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" },
  });
  expect(app.getSnapshot()).toMatchObject({
    runtimeReady: true,
    projection: { status: "active" },
  });
});

it("automatically connects physical endpoints with one revision and resets learned history", async () => {
  const app = make();
  const network = fixture("pat");
  network.links = network.links.filter((link) => link.id !== "l4");
  await app.dispatch({ type: "config.apply", network });
  await app.dispatch({ type: "simulation.start", operation: { kind: "ping", sourceId: "a", destination: "192.168.1.11" } });
  while (app.getSnapshot().projection.status === "active")
    await app.dispatch({ type: "simulation.next" });
  await app.dispatch({ type: "simulation.previous" });
  expect(app.getSnapshot().projection.frontier).toBeGreaterThan(0);
  expect(app.getSnapshot().projection.state.arp).not.toEqual({});
  await app.dispatch({ type: "connection.start" });
  const before = structuredClone(app.getSnapshot());
  await app.dispatch({ type: "connection.connectDevices", sourceId: "r1", targetId: "remote" });
  const after = app.getSnapshot();
  expect(after.issue).toBeNull();
  expect(after.connection).toBeNull();
  expect(after.document.network.devices).toEqual(before.document.network.devices);
  expect(after.document.network.links.slice(0, -1)).toEqual(before.document.network.links);
  const cable = after.document.network.links.at(-1)!;
  expect(cable.ends).toEqual([{ deviceId: "r1", portId: "eth1" }, { deviceId: "remote", portId: "eth0" }]);
  expect(cable.id).toBeTruthy();
  expect(before.document.network.links.some((link) => link.id === cable.id)).toBe(false);
  expect(after.projection).toMatchObject({ revision: before.projection.revision + 1, cursor: 0, frontier: 0, operationId: null, status: "idle" });
  expect(after.projection.state.arp).toEqual({});
  expect(after).toMatchObject({ dirty: true, runtimeReady: true, playing: false });
});
it.each([
  ["missing", "s1", "PORT_NOT_FOUND"],
  ["s1", "missing", "PORT_NOT_FOUND"],
  ["s1", "s1", "SELF_CONNECTION"],
  ["a", "s1", "PORT_OCCUPIED"],
  ["s1", "b", "PORT_OCCUPIED"],
])("rejects automatic connection %s to %s without changing configuration or history", async (sourceId, targetId, code) => {
  const app = make();
  await app.dispatch({ type: "config.apply", network: fixture("lan") });
  await app.dispatch({ type: "simulation.start", operation: { kind: "ping", sourceId: "a", destination: "192.168.1.20" } });
  await app.dispatch({ type: "simulation.next" });
  await app.dispatch({ type: "connection.start" });
  await app.dispatch({ type: "connection.choosePort", port: { deviceId: "s1", portId: "p3" } });
  const before = app.getSnapshot();
  await app.dispatch({ type: "connection.connectDevices", sourceId, targetId });
  expect(app.getSnapshot().issue).toMatchObject({ code, category: "input" });
  expect(app.getSnapshot()).toEqual({ ...before, issue: app.getSnapshot().issue });
  expect(app.getSnapshot().document).toBe(before.document);
  expect(app.getSnapshot().projection).toBe(before.projection);
});
it("connects unconfigured devices without assigning IP settings or requiring connection mode", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  await app.dispatch({ type: "device.add", kind: "switch" });
  const devices = structuredClone(app.getSnapshot().document.network.devices);
  await app.dispatch({ type: "connection.connectDevices", sourceId: "host-1", targetId: "switch-1" });
  expect(app.getSnapshot().document.network.devices).toEqual(devices);
  expect(app.getSnapshot().document.network.links).toHaveLength(1);
  expect(app.getSnapshot().issue).toBeNull();
});

it("preserves pending endpoint selection when automatic cable configuration is rejected", async () => {
  const app = make();
  const network = fixture("router31");
  network.links = [];
  await app.dispatch({ type: "config.apply", network });
  await app.dispatch({ type: "device.add", kind: "switch" });
  await app.dispatch({ type: "connection.start" });
  await app.dispatch({
    type: "connection.choosePort",
    port: { deviceId: "switch-1", portId: "p1" },
  });
  const before = app.getSnapshot();
  await app.dispatch({
    type: "connection.connectDevices", sourceId: "r1", targetId: "switch-1",
  });
  expect(app.getSnapshot().issue?.code).toBe("UNSUPPORTED_31_LINK");
  expect(app.getSnapshot()).toEqual({ ...before, issue: app.getSnapshot().issue });
});

it("rejects invalid ping input synchronously without toggling busy or re-emitting duplicate errors", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "host" });
  const events: Array<{ busy: boolean; issue: string | null }> = [];
  const unsubscribe = app.subscribe(() => {
    const snap = app.getSnapshot();
    events.push({ busy: snap.busy, issue: snap.issue?.code ?? null });
  });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "host-1", destination: "" },
  });
  expect(events.some((e) => e.busy)).toBe(false);
  expect(app.getSnapshot().issue?.code).toBe("INVALID_PING");
  const countAfterFirst = events.length;
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "host-1", destination: "" },
  });
  expect(events.length).toBe(countAfterFirst);
  unsubscribe();
});

const openLan = { type: "lab.open", id: "switched-lan" } as const;
const lanPing = {
  kind: "ping", sourceId: "host-1", destination: "192.168.1.20",
} as const;

it("guards lab changes and distinguishes network reset from restoring the preset", async () => {
  const app = make();
  await app.dispatch({ type: "device.add", kind: "router" });
  await app.dispatch({ type: "selection.set", selection: { kind: "device", id: "router-1" } });
  await app.dispatch({ type: "connection.start" });
  const before = app.getSnapshot();
  await app.dispatch(openLan);
  expect(app.getSnapshot().issue?.code).toBe("UNSAVED_CHANGES");
  await app.dispatch({ type: "issue.clear" });
  expect(app.getSnapshot()).toEqual(before);

  await app.dispatch({ ...openLan, discardChanges: true });
  const original = app.getSnapshot().document;
  expect(app.getSnapshot()).toMatchObject({
    lab: { id: openLan.id }, dirty: false, selection: null, connection: null,
    viewEpoch: 1, projection: { status: "idle", frontier: 0 },
  });
  expect(original.network).not.toBe(labs[0].network);
  expect(original.layout).not.toBe(labs[0].layout);
  await app.dispatch({ type: "device.move", id: "host-1", x: 99, z: 2 });
  await app.dispatch({ type: "port.add", deviceId: "switch-1" });
  await app.dispatch({ type: "view.set", view: { ...original.view, viewport: { x: 1, y: 2, zoom: 2 } } });
  const edited = app.getSnapshot().document;
  expect(edited.network).not.toEqual(original.network);
  expect(edited.layout).not.toEqual(original.layout);
  await app.dispatch({ type: "simulation.start", operation: lanPing });
  for (let i = 0; i < 100 && app.getSnapshot().projection.status === "active"; i++)
    await app.dispatch({ type: "simulation.next" });
  expect(app.getSnapshot().projection.state.arp).not.toEqual({});
  await app.dispatch({ type: "lab.reset" });
  expect(app.getSnapshot().issue?.code).toBe("UNSAVED_CHANGES");
  expect(app.getSnapshot().projection.state.arp).not.toEqual({});
  await app.dispatch({ type: "simulation.reset" });
  expect(app.getSnapshot()).toMatchObject({
    document: edited, dirty: true, lab: { id: openLan.id },
    projection: { status: "idle", frontier: 0 },
  });
  expect(app.getSnapshot().projection.state.arp).toEqual({});
  await app.dispatch({ type: "simulation.start", operation: lanPing });
  await app.dispatch({ type: "lab.reset", discardChanges: true });
  const restored = app.getSnapshot();
  expect(restored).toMatchObject({
    dirty: false, lab: { id: openLan.id }, viewEpoch: 2,
    projection: { status: "idle", frontier: 0, operationId: null },
  });
  expect(restored.document.id).not.toBe(original.id);
  expect(restored.document).toEqual({ ...original, id: restored.document.id });
});

it("keeps the lab on save failure and saves an independent personal copy on success", async () => {
  const personal = emptyDocument();
  const save = vi.fn<DocumentRepository["save"]>()
    .mockResolvedValueOnce(fail(issue("SAVE_NAME_EXISTS")))
    .mockImplementation(async (doc) => ok(doc.id));
  const app = make({ list: async () => [], load: async () => ok(personal), save });
  await app.dispatch({ type: "document.open", id: personal.id });
  await app.dispatch(openLan);
  await app.dispatch({ type: "device.rename", id: "host-1", name: "Alice" });
  const edited = app.getSnapshot().document;
  await app.dispatch({ type: "document.save", name: personal.name });
  expect(app.getSnapshot()).toMatchObject({
    lab: { id: openLan.id }, dirty: true, document: edited, issue: { code: "SAVE_NAME_EXISTS" },
  });
  await app.dispatch({ type: "document.save", name: "My LAN" });
  expect(save).toHaveBeenLastCalledWith({ ...edited, name: "My LAN" }, undefined);
  expect(app.getSnapshot()).toMatchObject({ lab: null, dirty: false, issue: null });
  await app.dispatch(openLan);
  expect(app.getSnapshot().document.layout["host-1"].name).toBe("Host 1");
  await app.dispatch({ type: "document.open", id: personal.id });
  expect(app.getSnapshot()).toMatchObject({ lab: null, document: personal });
});

it("keeps the active lab through cancellation and ignores a late personal network read", async () => {
  const personal = emptyDocument();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const app = make({
    list: async () => [],
    save: async (doc) => ok(doc.id),
    load: async () => {
      await pending;
      return ok(personal);
    },
  });
  const opening = app.dispatch({ type: "document.open", id: personal.id });
  await app.dispatch(openLan);
  const original = app.getSnapshot().document;
  finish();
  await opening;
  expect(app.getSnapshot().document).toBe(original);
  await app.dispatch({ type: "simulation.start", operation: lanPing });
  await app.dispatch({ type: "simulation.next" });
  await app.dispatch({ type: "simulation.cancel" });
  expect(app.getSnapshot()).toMatchObject({
    lab: { id: openLan.id }, document: original, dirty: false,
    projection: { status: "idle", frontier: 0, operationId: null },
  });
});

const openChallenge = {
  type: "lab.open",
  id: "missing-default-gateway",
} as const;
const check = { type: "lab.check" } as const;
const challengePing = {
  type: "simulation.start",
  operation: { kind: "ping", sourceId: "host-1", destination: "192.168.2.10" },
} as const;

async function repair(app: ReturnType<typeof make>) {
  const network = structuredClone(app.getSnapshot().document.network);
  const host = network.devices.find((d) => d.id === "host-1")!;
  if (host.kind !== "host") throw new Error("Missing source host");
  host.addressing = { mode: "manual", gateway: "192.168.1.1" };
  await app.dispatch({ type: "config.apply", network });
}

const progressKey = "unipr.solved-challenges.v1";
function memoryProgress() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

it("restores only solved Challenge IDs after reload without restoring the last check", async () => {
  const storage = memoryProgress();
  const app = make(undefined, () => storage);
  await app.dispatch(openChallenge);
  await app.dispatch(check);
  await repair(app);
  expect(app.getSnapshot().solvedChallengeIds).toEqual([]);
  expect(storage.setItem).not.toHaveBeenCalled();
  await app.dispatch(check);
  expect(storage.getItem(progressKey)).toBe('["missing-default-gateway"]');
  await app.dispatch(check);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(app.getSnapshot().solvedChallengeIds).toEqual([openChallenge.id]);
  app.dispose();

  const reopened = make(undefined, () => storage);
  await reopened.dispatch(openChallenge);
  expect(reopened.getSnapshot()).toMatchObject({
    solvedChallengeIds: [openChallenge.id],
    progressMemoryOnly: false,
    checkResult: null,
  });
});

it("diagnoses the missing gateway and awards a repair only on an explicit isolated check", async () => {
  const app = make();
  await app.dispatch(openChallenge);
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult).toMatchObject({
    kind: "protocol",
    message: expect.stringMatching(/gateway/i),
  });
  await repair(app);
  expect(app.getSnapshot().checkResult).toBeNull();
  await app.dispatch(challengePing);
  for (
    let i = 0;
    i < 100 && app.getSnapshot().projection.status === "active";
    i++
  )
    await app.dispatch({ type: "simulation.next" });
  const completed = app.getSnapshot().projection;
  expect(completed.status).toBe("completed");
  expect(app.getSnapshot().solvedChallengeIds).toEqual([]);
  expect(app.getSnapshot().checkResult).toBeNull();
  await app.dispatch({ type: "simulation.previous" });
  const historical = structuredClone(app.getSnapshot().projection);
  expect(Object.keys(historical.state.arp).length).toBeGreaterThan(0);
  await app.dispatch(check);
  expect(app.getSnapshot()).toMatchObject({
    checking: false,
    checkResult: { kind: "solved" },
    projection: historical,
  });
  await app.dispatch({ type: "simulation.next" });
  expect(app.getSnapshot().projection).toEqual(completed);
  await app.dispatch({ type: "device.remove", id: "router-1" });
  expect(app.getSnapshot()).toMatchObject({
    checkResult: null,
    solvedChallengeIds: [openChallenge.id],
  });
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult).toMatchObject({
    kind: "structural",
    message: expect.stringMatching(/router/i),
  });
  await app.dispatch({ type: "lab.reset", discardChanges: true });
  expect(app.getSnapshot().checkResult).toBeNull();
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult?.kind).toBe("protocol");
  expect(app.getSnapshot().solvedChallengeIds).toEqual([openChallenge.id]);
});

it("rejects a direct cable between the required hosts even with a working local ping", async () => {
  const app = make();
  await app.dispatch(openChallenge);
  const network = structuredClone(app.getSnapshot().document.network);
  network.links = [
    {
      id: "shortcut",
      ends: [
        { deviceId: "host-1", portId: "eth0" },
        { deviceId: "host-2", portId: "eth0" },
      ],
    },
  ];
  network.devices.find((d) => d.id === "host-1")!.ports[0].address!.prefix = 16;
  network.devices.find((d) => d.id === "host-2")!.ports[0].address!.prefix = 16;
  await app.dispatch({ type: "config.apply", network });
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult).toMatchObject({
    kind: "structural",
    message: expect.stringMatching(/broadcast domain/i),
  });
});

it.each(["edit", "reset", "switch", "restart"] as const)(
  "discards a delayed pass after %s",
  async (change) => {
    const session = createSession(
      { devices: [], links: [] },
      0,
      memoryJournal(),
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const storage = memoryProgress();
    const app = createAppController({
      async request(request) {
        const result = await session.handle(request);
        if (request.command.type === "verify") await gate;
        return result;
      },
      dispose() {},
    }, undefined, () => storage);
    await app.dispatch(openChallenge);
    await repair(app);
    const pending = app.dispatch(check);
    expect(app.getSnapshot()).toMatchObject({ checking: true, busy: false });
    if (change === "edit")
      await app.dispatch({ type: "device.remove", id: "host-2" });
    if (change === "reset") await app.dispatch({ type: "simulation.reset" });
    if (change === "switch")
      await app.dispatch({ ...openLan, discardChanges: true });
    if (change === "restart")
      await app.dispatch({ type: "lab.reset", discardChanges: true });
    release();
    await pending;
    expect(app.getSnapshot()).toMatchObject({
      solvedChallengeIds: [],
      checking: false,
      checkResult: null,
    });
    expect(storage.setItem).not.toHaveBeenCalled();
  },
);

it("requires the designated router to actually forward the request", async () => {
  const app = make();
  await app.dispatch(openChallenge);
  await repair(app);
  const network = structuredClone(app.getSnapshot().document.network);
  const substitute = structuredClone(
    network.devices.find((d) => d.id === "router-1")!,
  );
  substitute.id = "router-2";
  substitute.ports.forEach((port, i) => {
    port.mac = `02:00:00:00:02:0${i}`;
  });
  network.devices.push(substitute);
  for (const link of network.links)
    for (const end of link.ends)
      if (end.deviceId === "router-1") end.deviceId = substitute.id;
  await app.dispatch({ type: "config.apply", network });
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult).toMatchObject({
    kind: "structural",
    message: expect.stringMatching(/bypassed.*router/i),
  });
});

it("requires the designated host to originate the echo reply", async () => {
  const app = make();
  await app.dispatch(openChallenge);
  await repair(app);
  const network = structuredClone(app.getSnapshot().document.network);
  const substitute = structuredClone(
    network.devices.find((d) => d.id === "host-2")!,
  );
  substitute.id = "host-3";
  substitute.ports[0].mac = "02:00:00:00:00:03";
  network.devices.push(substitute);
  for (const link of network.links)
    for (const end of link.ends)
      if (end.deviceId === "host-2") end.deviceId = substitute.id;
  await app.dispatch({ type: "config.apply", network });
  await app.dispatch(check);
  expect(app.getSnapshot().checkResult).toMatchObject({
    kind: "structural",
    message: expect.stringMatching(/another device/i),
  });
});

it("can check while a manual step is awaiting its response", async () => {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const app = createAppController({
    async request(request) {
      const result = await session.handle(request);
      if (request.command.type === "next") await gate;
      return result;
    },
    dispose() {},
  });
  await app.dispatch(openChallenge);
  await repair(app);
  await app.dispatch(challengePing);
  const step = app.dispatch({ type: "simulation.next" });
  try {
    await app.dispatch(check);
    expect(app.getSnapshot()).toMatchObject({
      checkResult: { kind: "solved" },
      projection: { cursor: 0 },
    });
  } finally {
    release();
    await step;
  }
  expect(app.getSnapshot().projection.cursor).toBe(1);
});

it.each(["{", "null", "{}", "[1]", '["switched-lan"]', '["unknown"]'])(
  "preserves corrupt progress %s and keeps successful checks in memory",
  async (raw) => {
    const storage = memoryProgress();
    storage.setItem(progressKey, raw);
    const app = make(undefined, () => storage);
    expect(app.getSnapshot()).toMatchObject({
      progressMemoryOnly: true,
      solvedChallengeIds: [],
    });
    await app.dispatch(openChallenge);
    await repair(app);
    await app.dispatch(check);
    expect(app.getSnapshot()).toMatchObject({
      checkResult: { kind: "solved" },
      solvedChallengeIds: [openChallenge.id],
    });
    expect(storage.getItem(progressKey)).toBe(raw);
  },
);

it.each(["access", "read", "write"])(
  "keeps progress for this session when storage blocks %s",
  async (failure) => {
    const storage = memoryProgress();
    const blocked = () => {
      throw new Error("Blocked");
    };
    if (failure === "read") storage.getItem = blocked;
    if (failure === "write") storage.setItem.mockImplementation(blocked);
    const app = make(undefined, failure === "access" ? blocked : () => storage);
    expect(app.getSnapshot().progressMemoryOnly).toBe(failure !== "write");
    await app.dispatch(openChallenge);
    await repair(app);
    await app.dispatch(check);
    expect(app.getSnapshot()).toMatchObject({
      progressMemoryOnly: true,
      solvedChallengeIds: [openChallenge.id],
      checkResult: { kind: "solved" },
      issue: null,
    });
    await app.dispatch({ type: "lab.reset", discardChanges: true });
    expect(app.getSnapshot()).toMatchObject({
      solvedChallengeIds: [openChallenge.id],
      checkResult: null,
    });
    expect(storage.setItem).toHaveBeenCalledTimes(failure === "write" ? 1 : 0);
  },
);

it("does not overwrite progress corrupted after the lab opened", async () => {
  const storage = memoryProgress();
  const app = make(undefined, () => storage);
  await app.dispatch(openChallenge);
  await repair(app);
  storage.setItem(progressKey, "{");
  await app.dispatch(check);
  expect(storage.getItem(progressKey)).toBe("{");
  expect(app.getSnapshot()).toMatchObject({
    progressMemoryOnly: true,
    solvedChallengeIds: [openChallenge.id],
    checkResult: { kind: "solved" },
  });
});

it("keeps challenge help through edits and network reset until the lab session ends", async () => {
  const personal = emptyDocument();
  const app = make({
    list: async () => [],
    load: async () => ok(personal),
    save: async () => ok(personal.id),
  });
  const hidden = { revealedHints: 0, explanationRevealed: false };
  const reveal = async () => {
    await app.dispatch({ type: "lab.hint" });
    await app.dispatch({ type: "lab.explain" });
  };
  await app.dispatch(openChallenge);
  const lab = app.getSnapshot().lab;
  if (lab?.kind !== "challenge") throw new Error("Expected challenge");
  await reveal();
  expect(app.getSnapshot()).toMatchObject({ revealedHints: 1, explanationRevealed: true });
  for (const _ of lab.hints) await app.dispatch({ type: "lab.hint" });
  await repair(app);
  await app.dispatch({ type: "simulation.reset" });
  expect(app.getSnapshot()).toMatchObject({
    revealedHints: lab.hints.length, explanationRevealed: true,
  });
  await app.dispatch({ type: "lab.reset", discardChanges: true });
  expect(app.getSnapshot()).toMatchObject(hidden);
  await reveal();
  await app.dispatch(openLan);
  await reveal();
  expect(app.getSnapshot()).toMatchObject(hidden);
  await app.dispatch(openChallenge);
  await reveal();
  await app.dispatch({ type: "document.open", id: personal.id });
  expect(app.getSnapshot()).toMatchObject({ ...hidden, lab: null });
  await app.dispatch(openChallenge);
  await reveal();
  await app.dispatch({ type: "document.save", name: "My challenge" });
  expect(app.getSnapshot()).toMatchObject({ ...hidden, lab: null });
});
