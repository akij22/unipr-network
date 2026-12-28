import { useId } from "react";
import { AlertCircleIcon } from "lucide-react";
import type { DhcpScope, Port } from "../../domain/types";
import { analyzePrefix } from "../../domain/ipv4";
import { dhcpScopeErrors } from "../editor/device-autosave";

export function DhcpSettings({
  ports,
  scopes,
  onChange,
  onBlurCommit,
}: {
  ports: Port[];
  scopes: DhcpScope[];
  onChange: (nextScopes: DhcpScope[], immediate?: boolean) => void;
  onBlurCommit?: () => void;
}) {
  const uid = useId();
  const resolvedScopes: DhcpScope[] = ports.map(
    (p) =>
      scopes.find((sc) => sc.portId === p.id) ?? {
        id: `dhcp-${p.id}`,
        portId: p.id,
        enabled: false,
        first: "",
        last: "",
        gateway: p.address?.ip ?? "",
      },
  );

  const update = (
    portId: string,
    patch: Partial<DhcpScope>,
    immediate = false,
  ) => {
    const next = resolvedScopes.map((sc) =>
      sc.portId === portId ? { ...sc, ...patch } : sc,
    );
    onChange(next, immediate);
  };

  return (
    <section className="service-block" aria-label="DHCP service">
      {resolvedScopes.map((scope) => {
        const port = ports.find((p) => p.id === scope.portId);
        const portPrefix =
          port?.address && analyzePrefix(port.address.ip, port.address.prefix);
        const hasValidPortAddress = Boolean(portPrefix && portPrefix.ok);
        const errors = dhcpScopeErrors(scope, port);
        const scopeId = `${uid}-${scope.portId}`;
        return (
          <div className="prop-sheet" key={scope.id}>
            <div className="prop-sheet-head">
              <div>
                <h4>DHCP · {scope.portId}</h4>
                <span className="port-meta">
                  {port?.address?.ip ? (
                    <code>
                      {port.address.ip}/{port.address.prefix}
                    </code>
                  ) : (
                    "No address"
                  )}
                </span>
              </div>
              <button
                type="button"
                className="service-toggle"
                aria-label={`${scope.enabled ? "Disable" : "Enable"} DHCP on ${scope.portId}`}
                aria-pressed={scope.enabled}
                disabled={!scope.enabled && !hasValidPortAddress}
                onClick={() =>
                  update(
                    scope.portId,
                    {
                      enabled: !scope.enabled,
                      gateway:
                        !scope.enabled &&
                        !scope.gateway.trim() &&
                        port?.address?.ip
                          ? port.address.ip
                          : scope.gateway,
                    },
                    true,
                  )
                }
              >
                {scope.enabled ? "Enabled" : "Enable DHCP"}
              </button>
            </div>
            {!hasValidPortAddress && (
              <p className="prop-sheet-note">
                Assign a valid IPv4 address to this interface first.
              </p>
            )}
            {scope.enabled && errors.scope && (
              <div className="prop-sheet-note">
                <InlineError
                  id={`${scopeId}-scope-error`}
                  message={errors.scope}
                />
              </div>
            )}
            {scope.enabled && (
              <>
                {portPrefix &&
                  portPrefix.ok &&
                  port?.address &&
                  port.address.prefix <= 30 && (
                    <p className="prop-sheet-note">
                      Pool inside{" "}
                      <code>
                        {portPrefix.value.network}/{port.address.prefix}
                      </code>{" "}
                      (infinite leases, excluding network/broadcast/gateway).
                    </p>
                  )}
                <div className="prop-row">
                  <label className="prop-key" htmlFor={`${scopeId}-first`}>
                    First address
                  </label>
                  <div className="prop-val">
                    <input
                      id={`${scopeId}-first`}
                      aria-label={`DHCP first address ${scope.portId}`}
                      value={scope.first}
                      placeholder="192.168.1.100"
                      autoComplete="off"
                      spellCheck={false}
                      inputMode="decimal"
                      aria-invalid={errors.first ? true : undefined}
                      aria-describedby={
                        errors.first ? `${scopeId}-first-error` : undefined
                      }
                      onChange={(e) =>
                        update(scope.portId, { first: e.target.value })
                      }
                      onBlur={onBlurCommit}
                    />
                    <InlineError
                      id={`${scopeId}-first-error`}
                      message={errors.first}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <label className="prop-key" htmlFor={`${scopeId}-last`}>
                    Last address
                  </label>
                  <div className="prop-val">
                    <input
                      id={`${scopeId}-last`}
                      aria-label={`DHCP last address ${scope.portId}`}
                      value={scope.last}
                      placeholder="192.168.1.110"
                      autoComplete="off"
                      spellCheck={false}
                      inputMode="decimal"
                      aria-invalid={errors.last ? true : undefined}
                      aria-describedby={
                        errors.last ? `${scopeId}-last-error` : undefined
                      }
                      onChange={(e) =>
                        update(scope.portId, { last: e.target.value })
                      }
                      onBlur={onBlurCommit}
                    />
                    <InlineError
                      id={`${scopeId}-last-error`}
                      message={errors.last}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <label className="prop-key" htmlFor={`${scopeId}-gateway`}>
                    Gateway
                  </label>
                  <div className="prop-val">
                    <input
                      id={`${scopeId}-gateway`}
                      aria-label={`DHCP gateway ${scope.portId}`}
                      value={scope.gateway}
                      placeholder={port?.address?.ip ?? "192.168.1.1"}
                      autoComplete="off"
                      spellCheck={false}
                      inputMode="decimal"
                      aria-invalid={errors.gateway ? true : undefined}
                      aria-describedby={
                        errors.gateway ? `${scopeId}-gateway-error` : undefined
                      }
                      onChange={(e) =>
                        update(scope.portId, { gateway: e.target.value })
                      }
                      onBlur={onBlurCommit}
                    />
                    <InlineError
                      id={`${scopeId}-gateway-error`}
                      message={errors.gateway}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}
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
