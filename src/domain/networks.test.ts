import { describe, expect, it } from "vitest";
import { analyzeTopologyNetworks } from "./networks";
import type { NetworkConfig } from "./types";

describe("analyzeTopologyNetworks", () => {
  it("groups L2 broadcast domains, separates boundary routers, and excludes unconnected devices", () => {
    const config: NetworkConfig = {
      devices: [
        {
          id: "pc-1",
          kind: "host",
          addressing: { mode: "manual", gateway: "192.168.1.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:01:01",
              address: { ip: "192.168.1.10", prefix: 24 },
            },
          ],
        },
        {
          id: "sw-1",
          kind: "switch",
          ports: [
            { id: "p1", mac: null, address: null },
            { id: "p2", mac: null, address: null },
          ],
        },
        {
          id: "r-1",
          kind: "router",
          routes: [],
          dhcpScopes: [],
          nat: null,
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:02:01",
              address: { ip: "192.168.1.1", prefix: 24 },
            },
            {
              id: "eth1",
              mac: "02:00:00:00:02:02",
              address: { ip: "10.0.0.1", prefix: 24 },
            },
          ],
        },
        {
          id: "pc-2",
          kind: "host",
          addressing: { mode: "manual", gateway: "10.0.0.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:03:01",
              address: { ip: "10.0.0.20", prefix: 24 },
            },
          ],
        },
        {
          id: "hub-idle",
          kind: "hub",
          ports: [{ id: "p1", mac: null, address: null }],
        },
      ],
      links: [
        {
          id: "l1",
          ends: [
            { deviceId: "pc-1", portId: "eth0" },
            { deviceId: "sw-1", portId: "p1" },
          ],
        },
        {
          id: "l2",
          ends: [
            { deviceId: "sw-1", portId: "p2" },
            { deviceId: "r-1", portId: "eth0" },
          ],
        },
        {
          id: "l3",
          ends: [
            { deviceId: "r-1", portId: "eth1" },
            { deviceId: "pc-2", portId: "eth0" },
          ],
        },
      ],
    };

    const result = analyzeTopologyNetworks(config, {
      names: {
        "pc-1": "PC 1",
        "sw-1": "Switch 1",
        "r-1": "Router 1",
        "pc-2": "PC 2",
        "hub-idle": "Spare Hub",
      },
    });

    expect(result.unconnectedDeviceIds).toEqual(["hub-idle"]);
    expect(result.networks).toHaveLength(2);

    const lanA = result.networks.find((n) => n.label === "192.168.1.0/24")!;
    const lanB = result.networks.find((n) => n.label === "10.0.0.0/24")!;
    expect(lanA.members.map((m) => m.deviceId)).toEqual(["pc-1", "sw-1"]);
    expect(lanA.boundaryRouters.map((r) => `${r.routerId}/${r.portId}`)).toEqual(
      ["r-1/eth0"],
    );
    expect(lanB.members.map((m) => m.deviceId)).toEqual(["pc-2"]);
    expect(lanB.boundaryRouters.map((r) => `${r.routerId}/${r.portId}`)).toEqual(
      ["r-1/eth1"],
    );
    expect(lanA.issues).toHaveLength(0);
    expect(lanB.issues).toHaveLength(0);

    const aToB = result.paths.find(
      (p) => p.fromId === lanA.id && p.toId === lanB.id,
    )!;
    expect(aToB.status).toBe("reachable");
    expect(aToB.returnOk).toBe(true);
    expect(aToB.hops.map((h) => h.label)).toEqual([
      "192.168.1.0/24",
      "Router 1",
      "10.0.0.0/24",
    ]);
  });

  it("identifies transit /31 networks, NAT paths, one-way routes, and diagnostics", () => {
    const config: NetworkConfig = {
      devices: [
        {
          id: "pc-1",
          kind: "host",
          addressing: { mode: "dhcp" },
          ports: [{ id: "eth0", mac: "02:00:00:00:01:01", address: null }],
        },
        {
          id: "r-1",
          kind: "router",
          routes: [
            {
              id: "rt1",
              destination: { ip: "172.16.10.0", prefix: 24 },
              nextHop: "10.0.0.1",
              outPortId: "eth1",
            },
          ],
          dhcpScopes: [],
          nat: {
            enabled: true,
            insidePortIds: ["eth0"],
            outsidePortId: "eth1",
            sourceNetworks: [{ ip: "192.168.1.0", prefix: 24 }],
          },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:02:01",
              address: { ip: "192.168.1.1", prefix: 24 },
            },
            {
              id: "eth1",
              mac: "02:00:00:00:02:02",
              address: { ip: "10.0.0.0", prefix: 31 },
            },
          ],
        },
        {
          id: "r-2",
          kind: "router",
          routes: [], // No static route back to 192.168.1.0/24
          dhcpScopes: [],
          nat: null,
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:03:01",
              address: { ip: "10.0.0.1", prefix: 31 },
            },
            {
              id: "eth1",
              mac: "02:00:00:00:03:02",
              address: { ip: "172.16.10.1", prefix: 24 },
            },
          ],
        },
        {
          id: "sw-2",
          kind: "switch",
          ports: [
            { id: "p1", mac: null, address: null },
            { id: "p2", mac: null, address: null },
            { id: "p3", mac: null, address: null },
          ],
        },
        {
          id: "pc-2",
          kind: "host",
          addressing: { mode: "manual", gateway: "172.16.10.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:04:01",
              address: { ip: "172.16.10.10", prefix: 24 },
            },
          ],
        },
        {
          id: "pc-3",
          kind: "host",
          addressing: { mode: "manual", gateway: "192.168.50.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:04:02",
              address: { ip: "192.168.99.5", prefix: 24 },
            },
          ],
        },
      ],
      links: [
        {
          id: "l1",
          ends: [
            { deviceId: "pc-1", portId: "eth0" },
            { deviceId: "r-1", portId: "eth0" },
          ],
        },
        {
          id: "l2",
          ends: [
            { deviceId: "r-1", portId: "eth1" },
            { deviceId: "r-2", portId: "eth0" },
          ],
        },
        {
          id: "l3",
          ends: [
            { deviceId: "r-2", portId: "eth1" },
            { deviceId: "sw-2", portId: "p1" },
          ],
        },
        {
          id: "l4",
          ends: [
            { deviceId: "sw-2", portId: "p2" },
            { deviceId: "pc-2", portId: "eth0" },
          ],
        },
        {
          id: "l5",
          ends: [
            { deviceId: "sw-2", portId: "p3" },
            { deviceId: "pc-3", portId: "eth0" },
          ],
        },
      ],
    };

    // Before DHCP lease
    const beforeDhcp = analyzeTopologyNetworks(config, {
      names: { "pc-1": "PC 1", "r-1": "R1", "r-2": "R2", "pc-3": "PC 3" },
      activeLinkId: "l2",
    });

    const transit = beforeDhcp.networks.find((n) => n.role === "transit")!;
    expect(transit.label).toBe("10.0.0.0/31");
    expect(transit.activeInStep).toBe(true);

    const lanA = beforeDhcp.networks.find((n) => n.label === "192.168.1.0/24")!;
    expect(lanA.issues.some((i) => i.kind === "pending-ip")).toBe(true);

    const lanB = beforeDhcp.networks.find((n) =>
      n.label.startsWith("Mixed subnets"),
    )!;
    expect(lanB.issues.some((i) => i.kind === "mixed-subnets")).toBe(true);
    expect(lanB.issues.some((i) => i.kind === "mismatched-gateway")).toBe(true);

    const natPath = beforeDhcp.paths.find(
      (p) => p.fromId === lanA.id && p.toId === lanB.id,
    )!;
    expect(natPath.status).toBe("nat");
    expect(natPath.returnOk).toBe(true);

    // After DHCP lease arrives at observed step
    const afterDhcp = analyzeTopologyNetworks(config, {
      names: { "pc-1": "PC 1", "r-1": "R1", "r-2": "R2", "pc-3": "PC 3" },
      portAddresses: {
        "pc-1/eth0": { ip: "192.168.1.50", prefix: 24 },
      },
      hostGateways: {
        "pc-1": "192.168.1.1",
      },
    });
    const lanAAfter = afterDhcp.networks.find(
      (n) => n.label === "192.168.1.0/24",
    )!;
    expect(lanAAfter.issues).toHaveLength(0);
    expect(lanAAfter.members[0]?.address?.ip).toBe("192.168.1.50");
  });

  it("detects duplicate subnets across disconnected segments and one-way routes", () => {
    const config: NetworkConfig = {
      devices: [
        {
          id: "pc-a",
          kind: "host",
          addressing: { mode: "manual", gateway: "10.0.1.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:01:01",
              address: { ip: "10.0.1.10", prefix: 24 },
            },
          ],
        },
        {
          id: "pc-b",
          kind: "host",
          addressing: { mode: "manual", gateway: "10.0.1.1" },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:01:02",
              address: { ip: "10.0.1.20", prefix: 24 },
            },
          ],
        },
        {
          id: "pc-c",
          kind: "host",
          addressing: { mode: "manual", gateway: null },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:01:03",
              address: { ip: "10.0.1.30", prefix: 24 },
            },
          ],
        },
        {
          id: "pc-d",
          kind: "host",
          addressing: { mode: "manual", gateway: null },
          ports: [
            {
              id: "eth0",
              mac: "02:00:00:00:01:04",
              address: { ip: "10.0.1.40", prefix: 24 },
            },
          ],
        },
      ],
      links: [
        {
          id: "l1",
          ends: [
            { deviceId: "pc-a", portId: "eth0" },
            { deviceId: "pc-b", portId: "eth0" },
          ],
        },
        {
          id: "l2",
          ends: [
            { deviceId: "pc-c", portId: "eth0" },
            { deviceId: "pc-d", portId: "eth0" },
          ],
        },
      ],
    };

    const result = analyzeTopologyNetworks(config);
    expect(result.networks).toHaveLength(2);
    expect(
      result.networks.every((n) =>
        n.issues.some((i) => i.kind === "duplicate-subnet"),
      ),
    ).toBe(true);
  });
});
