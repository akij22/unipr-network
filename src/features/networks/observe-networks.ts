import {
  analyzeTopologyNetworks,
  type NetworkAnalysis,
  type ObservedNetworkSnapshot,
} from "../../domain/networks";
import { portKey } from "../../domain/topology";
import type { IPv4Address } from "../../domain/types";
import type { NetworkDocument } from "../../app/types";
import type { Projection } from "../../runtime/messages";
import { addressOf } from "../../simulation/ipv4";

/** Derive the live network analysis from the active document and observed
 * simulation state at the currently inspected step. */
export function observeTopologyNetworks(
  document: NetworkDocument,
  projection: Projection | null,
): NetworkAnalysis {
  const names: Record<string, string> = {};
  const portAddresses: Record<string, IPv4Address | null> = {};
  const hostGateways: Record<string, string | null> = {};

  for (const device of document.network.devices) {
    names[device.id] = document.layout[device.id]?.name ?? device.id;
    for (const port of device.ports) {
      portAddresses[portKey({ deviceId: device.id, portId: port.id })] =
        projection ? addressOf(device, port, projection.state) : port.address;
    }
    if (device.kind === "host") {
      if (device.addressing.mode === "manual") {
        hostGateways[device.id] = device.addressing.gateway;
      } else {
        hostGateways[device.id] =
          projection?.state.dhcpClients[device.id]?.gateway ?? null;
      }
    }
  }

  const activeEvent = projection?.event ?? null;
  const activeLinkId =
    activeEvent &&
    "linkId" in activeEvent &&
    typeof activeEvent.linkId === "string"
      ? activeEvent.linkId
      : null;
  const activeDeviceId =
    activeEvent &&
    "deviceId" in activeEvent &&
    typeof activeEvent.deviceId === "string"
      ? activeEvent.deviceId
      : null;

  const snapshot: ObservedNetworkSnapshot = {
    names,
    portAddresses,
    hostGateways,
    activeLinkId,
    activeDeviceId,
  };

  return analyzeTopologyNetworks(document.network, snapshot);
}
