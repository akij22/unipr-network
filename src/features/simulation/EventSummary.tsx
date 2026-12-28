import { useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";
import { presentEvent } from "../../content/present";
import { protocols } from "../../content/protocols.en";
import type { ProtocolId } from "../../simulation/types";
import { ProtocolDetails } from "../learning/ProtocolDetails";

export function EventSummary({ controller }: { controller: AppController }) {
  const s = useApp(controller);
  const unavailable = !s.runtimeReady && !s.busy;
  const event = s.runtimeReady ? s.projection.event : null;
  const shown = event ? presentEvent(event, s.document) : null;
  const [protocol, setProtocol] = useState<ProtocolId | null>(null);

  const simStatus = s.runtimeReady
    ? s.projection.status
    : unavailable
      ? "resource-error"
      : "idle";
  const statusTone =
    simStatus === "completed"
      ? "good"
      : simStatus === "failed" || simStatus === "resource-error"
        ? "error"
        : simStatus === "active"
          ? "active"
          : "idle";
  const statusLabel =
    simStatus === "completed"
      ? "Complete"
      : simStatus === "failed"
        ? "Stopped"
        : simStatus === "resource-error"
          ? "Unavailable"
          : simStatus === "active"
            ? "In progress"
            : "Ready";
  const title = unavailable
    ? "Simulation needs to reconnect"
    : (shown?.title ??
      (s.projection.status === "active"
        ? "Operation queued"
        : "Follow every decision"));
  const summary = unavailable
    ? "Your configuration is kept. Start a new operation to retry, or save before reloading."
    : (shown?.summary ??
      (s.projection.status === "active"
        ? "Use Next or Play to generate the first event."
        : "Configure your network and start a ping or an explicit DHCP request. Every event explains what happened and why."));
  const openProtocol = (id: ProtocolId) => {
    void controller.dispatch({ type: "simulation.play", enabled: false });
    setProtocol(id);
  };

  return (
    <section
      className="event-summary"
      data-sim-status={simStatus}
      aria-busy={s.busy}
      aria-label="Current simulation event"
    >
      <div className="event-grid">
        <div className="event-rail">
          <span
            className="event-dial"
            data-tone={statusTone}
            aria-label={event ? `Step ${event.index}` : "Step"}
          >
            {event ? event.index : "–"}
            <span
              className="event-dial-dot"
              data-tone={statusTone}
              aria-hidden="true"
            />
          </span>
          {event && (
            <span className="event-time-pill">
              <span className="event-time-num">{event.time}</span>
              <span className="event-time-ms">ms</span>
            </span>
          )}
        </div>
        <div className="event-main">
          <span className="event-status" data-tone={statusTone}>
            {statusLabel}
          </span>
          <h2 className="event-title">{title}</h2>
          <p className="event-body" aria-live="polite">
            {summary}
          </p>
          {shown && (
            <div
              className="event-protocols"
              role="group"
              aria-label="Protocols involved in this event"
            >
              {shown.protocolIds.map((id) => (
                <button
                  type="button"
                  className="event-protocol-link"
                  data-protocol={id}
                  key={id}
                  aria-label={`Learn about ${protocols[id].name}`}
                  onClick={() => openProtocol(id)}
                >
                  {protocols[id].name}
                  <ChevronRightIcon size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {protocol && (
        <ProtocolDetails protocol={protocol} onClose={() => setProtocol(null)} />
      )}
    </section>
  );
}
