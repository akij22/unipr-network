import { useId } from "react";
import { AlertCircleIcon } from "lucide-react";
import type { NatConfig, Port } from "../../domain/types";
import { natConfigErrors } from "../editor/device-autosave";

export function NatSettings({
  ports,
  nat,
  networksText,
  onChangeNat,
  onChangeNetworksText,
  onBlurCommit,
}: {
  ports: Port[];
  nat: NatConfig | null;
  networksText: string;
  onChangeNat: (nextNat: NatConfig, immediate?: boolean) => void;
  onChangeNetworksText: (nextText: string) => void;
  onBlurCommit?: () => void;
}) {
  const uid = useId();
  const current: NatConfig = nat ?? {
    enabled: false,
    insidePortIds: [],
    outsidePortId: ports.at(-1)?.id ?? "",
    sourceNetworks: [],
  };
  const errors = natConfigErrors(current, ports, networksText);

  return (
    <section className="prop-sheet" aria-label="NAT / PAT service">
      <div className="prop-sheet-head">
        <h4>NAT / PAT (ICMP)</h4>
        <button
          type="button"
          className="service-toggle"
          aria-label={current.enabled ? "Disable NAT" : "Enable NAT"}
          aria-pressed={current.enabled}
          onClick={() =>
            onChangeNat({ ...current, enabled: !current.enabled }, true)
          }
        >
          {current.enabled ? "Enabled" : "Enable NAT"}
        </button>
      </div>
      <p className="prop-sheet-note">
        Share the external interface address using ICMP identifiers until reset.
      </p>
      {current.enabled && (
        <>
          <div className="prop-row">
            <label className="prop-key" htmlFor={`${uid}-outside`}>
              External
            </label>
            <div className="prop-val">
              <select
                id={`${uid}-outside`}
                aria-label="NAT external interface"
                value={current.outsidePortId}
                aria-invalid={errors.outsidePortId ? true : undefined}
                aria-describedby={
                  errors.outsidePortId ? `${uid}-outside-error` : undefined
                }
                onChange={(e) =>
                  onChangeNat(
                    {
                      ...current,
                      outsidePortId: e.target.value,
                      insidePortIds: current.insidePortIds.filter(
                        (id) => id !== e.target.value,
                      ),
                    },
                    true,
                  )
                }
              >
                {ports.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.id} · {p.address?.ip ?? "No address"}
                  </option>
                ))}
              </select>
              <InlineError
                id={`${uid}-outside-error`}
                message={errors.outsidePortId}
              />
            </div>
          </div>
          <div className="prop-row">
            <span className="prop-key">Internal</span>
            <div
              className="prop-val"
              role="group"
              aria-label="Internal interfaces"
              aria-invalid={errors.insidePortIds ? true : undefined}
              aria-describedby={
                errors.insidePortIds ? `${uid}-inside-error` : undefined
              }
            >
              <div className="prop-checkbox-list">
                {ports.map((p) => (
                  <label className="checkbox-row" key={p.id}>
                    <input
                      aria-label={`NAT internal interface ${p.id}`}
                      type="checkbox"
                      checked={current.insidePortIds.includes(p.id)}
                      disabled={p.id === current.outsidePortId}
                      onChange={(e) =>
                        onChangeNat(
                          {
                            ...current,
                            insidePortIds: e.target.checked
                              ? [...current.insidePortIds, p.id]
                              : current.insidePortIds.filter(
                                  (id) => id !== p.id,
                                ),
                          },
                          true,
                        )
                      }
                    />
                    <span className="prop-checkbox-text">
                      {p.id} · {p.address?.ip ?? "No address"}
                    </span>
                  </label>
                ))}
              </div>
              <InlineError
                id={`${uid}-inside-error`}
                message={errors.insidePortIds}
              />
            </div>
          </div>
          <div className="prop-row prop-row-stack">
            <div className="prop-row-main">
              <label className="prop-key" htmlFor={`${uid}-networks`}>
                Source CIDRs
              </label>
              <div className="prop-val">
                <input
                  id={`${uid}-networks`}
                  className="mono-input"
                  aria-label="NAT source networks"
                  value={networksText}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={errors.sourceNetworks ? true : undefined}
                  aria-describedby={
                    errors.sourceNetworks
                      ? `${uid}-networks-hint ${uid}-networks-error`
                      : `${uid}-networks-hint`
                  }
                  onChange={(e) => onChangeNetworksText(e.target.value)}
                  onBlur={onBlurCommit}
                  placeholder="192.168.1.0/24, 192.168.2.0/24"
                />
              </div>
            </div>
            <InlineError
              id={`${uid}-networks-error`}
              message={errors.sourceNetworks}
            />
            <p id={`${uid}-networks-hint`} className="field-hint">
              Comma-separated CIDR networks, e.g. 192.168.1.0/24.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function InlineError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error" aria-live="polite">
      <AlertCircleIcon aria-hidden="true" />
      <span>{message}</span>
    </p>
  ) : null;
}
