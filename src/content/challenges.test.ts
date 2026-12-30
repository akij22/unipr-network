import { expect, it } from "vitest";
import { memoryJournal } from "../../tests/helpers/memory-journal";
import { createAppController } from "../app/controller";
import { validateConfiguration } from "../domain/configuration";
import { findL2Cycles } from "../domain/l2-cycles";
import type { AppController } from "../app/types";
import type { NetworkConfig } from "../domain/types";
import { createSession } from "../runtime/session";
import { labs } from "./labs";
import { link, port } from "./lab-network";

const challenges = labs.filter((lab) => lab.kind === "challenge");
const loop = "ethernet-switching-loop";
const host = (n: NetworkConfig, id = "host-1") => {
  const d = n.devices.find((device) => device.id === id);
  if (d?.kind !== "host") throw new Error(id);
  return d;
};
const router = (n: NetworkConfig, id = "router-1") => {
  const d = n.devices.find((device) => device.id === id);
  if (d?.kind !== "router") throw new Error(id);
  return d;
};

function directCable(n: NetworkConfig) {
  n.links = [{ id: "direct", ends: [
    { deviceId: "host-1", portId: "eth0" },
    { deviceId: "host-2", portId: "eth0" },
  ] }];
  for (const id of ["host-1", "host-2"]) host(n, id).ports[0].address!.prefix = 16;
}

function returnRoute(n: NetworkConfig, prefix = 24) {
  router(n, "router-2").routes.push({
    id: "back", destination: { ip: prefix ? "192.168.1.0" : "0.0.0.0", prefix },
    nextHop: "10.0.0.0", outPortId: "eth0",
  });
}

type Edit = (n: NetworkConfig) => void;
const cases: {
  id: string; difficulty: string; failure: RegExp; repair: Edit; shortcut: Edit; invariant: RegExp;
}[] = [
  {
    id: "missing-default-gateway", difficulty: "beginner", failure: /gateway/i,
    repair(n) { host(n).addressing = { mode: "manual", gateway: "192.168.1.1" }; },
    shortcut: directCable, invariant: /broadcast domain/i,
  },
  {
    id: "subnet-mask-mismatch", difficulty: "beginner", failure: /MAC address of 192.168.2.10/i,
    repair(n) { host(n).ports[0].address!.prefix = 24; },
    shortcut: directCable, invariant: /broadcast domain/i,
  },
  {
    id: "missing-return-route", difficulty: "intermediate", failure: /route/i,
    repair: returnRoute,
    shortcut(n) {
      // Router 2 still exists but Router 1 now connects both LANs directly.
      router(n).ports[1].address = { ip: "192.168.2.1", prefix: 24 };
      n.links = n.links.filter((l) => l.id !== "link-2");
      n.links.find((l) => l.id === "link-3")!.ends[0].deviceId = "router-1";
    },
    invariant: /router/i,
  },
  {
    id: loop, difficulty: "intermediate", failure: /Ethernet loop/i,
    repair(n) { n.links = n.links.filter((l) => l.id !== "link-5"); },
    shortcut: directCable, invariant: /switch/i,
  },
  {
    id: "broken-dhcp-configuration", difficulty: "intermediate", failure: /192.168.1.254/,
    repair(n) { router(n).dhcpScopes[0].gateway = "192.168.1.1"; },
    shortcut(n) {
      host(n).addressing = { mode: "manual", gateway: "192.168.1.1" };
      host(n).ports[0].address = { ip: "192.168.1.10", prefix: 24 };
    },
    invariant: /DHCP/i,
  },
  {
    id: "nat-boundary-misconfiguration", difficulty: "advanced", failure: /PAT/i,
    repair(n) { router(n).nat!.sourceNetworks = [{ ip: "192.168.1.0", prefix: 24 }]; },
    shortcut(n) {
      host(n, "host-2").addressing = { mode: "manual", gateway: "203.0.113.1" };
    },
    invariant: /binding/i,
  },
];

async function open(id: string) {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  const app = createAppController({ request: (r) => session.handle(r), dispose() {} });
  await app.dispatch({ type: "lab.open", id });
  expect(app.getSnapshot().lab?.id).toBe(id);
  const check = async (edit?: Edit) => {
    if (edit) {
      const network = structuredClone(app.getSnapshot().document.network);
      edit(network);
      expect(validateConfiguration(network)).toEqual([]);
      await app.dispatch({ type: "config.apply", network });
      expect(app.getSnapshot().document.network).toEqual(network);
    }
    const before = structuredClone(app.getSnapshot().projection);
    await app.dispatch({ type: "lab.check" });
    expect(app.getSnapshot().projection).toEqual(before);
    return app.getSnapshot().checkResult;
  };
  return { app, check };
}

async function successfulPing(app: AppController, destination: string) {
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "host-1", destination },
  });
  for (let i = 0; i < 100 && app.getSnapshot().projection.status === "active"; i++)
    await app.dispatch({ type: "simulation.next" });
  expect(app.getSnapshot().projection.status).toBe("completed");
}

it("offers exactly the six troubleshooting challenges", () => {
  expect(challenges.map((c) => c.id).sort()).toEqual(cases.map((c) => c.id).sort());
});

it.each(cases)("diagnoses, repairs and rejects a working shortcut for $id", async ({
  id, difficulty, failure, repair, shortcut, invariant,
}) => {
  const { app, check } = await open(id);
  const { lab, document } = app.getSnapshot();
  expect(lab).toMatchObject({ kind: "challenge", difficulty });
  expect(validateConfiguration(document.network)).toEqual([]);
  expect(findL2Cycles(document.network)).toHaveLength(id === loop ? 1 : 0);
  expect(await check()).toMatchObject({
    kind: id === loop ? "structural" : "protocol", message: expect.stringMatching(failure),
  });
  expect(await check(shortcut)).toMatchObject({
    kind: "structural", message: expect.stringMatching(invariant),
  });
  if (lab?.kind !== "challenge") throw new Error(id);
  await successfulPing(app, lab.verification.destination);
  expect(app.getSnapshot().solvedChallengeIds).toEqual([]);
  await app.dispatch({ type: "lab.reset", discardChanges: true });
  expect(await check(repair)).toMatchObject({ kind: "solved" });
  expect(app.getSnapshot().solvedChallengeIds).toEqual([id]);
});

it("blocks a manual ping until the learner removes a different side of the triangle", async () => {
  const { app, check } = await open(loop);
  const start = { type: "simulation.start", operation: {
    kind: "ping", sourceId: "host-1", destination: "192.168.1.20",
  } } as const;
  await app.dispatch(start);
  expect(app.getSnapshot()).toMatchObject({ issue: { code: "L2_LOOP" }, projection: { status: "idle" } });
  await app.dispatch({ type: "link.remove", id: "link-3" });
  expect(await check()).toMatchObject({ kind: "solved" });
  await successfulPing(app, start.operation.destination);
});

it("accepts a default return route", async () => {
  const { check } = await open("missing-return-route");
  expect(await check((n) => returnRoute(n, 0))).toMatchObject({ kind: "solved" });
});

it("rejects a reply that bypasses Router 2 even when both routers forwarded the request", async () => {
  const { check } = await open("missing-return-route");
  expect(await check((n) => {
    const west = router(n);
    west.routes[0].destination = { ip: "192.168.2.10", prefix: 32 };
    west.ports.push(port("eth2", "13", "192.168.2.2"));
    host(n, "host-2").addressing = { mode: "manual", gateway: "192.168.2.2" };
    n.devices.push(accessSwitch());
    n.links = n.links.filter((l) => l.id !== "link-3");
    n.links.push(
      link("east", "router-2", "eth1", "switch-1", "p1"),
      link("west", "router-1", "eth2", "switch-1", "p2"),
      link("target", "host-2", "eth0", "switch-1", "p3"),
    );
  })).toMatchObject({ kind: "structural", message: expect.stringMatching(/reply bypassed/i) });
});

it("rejects a working lease issued by a different DHCP server on the same LAN", async () => {
  const { check } = await open("broken-dhcp-configuration");
  expect(await check((n) => {
    const gateway = router(n);
    const server = structuredClone(gateway);
    server.id = "router-2";
    server.ports = [port("eth0", "21", "192.168.1.2")];
    server.dhcpScopes[0].gateway = "192.168.1.1";
    gateway.dhcpScopes = [];
    n.devices.push(server, accessSwitch());
    n.links = n.links.filter((l) => l.id !== "link-1");
    n.links.push(
      link("client", "host-1", "eth0", "switch-1", "p1"),
      link("gateway", "router-1", "eth0", "switch-1", "p2"),
      link("server", "router-2", "eth0", "switch-1", "p3"),
    );
  })).toMatchObject({ kind: "structural", message: expect.stringMatching(/lease from Router 1/i) });
});

function accessSwitch() {
  return {
    id: "switch-1", kind: "switch" as const,
    ports: ["p1", "p2", "p3"].map((id) => ({ id, mac: null, address: null })),
  };
}

it("rejects a switch left on a branch that only sees broadcasts", async () => {
  const { check } = await open(loop);
  expect(await check((n) => {
    n.links = n.links.filter((l) => l.id !== "link-5");
    n.links.find((l) => l.id === "link-2")!.ends[1] = { deviceId: "switch-1", portId: "p4" };
  })).toMatchObject({ kind: "structural", message: expect.stringMatching(/switch/i) });
});

it("rejects hiding the missing route with PAT on the transit link", async () => {
  const { app, check } = await open("missing-return-route");
  expect(await check((n) => {
    router(n).nat = {
      enabled: true, insidePortIds: ["eth0"], outsidePortId: "eth1",
      sourceNetworks: [{ ip: "192.168.1.0", prefix: 24 }],
    };
  })).toMatchObject({ kind: "structural", message: expect.stringMatching(/without NAT/i) });
  await successfulPing(app, "192.168.2.10");
});

it("accepts a source-specific PAT rule", async () => {
  const { check } = await open("nat-boundary-misconfiguration");
  expect(await check((n) => {
    router(n).nat!.sourceNetworks = [{ ip: "192.168.1.10", prefix: 32 }];
  })).toMatchObject({ kind: "solved" });
});

it("reports a failed return path after DHCP succeeds and the destination answers", async () => {
  const { check } = await open("broken-dhcp-configuration");
  const result = await check((network) => {
    router(network).dhcpScopes[0].gateway = "192.168.1.1";
    host(network, "host-2").addressing = { mode: "manual", gateway: null };
  });
  expect(result).toMatchObject({
    kind: "protocol", message: expect.stringMatching(/return path/i),
  });
  expect(result?.message).not.toContain("gateway in the lease");
});
