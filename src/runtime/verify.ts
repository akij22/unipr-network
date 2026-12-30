import { validateConfiguration } from "../domain/configuration";
import { connectedEndpoints } from "../domain/topology";
import { createSimulator } from "../simulation/engine";
import type { NetworkState, Operation } from "../simulation/types";
import type { CheckResult, VerificationCommand } from "./messages";

const structural = (message: string): CheckResult => ({ kind: "structural", message });

function pingFailure(
  verification: VerificationCommand["verification"],
  state: NetworkState,
  answered: boolean,
  bindingId: string | undefined,
): string {
  if (verification.kind === "pat-ping" && !bindingId)
    return "No ICMP PAT binding was created. Check the router’s interfaces and source range.";
  if (answered) return "The destination answered. Check the return path.";
  if (verification.kind === "dhcp-ping") {
    const lease = state.dhcpClients[verification.sourceId];
    if (lease?.gateway && state.problem?.code === "ARP_NO_REPLY" &&
        state.problem.params.ip === lease.gateway)
      return "A lease was assigned, but its gateway did not answer ARP. Check the gateway in the lease.";
    return "A lease was assigned, but the ping failed.";
  }
  return `Ping to ${verification.destination} failed.`;
}

export async function verifyChallenge(
  { network, verification }: VerificationCommand,
  maxSteps: number,
  cancelled: () => boolean,
): Promise<CheckResult> {
  const { sourceId, targetId, destination } = verification;
  const invalid = validateConfiguration(network)[0];
  if (invalid)
    return {
      kind: "structural",
      message: "Check the network configuration.",
      problem: invalid,
    };
  const source = network.devices.find((d) => d.id === sourceId);
  const target = network.devices.find((d) => d.id === targetId);
  if (source?.kind !== "host" || target?.kind !== "host")
    return structural(
      "Both original hosts are required. Restore the missing host or reset the lab.",
    );
  if (target.ports[0].address?.ip !== destination)
    return structural(`Restore the destination host’s IPv4 address to ${destination}.`);

  const switched = verification.kind === "switched-ping";
  const path = switched ? verification.switchIds
    : verification.kind === "routed-ping" ? verification.routerIds : [verification.routerId];
  const deviceKind = switched ? "switch" : "router";
  for (const id of path)
    if (!network.devices.some((d) => d.id === id && d.kind === deviceKind))
      return structural(`A required ${deviceKind} is missing. Restore it or reset the lab.`);

  if (verification.kind === "pat-ping") {
    const boundary = network.devices.find((d) => d.id === verification.routerId);
    if (boundary?.kind !== "router" || !boundary.nat?.enabled)
      return structural("Enable NAT on Router 1 so the ping can use an ICMP PAT binding.");
  }

  const sameDomain = connectedEndpoints(network, {
    deviceId: sourceId, portId: source.ports[0].id,
  }).some((end) => end.deviceId === targetId);
  if (switched && !sameDomain)
    return structural("Connect both hosts through the switches in one broadcast domain.");
  if (!switched && sameDomain)
    return structural("The hosts share a broadcast domain. Separate them so traffic must cross the router.");

  const operations: Operation[] = [];
  if (verification.kind === "dhcp-ping") {
    if (source.addressing.mode !== "dhcp")
      return structural("Select Automatic (DHCP) on the source host so it can obtain a lease.");
    operations.push({ kind: "dhcp", hostId: sourceId });
  }
  operations.push({ kind: "ping", sourceId, destination });

  const simulator = createSimulator(network);
  let steps = 0;
  let answered = false, outbound = 0, inbound = 0;
  let bindingId: string | undefined, restored = false;
  for (const operation of operations) {
    const started = simulator.start(operation, `verification-${operation.kind}`);
    if (!started.ok)
      return {
        kind: "structural",
        message: operation.kind === "ping" ? "The ping could not start." : "DHCP could not start.",
        problem: started.issue,
      };

    // Share one action budget across the lease and ping, including silent actions.
    let completed = false;
    while (steps < maxSteps) {
      if (steps > 0 && steps % 64 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (cancelled()) break;
      }
      steps++;
      const result = simulator.advance(1);
      if (result.kind === "yield") continue;
      if (result.kind === "done") break;
      const { event, state } = result;
      const device = event.deviceIds[0];
      const packet = event.after[0]?.payload;
      const echo = packet?.kind === "ipv4" && packet.payload.kind === "icmp"
        ? packet.payload.type : undefined;

      if (event.kind === "icmp.echoReply" && device === targetId &&
          event.detail.kind === "explanation" && event.detail.subject === "reply")
        answered = true;

      // Count actual forwarding decisions, not link deliveries or flooded ARP frames.
      const forwarded = switched
        ? event.kind === "ethernet.forwarded" && event.detail.kind === "explanation" &&
          event.detail.subject === "switch"
        : event.kind === "ipv4.forwarded";
      if (switched && event.kind === "ipv4.forwarded" && device !== sourceId && device !== targetId)
        return structural("Keep both hosts on one switched path. The ping must reach the peer directly without routing.");
      if (forwarded) {
        if (echo === 8 && device === path[outbound]) outbound++;
        if (echo === 0 && device === path[path.length - 1 - inbound]) inbound++;
      }
      if (event.detail.kind === "translation") {
        if (verification.kind === "routed-ping" && verification.requireUntranslated)
          return structural("Translation hides the source subnet. Route the reply back to the source through both routers without NAT.");
        if (verification.kind === "pat-ping" && device === verification.routerId) {
          if (echo === 8 && event.detail.direction === "outbound")
            bindingId = event.detail.bindingId;
          if (echo === 0 && event.detail.direction === "inbound" && event.detail.bindingId === bindingId)
            restored = true;
        }
      }
      if (event.kind === "operation.failed") {
        const message = operation.kind === "dhcp"
          ? "The DHCP request failed."
          : pingFailure(verification, state, answered, bindingId);
        return { kind: "protocol", message, problem: state.problem ?? undefined };
      }
      if (event.kind === "operation.completed") {
        if (operation.kind === "dhcp" && verification.kind === "dhcp-ping") {
          const lease = state.dhcpClients[sourceId];
          if (!lease?.scopeId.startsWith(verification.routerId + "/"))
            return structural("The source needs a DHCP lease from Router 1. Check which server answered.");
        }
        completed = true;
        break;
      }
    }
    if (!completed)
      return {
        kind: "resource",
        message: "The check reached its simulation step limit. Inspect the path for loops or simplify the network and try again.",
      };
  }

  if (!answered)
    return structural("Another device answered the ping. Check the destination host’s address and links.");
  if (outbound !== path.length || inbound !== path.length) {
    const leg = outbound !== path.length ? "request" : "reply";
    return structural(`The echo ${leg} bypassed a required ${deviceKind}. Check the path between the hosts.`);
  }
  if (verification.kind === "pat-ping" && !restored)
    return structural("The ping succeeded without a matching ICMP PAT binding. Check Router 1’s NAT rules in both directions.");
  return {
    kind: "solved",
    message: switched ? "The switches forwarded the request and reply without a loop."
      : verification.kind === "dhcp-ping" ? "The host obtained a lease from Router 1 and used it for a successful routed ping."
      : verification.kind === "pat-ping" ? "Router 1 translated the request and restored the reply using the same ICMP PAT binding."
      : "The echo request and reply crossed the required router path.",
  };
}
