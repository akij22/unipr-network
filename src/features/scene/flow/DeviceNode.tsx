import { memo, useCallback, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { FlowDevice, FlowTone } from "./flow-view";
import { FLOW_ICONS } from "./flow-icons";
import {
  useExitTransition,
  useFlowTransitionContext,
} from "./flow-transitions";

const KIND_LABEL: Record<FlowDevice["kind"], string> = {
  host: "Host",
  router: "Router",
  switch: "Switch",
  bridge: "Bridge",
  hub: "Hub",
};

/** Drag the device to move it, or drag from its connector to cable it. */
function DeviceNodeImpl({ data }: NodeProps) {
  const device = data as FlowDevice;
  const { hasEvent, reducedMotion } = useFlowTransitionContext();
  const highlight = device.highlight;
  const localActivity = highlight?.role === "local" ? highlight : null;
  const LocalIcon = localActivity ? FLOW_ICONS[localActivity.icon] : null;
  const [visualTone, setVisualTone] = useState<FlowTone>(
    highlight?.tone ?? "request",
  );
  if (highlight && highlight.tone !== visualTone) {
    setVisualTone(highlight.tone);
  }
  const activityKey = localActivity
    ? `${localActivity.tone}:${localActivity.icon}:${localActivity.label}`
    : null;
  const exitingActivity = useExitTransition(
    localActivity,
    activityKey,
    reducedMotion || !hasEvent,
  );
  const ExitingIcon = exitingActivity
    ? FLOW_ICONS[exitingActivity.value.icon]
    : null;
  const identity = [
    `${device.name} (${KIND_LABEL[device.kind]})`,
    ...device.details,
    ...(localActivity ? [localActivity.label] : []),
    "Drag from its connector dot to another device to cable them together.",
  ]
    .join(", ");

  /** Enter/Space press the dot as a button, using React Flow's two-click
   * connect: the first press starts the connection, the next press on
   * another dot completes it. */
  const pressDot = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.click();
    },
    [],
  );

  const className = [
    "flow-device",
    `flow-device-${device.kind}`,
    `tone-${highlight?.tone ?? visualTone}`,
    device.selected ? "is-selected" : "",
    highlight ? `is-highlighted is-highlight-${highlight.role}` : "",
    device.dimmed ? "is-dimmed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={className}
      data-device-node={device.id}
      data-selected={device.selected ? "true" : "false"}
      data-highlight={highlight?.role ?? "none"}
      data-highlight-tone={highlight?.tone}
      data-dimmed={device.dimmed ? "true" : "false"}
      onClick={(event) => {
        // Let the handle complete its click connection, then stop the node's
        // selection handler from opening an inspector over the next endpoint.
        if ((event.target as HTMLElement).closest(".flow-cable-dot"))
          event.stopPropagation();
      }}
    >
      <img
        className="flow-device-icon"
        src={`/device-icons/${device.kind}.png`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <div className="flow-device-details" aria-hidden="true">
        <span className="flow-device-name">{device.name}</span>
        {device.details.map((line, index) => (
          <span className="flow-device-meta" key={index}>
            {line}
          </span>
        ))}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-cable-dot"
        id="cable"
        isConnectable
        title="Drag to another device's dot to connect a cable, or press here and press another dot"
        aria-label={`Cable connector for ${device.name}`}
        role="button"
        tabIndex={0}
        onKeyDown={pressDot}
      />
      {exitingActivity && ExitingIcon && (
        <div
          key={`exit-${exitingActivity.id}`}
          className={`flow-device-activity-ghost tone-${exitingActivity.value.tone}`}
          data-flow-transition="exiting"
          aria-hidden="true"
        >
          <ExitingIcon
            className="flow-activity-icon"
            size={14}
            strokeWidth={2.2}
          />
          <span>{exitingActivity.value.label}</span>
        </div>
      )}
      {localActivity && LocalIcon && (
        <div
          key={activityKey}
          className={`flow-device-activity tone-${localActivity.tone}`}
          data-device-activity={localActivity.icon}
          data-tone={localActivity.tone}
          aria-hidden="true"
        >
          <LocalIcon className="flow-activity-icon" size={14} strokeWidth={2.2} />
          <span>{localActivity.label}</span>
        </div>
      )}
      <span className="flow-device-identity">{identity}</span>
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeImpl);
