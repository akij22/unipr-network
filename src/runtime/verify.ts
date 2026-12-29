import { validateConfiguration } from "../domain/configuration";
import { connectedEndpoints } from "../domain/topology";
import { createSimulator } from "../simulation/engine";
import type { CheckResult, VerificationCommand } from "./messages";

export async function verifyRoutedPing(
  { network, verification }: VerificationCommand,
  maxSteps: number,
  cancelled: () => boolean,
): Promise<CheckResult> {
  const { sourceId, targetId, routerId, destination } = verification;
  const structural = (message: string): CheckResult => ({
    kind: "structural",
    message,
  });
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
  if (!network.devices.some((d) => d.id === routerId && d.kind === "router"))
    return structural(
      "The original router is missing. Restore it or reset the lab.",
    );
  if (
    connectedEndpoints(network, {
      deviceId: sourceId,
      portId: source.ports[0].id,
    }).some((end) => end.deviceId === targetId)
  )
    return structural(
      "The hosts share a broadcast domain. Separate them so traffic must cross the router.",
    );
  if (target.ports[0].address?.ip !== destination)
    return structural(
      `Restore the destination host’s IPv4 address to ${destination}.`,
    );

  const simulator = createSimulator(network);
  const started = simulator.start(
    { kind: "ping", sourceId, destination },
    "verification",
  );
  if (!started.ok)
    return {
      kind: "structural",
      message: "The ping could not start.",
      problem: started.issue,
    };

  let forwarded = false,
    answered = false;
  // Count every scheduled action, including those that emit no visible event.
  for (let step = 0; step < maxSteps; step++) {
    if (step > 0 && step % 64 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (cancelled()) break;
    }
    const result = simulator.advance(1);
    if (result.kind === "yield") continue;
    if (result.kind === "done") break;
    const { event, state } = result;
    if (event.kind === "ipv4.forwarded" && event.deviceIds[0] === routerId) {
      const packet = event.after[0]?.payload;
      if (
        packet?.kind === "ipv4" &&
        packet.payload.kind === "icmp" &&
        packet.payload.type === 8
      )
        forwarded = true;
    }
    if (
      event.kind === "icmp.echoReply" &&
      event.deviceIds[0] === targetId &&
      event.detail.kind === "explanation" &&
      event.detail.subject === "reply"
    )
      answered = true;
    if (event.kind === "operation.failed")
      return {
        kind: "protocol",
        message: `Ping to ${destination} failed.`,
        problem: state.problem ?? undefined,
      };
    if (event.kind === "operation.completed") {
      if (!answered)
        return structural(
          "Another device answered the ping. Check the destination host’s address and links.",
        );
      if (!forwarded)
        return structural(
          "The ping bypassed the required router. Check the path between the hosts.",
        );
      return {
        kind: "solved",
        message:
          "The router forwarded the echo request and the reply reached the source host.",
      };
    }
  }
  return {
    kind: "resource",
    message:
      "The check reached its simulation step limit. Inspect the path for loops or simplify the network and try again.",
  };
}
