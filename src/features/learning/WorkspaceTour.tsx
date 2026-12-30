import { useEffect, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";

const seenKey = "unipr.workspace-tour.v1";
const lessons = [
  ["Add two hosts", "Choose Topology → Add device → Host twice, or select Host twice in the left toolbar on wide screens. Drag them apart to make room for a cable, or open Lab Library to start from a guided preset or challenge."],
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
      toast.warning("Tour preference not saved", {
        id: "unipr-tour-storage-warning",
        description:
          "This browser could not save your tour preference. Allow site storage to keep the tour closed on reload.",
        duration: 7000,
        closeButton: true,
      });
    }
    document.querySelector<HTMLElement>('[data-menu="help"]')?.focus();
  }
  function replay() {
    setMode("open");
    requestAnimationFrame(() => document.getElementById("tour-title")?.focus());
  }
  const last = step === lessons.length - 1;
  const wireLabel = step === 3 ? "Ping" : step === 2 ? "/24" : "Ethernet";
  const panel = mode === "paused" ? (
    <button className="resume-tour" onClick={replay}>Resume tour</button>
  ) : mode === "open" ? (
    <section
      className="workspace-tour"
      aria-label="Workspace tour"
      onKeyDown={event => { if (event.key === "Escape") close(); }}
    >
      <div className="tour-top">
        <div className="tour-steps" role="group" aria-label="Tour steps">
          {lessons.map((lesson, index) => (
            <button
              key={lesson[0]}
              type="button"
              className="tour-step-seg"
              aria-label={`Step ${index + 1}: ${lesson[0]}`}
              aria-current={index === step ? "step" : undefined}
              data-done={index < step ? "true" : undefined}
              onClick={() => setStep(index)}
            />
          ))}
        </div>
        <button type="button" className="tour-skip" onClick={close}>
          Skip tour
        </button>
      </div>
      <div className="tour-schematic" aria-hidden="true" data-step={step}>
        <img src="/device-icons/host.png" alt="" />
        <span className="tour-wire">{wireLabel}</span>
        <img src="/device-icons/host.png" alt="" />
      </div>
      <div className="tour-body" aria-live="polite" aria-atomic="true">
        <div className="tour-title-row">
          <h2 id="tour-title" className="tour-title" tabIndex={-1}>{lessons[step][0]}</h2>
          <span className="tour-count">{step + 1} / {lessons.length}</span>
        </div>
        <p className="tour-copy">{lessons[step][1]}</p>
      </div>
      <div className="tour-foot">
        <button
          type="button"
          className="tour-btn tour-btn-back"
          disabled={!step}
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeftIcon size={14} strokeWidth={2} aria-hidden="true" />
          Back
        </button>
        <button
          type="button"
          className="tour-btn tour-btn-next"
          onClick={() => last ? close() : setStep(step + 1)}
        >
          {last ? "Finish" : "Next"}
          {last
            ? <CheckIcon size={14} strokeWidth={2.2} aria-hidden="true" />
            : <ArrowRightIcon size={14} strokeWidth={2} aria-hidden="true" />}
        </button>
      </div>
    </section>
  ) : null;
  return { panel, replay };
}
