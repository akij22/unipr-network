import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";
export function NatTable({
  controller,
  deviceId,
}: {
  controller: AppController;
  deviceId: string;
}) {
  const s = useApp(controller),
    entries = s.projection.state.nat[deviceId] ?? [];
  return (
    <section>
      <h3 className="table-heading" data-table="nat">NAT translations</h3>
      {!entries.length ? (
        <p className="muted small">No translations created at this step.</p>
      ) : (
        entries.map((b) => (
          <div className="interface" key={b.id}>
            <div className="field-row">
              <span>Inside IPv4</span>
              <code>{b.insideIp}</code>
            </div>
            <div className="field-row">
              <span>Original ICMP ID</span>
              <code>{b.insideIdentifier}</code>
            </div>
            <div className="field-row">
              <span>Outside IPv4</span>
              <code>{b.outsideIp}</code>
            </div>
            <div className="field-row">
              <span>Translated ICMP ID</span>
              <code>{b.outsideIdentifier}</code>
            </div>
            <div className="field-row">
              <span>Remote IPv4</span>
              <code>{b.remoteIp}</code>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
