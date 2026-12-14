import { useEffect, useRef } from "react";
import { useApp } from "../../app/use-app";
import type { AppController } from "../../app/types";
import type { DeviceKind } from "../../domain/types";

const choices: [DeviceKind, string, string][] = [
  ["host", "Host", "Send and receive packets"],
  ["router", "Router", "Connect IP networks"],
  ["switch", "Switch", "Learn and forward frames"],
  ["bridge", "Bridge", "Connect two Ethernet segments"],
  ["hub", "Hub", "Repeat on every other port"],
];

export function DeviceCatalog({
  controller,
  open,
  onClose,
}: {
  controller: AppController;
  open: boolean;
  onClose: () => void;
}) {
  const state = useApp(controller);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) first.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <section
      className="device-rail"
      aria-label="Device catalog"
      aria-busy={state.busy}
      data-open={open}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") onClose();
      }}
    >
      {choices.map(([kind, label, hint]) => (
        <button
          key={kind}
          ref={kind === "host" ? first : undefined}
          disabled={state.busy}
          title={hint}
          aria-label={`Add ${kind}`}
          onClick={() => {
            void controller.dispatch({ type: "device.add", kind });
            if (open) onClose();
          }}
        >
          <img src={`/device-icons/${kind}.png`} alt="" draggable={false} />
          {label}
        </button>
      ))}
      {open && <button className="catalog-close" onClick={onClose}>Close</button>}
    </section>
  );
}
