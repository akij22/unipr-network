import type { Lab } from "./labs";
import {
  destination, eastRouter, firstLink, gateway, host, link, port, router,
  singleRouterLayout, source, transit, westRouter,
} from "./lab-network";

const endpoints = { sourceId: "host-1", targetId: "host-2", destination: "192.168.2.10" };
const routedLinks = [firstLink, link("link-2", "router-1", "eth1", "host-2")];
const lanRouter = router(1, [gateway, port("eth1", "12", "192.168.2.1")]);

export const additionalChallenges: readonly Lab[] = [
  {
    id: "subnet-mask-mismatch",
    kind: "challenge",
    title: "Subnet Mask Mismatch",
    difficulty: "beginner",
    summary: "Investigate why a host looks for a remote peer on its local link.",
    tags: ["IPv4", "ARP", "ICMP"],
    symptom: "Host 1 has a gateway but gets no ARP reply when it pings Host 2.",
    objective: "Ping Host 2 (192.168.2.10) from Host 1 through Router 1 in both directions. Keep the hosts in separate broadcast domains.",
    hints: [
      "Start the ping and inspect the target IPv4 address in the first ARP request.",
      "Which addresses does Host 1 consider local? Compare its prefix with Router 1’s eth0 prefix.",
      "For a remote destination, Host 1 should ask for the MAC address of 192.168.1.1.",
    ],
    explanation: "Host 1’s /16 includes 192.168.2.10, so it sends an ARP request for Host 2. Routers do not forward that broadcast. Change Host 1’s prefix to 24 to match Router 1’s eth0. Host 1 will then send the packet to its gateway.",
    verification: { ...endpoints, kind: "routed-ping", routerIds: ["router-1"] },
    network: {
      devices: [host(1, "192.168.1.10", "192.168.1.1", 16), lanRouter, destination],
      links: routedLinks,
    },
    layout: singleRouterLayout,
  },
  {
    id: "missing-return-route",
    kind: "challenge",
    title: "Missing Return Route",
    difficulty: "intermediate",
    summary: "Trace a reply that disappears between two routed networks.",
    tags: ["IPv4", "Static routing", "ICMP"],
    symptom: "Host 2 receives the Echo Request from Host 1, but the reply never makes it back.",
    objective: "Ping Host 2 (192.168.2.10) from Host 1 through Router 1 and Router 2. Route the reply through Router 2 and Router 1 without NAT.",
    hints: [
      "Step past Host 2’s Echo Reply. Which router first needs to forward it?",
      "Look for a route covering 192.168.1.10 in that router’s table.",
      "Both addresses on the /31 transit link are usable. Which one belongs to Router 1?",
    ],
    explanation: "Router 2 has no route to Host 1’s subnet. Add a route on Router 2 to 192.168.1.0/24 via 10.0.0.0 on eth0. That next hop is Router 1’s address on the /31 link. Router 1 can deliver the reply directly to Host 1.",
    verification: { ...endpoints, kind: "routed-ping", routerIds: ["router-1", "router-2"], requireUntranslated: true },
    network: {
      devices: [source, westRouter, { ...eastRouter, routes: [] }, destination],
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
    id: "ethernet-switching-loop",
    kind: "challenge",
    title: "Ethernet Switching Loop",
    difficulty: "intermediate",
    summary: "Restore switched connectivity by breaking a cycle in the cabling.",
    tags: ["Ethernet", "ARP", "ICMP"],
    symptom: "The simulator blocks even a local ping because broadcasts could circulate indefinitely.",
    objective: "Remove all Ethernet loops and ping Host 2 (192.168.1.20) from Host 1 on one broadcast domain through Switch 1 and Switch 2.",
    hints: [
      "Trace the cables between switches. Can a broadcast return to the switch where it started?",
      "Keep both host cables. Look for two paths between Switch 1 and Switch 2.",
      "Remove one cable from the triangle and check that the hosts still have a path.",
    ],
    explanation: "The three switches form a cycle. The lab has no spanning tree protocol to block a redundant path, so it prevents simulation. Remove the cable between Switch 2 and Switch 3, for example. The remaining links carry ARP and the ping without a loop.",
    verification: {
      ...endpoints, kind: "switched-ping", destination: "192.168.1.20", switchIds: ["switch-1", "switch-2"],
    },
    network: {
      devices: [
        host(1, "192.168.1.10", null), host(2, "192.168.1.20", null),
        ...[1, 2, 3].map((n) => ({
          id: `switch-${n}`, kind: "switch" as const,
          ports: ["p1", "p2", "p3", "p4"].map((id) => ({ id, mac: null, address: null })),
        })),
      ],
      links: [
        link("link-1", "host-1", "eth0", "switch-1", "p1"),
        link("link-2", "host-2", "eth0", "switch-2", "p1"),
        link("link-3", "switch-1", "p2", "switch-2", "p2"),
        link("link-4", "switch-1", "p3", "switch-3", "p1"),
        link("link-5", "switch-2", "p3", "switch-3", "p2"),
      ],
    },
    layout: {
      "host-1": { name: "Host 1", x: -7, z: 2 },
      "switch-1": { name: "Switch 1", x: -3, z: 2 },
      "switch-3": { name: "Switch 3", x: 0, z: -3 },
      "switch-2": { name: "Switch 2", x: 3, z: 2 },
      "host-2": { name: "Host 2", x: 7, z: 2 },
    },
  },
  {
    id: "broken-dhcp-configuration",
    kind: "challenge",
    title: "Broken DHCP Configuration",
    difficulty: "intermediate",
    summary: "Diagnose a lease that works locally but leaves a remote host unreachable.",
    tags: ["DHCP", "ARP", "IPv4", "ICMP"],
    symptom: "Host 1 obtains a lease and can ping 192.168.1.1, but it cannot reach Host 2.",
    objective: "Obtain a DHCP lease for Host 1 from Router 1, then use it to ping Host 2 (192.168.2.10) through Router 1.",
    hints: [
      "On Host 1, request network configuration under Services. Inspect the DHCP ACK.",
      "Ping Host 2 and compare the ARP target with the gateway in the lease.",
      "Which interface on Host 1’s link can forward traffic to the other subnet?",
    ],
    explanation: "Router 1 advertises 192.168.1.254 as the gateway, but no device answers ARP for that address. In Router 1’s DHCP settings for eth0, change Gateway to 192.168.1.1. Request a fresh lease on Host 1 before a manual ping. Check solution requests one automatically.",
    verification: { ...endpoints, kind: "dhcp-ping", routerId: "router-1" },
    network: {
      devices: [
        { id: "host-1", kind: "host", addressing: { mode: "dhcp" }, ports: [port("eth0", "01", null)] },
        {
          ...lanRouter,
          dhcpScopes: [{
            id: "lan", portId: "eth0", enabled: true, first: "192.168.1.100",
            last: "192.168.1.199", gateway: "192.168.1.254",
          }],
        },
        destination,
      ],
      links: routedLinks,
    },
    layout: singleRouterLayout,
  },
  {
    id: "nat-boundary-misconfiguration",
    kind: "challenge",
    title: "NAT Boundary Misconfiguration",
    difficulty: "advanced",
    summary: "Find out why a ping crosses the boundary without translation.",
    tags: ["NAT", "ICMP PAT", "IPv4"],
    symptom: "Router 1 has NAT enabled, but Host 2 sees a private source address and has no route back.",
    objective: "Ping Host 2 (203.0.113.10) from Host 1 through Router 1. Use the same ICMP PAT binding to translate the request and restore the reply.",
    hints: [
      "Compare the Echo Request on both sides of Router 1. Inspect its PAT bindings.",
      "Check which interface receives the request and which sends it out.",
      "Compare the source address of the request with the Source CIDRs in Router 1’s NAT settings.",
    ],
    explanation: "The configured 192.168.2.0/24 range excludes Host 1. Set Router 1’s NAT Source CIDRs to 192.168.1.0/24. Router 1 then translates the request to 203.0.113.1 and records the ICMP identifier mapping. Host 2 can reply locally, and Router 1 uses the binding to restore Host 1’s address and identifier.",
    verification: { ...endpoints, kind: "pat-ping", destination: "203.0.113.10", routerId: "router-1" },
    network: {
      devices: [
        source,
        {
          ...router(1, [gateway, port("eth1", "12", "203.0.113.1")]),
          nat: {
            enabled: true, insidePortIds: ["eth0"], outsidePortId: "eth1",
            sourceNetworks: [{ ip: "192.168.2.0", prefix: 24 }],
          },
        },
        host(2, "203.0.113.10", null),
      ],
      links: routedLinks,
    },
    layout: singleRouterLayout,
  },
];
