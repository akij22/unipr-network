import type { AppController } from "../../app/types";
import type {
  Device,
  DhcpScope,
  IPv4Address,
  NatConfig,
  NetworkConfig,
  Port,
  Route,
} from "../../domain/types";
import { analyzePrefix, contains, parseIPv4 } from "../../domain/ipv4";
import { copy } from "../../simulation/state";

export type DeviceEditablePatch =
  | {
      kind: "host";
      portAddresses: Record<string, IPv4Address | null>;
      addressing: { mode: "manual"; gateway: string | null } | { mode: "dhcp" };
    }
  | {
      kind: "router";
      portAddresses: Record<string, IPv4Address | null>;
      routes: Route[];
      dhcpScopes: DhcpScope[];
      nat: NatConfig | null;
    };

export type DhcpScopeFieldErrors = {
  scope?: string;
  first?: string;
  last?: string;
  gateway?: string;
};

export type NatConfigFieldErrors = {
  outsidePortId?: string;
  insidePortIds?: string;
  sourceNetworks?: string;
};

export type ParsedNatNetworks =
  | { ok: true; networks: IPv4Address[] }
  | { ok: false; error: string };

type PendingDeviceEdit = {
  viewEpoch: number;
  patch: DeviceEditablePatch;
};

type QueueState = {
  pending: Map<string, PendingDeviceEdit>;
  inFlightDeviceId: string | null;
  draining: boolean;
  listeners: Set<() => void>;
};

const queues = new WeakMap<AppController, QueueState>();

function getQueue(controller: AppController): QueueState {
  let queue = queues.get(controller);
  if (!queue) {
    queue = {
      pending: new Map(),
      inFlightDeviceId: null,
      draining: false,
      listeners: new Set(),
    };
    queues.set(controller, queue);
  }
  return queue;
}

function notify(queue: QueueState) {
  for (const listener of queue.listeners) listener();
}

export function ipv4Error(value: string): string | undefined {
  return value.trim() !== "" && !parseIPv4(value.trim()).ok
    ? "Enter an IPv4 address such as 192.168.1.10."
    : undefined;
}

export function hostGatewayError(
  gateway: string | null | undefined,
  portAddress: IPv4Address | null | undefined,
): string | undefined {
  const trimmed = gateway?.trim() ?? "";
  if (!trimmed) return undefined;
  const syntax = ipv4Error(trimmed);
  if (syntax) return syntax;
  if (
    portAddress &&
    !ipv4Error(portAddress.ip) &&
    !prefixError(portAddress.prefix) &&
    portAddress.prefix <= 30
  ) {
    const normalized = { ip: portAddress.ip.trim(), prefix: portAddress.prefix };
    const info = analyzePrefix(normalized.ip, normalized.prefix);
    if (info.ok && !contains(normalized, trimmed)) {
      return `Gateway must be inside ${info.value.network}/${normalized.prefix}.`;
    }
  }
  return undefined;
}

export function createRouteId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function requiredIpv4Error(value: string): string | undefined {
  return value.trim() === "" || !parseIPv4(value.trim()).ok
    ? "Enter an IPv4 address such as 0.0.0.0."
    : undefined;
}

export function prefixError(prefix: number): string | undefined {
  return Number.isInteger(prefix) && prefix >= 0 && prefix <= 32
    ? undefined
    : "Enter a prefix length from 0 to 32.";
}

export function nameError(value: string): string | undefined {
  return value.trim() === "" ? "Enter a device name." : undefined;
}

export function dhcpScopeErrors(
  scope: DhcpScope,
  port: Port | undefined,
): DhcpScopeFieldErrors {
  if (!scope.enabled) return {};
  const errors: DhcpScopeFieldErrors = {};
  const addr = port?.address;
  const addrInfo =
    addr && !ipv4Error(addr.ip) && !prefixError(addr.prefix)
      ? analyzePrefix(addr.ip.trim(), addr.prefix)
      : null;

  if (!addr || !addrInfo || !addrInfo.ok) {
    errors.scope = "Assign a valid IPv4 address to this interface first.";
  } else if (addr.prefix > 30) {
    errors.scope = "/31 and /32 links cannot host a DHCP pool.";
  }

  const normalizedAddr =
    addr && addrInfo && addrInfo.ok
      ? { ip: addr.ip.trim(), prefix: addr.prefix }
      : null;
  const firstTrimmed = scope.first.trim();
  const lastTrimmed = scope.last.trim();
  const gatewayTrimmed = scope.gateway.trim();
  const firstParsed = parseIPv4(firstTrimmed);
  const lastParsed = parseIPv4(lastTrimmed);
  const gatewayParsed = parseIPv4(gatewayTrimmed);

  if (!firstTrimmed || !firstParsed.ok) {
    errors.first = "Enter a valid starting IPv4 address.";
  } else if (normalizedAddr && addrInfo && addrInfo.ok && normalizedAddr.prefix <= 30) {
    if (!contains(normalizedAddr, firstTrimmed)) {
      errors.first = `Must be inside ${addrInfo.value.network}/${normalizedAddr.prefix}.`;
    } else if (
      firstTrimmed === addrInfo.value.network ||
      firstTrimmed === addrInfo.value.broadcast
    ) {
      errors.first = "Cannot use the network or broadcast address.";
    }
  }

  if (!lastTrimmed || !lastParsed.ok) {
    errors.last = "Enter a valid ending IPv4 address.";
  } else if (normalizedAddr && addrInfo && addrInfo.ok && normalizedAddr.prefix <= 30) {
    if (!contains(normalizedAddr, lastTrimmed)) {
      errors.last = `Must be inside ${addrInfo.value.network}/${normalizedAddr.prefix}.`;
    } else if (
      lastTrimmed === addrInfo.value.network ||
      lastTrimmed === addrInfo.value.broadcast
    ) {
      errors.last = "Cannot use the network or broadcast address.";
    } else if (firstParsed.ok && firstParsed.value > lastParsed.value) {
      errors.last = "Last address must be greater than or equal to the first address.";
    }
  }

  if (!gatewayTrimmed || !gatewayParsed.ok) {
    errors.gateway = "Enter a valid gateway IPv4 address.";
  } else if (normalizedAddr && addrInfo && addrInfo.ok && normalizedAddr.prefix <= 30) {
    if (!contains(normalizedAddr, gatewayTrimmed)) {
      errors.gateway = `Must be inside ${addrInfo.value.network}/${normalizedAddr.prefix}.`;
    } else if (
      gatewayTrimmed === addrInfo.value.network ||
      gatewayTrimmed === addrInfo.value.broadcast
    ) {
      errors.gateway = "Cannot use the network or broadcast address.";
    } else if (
      firstParsed.ok &&
      lastParsed.ok &&
      gatewayParsed.value >= firstParsed.value &&
      gatewayParsed.value <= lastParsed.value
    ) {
      errors.gateway = "Gateway cannot fall inside the DHCP pool range.";
    }
  }

  return errors;
}

export function formatNatSourceNetworks(networks: IPv4Address[] | undefined): string {
  return networks?.map((n) => `${n.ip}/${n.prefix}`).join(", ") ?? "";
}

export function parseNatSourceNetworks(text: string): ParsedNatNetworks {
  const tokens = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    return {
      ok: false,
      error: "Enter at least one CIDR network such as 192.168.1.0/24.",
    };
  }
  const networks: IPv4Address[] = [];
  for (const token of tokens) {
    const parts = token.split("/");
    if (parts.length !== 2 || !/^\d+$/.test(parts[1].trim())) {
      return {
        ok: false,
        error: `Invalid CIDR "${token}". Use format 192.168.1.0/24.`,
      };
    }
    const ip = parts[0].trim();
    const prefix = Number(parts[1].trim());
    if (!analyzePrefix(ip, prefix).ok) {
      return {
        ok: false,
        error: `Invalid CIDR "${token}". Use format 192.168.1.0/24.`,
      };
    }
    networks.push({ ip, prefix });
  }
  return { ok: true, networks };
}

export function natConfigErrors(
  nat: NatConfig | null,
  ports: Port[],
  rawNetworksText?: string,
): NatConfigFieldErrors {
  if (!nat || !nat.enabled) return {};
  const errors: NatConfigFieldErrors = {};
  const hasValidAddr = (port: Port | undefined) =>
    Boolean(
      port?.address &&
        !ipv4Error(port.address.ip) &&
        !prefixError(port.address.prefix) &&
        analyzePrefix(port.address.ip.trim(), port.address.prefix).ok,
    );

  const outside = ports.find((p) => p.id === nat.outsidePortId);
  if (!hasValidAddr(outside)) {
    errors.outsidePortId = "Assign a valid IPv4 address to the external interface first.";
  }

  if (nat.insidePortIds.length === 0) {
    errors.insidePortIds = "Select at least one internal interface.";
  } else if (nat.insidePortIds.includes(nat.outsidePortId)) {
    errors.insidePortIds = "Internal interfaces cannot include the external interface.";
  } else if (
    nat.insidePortIds.some((id) => !hasValidAddr(ports.find((p) => p.id === id)))
  ) {
    errors.insidePortIds = "Assign a valid IPv4 address to each selected internal interface.";
  }

  if (rawNetworksText !== undefined) {
    const parsed = parseNatSourceNetworks(rawNetworksText);
    if (!parsed.ok) {
      errors.sourceNetworks = parsed.error;
    }
  } else if (
    nat.sourceNetworks.length === 0 ||
    nat.sourceNetworks.some((n) => !analyzePrefix(n.ip, n.prefix).ok)
  ) {
    errors.sourceNetworks = "Enter at least one valid CIDR network such as 192.168.1.0/24.";
  }

  return errors;
}

function hasObjectValues(obj: Record<string, string | undefined>): boolean {
  return Object.values(obj).some(Boolean);
}

export function hasInvalidInput(
  device: Device,
  natNetworksText?: string,
): boolean {
  const gatewayErr =
    device.kind === "host" && device.addressing.mode === "manual"
      ? hostGatewayError(device.addressing.gateway, device.ports[0]?.address)
      : undefined;
  return Boolean(
    gatewayErr ||
      device.ports.some(
        (port) =>
          port.address !== null &&
          (ipv4Error(port.address.ip) || prefixError(port.address.prefix)),
      ) ||
      (device.kind === "router" &&
        (device.routes.some(
          (route) =>
            requiredIpv4Error(route.destination.ip) ||
            prefixError(route.destination.prefix) ||
            (route.nextHop && ipv4Error(route.nextHop)),
        ) ||
          device.dhcpScopes.some((scope) =>
            hasObjectValues(
              dhcpScopeErrors(
                scope,
                device.ports.find((p) => p.id === scope.portId),
              ),
            ),
          ) ||
          hasObjectValues(
            natConfigErrors(device.nat, device.ports, natNetworksText),
          ))),
  );
}

function normalizePortAddress(address: IPv4Address | null): IPv4Address | null {
  if (!address) return null;
  const ip = address.ip.trim();
  if (!ip) return null;
  return { ip, prefix: address.prefix };
}

export function extractDevicePatch(draft: Device): DeviceEditablePatch | null {
  if (draft.kind === "host") {
    return {
      kind: "host",
      portAddresses: Object.fromEntries(
        draft.ports.map((p) => [p.id, normalizePortAddress(p.address)]),
      ),
      addressing:
        draft.addressing.mode === "manual"
          ? { mode: "manual", gateway: draft.addressing.gateway?.trim() || null }
          : { mode: "dhcp" },
    };
  }
  if (draft.kind === "router") {
    return {
      kind: "router",
      portAddresses: Object.fromEntries(
        draft.ports.map((p) => [p.id, normalizePortAddress(p.address)]),
      ),
      routes: draft.routes.map((r) => ({
        ...r,
        destination: {
          ip: r.destination.ip.trim(),
          prefix: r.destination.prefix,
        },
        nextHop: r.nextHop?.trim() || null,
      })),
      dhcpScopes: draft.dhcpScopes.map((sc) => ({
        ...sc,
        first: sc.first.trim(),
        last: sc.last.trim(),
        gateway: sc.gateway.trim(),
      })),
      nat: draft.nat
        ? {
            ...draft.nat,
            insidePortIds: [...draft.nat.insidePortIds],
            sourceNetworks: draft.nat.sourceNetworks.map((n) => ({
              ip: n.ip.trim(),
              prefix: n.prefix,
            })),
          }
        : null,
    };
  }
  return null;
}

export function applyDevicePatch(
  latestDevice: Device,
  patch: DeviceEditablePatch,
): Device {
  if (latestDevice.kind !== patch.kind) return latestDevice;
  const ports = latestDevice.ports.map((port) =>
    Object.prototype.hasOwnProperty.call(patch.portAddresses, port.id)
      ? { ...port, address: patch.portAddresses[port.id] }
      : port,
  );
  if (patch.kind === "host" && latestDevice.kind === "host") {
    return {
      ...latestDevice,
      ports,
      addressing: copy(patch.addressing),
    };
  }
  if (patch.kind === "router" && latestDevice.kind === "router") {
    const portIds = new Set(ports.map((p) => p.id));
    const dhcpScopes = copy(patch.dhcpScopes).filter((sc) =>
      portIds.has(sc.portId),
    );
    const nat = patch.nat
      ? {
          ...copy(patch.nat),
          insidePortIds: patch.nat.insidePortIds.filter((id) => portIds.has(id)),
          outsidePortId: portIds.has(patch.nat.outsidePortId)
            ? patch.nat.outsidePortId
            : ports.at(-1)?.id ?? "",
        }
      : null;
    return {
      ...latestDevice,
      ports,
      routes: copy(patch.routes).filter((r) => portIds.has(r.outPortId)),
      dhcpScopes,
      nat,
    };
  }
  return latestDevice;
}

export function syncDraftWithExternalDevice(
  draft: Device,
  external: Device,
): Device {
  if (draft.kind !== external.kind) return copy(external);
  const draftPorts = new Map(draft.ports.map((p) => [p.id, p]));
  const ports = external.ports.map((p) => {
    const existing = draftPorts.get(p.id);
    return existing ? { ...p, address: existing.address } : copy(p);
  });
  if (draft.kind === "router" && external.kind === "router") {
    const portIds = new Set(ports.map((p) => p.id));
    const dhcpScopes = draft.dhcpScopes.filter((sc) => portIds.has(sc.portId));
    const nat = draft.nat
      ? {
          ...draft.nat,
          insidePortIds: draft.nat.insidePortIds.filter((id) => portIds.has(id)),
          outsidePortId: portIds.has(draft.nat.outsidePortId)
            ? draft.nat.outsidePortId
            : ports.at(-1)?.id ?? "",
        }
      : null;
    return {
      ...external,
      ports,
      routes: draft.routes.filter((r) => portIds.has(r.outPortId)),
      dhcpScopes,
      nat,
    };
  }
  if (draft.kind === "host" && external.kind === "host") {
    return {
      ...external,
      ports,
      addressing: draft.addressing,
    };
  }
  return { ...external, ports };
}

export function hasPendingNetworkDiff(draft: Device, committed: Device): boolean {
  const patch = extractDevicePatch(draft);
  if (!patch) return false;
  const projected = applyDevicePatch(committed, patch);
  return JSON.stringify(projected) !== JSON.stringify(committed);
}

export function getInitialDraft(
  controller: AppController,
  device: Device,
  viewEpoch: number,
): Device {
  const pending = getQueue(controller).pending.get(device.id);
  if (pending?.viewEpoch === viewEpoch) {
    return copy(applyDevicePatch(device, pending.patch));
  }
  return copy(device);
}

export function isDeviceApplying(
  controller: AppController,
  deviceId: string,
): boolean {
  const queue = getQueue(controller);
  return queue.inFlightDeviceId === deviceId || queue.pending.has(deviceId);
}

export function subscribeDeviceQueue(
  controller: AppController,
  listener: () => void,
): () => void {
  const queue = getQueue(controller);
  queue.listeners.add(listener);
  return () => queue.listeners.delete(listener);
}

function waitUntilIdle(controller: AppController): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = controller.subscribe(() => {
      if (controller.getSnapshot().busy) return;
      unsubscribe();
      // A document open can finish adopting its configuration after its worker returns.
      setTimeout(resolve, 0);
    });
  });
}

async function drainQueue(controller: AppController, queue: QueueState) {
  if (queue.draining) return;
  queue.draining = true;
  try {
    while (queue.pending.size > 0) {
      const snapshot = controller.getSnapshot();
      if (snapshot.busy) {
        await waitUntilIdle(controller);
        continue;
      }
      const next = queue.pending.entries().next().value as
        | [string, PendingDeviceEdit]
        | undefined;
      if (!next) break;
      const [deviceId, entry] = next;
      queue.pending.delete(deviceId);
      if (snapshot.viewEpoch !== entry.viewEpoch) continue;
      const latestDevice = snapshot.document.network.devices.find(
        (d) => d.id === deviceId,
      );
      if (!latestDevice) continue;
      const updatedDevice = applyDevicePatch(latestDevice, entry.patch);
      const changed =
        JSON.stringify(updatedDevice) !== JSON.stringify(latestDevice);
      if (
        !changed &&
        !(snapshot.issue?.category === "input" && snapshot.issue.deviceIds.includes(deviceId))
      ) continue;
      const network: NetworkConfig = {
        ...snapshot.document.network,
        devices: snapshot.document.network.devices.map((d) =>
          d.id === deviceId ? updatedDevice : d,
        ),
      };
      queue.inFlightDeviceId = deviceId;
      notify(queue);
      try {
        await controller.dispatch({ type: "config.apply", network });
      } finally {
        queue.inFlightDeviceId = null;
        notify(queue);
      }
    }
  } finally {
    queue.draining = false;
    queue.inFlightDeviceId = null;
    notify(queue);
  }
}

export function enqueueDeviceEdit(
  controller: AppController,
  device: Device,
  viewEpoch: number,
  natNetworksText?: string,
): void {
  if (hasInvalidInput(device, natNetworksText)) return;
  const patch = extractDevicePatch(device);
  if (!patch) return;
  const queue = getQueue(controller);
  queue.pending.set(device.id, { viewEpoch, patch });
  notify(queue);
  void drainQueue(controller, queue);
}
