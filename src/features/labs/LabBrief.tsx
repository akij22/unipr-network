import { useEffect, useRef, useState } from "react";
import {
  BookOpenIcon,
  CircleCheckIcon,
  EyeIcon,
  InfoIcon,
  LightbulbIcon,
  LoaderCircleIcon,
  OctagonXIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AppController } from "../../app/types";
import { useApp } from "../../app/use-app";
import { presentIssue } from "../../content/issues.en";
import type { CheckResult } from "../../runtime/messages";
import { formatDifficulty } from "./difficulty";
import {
  PROGRESS_SCOPE_NOTE,
  ProgressMemoryWarning,
} from "./LabProgressNotice";

function renderCheckResult(
  checking: boolean,
  result: CheckResult | null,
  solvedPreviously: boolean,
) {
  if (checking) {
    return (
      <Alert variant="info">
        <LoaderCircleIcon
          className="animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        <AlertTitle>Checking solution</AlertTitle>
        <AlertDescription>
          Running an isolated verification against your current topology. Your
          live simulation stays intact.
        </AlertDescription>
      </Alert>
    );
  }
  if (!result) {
    if (!solvedPreviously) return null;
    return (
      <Alert variant="info">
        <InfoIcon aria-hidden="true" />
        <AlertTitle>Not checked on this topology</AlertTitle>
        <AlertDescription>
          You solved this Challenge previously in this browser. Choose Check
          solution to verify your current topology.
        </AlertDescription>
      </Alert>
    );
  }
  if (result.kind === "solved") {
    return (
      <Alert variant="success">
        <CircleCheckIcon aria-hidden="true" />
        <AlertTitle>Solved</AlertTitle>
        <AlertDescription>{result.message}</AlertDescription>
      </Alert>
    );
  }
  const pastNote = solvedPreviously
    ? " Solved previously in this browser, but this latest check did not pass."
    : "";
  if (result.kind === "protocol") {
    return (
      <Alert variant="destructive">
        <OctagonXIcon aria-hidden="true" />
        <AlertTitle>Verification failed</AlertTitle>
        <AlertDescription>
          {result.message}
          {pastNote}
        </AlertDescription>
      </Alert>
    );
  }
  if (result.kind === "structural") {
    return (
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertTitle>Topology requirement not met</AlertTitle>
        <AlertDescription>
          {result.message}
          {pastNote}
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>Could not complete verification</AlertTitle>
      <AlertDescription>
        {result.message}
        {solvedPreviously
          ? " Solved previously in this browser, but this latest check could not confirm it."
          : ""}
      </AlertDescription>
    </Alert>
  );
}

export function LabBrief({
  controller,
  onClose,
  onModalOpenChange,
  revealedHints,
  explanationRevealed,
  onRevealNextHint,
  onRevealExplanation,
}: {
  controller: AppController;
  onClose: () => void;
  onModalOpenChange?: (open: boolean) => void;
  revealedHints: number;
  explanationRevealed: boolean;
  onRevealNextHint: () => void;
  onRevealExplanation: () => void;
}) {
  const s = useApp(controller);
  const lab = s.lab;
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmExplanation, setConfirmExplanation] = useState(false);
  const resetTriggerRef = useRef<HTMLButtonElement>(null);
  const explanationTriggerRef = useRef<HTMLButtonElement>(null);
  const explanationHeadingRef = useRef<HTMLHeadingElement>(null);
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const explanationDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    onModalOpenChange?.(confirmReset || confirmExplanation);
    return () => onModalOpenChange?.(false);
  }, [confirmReset, confirmExplanation, onModalOpenChange]);

  if (!lab) return null;

  const isChallenge = lab.kind === "challenge";
  const solvedNow = isChallenge && s.checkResult?.kind === "solved";
  const solvedPreviously =
    isChallenge && !solvedNow && s.solvedChallengeIds.includes(lab.id);
  const visibleHints = isChallenge
    ? lab.hints.slice(0, Math.min(revealedHints, lab.hints.length))
    : [];
  const hasMoreHints = isChallenge && visibleHints.length < lab.hints.length;

  const handleResetClick = () => {
    if (s.dirty) {
      void controller.dispatch({ type: "issue.clear" });
      setConfirmReset(true);
      return;
    }
    void controller.dispatch({ type: "lab.reset" });
  };

  const handleConfirmReset = async () => {
    await controller.dispatch({ type: "lab.reset", discardChanges: true });
    if (!controller.getSnapshot().issue) {
      resetDialogRef.current?.close();
    }
  };

  const handleConfirmExplanation = () => {
    onRevealExplanation();
    explanationDialogRef.current?.close();
  };

  return (
    <>
      <section
        className="lab-brief flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card"
        aria-label={`${lab.title} lab brief`}
      >
        <header className="flex items-start justify-between gap-2 border-b border-border p-4">
          <div className="grid min-w-0 gap-1">
            {isChallenge ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <WrenchIcon className="size-3.5" aria-hidden="true" />
                <span>Challenge</span>
                <Badge variant="default" className="normal-case tracking-normal">
                  {formatDifficulty(lab.difficulty)}
                </Badge>
                {solvedNow && (
                  <Badge
                    variant="success"
                    className="normal-case tracking-normal"
                  >
                    <CircleCheckIcon className="size-3" aria-hidden="true" />
                    Solved
                  </Badge>
                )}
                {solvedPreviously && (
                  <Badge
                    variant="default"
                    className="normal-case tracking-normal text-foreground"
                  >
                    <CircleCheckIcon
                      className="size-3 text-success"
                      aria-hidden="true"
                    />
                    Solved previously
                  </Badge>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary">
                <BookOpenIcon className="size-3.5" aria-hidden="true" />
                <span>Preset</span>
              </span>
            )}
            <h2 className="m-0 text-sm font-semibold text-foreground">
              {lab.title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="lab-brief-close"
            aria-label="Close lab brief"
            title="Close lab brief"
            onClick={onClose}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </header>

        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain p-4">
          <p className="m-0 text-sm leading-relaxed text-foreground">
            {lab.summary}
          </p>
          <ul
            className="m-0 flex list-none flex-wrap gap-1 p-0"
            aria-label="Protocols"
          >
            {lab.tags.map((tag) => (
              <li key={tag}>
                <Badge variant="mono">{tag}</Badge>
              </li>
            ))}
          </ul>

          {isChallenge ? (
            <>
              {s.progressMemoryOnly && <ProgressMemoryWarning />}

              <div className="grid gap-1.5 border-t border-border pt-4">
                <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Symptom
                </h3>
                <p className="m-0 text-xs leading-relaxed text-foreground">
                  {lab.symptom}
                </p>
              </div>

              <div className="grid gap-1.5 border-t border-border pt-4">
                <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Objective
                </h3>
                <p className="m-0 text-xs leading-relaxed text-foreground">
                  {lab.objective}
                </p>
              </div>

              {(s.checking || s.checkResult || solvedPreviously) && (
                <div className="grid gap-1.5 border-t border-border pt-4">
                  <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Latest check
                  </h3>
                  {renderCheckResult(
                    s.checking,
                    s.checkResult,
                    solvedPreviously,
                  )}
                </div>
              )}

              <div className="grid gap-2 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Hints
                  </h3>
                  {lab.hints.length > 0 && (
                    <span className="font-mono text-xs text-muted-foreground">
                      {visibleHints.length} / {lab.hints.length}
                    </span>
                  )}
                </div>
                {visibleHints.length > 0 && (
                  <ol className="m-0 grid list-none gap-2 p-0">
                    {visibleHints.map((hint, index) => (
                      <li
                        key={index}
                        className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 border-t border-border pt-2 text-xs leading-relaxed text-foreground first:border-t-0 first:pt-0"
                      >
                        <Badge variant="accent" aria-hidden="true">
                          {index + 1}
                        </Badge>
                        <span className="min-w-0 break-words">{hint}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {hasMoreHints && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 justify-self-start"
                    onClick={onRevealNextHint}
                  >
                    <LightbulbIcon className="size-4" aria-hidden="true" />
                    <span>
                      {visibleHints.length === 0
                        ? "Show hint"
                        : "Show next hint"}
                    </span>
                  </Button>
                )}
              </div>

              <div className="grid gap-2 border-t border-border pt-4">
                <h3
                  ref={explanationHeadingRef}
                  tabIndex={-1}
                  className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Explanation
                </h3>
                {explanationRevealed ? (
                  <div className="grid gap-2">
                    <p className="m-0 text-xs leading-relaxed text-foreground">
                      {lab.explanation}
                    </p>
                    {!solvedNow && (
                      <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                        Apply the fix yourself, then choose Check solution.
                      </p>
                    )}
                  </div>
                ) : (
                  <Button
                    ref={explanationTriggerRef}
                    type="button"
                    variant="outline"
                    className="min-h-11 justify-self-start"
                    onClick={() => setConfirmExplanation(true)}
                  >
                    <EyeIcon className="size-4" aria-hidden="true" />
                    <span>Show explanation</span>
                  </Button>
                )}
              </div>

              {!s.progressMemoryOnly && (
                <p className="m-0 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                  {PROGRESS_SCOPE_NOTE}
                </p>
              )}
            </>
          ) : (
            <div className="grid gap-2 border-t border-border pt-4">
              <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Suggested steps
              </h3>
              <ol className="m-0 grid list-none gap-2 p-0">
                {lab.steps.map((step, index) => (
                  <li
                    key={index}
                    className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 border-t border-border pt-2 text-xs leading-relaxed text-foreground first:border-t-0 first:pt-0"
                  >
                    <Badge variant="accent" aria-hidden="true">
                      {index + 1}
                    </Badge>
                    <span className="min-w-0 break-words">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <footer
          className={
            isChallenge
              ? "flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-2"
              : "flex items-center justify-end gap-2 border-t border-border bg-surface px-4 py-2"
          }
        >
          <Button
            ref={resetTriggerRef}
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={s.busy || s.checking}
            onClick={handleResetClick}
          >
            <RotateCcwIcon className="size-4" aria-hidden="true" />
            <span>Reset lab</span>
          </Button>
          {isChallenge && (
            <Button
              type="button"
              variant="default"
              className="primary min-h-11"
              disabled={s.busy || s.checking || !s.runtimeReady}
              onClick={() => void controller.dispatch({ type: "lab.check" })}
            >
              {s.checking ? (
                <LoaderCircleIcon
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <CircleCheckIcon className="size-4" aria-hidden="true" />
              )}
              <span>{s.checking ? "Checking…" : "Check solution"}</span>
            </Button>
          )}
        </footer>
      </section>

      {confirmReset && (
        <Dialog
          ref={resetDialogRef}
          className="lab-reset-dialog"
          aria-label="Reset lab"
          onClose={() => setConfirmReset(false)}
          returnFocusTo={() => resetTriggerRef.current}
        >
          <DialogHeader
            closeLabel="Close reset confirmation"
            onClose={() => resetDialogRef.current?.close()}
          >
            <DialogTitle>Reset {lab.title}?</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Alert variant="warning">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>Unsaved edits will be discarded</AlertTitle>
              <AlertDescription>
                Resetting this Lab restores the original topology and layout and
                clears the current simulation. Your unsaved edits will be lost.
              </AlertDescription>
            </Alert>
            {s.issue && (
              <Alert variant="destructive">
                <OctagonXIcon aria-hidden="true" />
                <AlertTitle>Could not reset Lab</AlertTitle>
                <AlertDescription>
                  {presentIssue(s.issue, s.document)}
                </AlertDescription>
              </Alert>
            )}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="default"
              className="primary min-h-11"
              disabled={s.busy}
              onClick={() => void handleConfirmReset()}
            >
              Discard edits and reset
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={s.busy}
              onClick={() => resetDialogRef.current?.close()}
            >
              Cancel
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {confirmExplanation && isChallenge && (
        <Dialog
          ref={explanationDialogRef}
          className="lab-reset-dialog"
          aria-label="Show explanation"
          onClose={() => setConfirmExplanation(false)}
          returnFocusTo={() =>
            explanationTriggerRef.current ?? explanationHeadingRef.current
          }
        >
          <DialogHeader
            closeLabel="Close explanation confirmation"
            onClose={() => explanationDialogRef.current?.close()}
          >
            <DialogTitle>Show explanation?</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Alert variant="info">
              <InfoIcon aria-hidden="true" />
              <AlertTitle>Reveal solution explanation</AlertTitle>
              <AlertDescription>
                This explains the fault and how to fix {lab.title}. Your network
                will not be changed automatically.
              </AlertDescription>
            </Alert>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="default"
              className="primary min-h-11"
              onClick={handleConfirmExplanation}
            >
              Reveal explanation
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() => explanationDialogRef.current?.close()}
            >
              Cancel
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}
