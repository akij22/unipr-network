import { useEffect, useRef, useState } from "react";
import {
  BookOpenIcon,
  OctagonXIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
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

export function LabBrief({
  controller,
  onClose,
  onModalOpenChange,
}: {
  controller: AppController;
  onClose: () => void;
  onModalOpenChange?: (open: boolean) => void;
}) {
  const s = useApp(controller);
  const lab = s.lab;
  const [confirmReset, setConfirmReset] = useState(false);
  const resetTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    onModalOpenChange?.(confirmReset);
    return () => onModalOpenChange?.(false);
  }, [confirmReset, onModalOpenChange]);

  if (!lab) return null;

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
      dialogRef.current?.close();
    }
  };

  return (
    <>
      <section
        className="lab-brief flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card"
        aria-label={`${lab.title} lab brief`}
      >
        <header className="flex items-start justify-between gap-2 border-b border-border p-4">
          <div className="grid min-w-0 gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary">
              <BookOpenIcon className="size-3.5" aria-hidden="true" />
              <span>Preset</span>
            </span>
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

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain p-4">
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
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-border bg-surface px-4 py-2">
          <Button
            ref={resetTriggerRef}
            type="button"
            variant="outline"
            disabled={s.busy}
            onClick={handleResetClick}
          >
            <RotateCcwIcon className="size-4" aria-hidden="true" />
            <span>Reset lab</span>
          </Button>
        </footer>
      </section>

      {confirmReset && (
        <Dialog
          ref={dialogRef}
          className="lab-reset-dialog"
          aria-label="Reset lab"
          onClose={() => setConfirmReset(false)}
          returnFocusTo={() => resetTriggerRef.current}
        >
          <DialogHeader
            closeLabel="Close reset confirmation"
            onClose={() => dialogRef.current?.close()}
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
              className="primary"
              disabled={s.busy}
              onClick={() => void handleConfirmReset()}
            >
              Discard edits and reset
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={s.busy}
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}
