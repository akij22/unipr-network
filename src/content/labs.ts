import type { NetworkConfig } from "../domain/types";

export type Lab = Readonly<{
  id: string;
  kind: "preset";
  title: string;
  summary: string;
  tags: readonly string[];
  steps: readonly string[];
  network: NetworkConfig;
  layout: Record<string, { name: string; x: number; z: number }>;
}>;

export const labs: readonly Lab[] = [
  {
    id: "switched-lan",
    kind: "preset",
    title: "Switched LAN",
    summary: "Ping across a switch to see how hosts resolve IPv4 addresses with ARP and how the switch learns MAC addresses.",
    tags: ["Ethernet", "ARP", "IPv4", "ICMP"],
    steps: [
      "Choose Start simulation (Start on a phone). Select Host 1 as the source, enter 192.168.1.20 for Host 2 and choose Start ping.",
      "Use Next (the right arrow) to reach the ARP request. Find the broadcast Destination MAC ff:ff:ff:ff:ff:ff in the packet. Choose Full packet and step through Host 2’s ARP reply and the ICMP exchange.",
      "Select Switch 1 on the canvas and open Tables. On a phone, tap Expand for more room. The switch learned each source MAC on its incoming port. Look for Host 1 on p1 and Host 2 on p2.",
      "Select Host 1 and open Tables. Find 192.168.1.20 in the ARP cache. Repeat the ping without resetting and watch how the cached MAC address lets Host 1 skip ARP.",
    ],
    network: {
      devices: [
        ...[1, 2].map((n) => ({
          id: `host-${n}`,
          kind: "host" as const,
          addressing: { mode: "manual" as const, gateway: null },
          ports: [{
            id: "eth0",
            mac: `02:00:00:00:00:0${n}`,
            address: { ip: `192.168.1.${n}0`, prefix: 24 },
          }],
        })),
        {
          id: "switch-1",
          kind: "switch",
          ports: ["p1", "p2", "p3", "p4"].map((id) => ({ id, mac: null, address: null })),
        },
      ],
      links: [1, 2].map((n) => ({
        id: `link-${n}`,
        ends: [
          { deviceId: `host-${n}`, portId: "eth0" },
          { deviceId: "switch-1", portId: `p${n}` },
        ],
      })),
    },
    layout: {
      "host-1": { name: "Host 1", x: -4, z: 2 },
      "switch-1": { name: "Switch 1", x: 0, z: -2 },
      "host-2": { name: "Host 2", x: 4, z: 2 },
    },
  },
];
