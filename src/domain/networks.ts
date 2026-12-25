import { analyzePrefix, contains, formatIPv4, parseIPv4 } from "./ipv4";
import { findL2Cycles } from "./l2-cycles";
import { portKey } from "./topology";
import type { Device, IPv4Address, NetworkConfig, PortRef } from "./types";

export type NetworkIssueKind =
  | "mixed-subnets"
  | "duplicate-subnet"
  | "pending-ip"
  | "missing-gateway"
  | "mismatched-gateway"
  | "l2-loop";

export type NetworkDiagnostic = {
  kind: NetworkIssueKind;
  severity: "warning" | "error";
  summary: string;
  deviceId?: string;
};

export type BoundaryRouterPort = {
  routerId: string;
  routerName: string;
  portId: string;
  address: IPv4Address | null;
  subnet: string | null;
  natRole: "inside" | "outside" | null;
};

export type NetworkMember = {
  deviceId: string;
  name: string;
  kind: Device["kind"];
  address: IPv4Address | null;
  subnet: string | null;
  gateway: string | null;
  dhcpPending: boolean;
};

export type AnalyzedNetwork = {
  id: string;
  label: string;
  subtitle: string;
  role: "lan" | "transit";
  colorIndex: number;
  subnets: string[];
  members: NetworkMember[];
  boundaryRouters: BoundaryRouterPort[];
  linkIds: string[];
  issues: NetworkDiagnostic[];
  activeInStep: boolean;
};

export type PathStatus =
  | "reachable"
  | "nat"
  | "one-way"
  | "unreachable"
  | "loop";

export type PathHop =
  | { kind: "network"; id: string; label: string; role: "lan" | "transit" }
  | {
      kind: "router";
      id: string;
      label: string;
      nat?: "inside-to-outside";
    };

export type InterNetworkPath = {
  fromId: string;
  toId: string;
  fromLabel: string;
  toLabel: string;
  status: PathStatus;
  hops: PathHop[];
  returnOk: boolean;
  explanation: string;
};

export type NetworkAnalysis = {
  networks: AnalyzedNetwork[];
  unconnectedDeviceIds: string[];
  paths: InterNetworkPath[];
};

export type ObservedNetworkSnapshot = {
  /** Human-readable device names keyed by deviceId. */
  names: Record<string, string>;
  /** Observed IPv4 address per portKey (`deviceId/portId`), including DHCP leases. */
  portAddresses?: Record<string, IPv4Address | null>;
  /** Observed default gateway per host deviceId, including DHCP-learned gateways. */
  hostGateways?: Record<string, string | null>;
  /** Optional active link ID at the currently viewed simulation step. */
  activeLinkId?: string | null;
  /** Optional active device ID at the currently viewed simulation step. */
  activeDeviceId?: string | null;
};

function subnetCidr(
  addr: IPv4Address | null,
  pointToPoint = false,
): string | null {
  if (!addr) return null;
  const info = analyzePrefix(addr.ip, addr.prefix, { pointToPoint });
  if (!info.ok) return null;
  return `${info.value.network}/${addr.prefix}`;
}

function stableHash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function resolvePortAddress(
  device: Device,
  portId: string,
  observed?: Record<string, IPv4Address | null>,
): IPv4Address | null {
  const key = portKey({ deviceId: device.id, portId });
  if (observed && key in observed) return observed[key] ?? null;
  return device.ports.find((p) => p.id === portId)?.address ?? null;
}

function resolveHostGateway(
  device: Device,
  observed?: Record<string, string | null>,
): string | null {
  if (device.kind !== "host") return null;
  if (observed && device.id in observed) return observed[device.id] ?? null;
  return device.addressing.mode === "manual" ? device.addressing.gateway : null;
}

function natRoleForPort(
  device: Device,
  portId: string,
): "inside" | "outside" | null {
  if (device.kind !== "router" || !device.nat?.enabled) return null;
  if (device.nat.outsidePortId === portId) return "outside";
  if (device.nat.insidePortIds.includes(portId)) return "inside";
  return null;
}

function matchRoute(
  router: Extract<Device, { kind: "router" }>,
  targetIp: string,
  observed?: Record<string, IPv4Address | null>,
): { outPortId: string; nextHop: string | null; connected: boolean } | null {
  let best: {
    prefix: number;
    outPortId: string;
    nextHop: string | null;
    connected: boolean;
  } | null = null;

  for (const port of router.ports) {
    const addr = resolvePortAddress(router, port.id, observed);
    if (!addr) continue;
    if (contains(addr, targetIp)) {
      if (!best || addr.prefix > best.prefix) {
        best = {
          prefix: addr.prefix,
          outPortId: port.id,
          nextHop: null,
          connected: true,
        };
      }
    }
  }

  for (const route of router.routes) {
    if (contains(route.destination, targetIp)) {
      if (!best || route.destination.prefix > best.prefix) {
        best = {
          prefix: route.destination.prefix,
          outPortId: route.outPortId,
          nextHop: route.nextHop,
          connected: false,
        };
      }
    }
  }

  return best;
}

function representativeIpForSubnet(cidr: string): string | null {
  const [ip, prefixStr] = cidr.split("/");
  const prefix = Number(prefixStr);
  const parsed = parseIPv4(ip ?? "");
  if (!parsed.ok || !Number.isInteger(prefix)) return null;
  if (prefix >= 31) return ip;
  return formatIPv4(parsed.value + 1);
}

/** Analyze a network topology into L2 Broadcast Domains enriched with L3 IPv4
 * Subnet metadata, Boundary Routers, Diagnostics, and Multi-hop Inter-Network
 * Paths. Pure and deterministic; independent of React and the DOM. */
export function analyzeTopologyNetworks(
  config: NetworkConfig,
  snapshot: ObservedNetworkSnapshot = { names: {} },
): NetworkAnalysis {
  const devicesById = new Map(config.devices.map((d) => [d.id, d]));
  const nameOf = (id: string) => snapshot.names[id] ?? id;

  const cabledDeviceIds = new Set<string>();
  for (const link of config.links) {
    cabledDeviceIds.add(link.ends[0].deviceId);
    cabledDeviceIds.add(link.ends[1].deviceId);
  }
  const unconnectedDeviceIds = config.devices
    .filter((d) => !cabledDeviceIds.has(d.id))
    .map((d) => d.id);

  // Connected components of cabled links define L2 Broadcast Domains.
  // Switches, bridges, and hubs pass broadcast traffic across all ports;
  // hosts and routers terminate the broadcast domain at each port.
  const linkAdj = new Map<string, Set<string>>();
  const addNodeLink = (nodeId: string, linkId: string) => {
    const set = linkAdj.get(nodeId) ?? new Set<string>();
    set.add(linkId);
    linkAdj.set(nodeId, set);
  };
  const endpointNode = (ref: PortRef): string => {
    const d = devicesById.get(ref.deviceId);
    if (d && (d.kind === "switch" || d.kind === "bridge" || d.kind === "hub")) {
      return `l2:${d.id}`;
    }
    return `port:${portKey(ref)}`;
  };

  for (const link of config.links) {
    addNodeLink(endpointNode(link.ends[0]), link.id);
    addNodeLink(endpointNode(link.ends[1]), link.id);
  }

  const linksById = new Map(config.links.map((l) => [l.id, l]));
  const visitedLinks = new Set<string>();
  const cycleLinkIds = new Set(findL2Cycles(config).flat());

  const activeLinkId = snapshot.activeLinkId ?? null;
  const activeDeviceId = snapshot.activeDeviceId ?? null;

  const rawNetworks: AnalyzedNetwork[] = [];

  for (const link of config.links) {
    if (visitedLinks.has(link.id)) continue;
    const queue = [link.id];
    const componentLinks: string[] = [];
    const seenRouterPorts = new Set<string>();
    const memberIds = new Set<string>();
    const routerPorts: PortRef[] = [];

    while (queue.length > 0) {
      const currentId = queue.pop()!;
      if (visitedLinks.has(currentId)) continue;
      visitedLinks.add(currentId);
      componentLinks.push(currentId);
      const current = linksById.get(currentId);
      if (!current) continue;

      for (const end of current.ends) {
        const d = devicesById.get(end.deviceId);
        if (!d) continue;
        if (d.kind === "router") {
          const pk = portKey(end);
          if (!seenRouterPorts.has(pk)) {
            seenRouterPorts.add(pk);
            routerPorts.push(end);
          }
        } else {
          memberIds.add(d.id);
        }
        for (const nextLinkId of linkAdj.get(endpointNode(end)) ?? []) {
          if (!visitedLinks.has(nextLinkId)) queue.push(nextLinkId);
        }
      }
    }

    const isTransit = memberIds.size === 0 && routerPorts.length === 2;
    const subnetSet = new Set<string>();

    const members: NetworkMember[] = [...memberIds]
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
      .map((deviceId) => {
        const d = devicesById.get(deviceId)!;
        const primaryPort = d.ports[0];
        const addr =
          d.kind === "host" && primaryPort
            ? resolvePortAddress(d, primaryPort.id, snapshot.portAddresses)
            : null;
        const cidr = subnetCidr(addr, false);
        if (cidr) subnetSet.add(cidr);
        const dhcpPending =
          d.kind === "host" && d.addressing.mode === "dhcp" && addr === null;
        return {
          deviceId,
          name: nameOf(deviceId),
          kind: d.kind,
          address: addr,
          subnet: cidr,
          gateway: resolveHostGateway(d, snapshot.hostGateways),
          dhcpPending,
        };
      });

    const boundaryRouters: BoundaryRouterPort[] = routerPorts
      .map((ref) => {
        const d = devicesById.get(ref.deviceId)!;
        const addr = resolvePortAddress(d, ref.portId, snapshot.portAddresses);
        const cidr = subnetCidr(addr, isTransit);
        if (cidr) subnetSet.add(cidr);
        return {
          routerId: d.id,
          routerName: nameOf(d.id),
          portId: ref.portId,
          address: addr,
          subnet: cidr,
          natRole: natRoleForPort(d, ref.portId),
        };
      })
      .sort(
        (a, b) =>
          a.routerName.localeCompare(b.routerName) ||
          a.portId.localeCompare(b.portId),
      );

    const subnets = [...subnetSet].sort();
    const label =
      subnets.length === 1
        ? subnets[0]
        : subnets.length > 1
          ? `Mixed subnets (${subnets.length})`
          : isTransit
            ? "Unaddressed transit link"
            : "Unaddressed segment";

    const sortedLinks = [...componentLinks].sort();
    const idSeed =
      subnets.length === 1
        ? `cidr:${subnets[0]}:${sortedLinks[0]}`
        : `seg:${sortedLinks.join(",")}`;
    const id = `net-${stableHash(idSeed).toString(36).slice(0, 6)}`;

    const issues: NetworkDiagnostic[] = [];
    if (componentLinks.some((lid) => cycleLinkIds.has(lid))) {
      issues.push({
        kind: "l2-loop",
        severity: "error",
        summary:
          "Layer 2 switching loop detected — simulation is blocked until broken.",
      });
    }
    if (subnets.length > 1) {
      issues.push({
        kind: "mixed-subnets",
        severity: "warning",
        summary: `Multiple IPv4 subnets on one broadcast domain (${subnets.join(", ")}).`,
      });
    }
    for (const m of members) {
      if (m.kind !== "host") continue;
      if (m.address === null) {
        issues.push({
          kind: "pending-ip",
          severity: "warning",
          deviceId: m.deviceId,
          summary: m.dhcpPending
            ? `${m.name}: waiting for DHCP lease.`
            : `${m.name}: no IPv4 address configured.`,
        });
      } else if (boundaryRouters.length > 0) {
        if (!m.gateway) {
          issues.push({
            kind: "missing-gateway",
            severity: "warning",
            deviceId: m.deviceId,
            summary: `${m.name}: no default gateway (cannot reach other networks).`,
          });
        } else if (!contains(m.address, m.gateway)) {
          issues.push({
            kind: "mismatched-gateway",
            severity: "error",
            deviceId: m.deviceId,
            summary: `${m.name}: gateway ${m.gateway} is outside ${m.subnet}.`,
          });
        }
      }
    }

    const hostCount = members.filter((m) => m.kind === "host").length;
    const l2Count = members.length - hostCount;
    const parts: string[] = [];
    if (isTransit) {
      parts.push("Point-to-point transit");
    } else {
      if (hostCount > 0)
        parts.push(`${hostCount} host${hostCount === 1 ? "" : "s"}`);
      if (l2Count > 0) parts.push(`${l2Count} L2`);
      if (boundaryRouters.length > 0)
        parts.push(
          `${boundaryRouters.length} router${boundaryRouters.length === 1 ? "" : "s"}`,
        );
    }

    const activeInStep =
      (activeLinkId !== null && componentLinks.includes(activeLinkId)) ||
      (activeDeviceId !== null &&
        (memberIds.has(activeDeviceId) ||
          boundaryRouters.some((r) => r.routerId === activeDeviceId)));

    rawNetworks.push({
      id,
      label,
      subtitle: parts.join(" · ") || "Broadcast domain",
      role: isTransit ? "transit" : "lan",
      colorIndex: stableHash(subnets[0] ?? id) % 6,
      subnets,
      members,
      boundaryRouters,
      linkIds: sortedLinks,
      issues,
      activeInStep,
    });
  }

  // Detect duplicate / split subnets across disconnected broadcast domains.
  const cidrToNetworks = new Map<string, AnalyzedNetwork[]>();
  for (const net of rawNetworks) {
    for (const cidr of net.subnets) {
      const list = cidrToNetworks.get(cidr) ?? [];
      list.push(net);
      cidrToNetworks.set(cidr, list);
    }
  }
  for (const [cidr, nets] of cidrToNetworks) {
    if (nets.length > 1) {
      for (const net of nets) {
        net.issues.push({
          kind: "duplicate-subnet",
          severity: "error",
          summary: `Subnet ${cidr} appears on ${nets.length} separate broadcast domains.`,
        });
      }
    }
  }

  const networks = rawNetworks.sort((a, b) => {
    if (a.role !== b.role) return a.role === "lan" ? -1 : 1;
    return a.label.localeCompare(b.label) || a.id.localeCompare(b.id);
  });

  // Assign distinct palette slots when 6 or fewer networks exist.
  const usedColors = new Set<number>();
  for (const net of networks) {
    let idx = net.colorIndex;
    while (usedColors.has(idx) && usedColors.size < 6) {
      idx = (idx + 1) % 6;
    }
    net.colorIndex = idx;
    usedColors.add(idx);
  }

  const portToNetwork = new Map<string, AnalyzedNetwork>();
  for (const net of networks) {
    for (const br of net.boundaryRouters) {
      portToNetwork.set(`${br.routerId}/${br.portId}`, net);
    }
  }

  function traceDirection(
    fromNet: AnalyzedNetwork,
    toNet: AnalyzedNetwork,
  ): {
    reached: boolean;
    loop: boolean;
    usedNat: boolean;
    hops: PathHop[];
    reason: string;
  } {
    const targetCidr = toNet.subnets[0];
    if (!targetCidr) {
      return {
        reached: false,
        loop: false,
        usedNat: false,
        hops: [],
        reason: `${toNet.label} has no IPv4 subnet configured.`,
      };
    }
    const targetIp = representativeIpForSubnet(targetCidr);
    if (!targetIp) {
      return {
        reached: false,
        loop: false,
        usedNat: false,
        hops: [],
        reason: `Cannot resolve target IPv4 address for ${targetCidr}.`,
      };
    }
    if (fromNet.boundaryRouters.length === 0) {
      return {
        reached: false,
        loop: false,
        usedNat: false,
        hops: [],
        reason: `${fromNet.label} has no boundary router.`,
      };
    }

    let fallback: {
      reached: boolean;
      loop: boolean;
      usedNat: boolean;
      hops: PathHop[];
      reason: string;
    } | null = null;

    for (const entry of fromNet.boundaryRouters) {
      const hops: PathHop[] = [
        {
          kind: "network",
          id: fromNet.id,
          label: fromNet.label,
          role: fromNet.role,
        },
      ];
      const visitedRouters = new Set<string>();
      let currentRouterId = entry.routerId;
      let ingressPortId = entry.portId;
      let usedNat = false;
      let reached = false;
      let loop = false;
      let reason = "";

      for (let step = 0; step < 12; step++) {
        if (visitedRouters.has(currentRouterId)) {
          loop = true;
          reason = `Routing loop detected at ${nameOf(currentRouterId)}.`;
          break;
        }
        visitedRouters.add(currentRouterId);
        const router = devicesById.get(currentRouterId);
        if (!router || router.kind !== "router") break;

        const matched = matchRoute(router, targetIp, snapshot.portAddresses);
        if (!matched) {
          hops.push({
            kind: "router",
            id: router.id,
            label: nameOf(router.id),
          });
          reason = `${nameOf(router.id)} has no route to ${targetCidr}.`;
          break;
        }

        const natOut =
          router.nat?.enabled === true &&
          router.nat.insidePortIds.includes(ingressPortId) &&
          router.nat.outsidePortId === matched.outPortId;
        if (natOut) usedNat = true;

        hops.push({
          kind: "router",
          id: router.id,
          label: nameOf(router.id),
          ...(natOut ? { nat: "inside-to-outside" as const } : {}),
        });

        const nextNet = portToNetwork.get(`${router.id}/${matched.outPortId}`);
        if (!nextNet) {
          reason = `${nameOf(router.id)}/${matched.outPortId} is not connected to a network.`;
          break;
        }

        hops.push({
          kind: "network",
          id: nextNet.id,
          label: nextNet.label,
          role: nextNet.role,
        });

        if (nextNet.id === toNet.id) {
          reached = true;
          break;
        }

        const nextRouterPort = matched.nextHop
          ? nextNet.boundaryRouters.find(
              (br) =>
                br.routerId !== router.id && br.address?.ip === matched.nextHop,
            )
          : nextNet.boundaryRouters.find((br) => br.routerId !== router.id);

        if (!nextRouterPort) {
          reason = matched.nextHop
            ? `Next hop ${matched.nextHop} not found on ${nextNet.label}.`
            : `No next-hop router found on ${nextNet.label}.`;
          break;
        }

        currentRouterId = nextRouterPort.routerId;
        ingressPortId = nextRouterPort.portId;
      }

      const candidate = { reached, loop, usedNat, hops, reason };
      if (reached) return candidate;
      if (!fallback) fallback = candidate;
    }

    return (
      fallback ?? {
        reached: false,
        loop: false,
        usedNat: false,
        hops: [],
        reason: "No route available.",
      }
    );
  }

  const paths: InterNetworkPath[] = [];
  for (const fromNet of networks) {
    for (const toNet of networks) {
      if (fromNet.id === toNet.id) continue;
      const forward = traceDirection(fromNet, toNet);
      const backward = traceDirection(toNet, fromNet);

      let status: PathStatus;
      let explanation: string;

      if (forward.loop) {
        status = "loop";
        explanation = forward.reason;
      } else if (!forward.reached) {
        status = "unreachable";
        explanation = forward.reason;
      } else if (forward.usedNat) {
        status = "nat";
        explanation =
          "Reachable via NAT (source IP translated on egress; replies return via NAT table, inbound initiation blocked).";
      } else if (!backward.reached) {
        status = "one-way";
        explanation = `Forward path reaches ${toNet.label}, but return path fails: ${backward.reason}`;
      } else {
        status = "reachable";
        const routerCount = forward.hops.filter(
          (h) => h.kind === "router",
        ).length;
        explanation =
          routerCount === 1
            ? "Directly routed across 1 boundary router (bidirectional)."
            : `Routed across ${routerCount} routers (bidirectional).`;
      }

      paths.push({
        fromId: fromNet.id,
        toId: toNet.id,
        fromLabel: fromNet.label,
        toLabel: toNet.label,
        status,
        hops: forward.hops,
        returnOk: backward.reached || forward.usedNat,
        explanation,
      });
    }
  }

  return { networks, unconnectedDeviceIds, paths };
}
