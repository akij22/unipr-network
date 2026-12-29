import * as React from "react";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type DialogProps = Omit<React.ComponentProps<"dialog">, "open"> & {
  onClose?: () => void;
  returnFocusTo?: () => HTMLElement | null | undefined;
};

function Dialog({
  className,
  onClose,
  returnFocusTo,
  ref,
  children,
  ...props
}: DialogProps) {
  const internalRef = React.useRef<HTMLDialogElement>(null);
  const closedRef = React.useRef(false);

  const setRefs = React.useCallback(
    (node: HTMLDialogElement | null) => {
      internalRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  React.useEffect(() => {
    const dialog = internalRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const handleClose = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    onClose?.();
    if (returnFocusTo) {
      requestAnimationFrame(() => {
        returnFocusTo()?.focus({ preventScroll: true });
      });
    }
  };

  return (
    <dialog
      ref={setRefs}
      data-slot="dialog"
      className={cn("protocol-dialog", className)}
      onClose={handleClose}
      {...props}
    >
      {children}
    </dialog>
  );
}

function DialogHeader({
  className,
  closeLabel = "Close",
  onClose,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  closeLabel?: string;
  onClose?: () => void;
}) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("section-head", className)}
      {...props}
    >
      {children}
      {onClose && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={closeLabel}
          onClick={onClose}
        >
          <XIcon aria-hidden="true" />
          <span>Close</span>
        </Button>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="dialog-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="dialog-description"
      className={cn("muted text-sm", className)}
      {...props}
    />
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("grid gap-3", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("row mt-4", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
};
