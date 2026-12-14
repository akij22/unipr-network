import { useState } from "react";
import type { DeviceKind } from "../../domain/types";
const tips: Record<DeviceKind, string[]> = {
  host: [
    "For a first ping, set two hosts to Manual. Use 10.0.0.1 and 10.0.0.2 with prefix 24, then connect their orange dots.",
    "The prefix decides which destinations are on the same network.",
    "A default gateway is needed to reach other networks. Its address must be reachable on this link.",
  ],
  router: [
    "Configure each connected interface with an address and prefix.",
    "Directly connected networks become routes automatically. Add static routes for more distant networks.",
    "DHCP assigns configuration to hosts. NAT shares the external interface address. These are independent services.",
  ],
  switch: [
    "Connect hosts or routers using available ports.",
    "The switch learns source MAC addresses as frames arrive.",
    "Unknown destinations and broadcasts are forwarded to the other ports.",
  ],
  bridge: [
    "A bridge connects two Ethernet segments.",
    "It learns MAC addresses, like a switch with two ports.",
  ],
  hub: [
    "A hub repeats incoming traffic on all its other ports.",
    "It does not learn MAC addresses or make routing decisions.",
  ],
};
export function Tutorial({ kind }: { kind: DeviceKind }) {
  const [step, setStep] = useState(0),
    items = tips[kind],
    current = Math.min(step, items.length - 1);
  return (
    <details className="guide">
      <summary>
        <strong>How to configure this {kind}</strong>
        <span className="guide-progress">
          {current + 1} of {items.length}
        </span>
      </summary>
      <p aria-live="polite">{items[current]}</p>
      <div className="guide-controls">
        <button
          className="text-button"
          disabled={current === 0}
          onClick={() => setStep(current - 1)}
        >
          Previous tip
        </button>
        <button
          className="text-button"
          onClick={() => setStep((current + 1) % items.length)}
        >
          {current === items.length - 1 ? "Start over" : "Next tip"}
        </button>
      </div>
    </details>
  );
}
