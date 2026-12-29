import { expect, it } from "vitest";
import { memoryJournal } from "../../tests/helpers/memory-journal";
import { createAppController } from "../app/controller";
import { validateConfiguration } from "../domain/configuration";
import { createSession } from "../runtime/session";
import type { Operation, SimEvent } from "../simulation/types";
import { labs } from "./labs";

const presets = labs.filter((lab) => lab.kind === "preset");

it("offers six presets with distinct IDs", () => {
  expect(presets).toHaveLength(6);
  expect(new Set(presets.map((preset) => preset.id)).size).toBe(6);
});

async function openPreset(id: string) {
  const preset = presets.find((lab) => lab.id === id);
  if (!preset) throw new Error(`Missing preset ${id}`);
  expect(validateConfiguration(preset.network)).toEqual([]);
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  const app = createAppController({ request: (r) => session.handle(r), dispose() {} });
  await app.dispatch({ type: "lab.open", id });
  expect(app.getSnapshot().lab?.id).toBe(id);

  const run = async (operation: Operation, status: "completed" | "failed" = "completed") => {
    const source = operation.kind === "ping" ? operation.sourceId : operation.hostId;
    expect(preset.steps.join(" ")).toContain(preset.layout[source].name);
    if (operation.kind === "ping") expect(preset.steps.join(" ")).toContain(operation.destination);
    await app.dispatch({ type: "simulation.start", operation });
    const events: SimEvent[] = [];
    let projection = app.getSnapshot().projection;
    expect(projection.status).toBe("active");
    for (let i = 0; i < 500 && projection.status === "active"; i++) {
      await app.dispatch({ type: "simulation.next" });
      projection = app.getSnapshot().projection;
      if (projection.event) events.push(projection.event);
    }
    expect(projection.status).toBe(status);
    return { events, state: projection.state };
  };
  return { run, network: app.getSnapshot().document.network };
}

const ping = (destination: string): Operation => ({ kind: "ping", sourceId: "host-1", destination });

it("learns both switch ports and reuses the ARP cache on a repeat ping", async () => {
  const { run } = await openPreset("switched-lan");
  const operation = ping("192.168.1.20");
  const { events, state } = await run(operation);
  expect(events.find((e) => e.kind === "arp.request")?.after[0].dstMac).toBe("ff:ff:ff:ff:ff:ff");
  expect(state.mac).toMatchObject({
    "switch-1/02:00:00:00:00:01": "p1",
    "switch-1/02:00:00:00:00:02": "p2",
  });
  expect(state.arp["host-1/eth0/192.168.1.20"]).toBe("02:00:00:00:00:02");
  expect((await run(operation)).events.some((e) => e.kind === "arp.request")).toBe(false);
});

it("resolves the gateway and forwards the ping between two subnets", async () => {
  const { run } = await openPreset("two-subnets");
  const { events, state } = await run(ping("192.168.2.10"));
  expect(state.arp["host-1/eth0/192.168.1.1"]).toBe("02:00:00:00:00:11");
  const forwarded = events.find(
    (e) => e.kind === "ipv4.forwarded" && e.deviceIds.includes("router-1"),
  );
  expect(forwarded?.before[0]?.payload).toMatchObject({
    src: "192.168.1.10", dst: "192.168.2.10", ttl: 64,
  });
  expect(forwarded?.after[0]?.payload).toMatchObject({
    src: "192.168.1.10", dst: "192.168.2.10", ttl: 63,
  });
});

it("uses static routes across both endpoints of the /31 transit link", async () => {
  const { run, network } = await openPreset("multi-router-transit");
  const endpoints = network.devices.flatMap((d) => d.ports)
    .filter((p) => p.address?.prefix === 31).map((p) => p.address?.ip);
  expect(endpoints.sort()).toEqual(["10.0.0.0", "10.0.0.1"]);
  const { events } = await run(ping("192.168.2.10"));
  const routes = events.filter((e) => e.kind === "route.selected").map((e) => e.detail);
  expect(routes).toContainEqual(expect.objectContaining({ routeId: "to-east", nextHop: "10.0.0.1" }));
  expect(routes).toContainEqual(expect.objectContaining({ routeId: "to-west", nextHop: "10.0.0.0" }));
});

it("completes DORA and installs the offered lease on Host 1", async () => {
  const { run } = await openPreset("dhcp-dora");
  const { events, state } = await run({ kind: "dhcp", hostId: "host-1" });
  expect(events.map((e) => e.kind).filter((kind) => kind.startsWith("dhcp."))).toEqual([
    "dhcp.discover", "dhcp.offer", "dhcp.request", "dhcp.ack",
  ]);
  expect(events.find((e) => e.kind === "dhcp.discover")?.after[0]?.payload).toMatchObject({
    src: "0.0.0.0", dst: "255.255.255.255",
  });
  expect(state.dhcpClients["host-1"]).toMatchObject({
    ip: "192.168.1.100", prefix: 24, gateway: "192.168.1.1",
    leaseSeconds: 4294967295,
  });
});

it("translates the Echo Request and restores the reply using the PAT binding", async () => {
  const { run } = await openPreset("icmp-pat");
  const { events, state } = await run(ping("203.0.113.10"));
  const [binding] = state.nat["router-1"];
  expect(binding).toMatchObject({
    insideIp: "192.168.1.10", outsideIp: "203.0.113.1", remoteIp: "203.0.113.10",
  });
  const translations = events.filter((e) => e.kind === "nat.translated");
  expect(translations.map((e) => e.after[0].payload)).toMatchObject([
    { src: "203.0.113.1", payload: { type: 8, identifier: binding.outsideIdentifier } },
    { dst: "192.168.1.10", payload: { type: 0, identifier: binding.insideIdentifier } },
  ]);
});

it("loops the request until TTL expires and returns ICMP Time Exceeded to Host 1", async () => {
  const { run } = await openPreset("routing-loop");
  const { events, state } = await run(ping("198.51.100.10"), "failed");
  expect(state.problem?.code).toBe("TTL_EXCEEDED");
  const hops = events.filter((e) => {
    const packet = e.after[0]?.payload;
    return e.kind === "ipv4.forwarded" && packet?.kind === "ipv4" &&
      packet.dst === "198.51.100.10" && e.deviceIds[0].startsWith("router-");
  });
  expect(hops.slice(0, 3).map((e) => e.deviceIds[0])).toEqual(["router-1", "router-2", "router-1"]);
  expect(hops.at(-1)?.after[0].payload).toMatchObject({ ttl: 1 });
  expect(events.some((e) => e.kind === "icmp.timeExceeded")).toBe(true);
  expect(events.flatMap((e) => e.after).map((frame) => frame.payload)).toContainEqual(
    expect.objectContaining({
      dst: "192.168.1.10",
      payload: expect.objectContaining({ kind: "icmp", type: 11, code: 0 }),
    }),
  );
});
