import type { NetworkDocument, AppState } from "../../../app/types";
import type { Projection } from "../../../runtime/messages";
import { addressOf } from "../../../simulation/ipv4";
import type { Device, DeviceKind } from "../../../domain/types";
import type { EthernetFrame } from "../../../simulation/packets";
import type { SimEvent } from "../../../simulation/types";

/** Canvas units per layout unit. The stored layout uses small integers
 * (x/z) that were grid steps in the 3D lab; the canvas uses 48 pixels per
 * grid step so a legacy document keeps its relative geometry. */
export const FLOW_SCALE = 48;

export type FlowTone = "request" | "reply" | "arp" | "dhcp" | "error";

export type FlowIconName =
  | "send-horizontal"
  | "reply"
  | "radio"
  | "radio-receiver"
  | "key-round"
  | "alert-triangle"
  | "network"
  | "route"
  | "check";

export type FlowTransferKind =
  | "icmp-request"
  | "icmp-reply"
  | "icmp-error"
  | "arp-request"
  | "arp-reply"
  | "dhcp"
  | "ethernet";

export type FlowDeviceHighlight =
  | {
      role: "endpoint";
      tone: FlowTone;
    }
  | {
      role: "local";
      tone: FlowTone;
      icon: FlowIconName;
      label: string;
    };

export type FlowDevice = {
  id: string;
  kind: DeviceKind;
  name: string;
  /** Canvas position (React Flow units). Derived from the stored layout x/z. */
  x: number;
  y: number;
  /** Stored layout position, kept for exact round-tripping on drag. */
  layoutX: number;
  layoutY: number;
  selected: boolean;
  /** Compact visible summary lines shown below the device icon on the canvas. */
  details: string[];
  /** Highlight state for the currently inspected simulation event, if any. */
  highlight: FlowDeviceHighlight | null;
  /** Gently dim devices not involved in the current simulation event. */
  dimmed: boolean;
};

export type FlowLink = {
  id: string;
  source: string;
  target: string;
  /** The link carries traffic in the current event. */
  active: boolean;
  /** The link is named by the current failure. */
  faulty: boolean;
  selected: boolean;
  /** Gently dim inactive links during an active simulation event. */
  dimmed: boolean;
  /** The current event travels from target back to source. */
  reverse: boolean;
  /** Semantic tone of the active transfer on this link, if any. */
  tone: FlowTone | null;
};

export type FlowPacket = {
  id: string;
  rootId: string;
  linkId: string;
  /** Fraction along the link where the static marker sits, 0 = source end. */
  at: number;
  kind: FlowTransferKind;
  tone: FlowTone;
  icon: FlowIconName;
  label: string;
  reverse: boolean;
};

export type FlowView = {
  devices: FlowDevice[];
  links: FlowLink[];
  packets: FlowPacket[];
  /** Stable step identity for triggering single-pass autoplay animation. */
  eventKey: string | null;
};

export type FramePresentation = {
  kind: FlowTransferKind;
  tone: FlowTone;
  icon: FlowIconName;
  label: string;
};

export function describeFrame(frame: EthernetFrame): FramePresentation {
  const { payload } = frame;
  if (payload.kind === "arp") {
    return payload.opcode === "request"
      ? {
          kind: "arp-request",
          tone: "arp",
          icon: "radio",
          label: "ARP request",
        }
      : {
          kind: "arp-reply",
          tone: "arp",
          icon: "radio-receiver",
          label: "ARP reply",
        };
  }
  if (payload.payload.kind === "icmp") {
    const { type } = payload.payload;
    if (type === 8) {
      return {
        kind: "icmp-request",
        tone: "request",
        icon: "send-horizontal",
        label: "ICMP request",
      };
    }
    if (type === 0) {
      return {
        kind: "icmp-reply",
        tone: "reply",
        icon: "reply",
        label: "ICMP reply",
      };
    }
    return {
      kind: "icmp-error",
      tone: "error",
      icon: "alert-triangle",
      label: type === 11 ? "ICMP time exceeded" : "ICMP unreachable",
    };
  }
  if (payload.payload.kind === "udp" && payload.payload.payload.kind === "dhcp") {
    const { message } = payload.payload.payload;
    const labels = {
      discover: "DHCP discover",
      offer: "DHCP offer",
      request: "DHCP request",
      ack: "DHCP ack",
    } as const;
    return {
      kind: "dhcp",
      tone: "dhcp",
      icon: "key-round",
      label: labels[message],
    };
  }
  return {
    kind: "ethernet",
    tone: "request",
    icon: "send-horizontal",
    label: "Ethernet frame",
  };
}

export function describeDeviceEvent(
  event: SimEvent,
): { tone: FlowTone; icon: FlowIconName; label: string } {
  switch (event.kind) {
    case "ethernet.forwarded":
      return { tone: "request", icon: "network", label: "Forwarding" };
    case "ethernet.flooded":
      return { tone: "arp", icon: "network", label: "Flooding" };
    case "route.selected":
      return { tone: "request", icon: "route", label: "Route lookup" };
    case "nat.translated":
      return { tone: "request", icon: "route", label: "NAT translation" };
    case "arp.request":
      return { tone: "arp", icon: "radio", label: "ARP request" };
    case "arp.reply":
      return { tone: "arp", icon: "radio-receiver", label: "ARP reply" };
    case "arp.cached":
      return { tone: "reply", icon: "check", label: "ARP cached" };
    case "ipv4.forwarded": {
      const frame = event.after[0];
      if (frame) {
        const described = describeFrame(frame);
        return {
          tone: described.tone,
          icon: described.icon,
          label: described.label,
        };
      }
      return { tone: "request", icon: "send-horizontal", label: "IPv4 forward" };
    }
    case "icmp.echoReply":
      return {
        tone: "reply",
        icon: "reply",
        label:
          event.detail.kind === "explanation" &&
          event.detail.subject === "received"
            ? "Reply received"
            : "ICMP reply",
      };
    case "icmp.timeExceeded":
      return { tone: "error", icon: "alert-triangle", label: "TTL exceeded" };
    case "icmp.unreachable":
      return { tone: "error", icon: "alert-triangle", label: "Unreachable" };
    case "dhcp.discover":
      return { tone: "dhcp", icon: "key-round", label: "DHCP discover" };
    case "dhcp.offer":
      return { tone: "dhcp", icon: "key-round", label: "DHCP offer" };
    case "dhcp.request":
      return { tone: "dhcp", icon: "key-round", label: "DHCP request" };
    case "dhcp.ack":
      return { tone: "reply", icon: "key-round", label: "DHCP lease" };
    case "dhcp.noOffer":
      return { tone: "error", icon: "alert-triangle", label: "No DHCP offer" };
    case "operation.started":
      return { tone: "request", icon: "send-horizontal", label: "Ping started" };
    case "operation.completed":
      return { tone: "reply", icon: "check", label: "Complete" };
    case "operation.failed":
      return { tone: "error", icon: "alert-triangle", label: "Stopped" };
  }
}

/** Map a stored layout position onto the canvas. The legacy document stores
 * x and z; the canvas uses x and y, so z becomes y. */
export function layoutToCanvas(x: number, z: number) {
  return { x: x * FLOW_SCALE, y: z * FLOW_SCALE };
}

/** Map a canvas position back onto the stored layout grid. */
export function canvasToLayout(x: number, y: number) {
  return {
    x: Math.round(x / FLOW_SCALE),
    z: Math.round(y / FLOW_SCALE),
  };
}

function portCountLabel(count: number): string {
  return `${count} ${count === 1 ? "port" : "ports"}`;
}

export function deviceDetails(
  device: Device,
  projection: Projection | null,
): string[] {
  if (device.kind === "host") {
    const port = device.ports[0];
    const addr = port ? addressOf(device, port, projection?.state) : null;
    if (device.addressing.mode === "dhcp") {
      return [addr ? `${addr.ip}/${addr.prefix} · DHCP` : "DHCP pending"];
    }
    return [addr ? `${addr.ip}/${addr.prefix}` : "No IPv4"];
  }
  if (device.kind === "router") {
    const configured = device.ports
      .map((p) => ({ portId: p.id, addr: addressOf(device, p, projection?.state) }))
      .filter(
        (entry): entry is { portId: string; addr: NonNullable<typeof entry.addr> } =>
          entry.addr !== null,
      );
    if (configured.length === 0) return [portCountLabel(device.ports.length)];
    if (configured.length <= 2) {
      return configured.map(
        ({ portId, addr }) => `${portId} ${addr.ip}/${addr.prefix}`,
      );
    }
    const first = configured[0];
    return [
      `${first.portId} ${first.addr.ip}/${first.addr.prefix}`,
      `+${configured.length - 1} more · ${portCountLabel(device.ports.length)}`,
    ];
  }
  return [portCountLabel(device.ports.length)];
}

export function buildFlowView(
  document: NetworkDocument,
  projection: Projection | null,
  selection: AppState["selection"],
  problem: AppState["issue"] = null,
): FlowView {
  const event = projection?.event ?? null;
  const eventKey =
    projection && event
      ? `${projection.revision}:${projection.operationId ?? ""}:${projection.cursor}:${event.id}`
      : null;

  const deviceIdsSet = new Set(document.network.devices.map((d) => d.id));
  const rawLinks = document.network.links
    .map((l) => {
      const sourceId = l.ends[0].deviceId;
      const targetId = l.ends[1].deviceId;
      if (!deviceIdsSet.has(sourceId) || !deviceIdsSet.has(targetId)) return null;
      const faulty = !!problem?.linkIds.includes(l.id);
      const active = (event?.linkIds.includes(l.id) ?? false) && !faulty;
      const selected = selection?.kind === "link" && selection.id === l.id;
      const reverse = active && event?.deviceIds[0] === targetId;
      return { id: l.id, source: sourceId, target: targetId, active, faulty, selected, reverse };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  const activeLinkById = new Map(
    rawLinks.filter((l) => l.active).map((l) => [l.id, l]),
  );

  const packets: FlowPacket[] =
    event && activeLinkById.size > 0
      ? event.after.flatMap((frame, index) => {
          const linkId = event.linkIds[index] ?? event.linkIds[0];
          const link = linkId ? activeLinkById.get(linkId) : undefined;
          if (!link) return [];
          const described = describeFrame(frame);
          return [
            {
              id: frame.id,
              rootId: frame.rootId,
              linkId: link.id,
              at: 0.5,
              kind: described.kind,
              tone: described.tone,
              icon: described.icon,
              label: described.label,
              reverse: link.reverse,
            },
          ];
        })
      : [];

  const toneByLinkId = new Map<string, FlowTone>();
  for (const packet of packets) {
    if (!toneByLinkId.has(packet.linkId)) {
      toneByLinkId.set(packet.linkId, packet.tone);
    }
  }

  const deviceHighlights = new Map<string, FlowDeviceHighlight>();
  let hasFocus = false;

  if (activeLinkById.size > 0) {
    hasFocus = true;
    for (const link of activeLinkById.values()) {
      const tone = toneByLinkId.get(link.id) ?? "request";
      deviceHighlights.set(link.source, { role: "endpoint", tone });
      deviceHighlights.set(link.target, { role: "endpoint", tone });
    }
  } else if (event && event.linkIds.length === 0 && event.deviceIds.length > 0) {
    const local = describeDeviceEvent(event);
    for (const id of event.deviceIds) {
      if (deviceIdsSet.has(id)) {
        deviceHighlights.set(id, { role: "local", ...local });
        hasFocus = true;
      }
    }
  }

  const devices: FlowDevice[] = document.network.devices.map((d) => {
    const placed = document.layout[d.id];
    const layoutX = placed?.x ?? 0;
    const layoutY = placed?.z ?? 0;
    const position = layoutToCanvas(layoutX, layoutY);
    const highlight = deviceHighlights.get(d.id) ?? null;
    return {
      id: d.id,
      kind: d.kind,
      name: placed?.name ?? d.id,
      x: position.x,
      y: position.y,
      layoutX,
      layoutY,
      selected: selection?.kind === "device" && selection.id === d.id,
      details: deviceDetails(d, projection),
      highlight,
      dimmed: hasFocus && highlight === null,
    };
  });

  const links: FlowLink[] = rawLinks.map((l) => ({
    id: l.id,
    source: l.source,
    target: l.target,
    active: l.active,
    faulty: l.faulty,
    selected: l.selected,
    dimmed: hasFocus && !l.active && !l.faulty && !l.selected,
    reverse: l.reverse,
    tone: l.active ? (toneByLinkId.get(l.id) ?? "request") : null,
  }));

  return { devices, links, packets, eventKey };
}

/** Legacy camera fields stay intact. A missing viewport requests an initial
 * fit of the topology instead of interpreting a 3D camera as canvas pixels. */
export type FlowViewport = { x: number; y: number; zoom: number };
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.5;

export function viewToViewport(view: NetworkDocument["view"]): FlowViewport | null {
  return view.viewport ?? null;
}

export function viewportToView(
  viewport: FlowViewport,
  current: NetworkDocument["view"],
): NetworkDocument["view"] {
  return { ...current, viewport: { ...viewport } };
}

/** A link's packet markers are laid out along the edge in canvas space. The
 * direction follows the current event: reversed links travel the other way. */
export function packetPosition(
  link: Pick<FlowLink, "reverse">,
  packet: Pick<FlowPacket, "at">,
  source: { x: number; y: number },
  target: { x: number; y: number },
) {
  const at = link.reverse ? 1 - packet.at : packet.at;
  return {
    x: source.x + (target.x - source.x) * at,
    y: source.y + (target.y - source.y) * at,
  };
}
