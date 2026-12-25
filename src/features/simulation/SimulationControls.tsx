import { useEffect, useRef, useState, type CSSProperties } from "react";
import { InfoIcon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import type { AppController, AppState } from "../../app/types";
import { useApp } from "../../app/use-app";
import { presentIssue } from "../../content/issues.en";

const ACTIVE_TIMELINE_FLOOR = 8;
const ACTIVE_TIMELINE_HEADROOM = 4;

/** Compute slider bounds for progressive simulation history. While an operation
 * is still active (total unknown), keep headroom past the generated frontier so
 * stepping to event 1 does not pin the slider thumb to 100%. */
export function timelineRange(
  projection: Pick<AppState["projection"], "cursor" | "frontier" | "status">,
  runtimeReady: boolean,
): { max: number; value: number } {
  if (!runtimeReady) return { max: 1, value: 0 };
  const max =
    projection.status === "active"
      ? Math.max(ACTIVE_TIMELINE_FLOOR, projection.frontier + ACTIVE_TIMELINE_HEADROOM)
      : Math.max(1, projection.frontier);
  return { max, value: projection.cursor };
}
export function PingComposer({ controller, initiallyOpen = false, onClose }: {
  controller: AppController;
  initiallyOpen?: boolean;
  onClose?: (submitted?: boolean) => void;
}) {
  const s = useApp(controller),
    p = s.projection,
    [source, setSource] = useState(""),
    [destination, setDestination] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const submittedRef = useRef(false);
  const closedRef = useRef(false);

  const finishClose = (submitted: boolean) => {
    if (closedRef.current) return;
    closedRef.current = true;
    if (!submitted && controller.getSnapshot().issue?.code === "INVALID_PING") {
      void controller.dispatch({ type: "issue.clear" });
    }
    onClose?.(submitted);
  };

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (initiallyOpen && !el.open) {
      el.showModal();
    }
    if (!initiallyOpen) return;
    const target = el.querySelector<HTMLElement>("select:not(:disabled)")
      ?? el.querySelector<HTMLElement>(".ping-close");
    target?.focus({ preventScroll: true });
  }, [initiallyOpen]);

  const hosts = s.document.network.devices.filter((d) => d.kind === "host");
  const activeSource =
    hosts.find((h) => h.id === source)?.id ?? hosts[0]?.id ?? "";
  const deviceName = (id: string) => s.document.layout[id]?.name ?? id;
  const hostIp = (host: (typeof hosts)[number]) => {
    if (host.addressing.mode === "dhcp") {
      return s.runtimeReady ? (p.state.dhcpClients[host.id]?.ip ?? null) : null;
    }
    return host.ports[0]?.address?.ip ?? null;
  };
  const activeHost = hosts.find((h) => h.id === activeSource) ?? null;
  const activeSourceIp = activeHost ? hostIp(activeHost) : null;

  const quickTargets: { key: string; label: string; ip: string }[] = [];
  for (const device of s.document.network.devices) {
    if (device.id === activeSource) continue;
    if (device.kind === "host") {
      const ip = hostIp(device);
      if (ip) quickTargets.push({ key: device.id, label: deviceName(device.id), ip });
    } else if (device.kind === "router") {
      for (const port of device.ports) {
        if (port.address?.ip) {
          quickTargets.push({
            key: `${device.id}:${port.id}`,
            label: `${deviceName(device.id)} · ${port.id}`,
            ip: port.address.ip,
          });
        }
      }
    }
  }
  const visibleTargets = quickTargets.slice(0, 6);

  const rewound = s.runtimeReady && p.status !== "active" && p.cursor !== p.frontier;
  const activeSimulation = s.runtimeReady && p.status === "active";
  const blocked =
    s.busy ||
    (s.runtimeReady && (p.status === "active" || p.cursor !== p.frontier));

  const requestClose = () => {
    if (dialog.current?.open) dialog.current.close();
    else finishClose(false);
  };

  return (
    <dialog
      ref={dialog}
      id="ping-composer"
      className="ping-composer ping-modal"
      aria-labelledby="ping-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={() => finishClose(submittedRef.current)}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="ping-modal-surface">
        <header className="ping-modal-header">
          <div className="ping-modal-title-group">
            <span className="ping-modal-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
            <div>
              <div className="ping-modal-heading-row">
                <h2 id="ping-modal-title">Start simulation</h2>
                <span className="ping-composer-tag">ICMP ping</span>
              </div>
              <p className="ping-composer-hint">
                Send an echo request between two endpoints and step through every hop.
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              className="ping-close"
              aria-label="Close packet composer"
              onClick={requestClose}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </header>

        <form
          className="ping-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const previous = controller.getSnapshot().projection.operationId;
            await controller.dispatch({
              type: "simulation.start",
              operation: {
                kind: "ping",
                sourceId: activeSource,
                destination,
              },
            });
            const current = controller.getSnapshot();
            if (current.runtimeReady && current.projection.operationId !== previous) {
              submittedRef.current = true;
              if (dialog.current?.open) dialog.current.close();
              else finishClose(true);
              // The playback row mounts with the new operation; wait for its
              // render before moving focus to the first playback control.
              requestAnimationFrame(() => {
                document.querySelector<HTMLButtonElement>('[aria-label="Next step"]')?.focus({ preventScroll: true });
              });
            }
          }}
        >
          <div className="ping-route">
            <div className="ping-endpoint">
              <label>
                <span className="ping-field-label">Source host</span>
                <select
                  aria-label="Source host"
                  value={activeSource}
                  onChange={(e) => setSource(e.target.value)}
                  disabled={!hosts.length}
                >
                  {!hosts.length && <option value="">Add a host first</option>}
                  {hosts.map((d) => {
                    const ip = hostIp(d);
                    return (
                      <option key={d.id} value={d.id}>
                        {ip ? `${deviceName(d.id)} (${ip})` : deviceName(d.id)}
                      </option>
                    );
                  })}
                </select>
              </label>
              {activeHost && (
                <p className="ping-endpoint-meta" data-missing={!activeSourceIp || undefined}>
                  {activeSourceIp ? activeSourceIp : "No IPv4 address configured"}
                </p>
              )}
            </div>

            <span className="ping-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>

            <div className="ping-endpoint">
              <label>
                <span className="ping-field-label">Destination IPv4</span>
                <input
                  inputMode="decimal"
                  placeholder="192.168.2.10"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <p className="ping-endpoint-meta">
                Type any IPv4 or pick a device below
              </p>
            </div>
          </div>

          {visibleTargets.length > 0 && (
            <div className="ping-quick-picks" role="group" aria-label="Known destinations">
              <span className="ping-quick-label">Quick pick</span>
              <div className="ping-quick-list">
                {visibleTargets.map((target) => (
                  <button
                    key={target.key}
                    type="button"
                    className="ping-chip"
                    aria-pressed={destination.trim() === target.ip}
                    onClick={() => setDestination(target.ip)}
                  >
                    <span>{target.label}</span>
                    <code>{target.ip}</code>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!hosts.length && (
            <Alert variant="info">
              <InfoIcon aria-hidden="true" />
              <AlertDescription>
                Add at least one host to the canvas to send a packet.
              </AlertDescription>
            </Alert>
          )}

          {rewound && (
            <Alert variant="warning">
              <div className="unipr-alert-body">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription>
                  You are viewing an earlier step. Return to the latest event to start a new ping.
                </AlertDescription>
              </div>
              <AlertAction>
                <button
                  type="button"
                  className="ping-inline-action"
                  disabled={s.busy}
                  onClick={() =>
                    void controller.dispatch({
                      type: "simulation.seek",
                      index: p.frontier,
                    })
                  }
                >
                  Jump to latest step
                </button>
              </AlertAction>
            </Alert>
          )}

          {activeSimulation && (
            <Alert variant="info">
              <InfoIcon aria-hidden="true" />
              <AlertDescription>
                A simulation is already active. Finish or cancel it before starting a new ping.
              </AlertDescription>
            </Alert>
          )}

          {s.issue && (
            <Alert variant="destructive">
              <OctagonXIcon aria-hidden="true" />
              <AlertDescription>
                {presentIssue(s.issue, s.document)}
              </AlertDescription>
            </Alert>
          )}

          <div className="ping-actions">
            <button
              className="primary ping-submit"
              type="submit"
              disabled={blocked || !hosts.length}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M7 5.5l11 6.5-11 6.5z" />
              </svg>
              <span>Start ping</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
export function SimulationControls({
  controller,
}: {
  controller: AppController;
}) {
  const s = useApp(controller),
    p = s.projection,
    range = timelineRange(p, s.runtimeReady),
    [dragging, setDragging] = useState(false);
  const progress = range.max > 0 ? Math.min(1, Math.max(0, range.value / range.max)) : 0;
  const frontierProgress =
    s.runtimeReady && range.max > 0
      ? Math.min(1, Math.max(0, p.frontier / range.max))
      : 0;
  const sliderDisabled = !s.runtimeReady || !p.frontier || s.busy;
  const timelineValueText = !s.runtimeReady
    ? "Simulation unavailable"
    : p.total !== null
      ? `Step ${p.cursor} of ${p.total}`
      : p.status === "active"
        ? `Step ${p.cursor} of ${p.frontier} generated, simulation in progress`
        : "Ready to simulate";
  return (
    <nav className="simulation-dock" aria-label="Simulation controls">
      <div className="playback-buttons">
        <button
          aria-label="Previous step"
          disabled={!s.runtimeReady || s.busy || p.cursor === 0}
          onClick={() =>
            void controller.dispatch({ type: "simulation.previous" })
          }
        >
          ← <span>Previous</span>
        </button>
        <button
          aria-label={s.playing ? "Pause simulation" : "Play simulation"}
          disabled={
            !s.runtimeReady ||
            (s.busy && !s.playing) ||
            (p.status !== "active" && p.cursor === p.frontier)
          }
          onClick={() =>
            void controller.dispatch({
              type: "simulation.play",
              enabled: !s.playing,
            })
          }
        >
          {s.playing ? "Pause" : "Play"}
        </button>
        <button
          className="primary"
          aria-label="Next step"
          disabled={
            !s.runtimeReady ||
            s.busy ||
            (p.status !== "active" && p.cursor === p.frontier)
          }
          onClick={() => void controller.dispatch({ type: "simulation.next" })}
        >
          Next →
        </button>
      </div>
      <div className="timeline">
        <div className="timeline-meta">
          <span className="simulation-mode-badge">
            <span className="simulation-mode-dot" aria-hidden="true" />
            <span>Simulation mode</span>
          </span>
          <label className="timeline-label" htmlFor="known-events">
            {!s.runtimeReady
              ? "Simulation unavailable"
              : p.total !== null
                ? `Step ${p.cursor} of ${p.total}`
                : p.status === "active"
                  ? `Step ${p.cursor} · simulation in progress`
                  : "Ready to simulate"}
          </label>
        </div>
        <div
          className="timeline-slider"
          data-playing={s.playing ? "true" : undefined}
          data-dragging={dragging ? "true" : undefined}
          data-disabled={sliderDisabled ? "true" : undefined}
          style={
            {
              "--timeline-progress": progress,
              "--timeline-frontier": frontierProgress,
            } as CSSProperties
          }
        >
          <div className="timeline-track" aria-hidden="true">
            <span className="timeline-frontier" />
            <span className="timeline-fill" />
          </div>
          <span className="timeline-thumb" aria-hidden="true" />
          <input
            id="known-events"
            className="timeline-input"
            aria-label="Known events"
            aria-valuetext={timelineValueText}
            type="range"
            min="0"
            max={range.max}
            value={range.value}
            disabled={sliderDisabled}
            onPointerDown={() => setDragging(true)}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            onBlur={() => setDragging(false)}
            onChange={(e) => {
              const target = Math.min(Number(e.target.value), p.frontier);
              if (target !== p.cursor) {
                void controller.dispatch({
                  type: "simulation.seek",
                  index: target,
                });
              }
            }}
          />
        </div>
      </div>
      <div className="reset-buttons">
        <button
          aria-label="Cancel operation"
          disabled={!s.runtimeReady || (!s.busy && p.status === "idle")}
          onClick={() =>
            void controller.dispatch({ type: "simulation.cancel" })
          }
        >
          Cancel
        </button>
        <button
          aria-label="Reset network state"
          disabled={!s.runtimeReady}
          onClick={() => void controller.dispatch({ type: "simulation.reset" })}
        >
          Reset network
        </button>
      </div>
    </nav>
  );
}
