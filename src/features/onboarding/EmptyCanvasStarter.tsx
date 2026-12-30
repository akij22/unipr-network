import { useEffect, useRef } from "react";
import { FlaskConicalIcon, PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  const restoreFocusRef = useRef(false);
  const compactLabsRef = useRef<HTMLButtonElement>(null);

  const showFullCard = !hasInteracted && !dismissed;

  useEffect(() => {
    if (!dismissed || !restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    compactLabsRef.current?.focus({ preventScroll: true });
  }, [dismissed]);

  const handleDismiss = () => {
    restoreFocusRef.current = true;
    onDismiss();
  };

  if (!showFullCard) {
    return (
      <div
        className="empty-canvas-starter empty-canvas-starter-compact z-10 flex items-center"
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
      className="empty-canvas-starter empty-canvas-starter-centered z-10 grid gap-5 rounded-lg bg-card p-6"
      aria-label="Get started"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          handleDismiss();
        }
      }}
    >
      <div className="starter-header">
        <div className="grid min-w-0 gap-2">
          <h2 className="starter-title m-0 font-semibold tracking-tight text-foreground">
            Start a network lab
          </h2>
          <p className="m-0 text-sm leading-relaxed text-muted-foreground">
            Open Switched LAN to step through ARP and ICMP traffic, or place
            devices directly on the canvas.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="starter-close shrink-0"
          aria-label="Dismiss starter"
          title="Dismiss"
          onClick={handleDismiss}
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="starter-actions flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="default"
          size="default"
          className="min-h-11 flex-1 rounded-md px-4 font-semibold"
          disabled={busy}
          onClick={onTrySwitchedLan}
        >
          <PlayIcon className="size-4" aria-hidden="true" />
          <span>Try Switched LAN</span>
        </Button>
        <Button
          type="button"
          variant="surface"
          size="default"
          className="min-h-11 flex-1 rounded-md px-4"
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
