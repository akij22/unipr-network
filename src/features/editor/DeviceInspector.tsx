import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AlertCircleIcon, InfoIcon, XIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AppController } from "../../app/types";
import type { Device, IPv4Address } from "../../domain/types";
import { useApp } from "../../app/use-app";
import { Tutorial } from "./Tutorial";
import { DeviceTables } from "../simulation/DeviceTables";
import { PrefixExplorer } from "../learning/PrefixExplorer";
import { presentEvent, presentIssue } from "../../content/present";
import { DhcpSettings } from "../services/DhcpSettings";
import { DhcpClient } from "../services/DhcpClient";
import { NatSettings } from "../services/NatSettings";
import {
  createRouteId,
  enqueueDeviceEdit,
  formatNatSourceNetworks,
  getInitialDraft,
  hasInvalidInput,
  hasPendingNetworkDiff,
  hostGatewayError,
  ipv4Error,
  isDeviceApplying,
  nameError,
  parseNatSourceNetworks,
  prefixError,
  requiredIpv4Error,
  subscribeDeviceQueue,
  syncDraftWithExternalDevice,
} from "./device-autosave";

const DEBOUNCE_MS = 350;

export function DeviceInspector({
  controller,
  targetSwitch,
}: {
  controller: AppController;
  targetSwitch?: ReactNode;
}) {
  const state = useApp(controller),
    selected = state.selection,
    [tab, setTab] = useState("configure"),
    [expanded, setExpanded] = useState(false);
  if (selected?.kind !== "device") return null;
  const device = state.document.network.devices.find(
    (d) => d.id === selected.id,
  );
  if (!device) return null;
  return (
    <div className="inspector-stack" data-expanded={expanded}>
      <header
        className="device-inspector-header"
        data-has-switch={targetSwitch ? "true" : undefined}
      >
        <img src={`/device-icons/${device.kind}.png`} alt="" />
        <h2>{state.document.layout[device.id].name}</h2>
        <small className="device-class">
          {device.kind} /{" "}
          {device.kind === "host"
            ? "Endpoint"
            : device.kind === "router"
              ? "Layer 3"
              : device.kind === "hub"
                ? "Layer 1"
                : "Layer 2"}
        </small>
        {targetSwitch}
        <button
          type="button"
          className="resize-inspector"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Shrink" : "Expand"}
        </button>
        <button
          type="button"
          aria-label="Close inspector"
          title="Close inspector"
          onClick={() => {
            void controller.dispatch({
              type: "selection.set",
              selection: null,
            });
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLElement>(
                  `.react-flow__node[data-id="${CSS.escape(device.id)}"]`,
                )
                ?.focus({ preventScroll: true }),
            );
          }}
        >
          <XIcon size={16} aria-hidden="true" />
        </button>
      </header>
      <nav className="inspector-tabs" aria-label="Device inspection">
        {(
          [
            ["configure", "Configure", "Ports, addressing and routing"],
            ["tables", "Tables", "Live device state at this step"],
            ["activity", "Activity", "What this device is doing now"],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            type="button"
            key={value}
            aria-pressed={tab === value}
            title={hint}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div hidden={tab !== "configure"}>
        <DeviceForm
          key={`${state.viewEpoch}:${device.id}`}
          controller={controller}
          device={device}
        />
      </div>
      <div hidden={tab !== "tables"}>
        <DeviceTables controller={controller} />
      </div>
      <div hidden={tab !== "activity"}>
        <aside className="inspector">
          <h2>At this step</h2>
          <p>
            {state.runtimeReady &&
            state.projection.event?.deviceIds.includes(device.id)
              ? presentEvent(state.projection.event, state.document).summary
              : "This device is not processing the current event. Select its ports or tables to inspect the state at this step."}
          </p>
        </aside>
      </div>
    </div>
  );
}

function DeviceForm({
  controller,
  device,
}: {
  controller: AppController;
  device: Device;
}) {
  const state = useApp(controller),
    meta = state.document.layout[device.id],
    [draft, setDraft] = useState(() =>
      getInitialDraft(controller, device, state.viewEpoch),
    ),
    [natNetworksText, setNatNetworksText] = useState(() =>
      draft.kind === "router"
        ? formatNatSourceNetworks(draft.nat?.sourceNetworks)
        : "",
    ),
    [name, setName] = useState(meta.name),
    [openPorts, setOpenPorts] = useState<Record<string, boolean>>(() =>
      Object.fromEntries(
        device.ports.map((p) => [
          p.id,
          device.kind === "host" || !p.address?.ip,
        ]),
      ),
    ),
    [pendingDebounce, setPendingDebounce] = useState(false),
    [confirmRemovePort, setConfirmRemovePort] = useState<string | null>(null),
    [confirmDeleteDevice, setConfirmDeleteDevice] = useState(false);

  const lastManualRef = useRef<{
    address: IPv4Address | null;
    gateway: string | null;
  } | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommitRef = useRef<{
    next: Device;
    natText?: string;
    viewEpoch: number;
  } | null>(null);

  const simulationActive =
    state.projection.operationId !== null || state.projection.frontier > 0;
  const simulationActiveRef = useRef(simulationActive);
  simulationActiveRef.current = simulationActive;

  const applying = useSyncExternalStore(
    (listener) => subscribeDeviceQueue(controller, listener),
    () => isDeviceApplying(controller, device.id),
  );
  const portSignature = device.ports.map((p) => p.id).join(",");

  useEffect(() => {
    setDraft((current) => {
      const synced = syncDraftWithExternalDevice(current, device);
      return JSON.stringify(synced) === JSON.stringify(current)
        ? current
        : synced;
    });
    setOpenPorts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const port of device.ports) {
        if (!(port.id in next)) {
          next[port.id] = device.kind === "host" || !port.address?.ip;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [device.id, portSignature]);

  const cancelDebounce = () => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingCommitRef.current = null;
    setPendingDebounce(false);
  };

  const commitNow = (next: Device, nextNatText = natNetworksText) => {
    cancelDebounce();
    enqueueDeviceEdit(
      controller,
      next,
      state.viewEpoch,
      next.kind === "router" ? nextNatText : undefined,
    );
  };

  const flushPending = () => {
    if (simulationActiveRef.current) return;
    const pending = pendingCommitRef.current;
    if (!pending) return;
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingCommitRef.current = null;
    setPendingDebounce(false);
    enqueueDeviceEdit(
      controller,
      pending.next,
      pending.viewEpoch,
      pending.natText,
    );
  };

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const pending = pendingCommitRef.current;
      pendingCommitRef.current = null;
      if (pending && !simulationActiveRef.current) {
        enqueueDeviceEdit(
          controller,
          pending.next,
          pending.viewEpoch,
          pending.natText,
        );
      }
    };
  }, [controller]);

  const update = (
    next: Device,
    options?: { immediate?: boolean; natText?: string },
  ) => {
    const nextNatText = options?.natText ?? natNetworksText;
    setDraft(next);
    if (simulationActive) {
      cancelDebounce();
      return;
    }
    if (options?.immediate) {
      commitNow(next, nextNatText);
      return;
    }
    const natArg = next.kind === "router" ? nextNatText : undefined;
    if (hasInvalidInput(next, natArg)) {
      cancelDebounce();
      return;
    }
    pendingCommitRef.current = {
      next,
      natText: natArg,
      viewEpoch: state.viewEpoch,
    };
    setPendingDebounce(true);
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const pending = pendingCommitRef.current;
      pendingCommitRef.current = null;
      setPendingDebounce(false);
      if (pending && !simulationActiveRef.current) {
        enqueueDeviceEdit(
          controller,
          pending.next,
          pending.viewEpoch,
          pending.natText,
        );
      }
    }, DEBOUNCE_MS);
  };

  const updateNatNetworksText = (nextText: string) => {
    setNatNetworksText(nextText);
    if (draft.kind !== "router") return;
    const baseNat = draft.nat ?? {
      enabled: false,
      insidePortIds: [],
      outsidePortId: draft.ports.at(-1)?.id ?? "",
      sourceNetworks: [],
    };
    const parsed = parseNatSourceNetworks(nextText);
    const nextDraft: Device = {
      ...draft,
      nat: {
        ...baseNat,
        sourceNetworks: parsed.ok ? parsed.networks : baseNat.sourceNetworks,
      },
    };
    update(nextDraft, { natText: nextText });
  };

  const updateName = (nextName: string) => {
    setName(nextName);
    const normalizedName = nextName.trim();
    if (normalizedName && normalizedName !== meta.name) {
      void controller.dispatch({
        type: "device.rename",
        id: device.id,
        name: normalizedName,
      });
    }
  };

  const revertChanges = () => {
    cancelDebounce();
    const fresh = getInitialDraft(controller, device, state.viewEpoch);
    setDraft(fresh);
    if (fresh.kind === "router") {
      setNatNetworksText(formatNatSourceNetworks(fresh.nat?.sourceNetworks));
    }
    setName(meta.name);
    if (state.issue?.deviceIds.includes(device.id)) {
      void controller.dispatch({ type: "issue.clear" });
    }
  };

  const uid = useId(),
    simulationNotice =
      draft.kind === "host"
        ? "Simulation active: addressing edits stay staged until you apply them (which clears the current trace and learned tables). Renaming keeps the trace."
        : draft.kind === "router"
          ? "Simulation active: configuration edits stay staged until you apply them (which clears the current trace and learned tables). Renaming keeps the trace."
          : draft.kind === "switch" || draft.kind === "hub"
            ? "Simulation active: adding or removing ports clears the current trace and learned tables. Renaming keeps the trace."
            : null,
    nameMessage = nameError(name),
    fieldInvalid =
      Boolean(nameMessage) ||
      hasInvalidInput(
        draft,
        draft.kind === "router" ? natNetworksText : undefined,
      ),
    networkDirty = hasPendingNetworkDiff(draft, device),
    stagedInSim = simulationActive && networkDirty,
    deviceIssue =
      state.issue && state.issue.deviceIds.includes(device.id)
        ? state.issue
        : null,
    rejected =
      !simulationActive &&
      !fieldInvalid &&
      !applying &&
      !pendingDebounce &&
      networkDirty,
    statusState =
      fieldInvalid || rejected
        ? "invalid"
        : applying || pendingDebounce || stagedInSim
          ? "saving"
          : "clean",
    statusText = fieldInvalid
      ? "Fix highlighted fields — previous settings remain active"
      : stagedInSim
        ? "Changes staged — apply to update and clear trace"
        : rejected
          ? "Configuration rejected — previous settings remain active"
          : applying || pendingDebounce
            ? "Applying changes…"
            : "All changes applied",
    gatewayMessage =
      draft.kind === "host" && draft.addressing.mode === "manual"
        ? hostGatewayError(draft.addressing.gateway, draft.ports[0]?.address)
        : undefined;

  return (
    <aside className="inspector" aria-label="Device inspector">
      {simulationActive && simulationNotice && (
        <Alert variant="info">
          <InfoIcon aria-hidden="true" />
          <AlertDescription>
            {simulationNotice}
            {stagedInSim && (
              <div className="staging-actions">
                <button
                  type="button"
                  className="staging-apply"
                  disabled={fieldInvalid}
                  onClick={() => commitNow(draft, natNetworksText)}
                >
                  Apply &amp; reset trace
                </button>
                <button
                  type="button"
                  className="staging-revert"
                  onClick={revertChanges}
                >
                  Revert
                </button>
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}
      {state.tutorial && <Tutorial kind={device.kind} />}
      <section className="inspector-group" aria-label="Ports">
        <div className="group-head">
          <h3 className="group-label">
            {device.kind === "host" ? "Network interface" : "Ports"}
          </h3>
          {device.kind !== "host" && device.kind !== "bridge" && (
            <button
              type="button"
              onClick={() =>
                void controller.dispatch({
                  type: "port.add",
                  deviceId: device.id,
                })
              }
            >
              Add port
            </button>
          )}
        </div>
        {draft.ports.map((port, i) => {
          const link = state.document.network.links.find((l) =>
            l.ends.some(
              (e) => e.deviceId === device.id && e.portId === port.id,
            ),
          );
          const peer = link?.ends.find(
            (e) => e.deviceId !== device.id || e.portId !== port.id,
          );
          const connected = Boolean(link);
          const addressSummary =
            draft.kind === "host" && draft.addressing.mode === "dhcp"
              ? "Address from DHCP"
              : draft.kind === "router" || draft.kind === "host"
                ? port.address?.ip
                  ? `${port.address.ip}/${port.address.prefix}`
                  : "No address set"
                : "Layer 2 only";
          const ipMessage = ipv4Error(port.address?.ip ?? ""),
            prefixMessage = port.address
              ? prefixError(port.address.prefix)
              : undefined;
          return (
            <details
              className="interface port-card"
              key={port.id}
              open={state.connection ? true : (openPorts[port.id] ?? true)}
              onToggle={(e) => {
                const open = e.currentTarget.open;
                setOpenPorts((prev) => ({ ...prev, [port.id]: open }));
              }}
            >
              <summary>
                <code className="port-label">{port.id}</code>
                {(draft.kind === "router" || draft.kind === "host") && (
                  <span className="port-address">{addressSummary}</span>
                )}
                <span
                  className="port-status"
                  data-connected={connected ? "true" : "false"}
                >
                  {peer
                    ? `Connected to ${state.document.layout[peer.deviceId]?.name ?? peer.deviceId} · ${peer.portId}`
                    : "Available"}
                </span>
              </summary>
              {draft.kind === "host" && (
                <div className="prop-row">
                  <span className="prop-key assignment-label">Mode</span>
                  <div className="prop-val">
                    <div className="segmented">
                      <button
                        type="button"
                        aria-pressed={draft.addressing.mode === "manual"}
                        onClick={() => {
                          const restored = lastManualRef.current;
                          update(
                            {
                              ...draft,
                              ports: restored
                                ? draft.ports.map((p, idx) =>
                                    idx === 0
                                      ? { ...p, address: restored.address }
                                      : p,
                                  )
                                : draft.ports,
                              addressing: {
                                mode: "manual",
                                gateway: restored?.gateway ?? null,
                              },
                            },
                            { immediate: true },
                          );
                        }}
                      >
                        Manual
                      </button>
                      <button
                        type="button"
                        aria-pressed={draft.addressing.mode === "dhcp"}
                        onClick={() => {
                          if (draft.addressing.mode === "manual") {
                            lastManualRef.current = {
                              address: draft.ports[0]?.address ?? null,
                              gateway: draft.addressing.gateway,
                            };
                          }
                          update(
                            {
                              ...draft,
                              ports: draft.ports.map((p) => ({
                                ...p,
                                address: null,
                              })),
                              addressing: { mode: "dhcp" },
                            },
                            { immediate: true },
                          );
                        }}
                      >
                        Automatic (DHCP)
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {(draft.kind === "router" ||
                (draft.kind === "host" &&
                  draft.addressing.mode === "manual")) && (
                <div className="prop-row address-row">
                  <span className="prop-key">IPv4 / CIDR</span>
                  <div className="prop-val">
                    <div
                      className="cidr-group"
                      data-invalid={
                        ipMessage || prefixMessage ? "true" : undefined
                      }
                    >
                      <input
                        className="cidr-ip"
                        autoComplete="off"
                        inputMode="decimal"
                        spellCheck={false}
                        aria-label={
                          draft.kind === "host"
                            ? "IPv4 address"
                            : `IPv4 address ${port.id}`
                        }
                        value={port.address?.ip ?? ""}
                        placeholder="192.168.1.10"
                        aria-invalid={ipMessage ? true : undefined}
                        aria-describedby={
                          ipMessage ? `${uid}-${i}-ip-error` : undefined
                        }
                        onBlur={flushPending}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") flushPending();
                        }}
                        onChange={(e) =>
                          update({
                            ...draft,
                            ports: draft.ports.map((p, j) =>
                              i === j
                                ? {
                                    ...p,
                                    address: e.target.value
                                      ? {
                                          ip: e.target.value,
                                          prefix: p.address?.prefix ?? 24,
                                        }
                                      : null,
                                  }
                                : p,
                            ),
                          })
                        }
                      />
                      <span className="cidr-slash" aria-hidden="true">
                        /
                      </span>
                      <input
                        className="cidr-prefix"
                        type="number"
                        min="0"
                        max="32"
                        aria-label={`Prefix ${port.id}`}
                        value={
                          Number.isNaN(port.address?.prefix)
                            ? ""
                            : (port.address?.prefix ?? 24)
                        }
                        aria-invalid={prefixMessage ? true : undefined}
                        aria-describedby={
                          prefixMessage ? `${uid}-${i}-prefix-error` : undefined
                        }
                        onBlur={flushPending}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") flushPending();
                        }}
                        onChange={(e) =>
                          update({
                            ...draft,
                            ports: draft.ports.map((p, j) =>
                              i === j
                                ? {
                                    ...p,
                                    address: {
                                      ip: p.address?.ip ?? "",
                                      prefix: e.target.valueAsNumber,
                                    },
                                  }
                                : p,
                            ),
                          })
                        }
                      />
                    </div>
                    <FieldError
                      id={`${uid}-${i}-ip-error`}
                      message={ipMessage}
                    />
                    <FieldError
                      id={`${uid}-${i}-prefix-error`}
                      message={prefixMessage}
                    />
                  </div>
                </div>
              )}
              {draft.kind === "host" && draft.addressing.mode === "manual" && (
                <div className="prop-row prop-row-stack">
                  <div className="prop-row-main">
                    <label className="prop-key" htmlFor={`${uid}-gateway`}>
                      Default gateway
                    </label>
                    <div className="prop-val">
                      <input
                        id={`${uid}-gateway`}
                        placeholder="192.168.1.1"
                        autoComplete="off"
                        inputMode="decimal"
                        spellCheck={false}
                        aria-invalid={gatewayMessage ? true : undefined}
                        aria-describedby={
                          gatewayMessage
                            ? `${uid}-gateway-hint ${uid}-gateway-error`
                            : `${uid}-gateway-hint`
                        }
                        value={draft.addressing.gateway ?? ""}
                        onBlur={flushPending}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") flushPending();
                        }}
                        onChange={(e) =>
                          update({
                            ...draft,
                            addressing: {
                              mode: "manual",
                              gateway: e.target.value || null,
                            },
                          })
                        }
                      />
                    </div>
                  </div>
                  <FieldError
                    id={`${uid}-gateway-error`}
                    message={gatewayMessage}
                  />
                  <p id={`${uid}-gateway-hint`} className="field-hint">
                    Used for traffic to other networks. It must be on this
                    host&apos;s link.
                  </p>
                </div>
              )}
              {port.mac && (
                <div className="prop-row field-row small">
                  <span className="prop-key">MAC</span>
                  <code className="prop-mono">{port.mac}</code>
                </div>
              )}
              {(state.connection ||
                (device.kind !== "host" && device.kind !== "bridge")) && (
                <div className="prop-actions">
                  {state.connection && (
                    <button
                      type="button"
                      disabled={connected}
                      onClick={() =>
                        void controller.dispatch({
                          type: "connection.choosePort",
                          port: { deviceId: device.id, portId: port.id },
                        })
                      }
                    >
                      Choose {port.id}
                    </button>
                  )}
                  {device.kind !== "host" &&
                    device.kind !== "bridge" &&
                    (confirmRemovePort === port.id ? (
                      <>
                        <button
                          type="button"
                          className="danger-button"
                          onClick={() => {
                            setConfirmRemovePort(null);
                            void controller.dispatch({
                              type: "port.remove",
                              deviceId: device.id,
                              portId: port.id,
                            });
                          }}
                        >
                          Confirm remove {port.id}
                        </button>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setConfirmRemovePort(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="text-button danger-quiet"
                        onClick={() => {
                          if (connected) {
                            setConfirmRemovePort(port.id);
                          } else {
                            void controller.dispatch({
                              type: "port.remove",
                              deviceId: device.id,
                              portId: port.id,
                            });
                          }
                        }}
                      >
                        Remove {port.id}
                      </button>
                    ))}
                </div>
              )}
            </details>
          );
        })}
      </section>
      {draft.kind === "router" && (
        <section className="inspector-group" aria-label="Routing">
          <div className="group-head">
            <h3 className="group-label">Static routes</h3>
            <button
              type="button"
              onClick={() =>
                update(
                  {
                    ...draft,
                    routes: [
                      ...draft.routes,
                      {
                        id: createRouteId(),
                        destination: { ip: "0.0.0.0", prefix: 0 },
                        nextHop: null,
                        outPortId: draft.ports[0]?.id ?? "",
                      },
                    ],
                  },
                  { immediate: true },
                )
              }
            >
              Add route
            </button>
          </div>
          {draft.routes.length === 0 ? (
            <div className="prop-sheet">
              <p className="prop-sheet-note">
                Directly connected networks are routed automatically. Add static
                routes for remote networks or a default route (
                <code>0.0.0.0/0</code>).
              </p>
            </div>
          ) : (
            draft.routes.map((route, i) => {
              const destErr = requiredIpv4Error(route.destination.ip);
              const routePrefixErr = prefixError(route.destination.prefix);
              const nextHopErr = ipv4Error(route.nextHop ?? "");
              return (
                <div className="prop-sheet" key={route.id}>
                  <div className="prop-sheet-head">
                    <h4>Route {i + 1}</h4>
                    <button
                      type="button"
                      className="text-button danger-quiet"
                      onClick={() =>
                        update(
                          {
                            ...draft,
                            routes: draft.routes.filter(
                              (r) => r.id !== route.id,
                            ),
                          },
                          { immediate: true },
                        )
                      }
                    >
                      Remove route {i + 1}
                    </button>
                  </div>
                  <div className="prop-row">
                    <span className="prop-key">Destination</span>
                    <div className="prop-val">
                      <div
                        className="cidr-group"
                        data-invalid={
                          destErr || routePrefixErr ? "true" : undefined
                        }
                      >
                        <input
                          className="cidr-ip"
                          value={route.destination.ip}
                          autoComplete="off"
                          inputMode="decimal"
                          spellCheck={false}
                          aria-label={`Route ${i + 1} destination`}
                          aria-invalid={destErr ? true : undefined}
                          aria-describedby={
                            destErr
                              ? `${uid}-route-${i}-destination-error`
                              : undefined
                          }
                          onBlur={flushPending}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") flushPending();
                          }}
                          onChange={(e) =>
                            update({
                              ...draft,
                              routes: draft.routes.map((r, j) =>
                                i === j
                                  ? {
                                      ...r,
                                      destination: {
                                        ...r.destination,
                                        ip: e.target.value,
                                      },
                                    }
                                  : r,
                              ),
                            })
                          }
                        />
                        <span className="cidr-slash" aria-hidden="true">
                          /
                        </span>
                        <input
                          className="cidr-prefix"
                          type="number"
                          min="0"
                          max="32"
                          aria-label={`Route ${i + 1} prefix`}
                          value={
                            Number.isNaN(route.destination.prefix)
                              ? ""
                              : route.destination.prefix
                          }
                          aria-invalid={routePrefixErr ? true : undefined}
                          aria-describedby={
                            routePrefixErr
                              ? `${uid}-route-${i}-prefix-error`
                              : undefined
                          }
                          onBlur={flushPending}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") flushPending();
                          }}
                          onChange={(e) =>
                            update({
                              ...draft,
                              routes: draft.routes.map((r, j) =>
                                i === j
                                  ? {
                                      ...r,
                                      destination: {
                                        ...r.destination,
                                        prefix: e.target.valueAsNumber,
                                      },
                                    }
                                  : r,
                              ),
                            })
                          }
                        />
                      </div>
                      <FieldError
                        id={`${uid}-route-${i}-destination-error`}
                        message={destErr}
                      />
                      <FieldError
                        id={`${uid}-route-${i}-prefix-error`}
                        message={routePrefixErr}
                      />
                    </div>
                  </div>
                  <div className="prop-row">
                    <label
                      className="prop-key"
                      htmlFor={`${uid}-route-${i}-next-hop`}
                    >
                      Next hop
                    </label>
                    <div className="prop-val">
                      <input
                        id={`${uid}-route-${i}-next-hop`}
                        aria-label={`Route ${i + 1} next hop`}
                        placeholder="On-link (optional)"
                        value={route.nextHop ?? ""}
                        autoComplete="off"
                        inputMode="decimal"
                        spellCheck={false}
                        aria-invalid={nextHopErr ? true : undefined}
                        aria-describedby={
                          nextHopErr
                            ? `${uid}-route-${i}-next-hop-error`
                            : undefined
                        }
                        onBlur={flushPending}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") flushPending();
                        }}
                        onChange={(e) =>
                          update({
                            ...draft,
                            routes: draft.routes.map((r, j) =>
                              i === j
                                ? { ...r, nextHop: e.target.value || null }
                                : r,
                            ),
                          })
                        }
                      />
                      <FieldError
                        id={`${uid}-route-${i}-next-hop-error`}
                        message={nextHopErr}
                      />
                    </div>
                  </div>
                  <div className="prop-row">
                    <label
                      className="prop-key"
                      htmlFor={`${uid}-route-${i}-out`}
                    >
                      Interface
                    </label>
                    <div className="prop-val">
                      <select
                        id={`${uid}-route-${i}-out`}
                        aria-label={`Route ${i + 1} outgoing interface`}
                        value={route.outPortId}
                        onChange={(e) =>
                          update(
                            {
                              ...draft,
                              routes: draft.routes.map((r, j) =>
                                i === j
                                  ? { ...r, outPortId: e.target.value }
                                  : r,
                              ),
                            },
                            { immediate: true },
                          )
                        }
                      >
                        {draft.ports.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.id}
                            {p.address?.ip
                              ? ` · ${p.address.ip}/${p.address.prefix}`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
      {((draft.kind === "host" && draft.addressing.mode === "dhcp") ||
        draft.kind === "router") && (
        <section className="inspector-group" aria-label="Services">
          <h3 className="group-label">Services</h3>
          {draft.kind === "host" && draft.addressing.mode === "dhcp" && (
            <DhcpClient controller={controller} deviceId={device.id} />
          )}
          {draft.kind === "router" && (
            <>
              <DhcpSettings
                ports={draft.ports}
                scopes={draft.dhcpScopes}
                onChange={(dhcpScopes, immediate) =>
                  update({ ...draft, dhcpScopes }, { immediate })
                }
                onBlurCommit={flushPending}
              />
              <NatSettings
                ports={draft.ports}
                nat={draft.nat}
                networksText={natNetworksText}
                onChangeNat={(nat, immediate) =>
                  update({ ...draft, nat }, { immediate })
                }
                onChangeNetworksText={updateNatNetworksText}
                onBlurCommit={flushPending}
              />
            </>
          )}
        </section>
      )}
      <section className="inspector-group identity-group" aria-label="Identity">
        <div className="prop-sheet">
          <div className="prop-row">
            <label className="prop-key" htmlFor={`${uid}-device-name`}>
              Device name
            </label>
            <div className="prop-val">
              <input
                id={`${uid}-device-name`}
                value={name}
                aria-invalid={nameMessage ? true : undefined}
                aria-describedby={nameMessage ? `${uid}-name-error` : undefined}
                onChange={(e) => updateName(e.target.value)}
              />
            </div>
          </div>
          <div className="prop-actions">
            {confirmDeleteDevice ? (
              <>
                <button
                  type="button"
                  className="danger-button"
                  onClick={() => {
                    setConfirmDeleteDevice(false);
                    void controller.dispatch({
                      type: "device.remove",
                      id: device.id,
                    });
                  }}
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setConfirmDeleteDevice(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="text-button danger"
                onClick={() => setConfirmDeleteDevice(true)}
              >
                Delete device
              </button>
            )}
          </div>
        </div>
        <FieldError id={`${uid}-name-error`} message={nameMessage} />
      </section>
      {(draft.kind === "host" || draft.kind === "router") && (
        <details className="prefix-explorer-disclosure">
          <summary>Explore IPv4 prefix</summary>
          <PrefixExplorer
            initialIp={draft.ports[0]?.address?.ip}
            initialPrefix={draft.ports[0]?.address?.prefix}
          />
        </details>
      )}
      {deviceIssue && (
        <Alert variant="destructive" role="alert">
          <AlertCircleIcon aria-hidden="true" />
          <AlertDescription>
            {presentIssue(deviceIssue, state.document)}
          </AlertDescription>
        </Alert>
      )}
      <footer className="inspector-footer">
        <span className="apply-status" data-state={statusState} role="status">
          {statusText}
        </span>
        {(rejected || fieldInvalid || stagedInSim) && (
          <button
            type="button"
            className="footer-revert"
            onClick={revertChanges}
          >
            Revert
          </button>
        )}
      </footer>
    </aside>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error" aria-live="polite">
      <AlertCircleIcon aria-hidden="true" />
      <span>{message}</span>
    </p>
  ) : null;
}
