import { expect, it } from "vitest";
import {
  buildFlowView,
  canvasToLayout,
  describeDeviceEvent,
  describeFrame,
  layoutToCanvas,
  packetPosition,
  viewToViewport,
  viewportToView,
  FLOW_SCALE,
} from "./flow-view";
import {
  resolveTravelDirection,
  shouldFlipPacketIcon,
} from "./flow-icons";
import {
  advanceExitTransition,
  clearExitedTransition,
  createExitTransitionState,
} from "./flow-transitions";
import type { EthernetFrame } from "../../../simulation/packets";
import type { SimEvent } from "../../../simulation/types";
import { emptyDocument } from "../../../app/controller";
import { fixture } from "../../../../tests/fixtures/networks";
import { createInitialState } from "../../../simulation/state";
import type { Projection } from "../../../runtime/messages";

const idleProjection = (network: ReturnType<typeof fixture>): Projection => ({
  revision: 1,
  operationId: null,
  cursor: 0,
  frontier: 0,
  total: null,
  status: "idle",
  event: null,
  state: createInitialState(network),
});

it("maps a legacy x/z layout onto the canvas x/y plane", () => {
  expect(layoutToCanvas(-4, 2)).toEqual({ x: -4 * FLOW_SCALE, y: 2 * FLOW_SCALE });
  expect(canvasToLayout(-4 * FLOW_SCALE, 2 * FLOW_SCALE)).toEqual({ x: -4, z: 2 });
});

it("round-trips a dragged canvas position back to the layout grid", () => {
  const dragged = canvasToLayout(1.56 * FLOW_SCALE, -0.51 * FLOW_SCALE);
  expect(dragged).toEqual({ x: 2, z: -1 });
});

it("projects selection and real links without inventing connections", () => {
  const document = emptyDocument();
  document.network = fixture("lan");
  document.layout = {
    a: { name: "Host A", x: -4, z: 0 },
    b: { name: "Host B", x: 4, z: 0 },
    s1: { name: "Switch 1", x: 0, z: 0 },
  };
  const view = buildFlowView(document, idleProjection(document.network), {
    kind: "device",
    id: "a",
  });
  expect(view.devices).toHaveLength(3);
  expect(view.devices.find((d) => d.id === "a")?.selected).toBe(true);
  expect(view.links).toHaveLength(2);
  expect(view.links.map((l) => [l.source, l.target])).toEqual([
    ["a", "s1"],
    ["s1", "b"],
  ]);
});

it("keeps a stored device on its saved grid position", () => {
  const document = emptyDocument();
  document.network = fixture("lan");
  document.layout = {
    a: { name: "Host A", x: -4, z: 0 },
    b: { name: "Host B", x: 4, z: 0 },
    s1: { name: "Switch 1", x: 0, z: 0 },
  };
  const view = buildFlowView(document, null, null);
  const host = view.devices.find((d) => d.id === "a");
  expect(host?.layoutX).toBe(-4);
  expect(host?.layoutY).toBe(0);
  expect(host?.x).toBe(-4 * FLOW_SCALE);
  expect(host?.y).toBe(0);
});

it("highlights exactly the connections identified by an L2-loop failure", () => {
  const document = emptyDocument();
  document.network = fixture("lan");
  document.layout = Object.fromEntries(
    document.network.devices.map((d, i) => [
      d.id,
      { name: d.id, x: i * 3, z: 0 },
    ]),
  );
  const problem = {
    code: "L2_LOOP",
    category: "model" as const,
    deviceIds: [],
    linkIds: ["l2"],
    params: {},
  };
  const view = buildFlowView(document, null, null, problem);
  expect(view.links.filter((l) => l.faulty).map((l) => l.id)).toEqual(["l2"]);
  expect(view.links.filter((l) => l.active)).toHaveLength(0);
});

it("keeps legacy camera poses distinct from a saved canvas viewport", () => {
  const legacy = emptyDocument().view;
  expect(viewToViewport(legacy)).toBeNull();
  expect(viewToViewport({ ...legacy, cameraPosition: [12, 14, 0.5] })).toBeNull();
  const viewport = { x: 240, y: -80, zoom: 0.5 };
  const saved = viewportToView(viewport, legacy);
  expect(saved.cameraPosition).toEqual(legacy.cameraPosition);
  expect(saved.target).toEqual(legacy.target);
  expect(viewToViewport(saved)).toEqual(viewport);
});

it("places a packet on the link and flips it when the event is reversed", () => {
  const link = {
    id: "l1",
    source: "a",
    target: "b",
    active: true,
    faulty: false,
    selected: false,
    reverse: false,
  };
  const packet = { id: "p1", rootId: "r1", linkId: "l1", at: 0.25 };
  const forward = packetPosition(link, packet, { x: 0, y: 0 }, { x: 100, y: 0 });
  expect(forward).toEqual({ x: 25, y: 0 });
  const reversed = packetPosition(
    { ...link, reverse: true },
    packet,
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  );
  expect(reversed).toEqual({ x: 75, y: 0 });
});

it("builds compact canvas details for hosts, DHCP states, routers, and L2 devices", () => {
  const document = emptyDocument();
  document.network = {
    devices: [
      {
        id: "h-manual",
        kind: "host",
        ports: [{ id: "eth0", mac: "02:00:00:00:00:01", address: { ip: "192.168.1.10", prefix: 24 } }],
        addressing: { mode: "manual", gateway: null },
      },
      {
        id: "h-empty",
        kind: "host",
        ports: [{ id: "eth0", mac: "02:00:00:00:00:02", address: null }],
        addressing: { mode: "manual", gateway: null },
      },
      {
        id: "h-dhcp-pending",
        kind: "host",
        ports: [{ id: "eth0", mac: "02:00:00:00:00:03", address: null }],
        addressing: { mode: "dhcp" },
      },
      {
        id: "h-dhcp-leased",
        kind: "host",
        ports: [{ id: "eth0", mac: "02:00:00:00:00:04", address: null }],
        addressing: { mode: "dhcp" },
      },
      {
        id: "r-empty",
        kind: "router",
        ports: [
          { id: "eth0", mac: "02:00:00:00:00:05", address: null },
          { id: "eth1", mac: "02:00:00:00:00:06", address: null },
        ],
        routes: [],
        dhcpScopes: [],
        nat: null,
      },
      {
        id: "r-configured",
        kind: "router",
        ports: [
          { id: "eth0", mac: "02:00:00:00:00:07", address: { ip: "192.168.1.1", prefix: 24 } },
          { id: "eth1", mac: "02:00:00:00:00:08", address: { ip: "192.168.2.1", prefix: 24 } },
        ],
        routes: [],
        dhcpScopes: [],
        nat: null,
      },
      {
        id: "r-many",
        kind: "router",
        ports: [
          { id: "eth0", mac: "02:00:00:00:00:09", address: { ip: "10.0.0.1", prefix: 24 } },
          { id: "eth1", mac: "02:00:00:00:00:0a", address: { ip: "10.0.1.1", prefix: 24 } },
          { id: "eth2", mac: "02:00:00:00:00:0b", address: { ip: "10.0.2.1", prefix: 24 } },
        ],
        routes: [],
        dhcpScopes: [],
        nat: null,
      },
      {
        id: "sw-1",
        kind: "switch",
        ports: [
          { id: "p1", mac: null, address: null },
          { id: "p2", mac: null, address: null },
          { id: "p3", mac: null, address: null },
          { id: "p4", mac: null, address: null },
        ],
      },
    ],
    links: [],
  };
  document.layout = Object.fromEntries(
    document.network.devices.map((d, i) => [d.id, { name: d.id, x: i * 4, z: 0 }]),
  );
  const projection = idleProjection(document.network);
  projection.state.dhcpClients["h-dhcp-leased"] = {
    clientMac: "02:00:00:00:00:04",
    ip: "192.168.1.100",
    prefix: 24,
    gateway: "192.168.1.1",
    scopeId: "dhcp-eth0",
    leaseSeconds: 4294967295,
  };
  const view = buildFlowView(document, projection, null);
  const detailsOf = (id: string) => view.devices.find((d) => d.id === id)?.details;

  expect(detailsOf("h-manual")).toEqual(["192.168.1.10/24"]);
  expect(detailsOf("h-empty")).toEqual(["No IPv4"]);
  expect(detailsOf("h-dhcp-pending")).toEqual(["DHCP pending"]);
  expect(detailsOf("h-dhcp-leased")).toEqual(["192.168.1.100/24 · DHCP"]);
  expect(detailsOf("r-empty")).toEqual(["2 ports"]);
  expect(detailsOf("r-configured")).toEqual([
    "eth0 192.168.1.1/24",
    "eth1 192.168.2.1/24",
  ]);
  expect(detailsOf("r-many")).toEqual(["eth0 10.0.0.1/24", "+2 more · 3 ports"]);
  expect(detailsOf("sw-1")).toEqual(["4 ports"]);
});

const icmpFrame = (
  id: string,
  type: 0 | 3 | 8 | 11,
): EthernetFrame => ({
  id,
  rootId: id,
  srcMac: "02:00:00:00:00:01",
  dstMac: "02:00:00:00:00:02",
  payload: {
    kind: "ipv4",
    src: "192.168.1.10",
    dst: "192.168.1.20",
    ttl: 64,
    identification: 1,
    checksum: 0,
    payload: {
      kind: "icmp",
      type,
      code: 0,
      identifier: 1,
      sequence: 1,
      checksum: 0,
      data: "",
      quote: null,
    },
  },
});

const arpFrame = (id: string, opcode: "request" | "reply"): EthernetFrame => ({
  id,
  rootId: id,
  srcMac: "02:00:00:00:00:01",
  dstMac: opcode === "request" ? "ff:ff:ff:ff:ff:ff" : "02:00:00:00:00:02",
  payload: {
    kind: "arp",
    opcode,
    senderIp: "192.168.1.10",
    targetIp: "192.168.1.1",
    senderMac: "02:00:00:00:00:01",
    targetMac: opcode === "request" ? "00:00:00:00:00:00" : "02:00:00:00:00:02",
  },
});

const dhcpFrame = (
  id: string,
  message: "discover" | "offer" | "request" | "ack",
): EthernetFrame => ({
  id,
  rootId: id,
  srcMac: "02:00:00:00:00:01",
  dstMac: "ff:ff:ff:ff:ff:ff",
  payload: {
    kind: "ipv4",
    src: "0.0.0.0",
    dst: "255.255.255.255",
    ttl: 64,
    identification: 1,
    checksum: 0,
    payload: {
      kind: "udp",
      srcPort: 68,
      dstPort: 67,
      checksum: 0,
      payload: {
        kind: "dhcp",
        message,
        transaction: 1,
        clientMac: "02:00:00:00:00:01",
        clientId: "host-1",
        serverId: null,
        offer: null,
        broadcast: true,
      },
    },
  },
});

it("classifies ICMP, ARP, DHCP, and ICMP error frames with distinct icons and labels", () => {
  expect(describeFrame(icmpFrame("f1", 8))).toEqual({
    kind: "icmp-request",
    tone: "request",
    icon: "send-horizontal",
    label: "ICMP request",
  });
  expect(describeFrame(icmpFrame("f2", 0))).toEqual({
    kind: "icmp-reply",
    tone: "reply",
    icon: "reply",
    label: "ICMP reply",
  });
  expect(describeFrame(icmpFrame("f3", 3))).toEqual({
    kind: "icmp-error",
    tone: "error",
    icon: "alert-triangle",
    label: "ICMP unreachable",
  });
  expect(describeFrame(icmpFrame("f4", 11))).toEqual({
    kind: "icmp-error",
    tone: "error",
    icon: "alert-triangle",
    label: "ICMP time exceeded",
  });
  expect(describeFrame(arpFrame("f5", "request"))).toEqual({
    kind: "arp-request",
    tone: "arp",
    icon: "radio",
    label: "ARP request",
  });
  expect(describeFrame(arpFrame("f6", "reply"))).toEqual({
    kind: "arp-reply",
    tone: "arp",
    icon: "radio-receiver",
    label: "ARP reply",
  });
  expect(describeFrame(dhcpFrame("f7", "discover"))).toEqual({
    kind: "dhcp",
    tone: "dhcp",
    icon: "key-round",
    label: "DHCP discover",
  });
  expect(describeFrame(dhcpFrame("f8", "ack"))).toEqual({
    kind: "dhcp",
    tone: "dhcp",
    icon: "key-round",
    label: "DHCP ack",
  });
});

it("highlights active link and both endpoints, dims others, tracks reverse direction, and changes eventKey on repeated frames", () => {
  const document = emptyDocument();
  document.network = fixture("lan");
  document.layout = {
    a: { name: "Host A", x: -4, z: 0 },
    s1: { name: "Switch 1", x: 0, z: 0 },
    b: { name: "Host B", x: 4, z: 0 },
  };
  const firstEvent: SimEvent = {
    id: "op1:4",
    index: 4,
    time: 4,
    causeId: null,
    kind: "ethernet.forwarded",
    protocols: ["ethernet"],
    deviceIds: ["a", "s1"],
    linkIds: ["l1"],
    before: [],
    after: [icmpFrame("f1", 8)],
    changes: [],
    detail: { kind: "explanation", subject: "link" },
  };
  const firstProjection: Projection = {
    ...idleProjection(document.network),
    operationId: "op1",
    cursor: 4,
    frontier: 4,
    status: "active",
    event: firstEvent,
  };
  const view1 = buildFlowView(document, firstProjection, null);
  expect(view1.links.find((l) => l.id === "l1")).toMatchObject({
    active: true,
    reverse: false,
    tone: "request",
    dimmed: false,
  });
  expect(view1.links.find((l) => l.id === "l2")).toMatchObject({
    active: false,
    dimmed: true,
  });
  expect(view1.devices.find((d) => d.id === "a")).toMatchObject({
    highlight: { role: "endpoint", tone: "request" },
    dimmed: false,
  });
  expect(view1.devices.find((d) => d.id === "s1")).toMatchObject({
    highlight: { role: "endpoint", tone: "request" },
    dimmed: false,
  });
  expect(view1.devices.find((d) => d.id === "b")).toMatchObject({
    highlight: null,
    dimmed: true,
  });
  expect(view1.packets).toEqual([
    {
      id: "f1",
      rootId: "f1",
      linkId: "l1",
      at: 0.5,
      kind: "icmp-request",
      tone: "request",
      icon: "send-horizontal",
      label: "ICMP request",
      reverse: false,
    },
  ]);

  // Reversed reply on the same link changes direction, tone, icon, and eventKey.
  const reverseEvent: SimEvent = {
    ...firstEvent,
    id: "op1:9",
    index: 9,
    deviceIds: ["s1", "a"],
    after: [icmpFrame("f2", 0)],
  };
  const view2 = buildFlowView(
    document,
    { ...firstProjection, cursor: 9, frontier: 9, event: reverseEvent },
    null,
  );
  expect(view2.eventKey).not.toBe(view1.eventKey);
  expect(view2.links.find((l) => l.id === "l1")).toMatchObject({
    active: true,
    reverse: true,
    tone: "reply",
  });
  expect(view2.packets[0]).toMatchObject({
    kind: "icmp-reply",
    icon: "reply",
    label: "ICMP reply",
    reverse: true,
  });
});

it("highlights device-only switch forwarding and route lookup without creating phantom links or packets", () => {
  const document = emptyDocument();
  document.network = fixture("lan");
  document.layout = {
    a: { name: "Host A", x: -4, z: 0 },
    s1: { name: "Switch 1", x: 0, z: 0 },
    b: { name: "Host B", x: 4, z: 0 },
  };
  const switchEvent: SimEvent = {
    id: "op1:5",
    index: 5,
    time: 5,
    causeId: null,
    kind: "ethernet.forwarded",
    protocols: ["ethernet"],
    deviceIds: ["s1"],
    linkIds: [],
    before: [icmpFrame("f1", 8)],
    after: [icmpFrame("f1", 8)],
    changes: [],
    detail: { kind: "explanation", subject: "switch" },
  };
  const view = buildFlowView(
    document,
    {
      ...idleProjection(document.network),
      operationId: "op1",
      cursor: 5,
      frontier: 5,
      status: "active",
      event: switchEvent,
    },
    null,
  );
  expect(view.packets).toEqual([]);
  expect(view.links.every((l) => !l.active && l.dimmed)).toBe(true);
  expect(view.devices.find((d) => d.id === "s1")).toMatchObject({
    highlight: {
      role: "local",
      tone: "request",
      icon: "network",
      label: "Forwarding",
    },
    dimmed: false,
  });
  expect(view.devices.find((d) => d.id === "a")?.dimmed).toBe(true);
  expect(view.devices.find((d) => d.id === "b")?.dimmed).toBe(true);

  const routeEvent: SimEvent = {
    ...switchEvent,
    id: "op1:6",
    index: 6,
    kind: "route.selected",
    protocols: ["ipv4"],
    deviceIds: ["b"],
    detail: { kind: "route", routeId: "r1", outPortId: "eth0", nextHop: "192.168.1.2" },
  };
  expect(describeDeviceEvent(routeEvent)).toEqual({
    tone: "request",
    icon: "route",
    label: "Route lookup",
  });
});

it("resolves visual travel direction and glyph mirroring from actual endpoint geometry", () => {
  expect(resolveTravelDirection(0, 0, 200, 0, false)).toBe("right");
  expect(resolveTravelDirection(0, 0, 200, 0, true)).toBe("left");
  expect(resolveTravelDirection(200, 0, 0, 0, false)).toBe("left");
  expect(resolveTravelDirection(0, 0, 0, 200, false)).toBe("down");
  expect(resolveTravelDirection(0, 0, 0, 200, true)).toBe("up");

  expect(shouldFlipPacketIcon("send-horizontal", "right")).toBe(false);
  expect(shouldFlipPacketIcon("send-horizontal", "left")).toBe(true);
  expect(shouldFlipPacketIcon("reply", "left")).toBe(false);
  expect(shouldFlipPacketIcon("reply", "right")).toBe(true);
  expect(shouldFlipPacketIcon("radio", "left")).toBe(false);
});

it("manages presentational exit transitions cleanly across enter, exit, rapid navigation, re-entry, and immediate clear", () => {
  const idle = createExitTransitionState<string>(null, null);

  // Entering from idle spawns no exit ghost.
  const entered = advanceExitTransition(idle, "step-1", "ARP request", false);
  expect(entered.exiting).toBeNull();

  // Staying on the same key (e.g. device drag or pause/play) never spawns a ghost.
  const unchanged = advanceExitTransition(entered, "step-1", "ARP request", false);
  expect(unchanged).toBe(entered);

  // Leaving an active step spawns one exiting snapshot.
  const exited = advanceExitTransition(entered, null, null, false);
  expect(exited.exiting).toEqual({ id: 1, value: "ARP request" });

  // Re-entering before the exit finishes cancels the old ghost immediately so they never stack.
  const reentered = advanceExitTransition(exited, "step-1", "ARP request", false);
  expect(reentered.exiting).toBeNull();

  // Rapid swaps replace the prior ghost without stacking; stale timer IDs are ignored.
  const swapped1 = advanceExitTransition(reentered, "step-2", "ICMP request", false);
  expect(swapped1.exiting).toEqual({ id: 2, value: "ARP request" });
  const swapped2 = advanceExitTransition(swapped1, "step-3", "ICMP reply", false);
  expect(swapped2.exiting).toEqual({ id: 3, value: "ICMP request" });
  expect(clearExitedTransition(swapped2, 2)).toBe(swapped2);
  expect(clearExitedTransition(swapped2, 3).exiting).toBeNull();

  // Reduced motion or reset/cancel (immediateClear) clears any ghost immediately.
  const cleared = advanceExitTransition(swapped2, null, null, true);
  expect(cleared.exiting).toBeNull();
  const reducedSwap = advanceExitTransition(entered, null, null, true);
  expect(reducedSwap.exiting).toBeNull();
});
