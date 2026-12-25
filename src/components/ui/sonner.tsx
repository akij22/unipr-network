import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";

const Toaster = ({ theme = "dark", ...props }: ToasterProps) => {
  return (
    <Sonner
      theme={theme}
      position="top-center"
      visibleToasts={4}
      gap={10}
      offset={{ top: "calc(var(--overlay-top, 64px) + 2px)" }}
      mobileOffset={{
        top: "calc(var(--overlay-top, 60px) + 2px)",
        left: 12,
        right: 12,
      }}
      className="toaster group unipr-toaster"
      icons={{
        success: <CircleCheckIcon className="size-4" aria-hidden="true" />,
        info: <InfoIcon className="size-4" aria-hidden="true" />,
        warning: <TriangleAlertIcon className="size-4" aria-hidden="true" />,
        error: <OctagonXIcon className="size-4" aria-hidden="true" />,
        loading: (
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--color-glass)",
          "--normal-text": "var(--color-ink)",
          "--normal-border": "var(--color-rule-strong)",
          "--border-radius": "12px",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast unipr-toast",
          title: "unipr-toast-title",
          description: "unipr-toast-description",
          actionButton: "unipr-toast-action",
          cancelButton: "unipr-toast-cancel",
          closeButton: "unipr-toast-close",
          icon: "unipr-toast-icon",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
