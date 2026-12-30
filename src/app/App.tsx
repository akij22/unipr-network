import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LayersIcon } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { useWorkspaceActions, type WorkspaceActions } from "./use-workspace-actions";
import { WorkspaceMenu } from "./WorkspaceMenu";
import type { AppController } from "./types";
import { useApp } from "./use-app";
import { DeviceCatalog } from "../features/editor/DeviceCatalog";
import { DeviceInspector } from "../features/editor/DeviceInspector";
import { ConnectionBuilder } from "../features/editor/ConnectionBuilder";
import { presentIssue } from "../content/issues.en";
import { SceneRecovery } from "../features/scene/SceneRecovery";
import {
  SimulationControls,
  PingComposer,
} from "../features/simulation/SimulationControls";
import { EventSummary } from "../features/simulation/EventSummary";
import { PacketInspector } from "../features/simulation/PacketInspector";
import { HostTerminals } from "../features/simulation/HostTerminals";
import { SaveNetwork } from "../features/saved-networks/SaveNetwork";
import { SavedNetworks } from "../features/saved-networks/SavedNetworks";
import { LabLibrary } from "../features/labs/LabLibrary";
import { LabBrief } from "../features/labs/LabBrief";
import { EmptyCanvasStarter } from "../features/onboarding/EmptyCanvasStarter";
import { observeTopologyNetworks } from "../features/networks/observe-networks";
import { NetworksCanvasOverlay } from "../features/networks/NetworksCanvasOverlay";

const compactQuery = "(max-width: 59.99rem), (max-height: 500px)";

function isCompactViewport() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(compactQuery).matches
  );
}

function restoreFocus(target: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() => {
    // Preserve focus already moved to playback or another surviving control.
    if (document.activeElement !== document.body &&
      !document.activeElement?.closest(".device-rail, .ping-composer, .lab-brief")) return;
    target()?.focus({ preventScroll: true });
  });
}

function restoreMenuFocus(menu: "file" | "topology" | "simulation") {
  restoreFocus(() => document.querySelector<HTMLElement>(`[data-menu="${menu}"]`));
}

function restoreSimulationTriggerFocus() {
  restoreFocus(() => document.querySelector<HTMLElement>('[data-simulation-trigger="topbar"]'));
}

function restoreLabTriggerFocus() {
  restoreFocus(() => document.querySelector<HTMLElement>('[data-lab-trigger="topbar"]'));
}

function restoreEmptyLabsFocus() {
  restoreFocus(() =>
    document.querySelector<HTMLElement>('[data-labs-trigger="canvas"]') ??
    document.querySelector<HTMLElement>('[data-menu="file"]'),
  );
}

export function App({ controller, renderActions }: {
  controller: AppController;
  renderActions?: (actions: WorkspaceActions) => ReactNode;
}) {
  const state = useApp(controller);
  const actions = useWorkspaceActions(controller);
  const {
    catalog, save, networks, labs: labsOpen, ping,
    setCatalog, setSave, setNetworks, setLabs,
  } = actions;
  const [inspecting, setInspecting] = useState<"packet" | "device">("device");
  const [labBriefOpen, setLabBriefOpen] = useState(() => state.lab !== null);
  const [labModalOpen, setLabModalOpen] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(
    () => state.document.network.devices.length > 0 || state.lab !== null,
  );
  const [starterDismissed, setStarterDismissed] = useState(false);
  const pendingLabRef = useRef<string | null>(null);
  const [networksOpen, setNetworksOpen] = useState(false);
  const networkAnalysis = useMemo(
    () =>
      observeTopologyNetworks(
        state.document,
        state.runtimeReady ? state.projection : null,
      ),
    [
      state.document.network,
      state.document.layout,
      state.runtimeReady ? state.projection : null,
    ],
  );
  const toggleNetworks = () => {
    setNetworksOpen((open) => !open);
  };
  const [terminal, setTerminal] = useState<{
    epoch: number;
    hostId: string | null;
    expanded: boolean;
  }>({ epoch: state.viewEpoch, hostId: null, expanded: false });
  const currentTerminal = terminal.epoch === state.viewEpoch;
  const terminalHostId = currentTerminal && state.document.network.devices.some(
    (device) => device.kind === "host" && device.id === terminal.hostId,
  ) ? terminal.hostId : null;
  const terminalExpanded = currentTerminal && terminal.expanded;
  useEffect(() => {
    if (currentTerminal && terminal.hostId && !terminalHostId) {
      setTerminal((previous) => ({ ...previous, hostId: null }));
    }
  }, [currentTerminal, terminal.hostId, terminalHostId]);
  const closeCatalog = () => {
    setCatalog(false);
    restoreMenuFocus("topology");
  };
  const labEpochKey = state.lab ? `${state.lab.id}:${state.viewEpoch}` : null;
  const deviceCount = state.document.network.devices.length;
  useEffect(() => {
    if (!hasInteracted && (deviceCount > 0 || state.lab !== null)) {
      setHasInteracted(true);
    }
  }, [hasInteracted, deviceCount, state.lab]);
  const deviceSelection = state.selection?.kind === "device" ? state.selection : null;
  const operationId = state.projection.operationId;
  const prevRailTriggersRef = useRef({
    labEpochKey,
    deviceSelection,
    operationId,
  });

  useEffect(() => {
    const prev = prevRailTriggersRef.current;
    prevRailTriggersRef.current = { labEpochKey, deviceSelection, operationId };

    if (labEpochKey !== prev.labEpochKey) {
      setLabBriefOpen(labEpochKey !== null);
      if (labEpochKey !== null) {
        setCatalog(false);
        requestAnimationFrame(() => {
          document.querySelector<HTMLElement>('[data-lab-trigger="topbar"]')?.focus({ preventScroll: true });
        });
        if (isCompactViewport()) {
          setTerminal((previous) => ({ ...previous, expanded: false }));
        }
      }
      return;
    }

    if (operationId !== null && operationId !== prev.operationId) {
      setLabBriefOpen(false);
      if (labBriefOpen) setInspecting("packet");
      return;
    }

    if (deviceSelection !== null && deviceSelection !== prev.deviceSelection) {
      setLabBriefOpen(false);
      setInspecting("device");
      if (isCompactViewport()) {
        setTerminal((previous) => previous.expanded ? { ...previous, expanded: false } : previous);
      }
    }
  }, [labEpochKey, deviceSelection, operationId, setCatalog, labBriefOpen]);

  useEffect(() => {
    const viewport = window.matchMedia(compactQuery);
    const reconcilePanels = () => {
      if (!viewport.matches) return;
      if (catalog) setLabBriefOpen(false);
      if (catalog || labBriefOpen) {
        setTerminal((previous) => previous.expanded ? { ...previous, expanded: false } : previous);
      }
    };
    reconcilePanels();
    viewport.addEventListener("change", reconcilePanels);
    return () => viewport.removeEventListener("change", reconcilePanels);
  }, [catalog, labBriefOpen]);

  const toggleLabBrief = () => {
    if (!state.lab) return;
    if (labBriefOpen) {
      setLabBriefOpen(false);
      return;
    }
    setCatalog(false);
    if (isCompactViewport()) {
      setTerminal((previous) => (previous.expanded ? { ...previous, expanded: false } : previous));
    }
    setLabBriefOpen(true);
  };

  const packetActive = state.projection.operationId !== null,
    deviceActive = state.selection?.kind === "device",
    labActive = state.lab !== null && labBriefOpen;
  const modalOpen = save || networks || labsOpen || ping || labModalOpen;
  const activeIssueRef = useRef(state.issue);
  activeIssueRef.current = state.issue;
  const activeNoticeRef = useRef(state.notice);
  activeNoticeRef.current = state.notice;

  useEffect(() => {
    const toastId = "unipr-app-issue";
    const issue = state.issue;
    if (!issue || modalOpen) {
      toast.dismiss(toastId);
      return;
    }
    const title =
      issue.category === "network"
        ? "Communication stopped"
        : issue.category === "input"
          ? "Check your configuration"
          : "Action needs attention";
    const description = (
      <div role="alert">{presentIssue(issue, state.document)}</div>
    );
    const clearIfCurrent = () => {
      if (activeIssueRef.current === issue) {
        void controller.dispatch({ type: "issue.clear" });
      }
    };
    const options = {
      id: toastId,
      description,
      duration: 9000,
      action: {
        label: "Dismiss",
        onClick: clearIfCurrent,
      },
      onDismiss: clearIfCurrent,
      onAutoClose: clearIfCurrent,
    };
    if (issue.category === "input") {
      toast.warning(title, options);
    } else {
      toast.error(title, options);
    }
  }, [controller, modalOpen, state.document, state.issue]);

  useEffect(() => {
    const toastId = "unipr-app-notice";
    const notice = state.notice;
    if (!notice || modalOpen) {
      toast.dismiss(toastId);
      return;
    }
    const clearIfCurrent = () => {
      if (activeNoticeRef.current === notice) {
        void controller.dispatch({ type: "issue.clear" });
      }
    };
    toast.success(notice, {
      id: toastId,
      duration: 4500,
      closeButton: true,
      onDismiss: clearIfCurrent,
      onAutoClose: clearIfCurrent,
    });
  }, [controller, modalOpen, state.notice]);
  // Plain Backspace/Delete deletes the currently selected device or cable.
  // The controller owns removal (device removal also drops attached cables);
  // React Flow's own delete key stays disabled (deleteKeyCode={null}).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Backspace" && event.key !== "Delete") return;
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const target = event.target;
      // Leave text entry and dialogs to their own controls.
      if (
        target instanceof Element &&
        target.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], dialog, [role='dialog']",
        )
      )
        return;
      const snapshot = controller.getSnapshot();
      if (modalOpen) return;
      // Reserve these keys on the canvas even without a selection: WebKit
      // otherwise treats Backspace as browser history navigation.
      event.preventDefault();
      if (target instanceof Element && target.closest(".host-terminals, .terminal-status")) return;
      const selection = snapshot.selection;
      if (snapshot.busy || !selection) return;
      if (selection.kind === "device")
        void controller.dispatch({ type: "device.remove", id: selection.id });
      else
        void controller.dispatch({ type: "link.remove", id: selection.id });
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [controller, modalOpen]);
  return (
    <div
      className="app canvas-app"
      data-simulation-visible={String(packetActive)}
      data-terminal-expanded={terminalExpanded}
    >
      <div className="top-chrome">
        {renderActions ? (
          renderActions(actions)
        ) : (
          <WorkspaceMenu
            controller={controller}
            actions={actions}
            networksOpen={networksOpen}
            onToggleNetworks={toggleNetworks}
            labBriefOpen={labActive}
            onToggleLabBrief={toggleLabBrief}
          />
        )}
        {/* The playback row belongs to a started operation: a running or
          retained simulation history shows it; topology editing does not. */}
        {packetActive && <SimulationControls controller={controller} />}
      </div>
      <Toaster />
      {save && (
        <SaveNetwork
          controller={controller}
          onClose={(saved) => {
            setSave(false);
            const nextLabId = pendingLabRef.current;
            pendingLabRef.current = null;
            if (saved && nextLabId) {
              void controller.dispatch({ type: "lab.open", id: nextLabId });
              return;
            }
            if (!saved) restoreMenuFocus("file");
          }}
        />
      )}{" "}
      {networks && (
        <SavedNetworks
          controller={controller}
          onClose={() => {
            setNetworks(false);
            restoreMenuFocus("file");
          }}
        />
      )}{" "}
      {labsOpen && (
        <LabLibrary
          controller={controller}
          onClose={() => {
            setLabs(false);
            if (actions.labsSource === "empty-canvas") restoreEmptyLabsFocus();
            else restoreMenuFocus("file");
          }}
          onSaveBeforeOpen={(labId) => {
            pendingLabRef.current = labId;
            setLabs(false);
            actions.openSave();
          }}
          onOpened={() => {
            setLabs(false);
            setLabBriefOpen(true);
          }}
        />
      )}
      <main
        id="workspace"
        className={`workspace${state.selection ? " has-selection" : ""}`}
      >
        <div className="lab">
          {ping && <PingComposer controller={controller} initiallyOpen onClose={(submitted) => {
            actions.setPing(false);
            if (submitted) return;
            if (actions.pingSource === "topbar") restoreSimulationTriggerFocus();
            else restoreMenuFocus("simulation");
          }} />}
          <DeviceCatalog
            controller={controller}
            open={catalog}
            onClose={closeCatalog}
          />
          <ConnectionBuilder controller={controller} />
          <div className="network-focus">
            <SceneRecovery
              controller={controller}
              onHostActivate={(hostId) => setTerminal({
                epoch: state.viewEpoch,
                hostId,
                expanded: terminalExpanded,
              })}
              renderOverlay={
                networksOpen
                  ? (flowDevices) => (
                      <NetworksCanvasOverlay
                        analysis={networkAnalysis}
                        devices={flowDevices}
                      />
                    )
                  : undefined
              }
            />
            <EventSummary controller={controller} />
          </div>
          <div className="inspection-overlay">
            {labActive ? (
              <LabBrief
                controller={controller}
                revealedHints={state.revealedHints}
                explanationRevealed={state.explanationRevealed}
                onRevealNextHint={() => void controller.dispatch({ type: "lab.hint" })}
                onRevealExplanation={() => void controller.dispatch({ type: "lab.explain" })}
                onOpenLibrary={() => actions.openLabs("menu")}
                onOpenNextChallenge={(id) =>
                  void controller.dispatch({ type: "lab.open", id, discardChanges: true })
                }
                onClose={() => {
                  setLabBriefOpen(false);
                  restoreLabTriggerFocus();
                }}
                onModalOpenChange={setLabModalOpen}
              />
            ) : packetActive && deviceActive ? (() => {
              const targetSwitch = (
                <div
                  className="panel-switch segmented"
                  role="group"
                  aria-label="Inspection focus"
                >
                  <button
                    type="button"
                    aria-pressed={inspecting === "packet"}
                    onClick={() => setInspecting("packet")}
                  >
                    Packet
                  </button>
                  <button
                    type="button"
                    aria-pressed={inspecting === "device"}
                    onClick={() => setInspecting("device")}
                  >
                    Device
                  </button>
                </div>
              );
              return inspecting === "packet" ? (
                <PacketInspector controller={controller} targetSwitch={targetSwitch} />
              ) : (
                <DeviceInspector controller={controller} targetSwitch={targetSwitch} />
              );
            })() : packetActive ? (
              <PacketInspector controller={controller} />
            ) : deviceActive ? (
              <DeviceInspector controller={controller} />
            ) : null}
          </div>
          {state.document.network.devices.length === 0 && (
            <EmptyCanvasStarter
              hasInteracted={hasInteracted}
              dismissed={starterDismissed}
              busy={state.busy}
              onTrySwitchedLan={() => {
                void controller.dispatch({ type: "lab.open", id: "switched-lan" });
              }}
              onOpenLabs={() => actions.openLabs("empty-canvas")}
              onDismiss={() => setStarterDismissed(true)}
            />
          )}
          <button
            type="button"
            className="networks-canvas-toggle"
            data-networks-trigger="canvas"
            aria-pressed={networksOpen}
            onClick={toggleNetworks}
          >
            <LayersIcon
              className="networks-canvas-toggle-icon"
              aria-hidden="true"
            />
            <span className="networks-canvas-toggle-label">
              Highlight networks
            </span>
            <span className="networks-count-pill">
              {networkAnalysis.networks.length}
            </span>
          </button>
          <HostTerminals
            key={state.viewEpoch}
            controller={controller}
            hostId={terminalHostId}
            expanded={terminalExpanded}
            onExpandedChange={(expanded) => {
              if (expanded && isCompactViewport()) {
                setLabBriefOpen(false);
                setCatalog(false);
              }
              setTerminal({
                epoch: state.viewEpoch,
                hostId: terminalHostId,
                expanded,
              });
            }}
          />
        </div>
      </main>
    </div>
  );
}
