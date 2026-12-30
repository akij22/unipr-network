import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  InfoIcon,
  OctagonXIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareIcon,
  TriangleAlertIcon,
} from "lucide-react";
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
  const activeHostName = activeHost ? deviceName(activeHost.id) : "";
  const activeSourceIp = activeHost ? hostIp(activeHost) : null;
  const activeHostIsDhcp = activeHost?.addressing.mode === "dhcp";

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
  const duplicateNoAddress =
    activeHost !== null &&
    !activeSourceIp &&
    s.issue?.code === "NO_ADDRESS" &&
    s.issue.deviceIds[0] === activeHost.id;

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
            <div className="ping-modal-heading-row">
              <span className="ping-modal-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
                </svg>
              </span>
              <h2 id="ping-modal-title">Ping simulation</h2>
            </div>
            <p className="ping-composer-hint">
              Send an ICMP echo request and inspect each hop.
            </p>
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
              <label className="ping-field-label" htmlFor="ping-source-host">
                Source host
              </label>
              <div className="ping-input-wrap ping-select-wrap">
                <span className="ping-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <rect x="3" y="4" width="18" height="12" rx="2" />
                    <path d="M8 20h8M12 16v4" />
                  </svg>
                </span>
                <select
                  id="ping-source-host"
                  aria-describedby={activeHost ? "ping-source-feedback" : undefined}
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
                <span className="ping-select-chevron" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
              </div>
            </div>

            <span className="ping-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>

            <div className="ping-endpoint">
              <label className="ping-field-label" htmlFor="ping-destination-ipv4">
                Destination IPv4
              </label>
              <div className="ping-input-wrap">
                <span className="ping-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <circle cx="12" cy="12" r="8" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                  </svg>
                </span>
                <input
                  id="ping-destination-ipv4"
                  inputMode="decimal"
                  placeholder="192.168.2.10"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </div>
          </div>

          {activeHost && (
            <div
              id="ping-source-feedback"
              className="ping-address-feedback"
              data-state={activeSourceIp ? "configured" : "missing"}
            >
              <span className="ping-feedback-icon" aria-hidden="true">
                {activeSourceIp ? (
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M12 3L2.5 19.5h19L12 3z" />
                    <path d="M12 9.5v4.5M12 17h.01" />
                  </svg>
                )}
              </span>
              {activeSourceIp ? (
                <div className="ping-feedback-copy ping-feedback-inline">
                  <span>Configured source IPv4</span>
                  <code className="ping-feedback-ip">{activeSourceIp}</code>
                </div>
              ) : (
                <div className="ping-feedback-copy">
                  <p className="ping-feedback-title">
                    {activeHostName} has no IPv4 address
                  </p>
                  <p className="ping-feedback-body">
                    {activeHostIsDhcp
                      ? "Request DHCP for this host or choose another source."
                      : "Set a manual IPv4 address or choose another source."}
                  </p>
                </div>
              )}
            </div>
          )}

          {visibleTargets.length > 0 && (
            <div className="ping-quick-picks" role="group" aria-label="Known destinations">
              <span className="ping-quick-label">Known destinations</span>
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
              <div className="unipr-alert-body">
                <InfoIcon aria-hidden="true" />
                <AlertDescription>
                  Add at least one host to the canvas to send a packet, or load a working lab.
                </AlertDescription>
              </div>
              <AlertAction>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="ping-inline-action"
                    disabled={s.busy}
                    onClick={async () => {
                      await controller.dispatch({
                        type: "lab.open",
                        id: "switched-lan",
                        discardChanges: s.document.network.devices.length === 0,
                      });
                      if (!controller.getSnapshot().issue) {
                        submittedRef.current = true;
                        requestClose();
                      }
                    }}
                  >
                    Try Switched LAN
                  </button>
                  <button
                    type="button"
                    className="ping-inline-action"
                    disabled={s.busy}
                    onClick={async () => {
                      await controller.dispatch({ type: "device.add", kind: "host" });
                      if (!controller.getSnapshot().issue) {
                        submittedRef.current = true;
                        requestClose();
                      }
                    }}
                  >
                    Add a host
                  </button>
                </div>
              </AlertAction>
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

          {s.issue && !duplicateNoAddress && (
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
  const statusTone = !s.runtimeReady
    ? "error"
    : p.status === "completed"
      ? "good"
      : p.status === "failed"
        ? "error"
        : p.status === "active"
          ? "active"
          : "idle";
  const statusText = !s.runtimeReady
    ? "Unavailable"
    : p.status === "completed"
      ? "Complete"
      : p.status === "failed"
        ? "Stopped"
        : p.status === "active"
          ? s.playing
            ? "Playing"
            : "In progress"
          : "Ready";
  const stepFraction = !s.runtimeReady
    ? "—"
    : p.total !== null
      ? `${p.cursor} / ${p.total}`
      : `${p.cursor} / ${p.frontier}`;
  const prevDisabled = !s.runtimeReady || s.busy || p.cursor === 0;
  const playDisabled =
    !s.runtimeReady ||
    (s.busy && !s.playing) ||
    (p.status !== "active" && p.cursor === p.frontier);
  const nextDisabled =
    !s.runtimeReady ||
    s.busy ||
    (p.status !== "active" && p.cursor === p.frontier);
  const cancelDisabled = !s.runtimeReady || (!s.busy && p.status === "idle");
  const sliderStyle = {
    "--timeline-progress": progress,
    "--timeline-frontier": frontierProgress,
  } as CSSProperties;
  const handleSeek = (value: string) => {
    const target = Math.min(Number(value), p.frontier);
    if (target !== p.cursor) {
      void controller.dispatch({ type: "simulation.seek", index: target });
    }
  };
  return (
    <nav className="simulation-dock" aria-label="Simulation controls">
      <div className="playback-buttons" role="group" aria-label="Step controls">
        <button
          type="button"
          className="sim-btn sim-btn-step"
          aria-label="Previous step"
          disabled={prevDisabled}
          onClick={() => void controller.dispatch({ type: "simulation.previous" })}
        >
          <ChevronLeftIcon size={15} strokeWidth={2} aria-hidden="true" />
          <span className="sim-btn-label">Prev</span>
        </button>
        <button
          type="button"
          className="sim-btn sim-btn-play"
          aria-label={s.playing ? "Pause simulation" : "Play simulation"}
          disabled={playDisabled}
          onClick={() => void controller.dispatch({ type: "simulation.play", enabled: !s.playing })}
        >
          {s.playing ? <PauseIcon size={14} strokeWidth={2} aria-hidden="true" /> : <PlayIcon size={14} strokeWidth={2} aria-hidden="true" />}
          <span className="sim-btn-label">{s.playing ? "Pause" : "Play"}</span>
        </button>
        <button
          type="button"
          className="sim-btn sim-btn-next"
          aria-label="Next step"
          disabled={nextDisabled}
          onClick={() => void controller.dispatch({ type: "simulation.next" })}
        >
          <span className="sim-btn-label">Next</span>
          <ChevronRightIcon size={15} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      <div className="timeline">
        <div className="timeline-meta">
          <label className="timeline-label" htmlFor="known-events">
            <span className="sim-status-dot" data-tone={statusTone} aria-hidden="true" />
            <span>{statusText}</span>
          </label>
          <span className="timeline-counter" aria-hidden="true">{stepFraction}</span>
        </div>
        <div
          className="timeline-slider"
          data-playing={s.playing ? "true" : undefined}
          data-dragging={dragging ? "true" : undefined}
          data-disabled={sliderDisabled ? "true" : undefined}
          style={sliderStyle}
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
            onChange={(e) => handleSeek(e.target.value)}
          />
        </div>
      </div>
      <div className="reset-buttons">
        <button
          type="button"
          className="sim-btn sim-btn-ghost"
          aria-label="Cancel operation"
          disabled={cancelDisabled}
          onClick={() => void controller.dispatch({ type: "simulation.cancel" })}
        >
          <SquareIcon size={12} strokeWidth={2.2} aria-hidden="true" />
          <span className="sim-btn-action-label">Cancel</span>
        </button>
        <button
          type="button"
          className="sim-btn sim-btn-ghost"
          aria-label="Reset network state"
          disabled={!s.runtimeReady}
          onClick={() => void controller.dispatch({ type: "simulation.reset" })}
        >
          <RotateCcwIcon size={14} strokeWidth={2} aria-hidden="true" />
          <span className="sim-btn-action-label">Reset</span>
        </button>
      </div>
    </nav>
  );
}
