import { completion } from "./completion";
import { useRef, useState } from "react";
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  CheckIcon,
  CircleCheckIcon,
  OctagonXIcon,
  TriangleAlertIcon,
  WrenchIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";
import { labs, type Lab } from "../../content/labs";
import { presentIssue } from "../../content/issues.en";
import { formatDifficulty } from "./difficulty";
import {
  PROGRESS_SCOPE_NOTE,
  ProgressMemoryWarning,
} from "./LabProgressNotice";

function protocolTone(tag: string): string {
  const key = tag.toLowerCase();
  if (key.includes("arp")) return "arp";
  if (key.includes("icmp")) return "icmp";
  if (key.includes("dhcp") || key.includes("udp")) return "dhcp";
  if (key.includes("nat") || key.includes("pat")) return "nat";
  if (key.includes("ipv4") || key.includes("rout") || key.includes("subnet") || key.includes("ttl"))
    return "ipv4";
  return "ethernet";
}

function topologyFootprint(lab: Lab): string {
  const d = lab.network.devices.length;
  const l = lab.network.links.length;
  return `${d} ${d === 1 ? "device" : "devices"} · ${l} ${l === 1 ? "link" : "links"}`;
}

export function LabLibrary({
  controller,
  onClose,
  onSaveBeforeOpen,
  onOpened,
}: {
  controller: AppController;
  onClose: () => void;
  onSaveBeforeOpen: (labId: string) => void;
  onOpened: () => void;
}) {
  const s = useApp(controller);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const handoffRef = useRef(false);
  const [pending, setPending] = useState<Lab | null>(null);
  const [filter, setFilter] = useState<"all" | "preset" | "challenge">("all");

  const presets = labs.filter((lab) => lab.kind === "preset");
  const challenges = labs.filter((lab) => lab.kind === "challenge");
  const solvedChallengeCount = challenges.filter((lab) =>
    s.solvedChallengeIds.includes(lab.id),
  ).length;

  const openLab = async (lab: Lab, discardChanges = false) => {
    await controller.dispatch({
      type: "lab.open",
      id: lab.id,
      discardChanges,
    });
    if (!controller.getSnapshot().issue) {
      handoffRef.current = true;
      dialogRef.current?.close();
      onOpened();
    }
  };

  const handleSelectLab = (lab: Lab) => {
    if (s.dirty) {
      setPending(lab);
      return;
    }
    void openLab(lab, false);
  };

  const renderCard = (lab: Lab, index: number) => {
    const active = s.lab?.id === lab.id;
    const { solved, solvedPreviously } = completion(s, lab);
    const num = String(index + 1).padStart(2, "0");
    return (
      <Button
        key={lab.id}
        type="button"
        variant="surface"
        size="card"
        className="lab-card"
        data-kind={lab.kind}
        data-active={active ? "true" : undefined}
        data-solved={solved ? "true" : solvedPreviously ? "previous" : undefined}
        disabled={s.busy}
        onClick={() => handleSelectLab(lab)}
      >
        <span className="sr-only">
          {lab.kind === "preset" ? "Preset: " : "Challenge: "}
        </span>

        <span className="lab-card-top">
          <span className="lab-card-index" aria-hidden="true">
            {lab.kind === "preset" ? `P${num}` : `C${num}`}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {lab.kind === "challenge" && (
              <Badge
                variant="default"
                className="lab-difficulty"
                data-difficulty={lab.difficulty}
              >
                {formatDifficulty(lab.difficulty)}
              </Badge>
            )}
            {active && (
              <Badge variant="accent">
                <CheckIcon className="size-3.5" aria-hidden="true" />
                Active
              </Badge>
            )}
            {solved && (
              <Badge variant="success">
                <CircleCheckIcon className="size-3.5" aria-hidden="true" />
                Solved
              </Badge>
            )}
            {solvedPreviously && (
              <Badge variant="default" className="text-foreground">
                <CircleCheckIcon
                  className="size-3.5 text-success"
                  aria-hidden="true"
                />
                Solved previously
              </Badge>
            )}
          </span>
        </span>

        <strong className="lab-card-title text-base font-semibold tracking-tight text-foreground">
          {lab.title}
        </strong>

        <span className="lab-card-summary text-xs leading-relaxed text-muted-foreground">
          {lab.summary}
        </span>

        <span className="lab-card-footer">
          <span
            className="flex flex-wrap gap-1"
            aria-label="Protocols"
          >
            {lab.tags.map((tag) => (
              <Badge
                key={tag}
                variant="mono"
                className="lab-proto-tag"
                data-proto={protocolTone(tag)}
              >
                {tag}
              </Badge>
            ))}
          </span>
          <span className="lab-card-meta">
            <span className="lab-card-footprint">{topologyFootprint(lab)}</span>
            <span className="lab-card-arrow" aria-hidden="true">
              <ArrowUpRightIcon className="size-4" />
            </span>
          </span>
        </span>
      </Button>
    );
  };

  return (
    <Dialog
      ref={dialogRef}
      className="lab-library-dialog"
      aria-label="Lab Library"
      onClose={() => {
        if (!handoffRef.current) onClose();
      }}
    >
      <DialogHeader
        className="lab-library-header"
        closeLabel="Close lab library"
        onClose={() => dialogRef.current?.close()}
      >
        <DialogTitle className="lab-library-title">Lab Library</DialogTitle>
      </DialogHeader>
      {!pending && (
        <>
          <DialogDescription className="lab-library-subtitle">
            Preconfigured built-in activities. Opening a Lab loads a fresh working
            copy on the canvas without changing the original.
          </DialogDescription>
          <div className="lab-library-toolbar">
            <div
              className="lab-library-tabs"
              role="tablist"
              aria-label="Filter labs"
            >
              {(
                [
                  ["all", "All", labs.length],
                  ["preset", "Presets", presets.length],
                  ["challenge", "Challenges", challenges.length],
                ] as const
              ).map(([value, label, count]) => (
                <Button
                  key={value}
                  type="button"
                  role="tab"
                  variant="ghost"
                  size="sm"
                  className="lab-library-tab"
                  aria-selected={filter === value}
                  onClick={() => setFilter(value)}
                >
                  <span>{label}</span>
                  <span className="lab-library-tab-count">{count}</span>
                </Button>
              ))}
            </div>
            <div
              className="lab-progress-meter"
              aria-label={`${solvedChallengeCount} of ${challenges.length} challenges solved`}
            >
              <span className="lab-progress-label">
                {solvedChallengeCount} / {challenges.length} solved
              </span>
              <span className="lab-progress-segments" aria-hidden="true">
                {challenges.map((challenge) => (
                  <span
                    key={challenge.id}
                    className="lab-progress-segment"
                    data-solved={
                      s.solvedChallengeIds.includes(challenge.id)
                        ? "true"
                        : undefined
                    }
                  />
                ))}
              </span>
            </div>
          </div>
        </>
      )}
      <DialogBody>
        {s.issue && (
          <Alert variant="destructive">
            <OctagonXIcon aria-hidden="true" />
            <AlertTitle>Could not open Lab</AlertTitle>
            <AlertDescription>
              {presentIssue(s.issue, s.document)}
            </AlertDescription>
          </Alert>
        )}
        {s.progressMemoryOnly && <ProgressMemoryWarning />}
        {pending ? (
          <section
            className="grid gap-3 border-t border-border pt-4"
            aria-label="Unsaved changes"
          >
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Keep your current changes?
            </h3>
            <Alert variant="warning">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>Unsaved topology changes</AlertTitle>
              <AlertDescription>
                Save your current network to My networks before opening{" "}
                {pending.title}, or discard those changes to continue.
              </AlertDescription>
            </Alert>
            <DialogFooter className="mt-1">
              <Button
                type="button"
                variant="default"
                className="min-h-11"
                disabled={s.busy}
                onClick={() => {
                  const labId = pending.id;
                  handoffRef.current = true;
                  dialogRef.current?.close();
                  onSaveBeforeOpen(labId);
                }}
              >
                Save network &amp; open lab
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={s.busy}
                onClick={() => void openLab(pending, true)}
              >
                Discard and open
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={s.busy}
                onClick={() => setPending(null)}
              >
                Cancel
              </Button>
            </DialogFooter>
          </section>
        ) : (
          <div className="grid gap-6">
            {(filter === "all" || filter === "preset") && presets.length > 0 && (
              <section
                className="lab-library-section"
                aria-labelledby="lab-library-presets"
              >
                <div className="lab-library-section-head">
                  <BookOpenIcon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <h3
                    id="lab-library-presets"
                    className="m-0 text-xs font-semibold uppercase tracking-wider text-foreground"
                  >
                    Presets
                  </h3>
                  <span className="lab-library-section-note">
                    Guided reference topologies
                  </span>
                </div>
                <div className="lab-library-grid">
                  {presets.map((lab, index) => renderCard(lab, index))}
                </div>
              </section>
            )}

            {(filter === "all" || filter === "challenge") &&
              challenges.length > 0 && (
                <section
                  className={
                    filter === "all"
                      ? "lab-library-section border-t border-border pt-6"
                      : "lab-library-section"
                  }
                  aria-labelledby="lab-library-challenges"
                >
                  <div className="lab-library-section-head">
                    <WrenchIcon
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    <h3
                      id="lab-library-challenges"
                      className="m-0 text-xs font-semibold uppercase tracking-wider text-primary"
                    >
                      Challenges
                    </h3>
                    <span className="lab-library-section-note">
                      Diagnose and repair broken networks
                    </span>
                  </div>
                  {!s.progressMemoryOnly && (
                    <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                      {PROGRESS_SCOPE_NOTE}
                    </p>
                  )}
                  <div className="lab-library-grid">
                    {challenges.map((lab, index) => renderCard(lab, index))}
                  </div>
                </section>
              )}
          </div>
        )}
      </DialogBody>
    </Dialog>
  );
}
