import type { Device, NetworkConfig, Port } from "../domain/types";
import type { Lab } from "./labs";

function port(id: string, suffix: string, ip: string | null, prefix = 24): Port {
  return { id, mac: `02:00:00:00:00:${suffix}`, address: ip ? { ip, prefix } : null };
}

function host(n: number, ip: string, gateway: string): Device {
  return {
    id: `host-${n}`,
    kind: "host",
    ports: [port("eth0", `0${n}`, ip)],
    addressing: { mode: "manual", gateway },
  };
}

function router(n: number, ports: Port[]): Extract<Device, { kind: "router" }> {
  return {
    id: `router-${n}`,
    kind: "router",
    ports,
    routes: [],
    nat: null,
    dhcpScopes: [],
  };
}

function link(
  id: string,
  from: string,
  fromPort: string,
  to: string,
  toPort = "eth0",
): NetworkConfig["links"][number] {
  return {
    id,
    ends: [
      { deviceId: from, portId: fromPort },
      { deviceId: to, portId: toPort },
    ],
  };
}

const source = host(1, "192.168.1.10", "192.168.1.1");
const destination = host(2, "192.168.2.10", "192.168.2.1");
const gateway = port("eth0", "11", "192.168.1.1");
const firstLink = link("link-1", "host-1", "eth0", "router-1");
const singleRouterLayout = {
  "host-1": { name: "Host 1", x: -4, z: 2 },
  "router-1": { name: "Router 1", x: 0, z: -2 },
  "host-2": { name: "Host 2", x: 4, z: 2 },
};

const transit = link("link-2", "router-1", "eth1", "router-2");
const westRouter = {
  ...router(1, [gateway, port("eth1", "12", "10.0.0.0", 31)]),
  routes: [
    {
      id: "to-east",
      destination: { ip: "192.168.2.0", prefix: 24 },
      nextHop: "10.0.0.1",
      outPortId: "eth1",
    },
  ],
};
const eastTransit = port("eth0", "21", "10.0.0.1", 31);
const eastRouter = {
  ...router(2, [eastTransit, port("eth1", "22", "192.168.2.1")]),
  routes: [
    {
      id: "to-west",
      destination: { ip: "192.168.1.0", prefix: 24 },
      nextHop: "10.0.0.0",
      outPortId: "eth0",
    },
  ],
};

const loopSubnet = { ip: "198.51.100.0", prefix: 24 };

export const additionalPresets: readonly Lab[] = [
  {
    id: "two-subnets",
    kind: "preset",
    title: "Two Subnets with a Router",
    summary: "See why a host sends packets for another subnet to its gateway.",
    tags: ["ARP", "IPv4", "ICMP"],
    steps: [
      "Start a ping from Host 1 (192.168.1.10) to Host 2 at 192.168.2.10.",
      "Step through the first ARP request. Host 1 asks for the MAC address of its gateway, 192.168.1.1, because Host 2 is outside its /24 subnet.",
      "At Router 1, compare the incoming and outgoing Echo Request. The IPv4 addresses stay the same while TTL falls from 64 to 63. Follow the Echo Reply back.",
    ],
    network: {
      devices: [source, router(1, [gateway, port("eth1", "12", "192.168.2.1")]), destination],
      links: [firstLink, link("link-2", "router-1", "eth1", "host-2")],
    },
    layout: singleRouterLayout,
  },
  {
    id: "multi-router-transit",
    kind: "preset",
    title: "Multi-Router Transit (/31 Static Routing)",
    summary: "Follow a round trip over a point-to-point link where both /31 addresses are usable.",
    tags: ["IPv4", "Static routing", "ICMP"],
    steps: [
      "Start a ping from Host 1 (192.168.1.10) to Host 2 at 192.168.2.10.",
      "Watch Router 1 select its static route to 192.168.2.0/24 via 10.0.0.1. Router 2 then forwards the Echo Request to Host 2.",
      "Follow the Echo Reply. Router 2 uses its return route to 192.168.1.0/24 via 10.0.0.0, the other endpoint of the /31 link.",
    ],
    network: {
      devices: [source, westRouter, eastRouter, destination],
      links: [firstLink, transit, link("link-3", "router-2", "eth1", "host-2")],
    },
    layout: {
      "host-1": { name: "Host 1", x: -6, z: 2 },
      "router-1": { name: "Router 1", x: -2, z: -2 },
      "router-2": { name: "Router 2", x: 2, z: -2 },
      "host-2": { name: "Host 2", x: 6, z: 2 },
    },
  },
  {
    id: "dhcp-dora",
    kind: "preset",
    title: "Automatic Addressing (DHCP DORA)",
    summary: "Watch a host acquire its first IPv4 address from a router over DHCP.",
    tags: ["DHCP", "UDP", "IPv4"],
    steps: [
      "Select Host 1. Under Services, choose Request network configuration to start DHCP.",
      "Step through Discover, Offer, Request and ACK. Host 1 broadcasts from 0.0.0.0 to 255.255.255.255 before it has an address.",
      "After the ACK, check the DHCP client on Host 1. Router 1 assigned 192.168.1.100/24 with gateway 192.168.1.1. Leases in this lab never expire.",
    ],
    network: {
      devices: [
        {
          id: "host-1",
          kind: "host",
          addressing: { mode: "dhcp" },
          ports: [port("eth0", "01", null)],
        },
        {
          ...router(1, [gateway]),
          dhcpScopes: [
            {
              id: "lan",
              portId: "eth0",
              enabled: true,
              first: "192.168.1.100",
              last: "192.168.1.199",
              gateway: "192.168.1.1",
            },
          ],
        },
      ],
      links: [firstLink],
    },
    layout: {
      "host-1": { name: "Host 1", x: -3, z: 0 },
      "router-1": { name: "Router 1", x: 3, z: 0 },
    },
  },
  {
    id: "icmp-pat",
    kind: "preset",
    title: "NAT / ICMP PAT Boundary",
    summary: "See how a router uses an ICMP Echo identifier to deliver a reply to a private address.",
    tags: ["NAT", "ICMP", "IPv4"],
    steps: [
      "Start a ping from Host 1 (192.168.1.10) to Host 2 at 203.0.113.10.",
      "At Router 1, compare the Echo Request before and after translation. Its source becomes 203.0.113.1. Check the inside and outside ICMP identifiers in the router’s PAT binding.",
      "Follow the Echo Reply to 203.0.113.1. Router 1 uses the binding to restore the original identifier and destination 192.168.1.10.",
    ],
    network: {
      devices: [
        source,
        {
          ...router(1, [gateway, port("eth1", "12", "203.0.113.1")]),
          nat: {
            enabled: true,
            insidePortIds: ["eth0"],
            outsidePortId: "eth1",
            sourceNetworks: [{ ip: "192.168.1.0", prefix: 24 }],
          },
        },
        host(2, "203.0.113.10", "203.0.113.1"),
      ],
      links: [firstLink, link("link-2", "router-1", "eth1", "host-2")],
    },
    layout: singleRouterLayout,
  },
  {
    id: "routing-loop",
    kind: "preset",
    title: "Routing Loop (TTL Expiry)",
    summary: "Trace a deliberate routing loop and discover how TTL stops a packet from circulating forever.",
    tags: ["IPv4", "Static routing", "ICMP"],
    steps: [
      "Start a ping from Host 1 (192.168.1.10) to 198.51.100.10. This ping is meant to fail.",
      "Both routers point to each other for 198.51.100.0/24. Watch the Echo Request bounce between 10.0.0.0 and 10.0.0.1 as each hop subtracts one from TTL.",
      "Continue until TTL expires. Look for ICMP Time Exceeded (type 11) returning to Host 1 instead of an Echo Reply.",
    ],
    network: {
      devices: [
        source,
        {
          ...westRouter,
          routes: [
            { id: "loop", destination: loopSubnet, nextHop: "10.0.0.1", outPortId: "eth1" },
          ],
        },
        {
          ...router(2, [eastTransit]),
          routes: [
            ...eastRouter.routes,
            { id: "loop", destination: loopSubnet, nextHop: "10.0.0.0", outPortId: "eth0" },
          ],
        },
      ],
      links: [firstLink, transit],
    },
    layout: {
      "host-1": { name: "Host 1", x: -4, z: 2 },
      "router-1": { name: "Router 1", x: 0, z: -2 },
      "router-2": { name: "Router 2", x: 4, z: 2 },
    },
  },
];
