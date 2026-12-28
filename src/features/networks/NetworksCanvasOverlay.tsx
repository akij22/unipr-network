import { ViewportPortal } from "@xyflow/react";
import type { NetworkAnalysis } from "../../domain/networks";
import type { FlowDevice } from "../scene/flow/flow-view";

const NODE_HALF_W = 54;
const NODE_HALF_H = 44;
const BOX_PAD_X = 52;
const BOX_PAD_Y = 44;
const BOX_RADIUS = 14;
const CORNER_ARM = 10;

type Pt = { x: number; y: number };

function netColor(idx: number) {
  return `var(--color-net-${idx % 6})`;
}

function netFill(idx: number) {
  return `var(--color-net-${idx % 6}-fill)`;
}

function netSoft(idx: number) {
  return `var(--color-net-${idx % 6}-soft)`;
}

function boundingBox(centers: Pt[]) {
  const xs = centers.map((c) => c.x);
  const ys = centers.map((c) => c.y);
  const minX = Math.min(...xs) - BOX_PAD_X;
  const maxX = Math.max(...xs) + BOX_PAD_X;
  const minY = Math.min(...ys) - BOX_PAD_Y;
  const maxY = Math.max(...ys) + BOX_PAD_Y;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Compact rounded blueprint frames rendered inside React Flow's ViewportPortal.
 * Frames hug each L2 broadcast domain's non-router devices, keeping boundary
 * routers outside with per-port collar tags and highlighting transit links. */
export function NetworksCanvasOverlay({
  analysis,
  devices,
}: {
  analysis: NetworkAnalysis;
  devices: FlowDevice[];
}) {
  const devicePos = new Map<string, Pt>();
  for (const d of devices) {
    devicePos.set(d.id, { x: d.x + NODE_HALF_W, y: d.y + NODE_HALF_H });
  }

  return (
    <ViewportPortal>
      <div
        className="networks-canvas-layer"
        data-networks-overlay="active"
        aria-hidden="true"
      >
        <svg className="networks-canvas-svg" width="1" height="1">
          {analysis.networks.map((net) => {
            const color = netColor(net.colorIndex);
            const fill = net.activeInStep
              ? netFill(net.colorIndex)
              : netSoft(net.colorIndex);
            const memberPts = net.members
              .map((m) => devicePos.get(m.deviceId))
              .filter((p): p is Pt => Boolean(p));
            const routerPts = net.boundaryRouters
              .map((r) => devicePos.get(r.routerId))
              .filter((p): p is Pt => Boolean(p));

            if (net.role === "transit" && routerPts.length === 2) {
              const [a, b] = routerPts;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              const pillW = Math.max(118, net.label.length * 7.2 + 56);
              return (
                <g key={net.id} data-network-id={net.id}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={color}
                    strokeWidth={net.activeInStep ? 4 : 3}
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <rect
                    x={mx - pillW / 2}
                    y={my - 26}
                    width={pillW}
                    height={20}
                    rx={6}
                    fill="var(--color-panel)"
                    stroke={color}
                    strokeWidth={1}
                  />
                  <text
                    x={mx}
                    y={my - 12}
                    textAnchor="middle"
                    className="net-frame-label"
                  >
                    TRANSIT · {net.label}
                  </text>
                </g>
              );
            }

            if (memberPts.length === 0) return null;
            const box = boundingBox(memberPts);
            const headerW = Math.min(
              Math.max(128, box.w - 16),
              Math.max(132, net.label.length * 7.2 + 56),
            );

            return (
              <g key={net.id} data-network-id={net.id}>
                <rect
                  x={box.x}
                  y={box.y}
                  width={box.w}
                  height={box.h}
                  rx={BOX_RADIUS}
                  className="net-frame-box"
                  fill={fill}
                  stroke={color}
                  strokeOpacity={net.activeInStep ? 0.68 : 0.42}
                  strokeWidth={net.activeInStep ? 1.5 : 1}
                />
                {/* Rounded corner registration arcs */}
                <path
                  d={`M ${box.x} ${box.y + BOX_RADIUS + CORNER_ARM} V ${box.y + BOX_RADIUS} A ${BOX_RADIUS} ${BOX_RADIUS} 0 0 1 ${box.x + BOX_RADIUS} ${box.y} H ${box.x + BOX_RADIUS + CORNER_ARM}
                      M ${box.x + box.w - BOX_RADIUS - CORNER_ARM} ${box.y} H ${box.x + box.w - BOX_RADIUS} A ${BOX_RADIUS} ${BOX_RADIUS} 0 0 1 ${box.x + box.w} ${box.y + BOX_RADIUS} V ${box.y + BOX_RADIUS + CORNER_ARM}
                      M ${box.x} ${box.y + box.h - BOX_RADIUS - CORNER_ARM} V ${box.y + box.h - BOX_RADIUS} A ${BOX_RADIUS} ${BOX_RADIUS} 0 0 0 ${box.x + BOX_RADIUS} ${box.y + box.h} H ${box.x + BOX_RADIUS + CORNER_ARM}
                      M ${box.x + box.w - BOX_RADIUS - CORNER_ARM} ${box.y + box.h} H ${box.x + box.w - BOX_RADIUS} A ${BOX_RADIUS} ${BOX_RADIUS} 0 0 0 ${box.x + box.w} ${box.y + box.h - BOX_RADIUS} V ${box.y + box.h - BOX_RADIUS - CORNER_ARM}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={net.activeInStep ? 2.2 : 1.8}
                  strokeLinecap="round"
                />
                {/* Compact rounded top-left telemetry badge */}
                <rect
                  x={box.x + 10}
                  y={box.y - 11}
                  width={headerW}
                  height={20}
                  rx={6}
                  fill="var(--color-panel)"
                  stroke={color}
                  strokeWidth={1}
                />
                <text x={box.x + 18} y={box.y + 3} className="net-frame-label">
                  {net.label}
                </text>
                <text
                  x={box.x + 10 + headerW - 8}
                  y={box.y + 3}
                  textAnchor="end"
                  className="net-frame-sub"
                  data-warn={net.issues.length > 0 ? "true" : undefined}
                >
                  {net.issues.length > 0
                    ? `${net.issues.length} warn`
                    : `${net.members.length} dev`}
                </text>
                {/* Boundary router port-collar callouts */}
                {net.boundaryRouters.map((router) => {
                  const rp = devicePos.get(router.routerId);
                  if (!rp) return null;
                  const cx = box.x + box.w / 2;
                  const cy = box.y + box.h / 2;
                  const dx = cx - rp.x;
                  const dy = cy - rp.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const tx = rp.x + (dx / dist) * 52;
                  const ty = rp.y + (dy / dist) * 40;
                  return (
                    <g key={`${router.routerId}-${router.portId}`}>
                      <rect
                        x={tx - 22}
                        y={ty - 8}
                        width={44}
                        height={16}
                        rx={5}
                        fill="var(--color-panel)"
                        stroke={color}
                        strokeWidth={1}
                      />
                      <text
                        x={tx}
                        y={ty + 3}
                        textAnchor="middle"
                        className="net-frame-port"
                      >
                        {router.portId}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </ViewportPortal>
  );
}
