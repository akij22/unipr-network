import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import type { FlowLink, FlowPacket, FlowTone } from "./flow-view";
import {
  DIRECTION_ICONS,
  FLOW_ICONS,
  resolveTravelDirection,
  shouldFlipPacketIcon,
  type FlowDirection,
} from "./flow-icons";
import {
  useExitTransition,
  useFlowTransitionContext,
} from "./flow-transitions";

/** Single-pass transfer duration kept comfortably inside the 700ms autoplay cadence. */
export const PACKET_TRANSFER_DURATION_MS = 520;

export type TopologyEdgeData = {
  link: FlowLink;
  packets: FlowPacket[];
  eventKey: string | null;
  animateTransfer: boolean;
};

type TransferSnapshot = {
  tone: FlowTone;
  icon: FlowPacket["icon"];
  label: string;
  direction: FlowDirection;
  vertical: boolean;
  flipGlyph: boolean;
  rotateGlyph: number;
  reverse: boolean;
};

function easeTransfer(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** A real topology link. Only links that exist in the document are drawn, and
 * they are drawn from the stored endpoints, so the canvas never invents a
 * connection that the simulation does not have. */
function TopologyEdgeImpl({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps) {
  const { link, packets, eventKey, animateTransfer } = (data ?? {
    link: null,
    packets: [],
    eventKey: null,
    animateTransfer: false,
  }) as TopologyEdgeData;

  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const { hasEvent, reducedMotion } = useFlowTransitionContext();
  const pathRef = useRef<SVGPathElement>(null);
  const markerRef = useRef<SVGGElement>(null);
  const ghostMarkerRef = useRef<SVGGElement>(null);

  const transfer = useRef<{ key: string | null; start: number } | null>(null);
  const lastProgressRef = useRef(0.5);
  const ghostProgressRef = useRef<{ id: number; progress: number } | null>(null);

  const state = link?.faulty
    ? "faulty"
    : link?.active
      ? "active"
      : link?.selected
        ? "selected"
        : "idle";

  const [visualTone, setVisualTone] = useState<FlowTone>(
    link?.tone ?? "request",
  );
  if (state === "active" && link?.tone && link.tone !== visualTone) {
    setVisualTone(link.tone);
  }

  const primaryPacket = state === "active" ? (packets[0] ?? null) : null;
  const reverse = primaryPacket?.reverse ?? link?.reverse ?? false;
  const direction = resolveTravelDirection(
    sourceX,
    sourceY,
    targetX,
    targetY,
    reverse,
  );
  const flipGlyph = primaryPacket
    ? shouldFlipPacketIcon(primaryPacket.icon, direction)
    : false;
  const vertical = direction === "up" || direction === "down";
  const rotateGlyph =
    vertical &&
    (primaryPacket?.icon === "send-horizontal" || primaryPacket?.icon === "reply")
      ? (direction === "up" ? -90 : 90) *
        (primaryPacket.icon === "reply" ? -1 : 1)
      : 0;
  const transferLabel = primaryPacket
    ? packets.length > 1
      ? `${primaryPacket.label} · ${packets.length}`
      : primaryPacket.label
    : null;

  const activeTransfer = useMemo<TransferSnapshot | null>(
    () =>
      state === "active" && primaryPacket && transferLabel
        ? {
            tone: primaryPacket.tone,
            icon: primaryPacket.icon,
            label: transferLabel,
            direction,
            vertical,
            flipGlyph,
            rotateGlyph,
            reverse,
          }
        : null,
    [
      state,
      primaryPacket?.tone,
      primaryPacket?.icon,
      transferLabel,
      direction,
      vertical,
      flipGlyph,
      rotateGlyph,
      reverse,
    ],
  );
  const transferKey =
    activeTransfer && primaryPacket
      ? `${eventKey ?? ""}:${primaryPacket.id}`
      : null;
  const exitingTransfer = useExitTransition(
    activeTransfer,
    transferKey,
    reducedMotion || !hasEvent,
  );

  // Position any exiting packet ghost before the active marker effect updates
  // lastProgressRef, so the ghost fades out from its exact last rendered spot.
  useLayoutEffect(() => {
    const pathEl = pathRef.current;
    const ghostEl = ghostMarkerRef.current;
    if (!exitingTransfer || !pathEl || !ghostEl) {
      if (!exitingTransfer) ghostProgressRef.current = null;
      return;
    }
    if (
      !ghostProgressRef.current ||
      ghostProgressRef.current.id !== exitingTransfer.id
    ) {
      ghostProgressRef.current = {
        id: exitingTransfer.id,
        progress: lastProgressRef.current,
      };
    }
    const progress = ghostProgressRef.current.progress;
    const total = pathEl.getTotalLength();
    if (!Number.isFinite(total) || total <= 0) {
      ghostEl.setAttribute("transform", `translate(${labelX} ${labelY})`);
      return;
    }
    const clamped = Math.min(1, Math.max(0, progress));
    const distance =
      (exitingTransfer.value.reverse ? 1 - clamped : clamped) * total;
    const point = pathEl.getPointAtLength(distance);
    ghostEl.setAttribute("transform", `translate(${point.x} ${point.y})`);
  }, [exitingTransfer, labelX, labelY, path]);

  useLayoutEffect(() => {
    const pathEl = pathRef.current;
    const markerEl = markerRef.current;
    if (!pathEl || !markerEl) {
      transfer.current = null;
      return;
    }
    const total = pathEl.getTotalLength();

    const place = (progress: number) => {
      const clamped = Math.min(1, Math.max(0, progress));
      lastProgressRef.current = clamped;
      if (!Number.isFinite(total) || total <= 0) {
        markerEl.setAttribute("transform", `translate(${labelX} ${labelY})`);
        markerEl.setAttribute("data-packet-progress", clamped.toFixed(2));
        return;
      }
      const distance = (reverse ? 1 - clamped : clamped) * total;
      const point = pathEl.getPointAtLength(distance);
      markerEl.setAttribute("transform", `translate(${point.x} ${point.y})`);
      markerEl.setAttribute("data-packet-progress", clamped.toFixed(2));
    };

    if (!animateTransfer) {
      transfer.current = null;
      place(0.5);
      return;
    }

    let rafId = 0;
    // Keep progress when the curve changes during a device drag.
    if (!transfer.current || transfer.current.key !== eventKey) {
      transfer.current = { key: eventKey, start: performance.now() };
    }
    const startTime = transfer.current.start;

    const tick = (now: number) => {
      const linear = Math.min(1, (now - startTime) / PACKET_TRANSFER_DURATION_MS);
      place(easeTransfer(Math.max(0, linear)));
      if (linear < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick(performance.now());
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [animateTransfer, eventKey, labelX, labelY, path, primaryPacket?.id, reverse]);

  const edgeClass = [
    "flow-edge",
    `flow-edge-${state}`,
    state === "active" && link?.tone ? `tone-${link.tone}` : "",
    link?.dimmed ? "is-dimmed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const activeGlowTone = state === "active" && link?.tone ? link.tone : visualTone;
  const PacketIcon = primaryPacket ? FLOW_ICONS[primaryPacket.icon] : null;
  const DirectionIcon = DIRECTION_ICONS[direction];
  const ExitingPacketIcon = exitingTransfer
    ? FLOW_ICONS[exitingTransfer.value.icon]
    : null;
  const ExitingDirectionIcon = exitingTransfer
    ? DIRECTION_ICONS[exitingTransfer.value.direction]
    : null;

  return (
    <>
      <path
        ref={pathRef}
        d={path}
        className={`flow-edge-casing${state === "active" ? " is-active" : ""}`}
        fill="none"
        pointerEvents="none"
      />
      <path
        d={path}
        className={`flow-edge-glow tone-${activeGlowTone}${state === "active" ? " is-active" : ""}`}
        fill="none"
        pointerEvents="none"
      />
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        className={edgeClass}
        data-link-id={link?.id}
        data-link-state={state}
        data-link-tone={link?.tone ?? undefined}
        data-dimmed={link?.dimmed ? "true" : "false"}
      />
      {exitingTransfer && ExitingPacketIcon && (
        <g
          key={`packet-exit-${exitingTransfer.id}`}
          ref={ghostMarkerRef}
          className={`flow-packet-ghost tone-${exitingTransfer.value.tone}`}
          transform={`translate(${labelX} ${labelY})`}
          pointerEvents="none"
          data-flow-transition="exiting"
          aria-hidden="true"
        >
          <g className="flow-packet-ghost-body">
            <circle r={15} className="flow-packet-disc" />
            <g
              transform={
                exitingTransfer.value.flipGlyph
                  ? "scale(-1 1)"
                  : `rotate(${exitingTransfer.value.rotateGlyph})`
              }
            >
              <ExitingPacketIcon
                className="flow-packet-glyph"
                x={-8.5}
                y={-8.5}
                width={17}
                height={17}
                strokeWidth={2.3}
                aria-hidden="true"
              />
            </g>
          </g>
        </g>
      )}
      {primaryPacket && PacketIcon && (
        <g
          ref={markerRef}
          className={`flow-packet-circle tone-${primaryPacket.tone}`}
          transform={`translate(${labelX} ${labelY})`}
          pointerEvents="none"
          data-packet-id={primaryPacket.id}
          data-packet-kind={primaryPacket.kind}
          data-packet-icon={primaryPacket.icon}
          data-packet-direction={direction}
          data-packet-animated={animateTransfer ? "true" : "false"}
          data-packet-count={packets.length}
        >
          <g key={transferKey ?? primaryPacket.id} className="flow-packet-body">
            <circle r={15} className="flow-packet-disc" />
            <g transform={flipGlyph ? "scale(-1 1)" : `rotate(${rotateGlyph})`}>
              <PacketIcon
                className="flow-packet-glyph"
                x={-8.5}
                y={-8.5}
                width={17}
                height={17}
                strokeWidth={2.3}
                aria-hidden="true"
              />
            </g>
          </g>
        </g>
      )}
      {state === "faulty" && (
        <EdgeLabelRenderer>
          <div
            className="flow-edge-label flow-edge-label-faulty"
            data-edge-label="faulty"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            Link failure
          </div>
        </EdgeLabelRenderer>
      )}
      {exitingTransfer && ExitingDirectionIcon && (
        <EdgeLabelRenderer>
          <div
            className="flow-edge-label-anchor"
            style={{
              transform: exitingTransfer.value.vertical
                ? `translate(0, -50%) translate(${labelX + 24}px, ${labelY}px)`
                : `translate(-50%, 0) translate(${labelX}px, ${labelY + 24}px)`,
            }}
            aria-hidden="true"
          >
            <div
              key={`label-exit-${exitingTransfer.id}`}
              className={`flow-edge-label flow-edge-label-transfer-ghost tone-${exitingTransfer.value.tone}${
                exitingTransfer.value.vertical ? " is-vertical" : ""
              }`}
              data-flow-transition="exiting"
              aria-hidden="true"
            >
              {exitingTransfer.value.direction === "left" && (
                <ExitingDirectionIcon
                  className="flow-direction-icon"
                  size={14}
                  strokeWidth={2.3}
                  aria-hidden="true"
                />
              )}
              <span>{exitingTransfer.value.label}</span>
              {exitingTransfer.value.direction !== "left" && (
                <ExitingDirectionIcon
                  className="flow-direction-icon"
                  size={14}
                  strokeWidth={2.3}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </EdgeLabelRenderer>
      )}
      {state === "active" && primaryPacket && transferLabel && (
        <EdgeLabelRenderer>
          <div
            className="flow-edge-label-anchor"
            style={{
              transform: vertical
                ? `translate(0, -50%) translate(${labelX + 24}px, ${labelY}px)`
                : `translate(-50%, 0) translate(${labelX}px, ${labelY + 24}px)`,
            }}
          >
            <div
              key={transferKey ?? primaryPacket.id}
              className={`flow-edge-label flow-edge-label-transfer tone-${primaryPacket.tone}${
                vertical ? " is-vertical" : ""
              }`}
              data-edge-label="transfer"
              data-packet-kind={primaryPacket.kind}
              data-direction={direction}
              data-tone={primaryPacket.tone}
            >
              {direction === "left" && (
                <DirectionIcon
                  className="flow-direction-icon"
                  size={14}
                  strokeWidth={2.3}
                  aria-hidden="true"
                />
              )}
              <span>{transferLabel}</span>
              {direction !== "left" && (
                <DirectionIcon
                  className="flow-direction-icon"
                  size={14}
                  strokeWidth={2.3}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const TopologyEdge = memo(TopologyEdgeImpl);
