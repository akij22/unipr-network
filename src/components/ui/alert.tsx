import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "unipr-alert group/alert relative grid w-full items-start gap-x-3 gap-y-1 rounded-xl border px-3.5 py-3 text-left text-sm has-data-[slot=alert-action]:pr-28 has-[>svg]:grid-cols-[auto_minmax(0,1fr)] *:[svg]:row-span-2 *:[svg]:mt-0.5 *:[svg]:shrink-0 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "unipr-alert--default",
        info: "unipr-alert--info",
        warning: "unipr-alert--warning",
        destructive: "unipr-alert--destructive",
        success: "unipr-alert--success",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Alert({
  className,
  variant = "default",
  role,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  const resolvedRole =
    role ?? (variant === "destructive" ? "alert" : "status");
  return (
    <div
      data-slot="alert"
      data-variant={variant ?? "default"}
      role={resolvedRole}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "unipr-alert-title font-semibold leading-snug tracking-[-0.01em] group-has-[>svg]/alert:col-start-2",
        className,
      )}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "unipr-alert-description text-xs leading-relaxed group-has-[>svg]/alert:col-start-2",
        className,
      )}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("unipr-alert-action", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription, AlertAction };
