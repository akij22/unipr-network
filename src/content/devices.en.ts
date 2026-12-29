import type { DeviceKind } from "../domain/types";

export type DeviceLayerTone = "ipv4" | "ethernet" | "physical";

export interface DeviceCatalogEntry {
  readonly kind: DeviceKind;
  readonly label: string;
  readonly layer: "L1" | "L2" | "L3";
  readonly role: string;
  readonly layerTone: DeviceLayerTone;
  readonly defaultPorts: string;
  readonly mobileMeta: string;
  readonly mobileSummary: string;
  readonly description: string;
  readonly capabilities: readonly string[];
}

export const DEVICE_CATALOG: readonly DeviceCatalogEntry[] = [
  {
    kind: "host",
    label: "Host",
    layer: "L3",
    role: "Endpoint",
    layerTone: "ipv4",
    defaultPorts: "1 port · eth0",
    mobileMeta: "L3 · 1 port",
    mobileSummary: "Send/receive IPv4; manual or DHCP.",
    description:
      "End station that sends and receives IPv4 traffic. Supports manual or DHCP addressing, ARP resolution, and a built-in terminal for ping.",
    capabilities: ["IPv4", "ARP", "DHCP client", "Terminal"],
  },
  {
    kind: "router",
    label: "Router",
    layer: "L3",
    role: "Boundary",
    layerTone: "ipv4",
    defaultPorts: "2 ports · eth0–eth1",
    mobileMeta: "L3 · 2 ports",
    mobileSummary: "Connect IPv4 networks; DHCP & NAT.",
    description:
      "Connects separate IPv4 networks and forwards packets by longest-prefix match. Can serve DHCP leases and translate ICMP with NAT/PAT.",
    capabilities: ["Routing", "DHCP server", "ICMP NAT/PAT"],
  },
  {
    kind: "switch",
    label: "Switch",
    layer: "L2",
    role: "Switching",
    layerTone: "ethernet",
    defaultPorts: "4 ports · p1–p4",
    mobileMeta: "L2 · 4 ports",
    mobileSummary: "Learn MACs and forward L2 frames.",
    description:
      "Connects devices within one broadcast domain. Learns source MAC addresses per port and forwards known frames selectively.",
    capabilities: ["MAC learning", "Unicast forwarding"],
  },
  {
    kind: "bridge",
    label: "Bridge",
    layer: "L2",
    role: "Bridging",
    layerTone: "ethernet",
    defaultPorts: "2 ports · p1–p2",
    mobileMeta: "L2 · 2 ports",
    mobileSummary: "Link 2 segments with MAC learning.",
    description:
      "Links two Ethernet segments inside one broadcast domain. Filters and forwards frames using a learned MAC table, like a two-port switch.",
    capabilities: ["MAC learning", "2 segments"],
  },
  {
    kind: "hub",
    label: "Hub",
    layer: "L1",
    role: "Repeating",
    layerTone: "physical",
    defaultPorts: "4 ports · p1–p4",
    mobileMeta: "L1 · 4 ports",
    mobileSummary: "Repeat every frame on other ports.",
    description:
      "Repeats every incoming frame out of all other ports without learning addresses. Useful to contrast blind flooding with switching.",
    capabilities: ["Flood all ports", "No MAC table"],
  },
];

export const DEVICE_CATALOG_BY_KIND: Record<DeviceKind, DeviceCatalogEntry> =
  Object.fromEntries(
    DEVICE_CATALOG.map((entry) => [entry.kind, entry]),
  ) as Record<DeviceKind, DeviceCatalogEntry>;
