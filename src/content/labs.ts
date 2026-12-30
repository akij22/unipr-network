import { additionalChallenges } from "./challenges";
import { additionalPresets } from "./presets";
import type { NetworkConfig } from "../domain/types";
import type { Operation } from "../simulation/types";

type PingEndpoints = Readonly<{
  sourceId: string;
  targetId: string;
  destination: string;
}>;

export type Verification = PingEndpoints & (
  | Readonly<{ kind: "routed-ping"; routerIds: readonly string[]; requireUntranslated?: boolean }>
  | Readonly<{ kind: "switched-ping"; switchIds: readonly string[] }>
  | Readonly<{ kind: "dhcp-ping" | "pat-ping"; routerId: string }>
);

type LabDetails = Readonly<{
  id: string;
  title: string;
  summary: string;
  tags: readonly string[];
  network: NetworkConfig;
  layout: Record<string, { name: string; x: number; z: number }>;
}>;

export type Lab = LabDetails &
  (
    | Readonly<{
        kind: "preset";
        steps: readonly string[];
        suggestedOperation?: Operation;
      }>
    | Readonly<{
        kind: "challenge";
        difficulty: "beginner" | "intermediate" | "advanced";
        symptom: string;
        objective: string;
        hints: readonly string[];
        explanation: string;
        verification: Verification;
      }>
  );

export const labs: readonly Lab[] = [
  {
    id: "switched-lan",
    kind: "preset",
    title: "Switched LAN",
    summary: "Ping across a switch to see how hosts resolve IPv4 addresses with ARP and how the switch learns MAC addresses.",
    tags: ["Ethernet", "ARP", "IPv4", "ICMP"],
    suggestedOperation: {
      kind: "ping",
      sourceId: "host-1",
      destination: "192.168.1.20",
    },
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
  ...additionalPresets,
  {
    id: "missing-default-gateway",
    kind: "challenge",
    title: "Missing Default Gateway",
    difficulty: "beginner",
    summary:
      "Find out why a host can reach its local router but cannot ping another subnet.",
    tags: ["IPv4", "ARP", "ICMP"],
    symptom:
      "Host 1 can ping 192.168.1.1, but a ping to Host 2 at 192.168.2.10 fails.",
    objective:
      "Ping Host 2 (192.168.2.10) from Host 1 through Router 1. Keep the hosts in separate broadcast domains.",
    hints: [
      "Try both pings from Host 1. Does the failed ping get as far as an ARP request?",
      "Compare Host 1’s /24 subnet with the destination. Which device can forward a packet between them?",
      "Inspect Router 1’s interface on Host 1’s link. Compare its address with Host 1’s default gateway setting.",
    ],
    explanation:
      "Host 1 has no default gateway. It can reach its own subnet directly, but it needs a next hop for 192.168.2.10. Set Host 1’s default gateway to 192.168.1.1, the address of Router 1 on its link. Host 1 can then use ARP to find the router’s MAC address while keeping Host 2 as the IPv4 destination.",
    verification: {
      kind: "routed-ping",
      sourceId: "host-1",
      targetId: "host-2",
      destination: "192.168.2.10",
      routerIds: ["router-1"],
    },
    network: {
      devices: [
        ...[1, 2].map((n) => ({
          id: `host-${n}`,
          kind: "host" as const,
          addressing: {
            mode: "manual" as const,
            gateway: n === 1 ? null : "192.168.2.1",
          },
          ports: [
            {
              id: "eth0",
              mac: `02:00:00:00:00:0${n}`,
              address: { ip: `192.168.${n}.10`, prefix: 24 },
            },
          ],
        })),
        {
          id: "router-1",
          kind: "router",
          routes: [],
          dhcpScopes: [],
          nat: null,
          ports: [1, 2].map((n) => ({
            id: `eth${n - 1}`,
            mac: `02:00:00:00:01:0${n}`,
            address: { ip: `192.168.${n}.1`, prefix: 24 },
          })),
        },
      ],
      links: [1, 2].map((n) => ({
        id: `link-${n}`,
        ends: [
          { deviceId: `host-${n}`, portId: "eth0" },
          { deviceId: "router-1", portId: `eth${n - 1}` },
        ],
      })),
    },
    layout: {
      "host-1": { name: "Host 1", x: -4, z: 2 },
      "router-1": { name: "Router 1", x: 0, z: -2 },
      "host-2": { name: "Host 2", x: 4, z: 2 },
    },
  },
  ...additionalChallenges,
];
