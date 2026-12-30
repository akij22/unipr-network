import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CompassIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const seenKey = "unipr.workspace-tour.v1";

type TourMode = "open" | "paused" | "closed";
type StepDirection = "forward" | "backward" | "initial";

interface TourLesson {
  title: string;
  copy: string;
  wireLabel: string;
  addresses: [string, string] | null;
}

const lessons: readonly TourLesson[] = [
  {
    title: "Add two hosts",
    copy: "Choose Topology → Add device → Host twice, or select Host twice in the left toolbar on wide screens. Drag them apart to make room for a cable, or open Lab Library to start from a guided preset or challenge.",
    wireLabel: "Ethernet",
    addresses: null,
  },
  {
    title: "Connect their ports",
    copy: "Tap the orange dot on one host, then the dot on the other. A cable joins their Ethernet ports. For precise control, use Topology → Connect ports.",
    wireLabel: "Ethernet",
    addresses: null,
  },
  {
    title: "Give each host an address",
    copy: "Select each host and choose Manual. Enter 10.0.0.1 on the first and 10.0.0.2 on the second. Use prefix 24 on both. They share a subnet, so leave the gateway blank.",
    wireLabel: "/24",
    addresses: ["10.0.0.1", "10.0.0.2"],
  },
  {
    title: "Follow a ping",
    copy: "Choose Simulation → Send a packet. Send a ping from the first host to 10.0.0.2. Use Next step to see how ARP finds the other host’s MAC address before ICMP tests reachability.",
    wireLabel: "Ping",
    addresses: ["10.0.0.1", "10.0.0.2"],
  },
];

const EXIT_FALLBACK_MS = 1200;

function initialMode(): TourMode {
  try {
    return localStorage.getItem(seenKey) ? "closed" : "open";
  } catch {
    return "open";
  }
}

export function useWorkspaceTour() {
  const [mode, setMode] = useState<TourMode>(initialMode);
  const [closingTarget, setClosingTarget] = useState<"closed" | "paused" | null>(null);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<StepDirection>("initial");
  const [launchCount, setLaunchCount] = useState(0);
  const exitTimer = useRef<number | null>(null);

  const clearExitTimer = useCallback(() => {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
  }, []);

  const finishExit = useCallback(
    (target: "closed" | "paused") => {
      clearExitTimer();
      setClosingTarget(null);
      setMode(target);
      if (target === "closed") {
        setStep(0);
        setDirection("initial");
      }
    },
    [clearExitTimer],
  );

  const beginExit = useCallback(
    (target: "closed" | "paused") => {
      if (closingTarget !== null) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        finishExit(target);
        return;
      }
      setClosingTarget(target);
      clearExitTimer();
      exitTimer.current = window.setTimeout(() => {
        finishExit(target);
      }, EXIT_FALLBACK_MS);
    },
    [clearExitTimer, closingTarget, finishExit],
  );

  useEffect(() => clearExitTimer, [clearExitTimer]);

  useEffect(() => {
    if (mode !== "open" || closingTarget !== null) return;
    function minimize(event: Event) {
      if (event.target instanceof Element && !event.target.closest(".workspace-tour")) {
        beginExit("paused");
      }
    }
    document.addEventListener("pointerdown", minimize);
    document.addEventListener("click", minimize, true);
    return () => {
      document.removeEventListener("pointerdown", minimize);
      document.removeEventListener("click", minimize, true);
    };
  }, [mode, closingTarget, beginExit]);

  function close() {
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
    beginExit("closed");
  }

  function replay() {
    clearExitTimer();
    setClosingTarget(null);
    setDirection("initial");
    setLaunchCount((count) => count + 1);
    setMode("open");
    requestAnimationFrame(() => document.getElementById("tour-title")?.focus());
  }

  function goToStep(nextStep: number) {
    if (nextStep === step || nextStep < 0 || nextStep >= lessons.length) return;
    setDirection(nextStep > step ? "forward" : "backward");
    setStep(nextStep);
  }

  const lesson = lessons[step];
  const last = step === lessons.length - 1;
  const isClosing = closingTarget !== null;

  const panel =
    mode === "paused" ? (
      <button type="button" className="resume-tour" onClick={replay}>
        <CompassIcon size={14} strokeWidth={2} aria-hidden="true" />
        <span>Resume tour</span>
      </button>
    ) : mode === "open" ? (
      <section
        key={`tour-card-${launchCount}`}
        className="workspace-tour"
        data-state={isClosing ? "closing" : "open"}
        data-step={step}
        aria-label="Workspace tour"
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && closingTarget !== null) {
            finishExit(closingTarget);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      >
        <div className="tour-top">
          <div className="tour-steps" role="group" aria-label="Tour steps">
            {lessons.map((item, index) => (
              <button
                key={item.title}
                type="button"
                className="tour-step-seg"
                aria-label={`Step ${index + 1}: ${item.title}`}
                aria-current={index === step ? "step" : undefined}
                data-done={index < step ? "true" : undefined}
                onClick={() => goToStep(index)}
              >
                <span className="tour-step-fill" aria-hidden="true" />
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="tour-skip"
            onClick={close}
          >
            Skip tour
          </Button>
        </div>

        <div className="tour-schematic" aria-hidden="true" data-step={step}>
          <div className="tour-node tour-node-left">
            <div className="tour-node-shell">
              <img src="/device-icons/host.png" alt="" />
              <span className="tour-port tour-port-right" />
            </div>
            <span className="tour-addr">{lesson.addresses?.[0] ?? "Host 1"}</span>
          </div>

          <div className="tour-link-stage">
            <div className="tour-wire-track">
              <span className="tour-wire-dashed" />
              <span className="tour-wire-solid" />
              <span className="tour-packet tour-packet-req" />
              <span className="tour-packet tour-packet-rep" />
            </div>
            <span className="tour-wire-label">
              {lesson.wireLabel}
            </span>
          </div>

          <div className="tour-node tour-node-right">
            <div className="tour-node-shell">
              <span className="tour-port tour-port-left" />
              <img src="/device-icons/host.png" alt="" />
            </div>
            <span className="tour-addr">{lesson.addresses?.[1] ?? "Host 2"}</span>
          </div>
        </div>

        <div
          key={`step-${step}`}
          className="tour-body"
          data-direction={direction}
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="tour-title-row">
            <h2 id="tour-title" className="tour-title" tabIndex={-1}>
              {lesson.title}
            </h2>
            <span className="tour-count">
              {step + 1} / {lessons.length}
            </span>
          </div>
          <p className="tour-copy">{lesson.copy}</p>
        </div>

        <div className="tour-foot">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="tour-btn tour-btn-back"
            disabled={!step}
            onClick={() => goToStep(step - 1)}
          >
            <ArrowLeftIcon size={14} strokeWidth={2} aria-hidden="true" />
            Back
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="tour-btn tour-btn-next"
            onClick={() => (last ? close() : goToStep(step + 1))}
          >
            {last ? "Finish" : "Next"}
            {last ? (
              <CheckIcon size={14} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <ArrowRightIcon size={14} strokeWidth={2} aria-hidden="true" />
            )}
          </Button>
        </div>
      </section>
    ) : null;

  return { panel, replay };
}
