import { useEffect, useRef, useState } from "react";
import { FlaskConicalIcon, PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

const EXIT_FALLBACK_MS = 220;
const AUTO_STEP_MS = 3200;

type TraceStep = Readonly<{
  id: string;
  shortLabel: string;
  proto: "arp" | "icmp" | "reply";
  packetLabel: string;
  direction: "forward" | "reverse";
  broadcast?: boolean;
  header: string;
  macTable: readonly { port: string; mac: string; fresh?: boolean }[];
}>;

const TRACE_STEPS: readonly TraceStep[] = [
  {
    id: "arp-req",
    shortLabel: "1. ARP?",
    proto: "arp",
    packetLabel: "ARP",
    direction: "forward",
    broadcast: true,
    header: "dst ff:ff:ff:ff:ff:ff · Who has 192.168.1.20?",
    macTable: [{ port: "p1", mac: ":01", fresh: true }],
  },
  {
    id: "arp-rep",
    shortLabel: "2. Reply",
    proto: "arp",
    packetLabel: "ARP",
    direction: "reverse",
    header: "dst 02:00:00:00:00:01 · 192.168.1.20 is :02",
    macTable: [
      { port: "p1", mac: ":01" },
      { port: "p2", mac: ":02", fresh: true },
    ],
  },
  {
    id: "icmp-req",
    shortLabel: "3. Echo",
    proto: "icmp",
    packetLabel: "ICMP",
    direction: "forward",
    header: "192.168.1.10 → 192.168.1.20 · Echo Request",
    macTable: [
      { port: "p1", mac: ":01" },
      { port: "p2", mac: ":02" },
    ],
  },
  {
    id: "icmp-rep",
    shortLabel: "4. Reply",
    proto: "reply",
    packetLabel: "Reply",
    direction: "reverse",
    header: "192.168.1.20 → 192.168.1.10 · Echo Reply",
    macTable: [
      { port: "p1", mac: ":01" },
      { port: "p2", mac: ":02" },
    ],
  },
];

export function EmptyCanvasStarter({
  hasInteracted,
  dismissed,
  busy,
  onTrySwitchedLan,
  onOpenLabs,
  onDismiss,
}: {
  hasInteracted: boolean;
  dismissed: boolean;
  busy: boolean;
  onTrySwitchedLan: () => void;
  onOpenLabs: () => void;
  onDismiss: () => void;
}) {
  const [closing, setClosing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [scrubPaused, setScrubPaused] = useState(false);
  const exitTimer = useRef<number | null>(null);
  const restoreFocusRef = useRef(false);
  const compactLabsRef = useRef<HTMLButtonElement>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const leftNodeRef = useRef<HTMLSpanElement>(null);
  const switchNodeRef = useRef<HTMLSpanElement>(null);
  const rightNodeRef = useRef<HTMLSpanElement>(null);
  const packetRef = useRef<HTMLSpanElement>(null);
  const activeAnimationsRef = useRef<Animation[]>([]);

  const showFullCard = !hasInteracted && !dismissed;
  const currentStep = TRACE_STEPS[stepIndex];

  useEffect(() => {
    if (!dismissed || !restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    compactLabsRef.current?.focus({ preventScroll: true });
  }, [dismissed]);

  useEffect(() => {
    return () => {
      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current);
      }
      for (const anim of activeAnimationsRef.current) anim.cancel();
    };
  }, []);

  // Gentle auto-advance across the 4 frames; pauses on hover/focus/hidden tab/reduced motion.
  useEffect(() => {
    if (!showFullCard || closing || scrubPaused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setStepIndex((prev) => (prev + 1) % TRACE_STEPS.length);
    }, AUTO_STEP_MS);
    return () => window.clearInterval(id);
  }, [showFullCard, closing, scrubPaused]);

  // Web Animations API packet travel from source port -> switch -> destination port.
  useEffect(() => {
    for (const anim of activeAnimationsRef.current) anim.cancel();
    activeAnimationsRef.current = [];
    if (!showFullCard || closing) return;

    const stage = stageRef.current;
    const left = leftNodeRef.current;
    const sw = switchNodeRef.current;
    const right = rightNodeRef.current;
    const packet = packetRef.current;
    if (!stage || !left || !sw || !right || !packet) return;

    const stageRect = stage.getBoundingClientRect();
    const leftRect = left.getBoundingClientRect();
    const swRect = sw.getBoundingClientRect();
    const rightRect = right.getBoundingClientRect();
    if (stageRect.width <= 0) return;

    const startX =
      currentStep.direction === "forward"
        ? leftRect.right - stageRect.left
        : rightRect.left - stageRect.left;
    const midX = swRect.left + swRect.width / 2 - stageRect.left;
    const endX =
      currentStep.direction === "forward"
        ? rightRect.left - stageRect.left
        : leftRect.right - stageRect.left;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof packet.animate !== "function") {
      // Static settled position on the active hop when reduced motion is preferred.
      const restX = (midX + endX) / 2;
      packet.animate?.(
        [
          { transform: `translate(${restX}px, -50%) translateX(-50%)`, opacity: 1 },
          { transform: `translate(${restX}px, -50%) translateX(-50%)`, opacity: 1 },
        ],
        { duration: 1, fill: "forwards" },
      );
      return;
    }

    const packetAnim = packet.animate(
      [
        {
          transform: `translate(${startX}px, -50%) translateX(-50%) scale(0.88)`,
          opacity: 0,
          offset: 0,
        },
        {
          transform: `translate(${startX}px, -50%) translateX(-50%) scale(1)`,
          opacity: 1,
          offset: 0.1,
        },
        {
          transform: `translate(${midX}px, -50%) translateX(-50%) scale(1.06)`,
          opacity: 1,
          offset: 0.48,
        },
        {
          transform: `translate(${midX}px, -50%) translateX(-50%) scale(1)`,
          opacity: 1,
          offset: 0.56,
        },
        {
          transform: `translate(${endX}px, -50%) translateX(-50%) scale(1)`,
          opacity: 1,
          offset: 1,
        },
      ],
      {
        duration: 760,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards",
      },
    );

    const switchAnim = sw.animate(
      [
        { transform: "scale(1)", offset: 0 },
        { transform: "scale(1)", offset: 0.44 },
        { transform: "scale(1.07)", offset: 0.54 },
        { transform: "scale(1)", offset: 0.78 },
        { transform: "scale(1)", offset: 1 },
      ],
      {
        duration: 760,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    );

    activeAnimationsRef.current = [packetAnim, switchAnim];
  }, [stepIndex, showFullCard, closing, currentStep.direction]);

  const finishDismiss = () => {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
    setClosing(false);
    restoreFocusRef.current = true;
    onDismiss();
  };

  const beginDismiss = () => {
    if (closing) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      finishDismiss();
      return;
    }
    setClosing(true);
    exitTimer.current = window.setTimeout(finishDismiss, EXIT_FALLBACK_MS);
  };

  if (!showFullCard) {
    return (
      <div
        className="empty-canvas-starter empty-canvas-starter-compact z-10 flex flex-wrap items-center gap-2"
        role="region"
        aria-label="Empty canvas actions"
      >
        <Button
          ref={compactLabsRef}
          type="button"
          variant="surface"
          size="default"
          className="min-h-11 rounded-lg px-3"
          data-labs-trigger="canvas"
          disabled={busy}
          onClick={onOpenLabs}
        >
          <FlaskConicalIcon className="size-4 text-primary" aria-hidden="true" />
          <span>Open Lab Library</span>
        </Button>
      </div>
    );
  }

  return (
    <section
      className="empty-canvas-starter z-10 grid gap-3 rounded-lg border border-border bg-card p-4"
      data-state={closing ? "closing" : "open"}
      aria-label="Get started"
      onPointerEnter={() => setScrubPaused(true)}
      onPointerLeave={() => setScrubPaused(false)}
      onFocusCapture={() => setScrubPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setScrubPaused(false);
        }
      }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && closing) {
          finishDismiss();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          beginDismiss();
        }
      }}
    >
      <div className="starter-header">
        <div className="grid min-w-0 gap-1">
          <h2 className="m-0 text-sm font-semibold text-foreground">
            Start with a working lab or build from scratch
          </h2>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground">
            Scrub the 4-frame Switched LAN exchange below, or load it on the canvas
            to inspect full headers and tables.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="starter-close shrink-0"
          aria-label="Dismiss starter"
          title="Dismiss"
          onClick={beginDismiss}
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="starter-trace" data-proto={currentStep.proto}>
        <div
          className="starter-trace-tabs"
          role="group"
          aria-label="Switched LAN packet preview steps"
        >
          {TRACE_STEPS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className="starter-trace-tab"
              aria-pressed={index === stepIndex}
              data-proto={item.proto}
              onClick={() => setStepIndex(index)}
            >
              {item.shortLabel}
            </button>
          ))}
        </div>

        <div
          ref={stageRef}
          className="starter-stage"
          data-broadcast={currentStep.broadcast ? "true" : undefined}
          aria-hidden="true"
        >
          <span
            ref={leftNodeRef}
            className="starter-node"
            data-active={currentStep.direction === "forward" ? "source" : "target"}
          >
            <span className="starter-port" />
            <span className="starter-node-ip">.10</span>
          </span>
          <span className="starter-wire-track" />
          <span ref={switchNodeRef} className="starter-node starter-node-switch">
            <span className="starter-port" />
            <span className="starter-node-label">SW</span>
            <span className="starter-port" />
          </span>
          <span className="starter-wire-track" />
          <span
            ref={rightNodeRef}
            className="starter-node"
            data-active={currentStep.direction === "reverse" ? "source" : "target"}
          >
            <span className="starter-port" />
            <span className="starter-node-ip">.20</span>
          </span>
          <span
            ref={packetRef}
            className="starter-packet"
            data-proto={currentStep.proto}
          >
            {currentStep.packetLabel}
          </span>
        </div>

        <div className="starter-readout">
          <code className="starter-header-line">{currentStep.header}</code>
          <span className="starter-mac-table" aria-label="Switch MAC table">
            <span className="starter-mac-label">MAC</span>
            {currentStep.macTable.map((entry) => (
              <code
                key={entry.port}
                className="starter-mac-entry"
                data-fresh={entry.fresh ? "true" : undefined}
              >
                {entry.port}→{entry.mac}
              </code>
            ))}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="default"
          size="default"
          className="starter-primary min-h-11 rounded-md px-3"
          data-starter-primary="true"
          disabled={busy}
          onClick={onTrySwitchedLan}
        >
          <PlayIcon className="starter-primary-icon size-4" aria-hidden="true" />
          <span>Try Switched LAN</span>
        </Button>
        <Button
          type="button"
          variant="surface"
          size="default"
          className="min-h-11 rounded-md px-3"
          data-labs-trigger="canvas"
          disabled={busy}
          onClick={onOpenLabs}
        >
          <FlaskConicalIcon className="size-4 text-primary" aria-hidden="true" />
          <span>Open Lab Library</span>
        </Button>
      </div>
    </section>
  );
}
