import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  KeyRound,
  Network,
  Radio,
  RadioReceiver,
  Reply,
  Route,
  SendHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { FlowIconName } from "./flow-view";

export type FlowDirection = "right" | "left" | "down" | "up";

export const FLOW_ICONS: Record<FlowIconName, LucideIcon> = {
  "send-horizontal": SendHorizontal,
  reply: Reply,
  radio: Radio,
  "radio-receiver": RadioReceiver,
  "key-round": KeyRound,
  "alert-triangle": AlertTriangle,
  network: Network,
  route: Route,
  check: Check,
};

export const DIRECTION_ICONS: Record<FlowDirection, LucideIcon> = {
  right: ArrowRight,
  left: ArrowLeft,
  down: ArrowDown,
  up: ArrowUp,
};

/** Resolve visual travel direction from actual sender/receiver canvas points. */
export function resolveTravelDirection(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  reverse: boolean,
): FlowDirection {
  const fromX = reverse ? targetX : sourceX;
  const fromY = reverse ? targetY : sourceY;
  const toX = reverse ? sourceX : targetX;
  const toY = reverse ? sourceY : targetY;
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0 ? "left" : "right";
  }
  return dy < 0 ? "up" : "down";
}

/** Whether a directional packet glyph should mirror horizontally to point
 * along its actual travel direction. */
export function shouldFlipPacketIcon(
  icon: FlowIconName,
  direction: FlowDirection,
): boolean {
  if (icon === "send-horizontal") return direction === "left";
  if (icon === "reply") return direction === "right";
  return false;
}
