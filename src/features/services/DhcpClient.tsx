import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";

export function DhcpClient({
  controller,
  deviceId,
}: {
  controller: AppController;
  deviceId: string;
}) {
  const s = useApp(controller),
    lease = s.runtimeReady ? s.projection.state.dhcpClients[deviceId] : null,
    notAtLatest =
      s.runtimeReady && s.projection.cursor !== s.projection.frontier,
    running = s.runtimeReady && s.projection.status === "active",
    disabled = s.busy || running || notAtLatest;

  return (
    <section className="prop-sheet">
      <div className="prop-sheet-head">
        <h4>DHCP client</h4>
      </div>
      <div className="prop-row">
        <span className="prop-key">Lease</span>
        <div className="prop-val">
          <span className="dhcp-lease-primary">
            {lease ? (
              <>
                Assigned IPv4: <code>{lease.ip}</code>
              </>
            ) : s.runtimeReady ? (
              "No address assigned"
            ) : (
              "Simulation state unavailable."
            )}
          </span>
          {lease && (
            <span className="field-hint">
              <code>/{lease.prefix}</code> · Gateway{" "}
              <code>{lease.gateway}</code> · No expiration
            </span>
          )}
        </div>
      </div>
      <div className="prop-actions">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            void controller.dispatch({
              type: "simulation.start",
              operation: { kind: "dhcp", hostId: deviceId },
            })
          }
        >
          Request network configuration
        </button>
      </div>
      {(notAtLatest || running) && (
        <p className="prop-sheet-note">
          {notAtLatest
            ? "Jump to the latest simulation step to request a new DHCP lease."
            : "Wait for the current operation to finish before requesting DHCP."}
        </p>
      )}
    </section>
  );
}
