import { useEffect, useState } from "react";

const seenKey = "unipr.workspace-tour.v1";
const lessons = [
  ["Add two hosts", "Choose Topology → Add device → Host twice, or select Host twice in the left toolbar on wide screens. Drag them apart to make room for a cable."],
  ["Connect their ports", "Tap the orange dot on one host, then the dot on the other. A cable joins their Ethernet ports. For precise control, use Topology → Connect ports."],
  ["Give each host an address", "Select each host and choose Manual. Enter 10.0.0.1 on the first and 10.0.0.2 on the second. Use prefix 24 on both. They share a subnet, so leave the gateway blank."],
  ["Follow a ping", "Choose Simulation → Send a packet. Send a ping from the first host to 10.0.0.2. Use Next step to see how ARP finds the other host’s MAC address before ICMP tests reachability."],
];

function initialMode() {
  try {
    return localStorage.getItem(seenKey) ? "closed" : "open";
  } catch {
    return "open";
  }
}

export function useWorkspaceTour() {
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState(0);
  const [warning, setWarning] = useState(false);
  useEffect(() => {
    if (mode !== "open") return;
    function minimize(event: Event) {
      if (event.target instanceof Element && !event.target.closest(".workspace-tour")) {
        setMode("paused");
      }
    }
    document.addEventListener("pointerdown", minimize);
    document.addEventListener("click", minimize, true);
    return () => {
      document.removeEventListener("pointerdown", minimize);
      document.removeEventListener("click", minimize, true);
    };
  }, [mode]);
  function close() {
    setMode("closed");
    setStep(0);
    try {
      localStorage.setItem(seenKey, "seen");
    } catch {
      setWarning(true);
    }
    document.querySelector<HTMLElement>('[data-menu="help"]')?.focus();
  }
  function replay() {
    setMode("open");
    requestAnimationFrame(() => document.getElementById("tour-title")?.focus());
  }
  const last = step === lessons.length - 1;
  const panel = mode === "paused" ? (
    <button className="resume-tour" onClick={replay}>Resume tour</button>
  ) : mode === "open" ? (
    <section className="workspace-tour" aria-label="Workspace tour"
      onKeyDown={event => { if (event.key === "Escape") close(); }}>
      <div className="tour-heading">
        <span>First network · {step + 1} of {lessons.length}</span>
        <button onClick={close}>Skip tour</button>
      </div>
      <div className="tour-diagram" aria-hidden="true" data-step={step}>
        <img src="/device-icons/host.png" alt="" />
        <span>{step === 3 ? "Ping →" : step === 2 ? "/24" : "Ethernet"}</span>
        <img src="/device-icons/host.png" alt="" />
      </div>
      <div aria-live="polite" aria-atomic="true">
        <h2 id="tour-title" tabIndex={-1}>{lessons[step][0]}</h2>
        <p>{lessons[step][1]}</p>
      </div>
      <div className="tour-actions">
        <progress value={step + 1} max={lessons.length} aria-label="Tour progress" />
        <button disabled={!step} onClick={() => setStep(step - 1)}>Back</button>
        <button className="primary" onClick={() => last ? close() : setStep(step + 1)}>
          {last ? "Finish" : "Next"}
        </button>
      </div>
    </section>
  ) : warning ? (
    <div role="status" className="workspace-tour">
      This browser could not save your tour preference. Allow site storage to keep the tour closed on reload.
      <button onClick={() => setWarning(false)}>Dismiss</button>
    </div>
  ) : null;
  return { panel, replay };
}
