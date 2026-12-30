import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useApp } from "../../app/use-app";
import type { AppController } from "../../app/types";
import type { DeviceKind } from "../../domain/types";
import {
  DEVICE_CATALOG,
  DEVICE_CATALOG_BY_KIND,
  type DeviceCatalogEntry,
} from "../../content/devices.en";

const DESKTOP_MEDIA_QUERY = "(min-width: 60rem) and (min-height: 501px)";
const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 80;
const PREVIEW_GAP_PX = 14;
const DEFAULT_CARD_HEIGHT = 224;
const BOTTOM_MARGIN_PX = 56;

interface PreviewAnchor {
  kind: DeviceKind;
  x: number;
  buttonCenterY: number;
  minY: number;
}

function readIsDesktop(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function matchesFocusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

function isWorkspaceTourOpen(): boolean {
  if (typeof document === "undefined") return false;
  return document.querySelector('.workspace-tour:not([data-state="closing"])') !== null;
}

function getPreviewBottomLimit(): number {
  if (typeof window === "undefined") return 0;
  const defaultLimit = window.innerHeight - BOTTOM_MARGIN_PX;
  const toggle = document.querySelector(".networks-canvas-toggle");
  if (!toggle) return defaultLimit;
  const rect = toggle.getBoundingClientRect();
  if (rect.height <= 0) return defaultLimit;
  return Math.min(defaultLimit, Math.round(rect.top - 16));
}

export function DeviceCatalog({
  controller,
  open,
  onClose,
}: {
  controller: AppController;
  open: boolean;
  onClose: () => void;
}) {
  const state = useApp(controller);
  const railRef = useRef<HTMLElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const previewId = useId();

  const [isDesktop, setIsDesktop] = useState<boolean>(readIsDesktop);
  const [preview, setPreview] = useState<PreviewAnchor | null>(null);
  const [cardHeight, setCardHeight] = useState<number>(DEFAULT_CARD_HEIGHT);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const hidePreviewImmediately = useCallback(() => {
    clearTimers();
    setPreview(null);
  }, [clearTimers]);

  const computeAnchor = useCallback(
    (kind: DeviceKind, button: HTMLElement): PreviewAnchor | null => {
      const rail = railRef.current;
      if (!rail) return null;
      const railRect = rail.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      return {
        kind,
        x: Math.round(railRect.right + PREVIEW_GAP_PX),
        buttonCenterY: buttonRect.top + buttonRect.height / 2,
        minY: Math.max(16, Math.round(railRect.top)),
      };
    },
    [],
  );

  const showPreview = useCallback(
    (kind: DeviceKind, button: HTMLElement, immediate: boolean) => {
      if (!isDesktop || state.busy || isWorkspaceTourOpen()) return;
      clearTimers();
      const anchor = computeAnchor(kind, button);
      if (!anchor) return;
      if (immediate) {
        setPreview(anchor);
        return;
      }
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        if (isWorkspaceTourOpen()) return;
        const freshAnchor = computeAnchor(kind, button);
        if (freshAnchor) setPreview(freshAnchor);
      }, OPEN_DELAY_MS);
    },
    [clearTimers, computeAnchor, isDesktop, state.busy],
  );

  const scheduleHidePreview = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setPreview(null);
    }, CLOSE_DELAY_MS);
  }, [clearTimers]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (open) firstButtonRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!isDesktop || state.busy) {
      hidePreviewImmediately();
    }
  }, [hidePreviewImmediately, isDesktop, state.busy]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!preview) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hidePreviewImmediately();
    };
    const handlePointerDown = (event: globalThis.PointerEvent) => {
      if (!railRef.current?.contains(event.target as Node)) {
        hidePreviewImmediately();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", hidePreviewImmediately);
    window.addEventListener("blur", hidePreviewImmediately);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", hidePreviewImmediately);
      window.removeEventListener("blur", hidePreviewImmediately);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [hidePreviewImmediately, preview]);

  useLayoutEffect(() => {
    if (!preview || !previewCardRef.current) return;
    const measured = previewCardRef.current.offsetHeight;
    if (measured > 0 && measured !== cardHeight) {
      setCardHeight(measured);
    }
  }, [cardHeight, preview]);

  const activeEntry: DeviceCatalogEntry | null =
    preview && isDesktop && !state.busy
      ? DEVICE_CATALOG_BY_KIND[preview.kind]
      : null;

  const handlePointerEnter = (
    kind: DeviceKind,
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.pointerType === "touch") return;
    showPreview(kind, event.currentTarget, preview !== null);
  };

  const handleFocus = (
    kind: DeviceKind,
    event: FocusEvent<HTMLButtonElement>,
  ) => {
    if (!matchesFocusVisible(event.currentTarget)) return;
    showPreview(kind, event.currentTarget, true);
  };

  const handleRailBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      hidePreviewImmediately();
    }
  };

  const bottomLimit = preview ? getPreviewBottomLimit() : 0;
  const clampedY =
    preview && typeof window !== "undefined"
      ? Math.round(
          Math.min(
            Math.max(preview.buttonCenterY - cardHeight / 2, preview.minY),
            Math.max(preview.minY, bottomLimit - cardHeight),
          ),
        )
      : 0;

  const previewStyle = preview
    ? ({
        "--preview-x": `${preview.x}px`,
        "--preview-y": `${clampedY}px`,
      } as CSSProperties)
    : undefined;

  return (
    <>
      <section
        ref={railRef}
        className="device-rail"
        aria-label="Device catalog"
        aria-busy={state.busy}
        data-open={open}
        onPointerLeave={scheduleHidePreview}
        onScroll={hidePreviewImmediately}
        onBlur={handleRailBlur}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            hidePreviewImmediately();
            if (open) onClose();
          }
        }}
      >
        {DEVICE_CATALOG.map((entry) => {
          const isPreviewed = activeEntry?.kind === entry.kind;
          const mobileMetaId = `${previewId}-meta-${entry.kind}`;
          const mobileSummaryId = `${previewId}-summary-${entry.kind}`;
          const describedBy = isPreviewed
            ? previewId
            : !isDesktop
              ? `${mobileMetaId} ${mobileSummaryId}`
              : undefined;
          return (
            <button
              key={entry.kind}
              type="button"
              ref={entry.kind === "host" ? firstButtonRef : undefined}
              className="device-rail-item"
              data-device-kind={entry.kind}
              data-preview-active={isPreviewed || undefined}
              disabled={state.busy}
              aria-label={`Add ${entry.kind}`}
              aria-describedby={describedBy}
              onPointerEnter={(event) => handlePointerEnter(entry.kind, event)}
              onFocus={(event) => handleFocus(entry.kind, event)}
              onClick={() => {
                hidePreviewImmediately();
                void controller.dispatch({ type: "device.add", kind: entry.kind });
                if (open) onClose();
              }}
            >
              <img
                className="device-rail-icon"
                src={`/device-icons/${entry.kind}.png`}
                alt=""
                draggable={false}
              />
              <span className="device-rail-copy">
                <span className="device-rail-heading">
                  <span className="device-rail-name">{entry.label}</span>
                  <span id={mobileMetaId} className="device-rail-meta">
                    {entry.mobileMeta}
                  </span>
                </span>
                <span id={mobileSummaryId} className="device-rail-summary">
                  {entry.mobileSummary}
                </span>
              </span>
            </button>
          );
        })}
        {open && (
          <button type="button" className="catalog-close" onClick={onClose}>
            Close
          </button>
        )}
      </section>
      {activeEntry &&
        preview &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            id={previewId}
            role="tooltip"
            className="device-preview"
            data-device-preview={activeEntry.kind}
            style={previewStyle}
          >
            <span className="sr-only">
              {`${activeEntry.layer} ${activeEntry.role}, ${activeEntry.defaultPorts}. ${activeEntry.description} Capabilities: ${activeEntry.capabilities.join(", ")}. Click to add to canvas.`}
            </span>
            <div
              ref={previewCardRef}
              className="device-preview-card"
              aria-hidden="true"
            >
              <div className="device-preview-body">
                <div className="device-preview-header">
                  <strong className="device-preview-title">
                    {activeEntry.label}
                  </strong>
                  <span
                    className="device-preview-layer"
                    data-tone={activeEntry.layerTone}
                  >
                    {activeEntry.layer} · {activeEntry.role}
                  </span>
                </div>
                <span className="device-preview-ports">
                  {activeEntry.defaultPorts}
                </span>
                <p
                  key={activeEntry.kind}
                  className="device-preview-description"
                >
                  {activeEntry.description}
                </p>
              </div>
              <div className="device-preview-footer">
                <div className="device-preview-capabilities">
                  {activeEntry.capabilities.map((capability) => (
                    <span key={capability} className="device-preview-tag">
                      {capability}
                    </span>
                  ))}
                </div>
                <span className="device-preview-hint">
                  Click to add to canvas
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
