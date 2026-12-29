import { useRef, useState } from "react";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CircleCheckIcon,
  OctagonXIcon,
  TriangleAlertIcon,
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

  const presets = labs.filter((lab) => lab.kind === "preset");
  const challenges = labs.filter((lab) => lab.kind === "challenge");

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

  const renderCard = (lab: Lab) => {
    const active = s.lab?.id === lab.id;
    const isChallenge = lab.kind === "challenge";
    const solvedNow = active && isChallenge && s.checkResult?.kind === "solved";
    const solvedStored = isChallenge && s.solvedChallengeIds.includes(lab.id);
    const solvedPreviously = active && solvedStored && !solvedNow;
    const solved = solvedNow || (!active && solvedStored);
    return (
      <Button
        key={lab.id}
        type="button"
        variant="surface"
        size="card"
        className="lab-card"
        disabled={s.busy}
        onClick={() => handleSelectLab(lab)}
      >
        <span className="col-start-1 flex flex-wrap items-center gap-2">
          {lab.kind === "preset" ? (
            <Badge variant="default">Preset</Badge>
          ) : (
            <>
              <Badge variant="accent">Challenge</Badge>
              <Badge variant="default">{formatDifficulty(lab.difficulty)}</Badge>
            </>
          )}
          {active && (
            <Badge variant="accent">
              <CheckIcon className="size-3" aria-hidden="true" />
              Active
            </Badge>
          )}
          {solved && (
            <Badge variant="success">
              <CircleCheckIcon className="size-3" aria-hidden="true" />
              Solved
            </Badge>
          )}
          {solvedPreviously && (
            <Badge variant="default" className="text-foreground">
              <CircleCheckIcon
                className="size-3 text-success"
                aria-hidden="true"
              />
              Solved previously
            </Badge>
          )}
        </span>
        <strong className="col-start-1 text-sm font-semibold text-foreground">
          {lab.title}
        </strong>
        <span className="col-start-1 text-xs leading-relaxed text-muted-foreground">
          {lab.summary}
        </span>
        <span
          className="col-start-1 mt-1 flex flex-wrap gap-1"
          aria-label="Protocols"
        >
          {lab.tags.map((tag) => (
            <Badge key={tag} variant="mono">
              {tag}
            </Badge>
          ))}
        </span>
        <span
          className="col-start-2 row-span-4 self-center text-primary"
          aria-hidden="true"
        >
          <ArrowUpRightIcon className="size-4" />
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
        closeLabel="Close lab library"
        onClose={() => dialogRef.current?.close()}
      >
        <DialogTitle>Lab Library</DialogTitle>
      </DialogHeader>
      <DialogDescription>
        Preconfigured built-in activities. Opening a Lab loads a fresh working
        copy on the canvas without changing the original.
      </DialogDescription>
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
            <h3 className="m-0">Keep your current changes?</h3>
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
                className="primary min-h-11"
                disabled={s.busy}
                onClick={() => {
                  const labId = pending.id;
                  handoffRef.current = true;
                  dialogRef.current?.close();
                  onSaveBeforeOpen(labId);
                }}
              >
                Save network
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
          <div className="grid gap-4">
            {presets.length > 0 && (
              <section
                className="grid gap-2"
                aria-labelledby="lab-library-presets"
              >
                <h3
                  id="lab-library-presets"
                  className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Presets
                </h3>
                <div className="grid gap-2">{presets.map(renderCard)}</div>
              </section>
            )}
            {challenges.length > 0 && (
              <section
                className="grid gap-2 border-t border-border pt-4"
                aria-labelledby="lab-library-challenges"
              >
                <h3
                  id="lab-library-challenges"
                  className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Challenges
                </h3>
                <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                  {PROGRESS_SCOPE_NOTE}
                </p>
                <div className="grid gap-2">{challenges.map(renderCard)}</div>
              </section>
            )}
          </div>
        )}
      </DialogBody>
    </Dialog>
  );
}
