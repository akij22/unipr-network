import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CircleCheckIcon,
  CompassIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";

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
    copy: "Select Host twice in the left toolbar (or Topology → Add device → Host on small screens) and drag them apart, or click Try Switched LAN to start from a working network.",
    wireLabel: "Ethernet",
    addresses: null,
  },
  {
    title: "Connect their ports",
    copy: "Tap the orange dot on one host, then the dot on the other to cable their Ethernet ports. For keyboard or precise control, use Topology → Connect ports.",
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
    copy: "Choose Start simulation in the top bar (Start on a phone). Send a ping from the first host to 10.0.0.2, then use Next step to see how ARP finds the other host’s MAC address before ICMP tests reachability.",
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

export function useWorkspaceTour(controller: AppController) {
  const state = useApp(controller);
  const [mode, setMode] = useState<TourMode>(initialMode);
  const [closingTarget, setClosingTarget] = useState<"closed" | "paused" | null>(null);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<StepDirection>("initial");
  const [launchCount, setLaunchCount] = useState(0);
  const exitTimer = useRef<number | null>(null);

  const hosts = state.document.network.devices.filter((d) => d.kind === "host");
  const hostCount = hosts.length;
  const linkCount = state.document.network.links.length;
  const addressedHosts = hosts.filter((h) => Boolean(h.ports[0]?.address)).length;
  const simulationStarted = state.projection.operationId !== null;

  const stepDone: readonly boolean[] = [
    hostCount >= 2,
    linkCount >= 1,
    addressedHosts >= 2,
    simulationStarted,
  ];
  const stepStatus: readonly string[] = [
    hostCount >= 2 ? "Done" : `${hostCount} / 2 hosts`,
    linkCount >= 1 ? "Done" : "0 links",
    addressedHosts >= 2 ? "Done" : `${addressedHosts} / 2 addressed`,
    simulationStarted ? "Done" : "Ready",
  ];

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

  // Dismiss the scratch-building tour when a prebuilt Lab is opened.
  const activeLabId = state.lab?.id ?? null;
  const prevLabIdRef = useRef<string | null>(activeLabId);
  useEffect(() => {
    if (activeLabId !== null && activeLabId !== prevLabIdRef.current) {
      if (mode !== "closed" && closingTarget === null) {
        beginExit("closed");
      }
    }
    prevLabIdRef.current = activeLabId;
  }, [activeLabId, mode, closingTarget, beginExit]);

  // Minimize when the user selects a device so the tour never collides with DeviceInspector.
  const hasSelection = state.selection !== null;
  const prevSelectionRef = useRef(hasSelection);
  useEffect(() => {
    if (hasSelection && !prevSelectionRef.current && mode === "open" && closingTarget === null) {
      beginExit("paused");
    }
    prevSelectionRef.current = hasSelection;
  }, [hasSelection, mode, closingTarget, beginExit]);

  // Auto-advance when the user completes the current step live on the canvas,
  // including while paused (e.g. using the Topology menu on mobile).
  const prevStepDoneRef = useRef<readonly boolean[]>(stepDone);
  useEffect(() => {
    const prev = prevStepDoneRef.current;
    prevStepDoneRef.current = stepDone;
    if (mode === "closed" || closingTarget === "closed") return;
    if (!prev[step] && stepDone[step] && step < lessons.length - 1) {
      const nextIncomplete = stepDone.findIndex((done, index) => index > step && !done);
      setDirection("forward");
      setStep(nextIncomplete === -1 ? step + 1 : nextIncomplete);
    }
  }, [hostCount, linkCount, addressedHosts, simulationStarted, mode, closingTarget, step]);

  useEffect(() => {
    if (mode !== "open" || closingTarget !== null) return;
    function minimize(event: Event) {
      if (!(event.target instanceof Element)) return;
      // Keep the tour visible while the learner adds devices from the left rail
      // or drags/cables nodes on the canvas; minimize for menus, dialogs, or inspectors.
      if (
        event.target.closest(
          ".workspace-tour, .device-rail, .react-flow, .empty-canvas-starter",
        )
      ) {
        return;
      }
      beginExit("paused");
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
  const currentDone = stepDone[step];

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
                aria-label={`Step ${index + 1}: ${item.title}${stepDone[index] ? " (completed)" : ""}`}
                aria-current={index === step ? "step" : undefined}
                data-done={stepDone[index] || index < step ? "true" : undefined}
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
            <div className="tour-meta">
              <Badge variant={currentDone ? "success" : "mono"}>
                {currentDone && (
                  <CircleCheckIcon className="size-3.5" aria-hidden="true" />
                )}
                <span>{stepStatus[step]}</span>
              </Badge>
              <span className="tour-count">
                {step + 1} / {lessons.length}
              </span>
            </div>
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
