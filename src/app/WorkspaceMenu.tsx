import { useEffect, useRef, useState, type ReactNode } from "react";
import { useWorkspaceTour } from "../features/learning/WorkspaceTour";
import type { AppController } from "./types";
import type { WorkspaceActions } from "./use-workspace-actions";
import { useApp } from "./use-app";

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={path} /></svg>
);

const ICONS = {
  add: icon("M12 5v14M5 12h14"),
  connect: icon("M4 12h5M15 12h5M9 8h6v8H9z"),
  play: icon("M7 5.5l11 6.5-11 6.5z"),
  send: icon("M4 12h12M12 6l6 6-6 6"),
  save: icon("M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"),
  library: icon("M4 6h16M4 12h16M4 18h10"),
  network: icon("M12 4v5M12 9l-6 6M12 9l6 6M6 15v5M18 15v5"),
} as const;

function BrandMark() {
  return (
    <svg viewBox="-108 -72 216 144" aria-hidden="true" focusable="false">
      <path
        d="M -45 43 C -58 45, -66 38, -71 31 C -86 11, -79 -21, -55 -28 C -41 -32, -29 -25, -24 -16"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <circle cx="-25.5" cy="36.5" r="5.3" fill="var(--color-ink)" opacity="0.65" />
      <circle cx="-12" cy="22.5" r="6.8" fill="var(--color-primary)" />
      <path
        d="M 11 -21 C 22 -46, 54 -54, 71 -31 C 86 -11, 79 21, 55 28 C 41 32, 29 25, 24 16"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <circle cx="0" cy="0" r="12" fill="var(--color-primary)" />
    </svg>
  );
}

type MenuId = "file" | "topology" | "simulation" | "help";

const MENU_LABELS: Record<MenuId, string> = {
  file: "File",
  topology: "Topology",
  simulation: "Simulation",
  help: "Help",
};

/** Top menus for the workspace. Each menu is a disclosure: a native button
 * toggles a popover of plain buttons, so Tab, Enter and Space behave as usual. */
export function WorkspaceMenu({
  controller,
  actions,
  networksOpen,
  onToggleNetworks,
}: {
  controller: AppController;
  actions: WorkspaceActions;
  networksOpen?: boolean;
  onToggleNetworks?: () => void;
}) {
  const state = useApp(controller);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const tour = useWorkspaceTour();
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!openMenu) return;
    const dismiss = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [openMenu]);
  const trigger = (id: MenuId) =>
    bar.current?.querySelector<HTMLButtonElement>(`[data-menu="${id}"]`);
  const choose = (id: MenuId, action: () => unknown) => {
    setOpenMenu(null);
    trigger(id)?.focus({ preventScroll: true });
    void action();
  };
  const menu = (id: MenuId, items: ReactNode) => (
    <div
      className="topbar-menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpenMenu((current) => (current === id ? null : current));
      }}
    >
      <button
        type="button"
        className="topbar-trigger"
        data-menu={id}
        aria-expanded={openMenu === id}
        aria-controls={`topbar-${id}`}
        onKeyDown={event => {
          // WebKit can skip native buttons when tabbing into a disclosure.
          if (openMenu !== id || event.key !== "Tab" || event.shiftKey) return;
          const first = event.currentTarget.nextElementSibling
            ?.querySelector<HTMLButtonElement>("button:enabled");
          if (first) {
            event.preventDefault();
            first.focus();
          }
        }}
        onClick={() => setOpenMenu(openMenu === id ? null : id)}
      >
        {MENU_LABELS[id]}
      </button>
      <div id={`topbar-${id}`} className="topbar-popover" role="group" aria-label={MENU_LABELS[id]} hidden={openMenu !== id}>
        {items}
      </div>
    </div>
  );
  const devices = state.document.network.devices.length;
  const links = state.document.network.links.length;
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  return (
    <>
    <header className="topbar" ref={bar}>
      <div className="topbar-brand">
        <span className="topbar-mark" aria-hidden="true"><BrandMark /></span>
        <span className="topbar-brand-name">
          UniPR<span className="topbar-brand-accent">Network</span>
        </span>
      </div>
      <nav
        className="topbar-menus"
        aria-label="Workspace menus"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !openMenu) return;
          const id = openMenu;
          setOpenMenu(null);
          trigger(id)?.focus({ preventScroll: true });
        }}
      >
        {menu("file", <>
          <button type="button" className="topbar-item" disabled={state.busy}
            onClick={() => choose("file", actions.openSave)}>{ICONS.save}<span>Save network</span></button>
          <button type="button" className="topbar-item"
            onClick={() => choose("file", actions.openNetworks)}>{ICONS.library}<span>My networks</span></button>
        </>)}
        {menu("topology", <>
          <button type="button" className="topbar-item" disabled={state.busy}
            onClick={() => choose("topology", actions.openCatalog)}>{ICONS.add}<span>Add device</span></button>
          <button type="button" className="topbar-item" disabled={state.busy || devices < 2}
            aria-pressed={!!state.connection} onClick={() => choose("topology", actions.startConnection)}>
            {ICONS.connect}<span>Connect ports</span></button>
          {onToggleNetworks && (
            <button type="button" className="topbar-item"
              aria-pressed={!!networksOpen}
              onClick={() => choose("topology", onToggleNetworks)}>
              {ICONS.network}<span>{networksOpen ? "Hide networks" : "Show networks"}</span>
            </button>
          )}
        </>)}
        {menu("simulation", <>
          <button type="button" className="topbar-item" disabled={state.busy || !state.runtimeReady}
            onClick={() => choose("simulation", actions.openPing)}>{ICONS.send}<span>Send a packet</span></button>
        </>)}
        {menu("help", <>
          <button type="button" role="switch" className="topbar-item topbar-switch" aria-label="Tutorial mode"
            aria-checked={state.tutorial} onClick={() => choose("help", actions.toggleTutorial)}>
            <span className="topbar-switch-label">Tutorial mode</span>
            <span className="topbar-switch-state">{state.tutorial ? "On" : "Off"}</span>
            <span className="topbar-track" data-on={state.tutorial} aria-hidden="true" />
          </button>
          <button className="topbar-item" onClick={() => choose("help", tour.replay)}>
            {ICONS.network}Workspace tour
          </button>
        </>)}
      </nav>
      <div className="topbar-actions">
        <button
          type="button"
          className="topbar-start"
          data-simulation-trigger="topbar"
          aria-expanded={actions.ping}
          aria-controls={actions.ping ? "ping-composer" : undefined}
          disabled={state.busy || !state.runtimeReady}
          onClick={() => {
            setOpenMenu(null);
            actions.togglePingFromTopbar();
          }}
        >
          {ICONS.play}
          <span className="topbar-start-label">
            Start<span className="topbar-start-extended"> simulation</span>
          </span>
        </button>
        <p className="topbar-status">
          {count(devices, "device")} · {count(links, "link")}{state.busy ? " · Updating network…" : ""}
        </p>
      </div>
    </header>
    {tour.panel}
    </>
  );
}
