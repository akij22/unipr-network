import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { createAppController } from "../../app/controller";
import { createSession } from "../../runtime/session";
import { memoryJournal } from "../../../tests/helpers/memory-journal";
import { fixture } from "../../../tests/fixtures/networks";
import { SimulationControls, timelineRange } from "./SimulationControls";

it("keeps headroom ahead of the frontier while a simulation is active", () => {
  expect(
    timelineRange({ cursor: 0, frontier: 0, status: "active" }, true),
  ).toEqual({ value: 0, max: 8 });
  expect(
    timelineRange({ cursor: 1, frontier: 1, status: "active" }, true),
  ).toEqual({ value: 1, max: 8 });
  expect(
    timelineRange({ cursor: 5, frontier: 5, status: "active" }, true),
  ).toEqual({ value: 5, max: 9 });
  expect(
    timelineRange({ cursor: 6, frontier: 6, status: "completed" }, true),
  ).toEqual({ value: 6, max: 6 });
  expect(
    timelineRange({ cursor: 1, frontier: 1, status: "failed" }, true),
  ).toEqual({ value: 1, max: 1 });
  expect(
    timelineRange({ cursor: 2, frontier: 3, status: "active" }, false),
  ).toEqual({ value: 0, max: 1 });
});

it("does not place the timeline slider at the end on start or after the first step", async () => {
  const session = createSession({ devices: [], links: [] }, 0, memoryJournal());
  const app = createAppController({
    request: (request) => session.handle(request),
    dispose() {},
  });
  await app.dispatch({ type: "config.apply", network: fixture("routed") });
  await app.dispatch({
    type: "simulation.start",
    operation: { kind: "ping", sourceId: "a", destination: "192.168.2.10" },
  });

  const sliderAttrs = () => {
    const html = renderToStaticMarkup(
      createElement(SimulationControls, { controller: app }),
    );
    const match = html.match(/<input[^>]*id="known-events"[^>]*>/);
    expect(match).not.toBeNull();
    const tag = match![0];
    const max = Number(tag.match(/max="(\d+)"/)?.[1]);
    const value = Number(tag.match(/value="(\d+)"/)?.[1]);
    return { max, value };
  };

  expect(sliderAttrs()).toEqual({ value: 0, max: 8 });

  await app.dispatch({ type: "simulation.next" });
  expect(app.getSnapshot().projection.status).toBe("active");
  const afterFirst = sliderAttrs();
  expect(afterFirst.value).toBe(1);
  expect(afterFirst.max).toBeGreaterThan(afterFirst.value);

  while (app.getSnapshot().projection.status === "active") {
    await app.dispatch({ type: "simulation.next" });
  }
  const afterDone = sliderAttrs();
  expect(afterDone.value).toBe(app.getSnapshot().projection.frontier);
  expect(afterDone.max).toBe(afterDone.value);
  app.dispose();
});
