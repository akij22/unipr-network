import { expect, test, type Page } from "@playwright/test";
import {
  buildRouted,
  finishOperation,
  openComposer,
  selectDevice,
} from "../helpers/ui";

async function seekToStep(page: Page, step: number) {
  const slider = page.getByRole("slider", { name: "Known events" });
  await slider.fill(String(step));
  await expect(slider).toHaveValue(String(step));
}

async function findStepMatching(
  page: Page,
  total: number,
  predicate: () => Promise<boolean>,
  start = 1,
): Promise<number> {
  for (let step = start; step <= total; step++) {
    await seekToStep(page, step);
    if (await predicate()) return step;
  }
  return -1;
}

test("visualizes Option E packet transfers, device-only steps, autoplay, reduced motion, and reset", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await buildRouted(page);

  // Idle canvas keeps real device artwork and shows no extra packet or activity labels.
  await expect(page.locator("img.flow-device-icon")).toHaveCount(4);
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator("[data-edge-label='transfer']")).toHaveCount(0);
  await expect(page.locator("[data-device-activity]")).toHaveCount(0);
  await expect(page.locator("[data-device-node][data-dimmed='true']")).toHaveCount(0);

  await openComposer(page);
  await page.getByLabel("Source host", { exact: true }).selectOption("host-1");
  await page
    .getByLabel("Destination IPv4", { exact: true })
    .fill("192.168.2.10");
  await page.getByRole("button", { name: "Start ping", exact: true }).click();
  expect(await finishOperation(page)).toBe("completed");

  const slider = page.getByRole("slider", { name: "Known events" });
  const total = Number((await slider.getAttribute("max")) ?? "0");
  expect(total).toBeGreaterThan(10);

  // 1. ARP request link transfer: amber Radio marker, single fixed label, endpoints highlighted, others dimmed.
  const arpStep = await findStepMatching(page, total, async () =>
    (await page.locator('.flow-packet-circle[data-packet-kind="arp-request"]').count()) > 0,
  );
  expect(arpStep).toBeGreaterThan(0);
  const arpMarker = page.locator('.flow-packet-circle[data-packet-kind="arp-request"]');
  await expect(arpMarker).toHaveAttribute("data-packet-icon", "radio");
  await expect(arpMarker).toHaveAttribute("data-packet-animated", "false");
  await expect(arpMarker).toHaveAttribute("data-packet-progress", "0.50");
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveCount(1);
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveText("ARP request");
  await expect(page.getByText("Traffic on this link")).toHaveCount(0);
  await expect(page.locator('[data-device-node][data-highlight="endpoint"]')).toHaveCount(2);
  await expect(page.locator('[data-device-node][data-dimmed="true"]')).toHaveCount(2);

  // Dimmed devices remain selectable without losing simulation state.
  await selectDevice(page, "Host 2");
  await expect(page.locator('[data-device-node="host-2"]')).toHaveAttribute("data-selected", "true");
  await expect(slider).toHaveValue(String(arpStep));

  // 2. Device-only switch forwarding: Network icon + Forwarding label, no phantom link or packet.
  const switchStep = await findStepMatching(
    page,
    total,
    async () =>
      (await page.locator('[data-device-node="switch-1"] [data-device-activity="network"]').count()) > 0,
    arpStep + 1,
  );
  expect(switchStep).toBeGreaterThan(arpStep);
  await expect(
    page.locator('[data-device-node="switch-1"] [data-device-activity="network"]'),
  ).toContainText(/Forwarding|Flooding/);
  await expect(page.locator('[data-device-node="switch-1"]')).toHaveAttribute("data-highlight", "local");
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator('[data-link-state="active"]')).toHaveCount(0);

  // 3. ICMP request link transfer: orange SendHorizontal marker traveling forward.
  const icmpReqStep = await findStepMatching(
    page,
    total,
    async () =>
      (await page.locator('.flow-packet-circle[data-packet-kind="icmp-request"]').count()) > 0,
    switchStep + 1,
  );
  expect(icmpReqStep).toBeGreaterThan(switchStep);
  const reqMarker = page.locator('.flow-packet-circle[data-packet-kind="icmp-request"]');
  await expect(reqMarker).toHaveAttribute("data-packet-icon", "send-horizontal");
  await expect(reqMarker).toHaveAttribute("data-packet-direction", "right");
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveText("ICMP request");

  // 4. Device-only route lookup: Route icon + Route lookup label on router, no phantom packet.
  const routeStep = await findStepMatching(
    page,
    total,
    async () =>
      (await page.locator('[data-device-node="router-1"] [data-device-activity="route"]').count()) > 0,
    icmpReqStep + 1,
  );
  expect(routeStep).toBeGreaterThan(icmpReqStep);
  await expect(
    page.locator('[data-device-node="router-1"] [data-device-activity="route"]'),
  ).toHaveText("Route lookup");
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);

  // 5. ICMP reply link transfer: green Reply marker traveling in reverse direction.
  const icmpReplyStep = await findStepMatching(
    page,
    total,
    async () =>
      (await page.locator('.flow-packet-circle[data-packet-kind="icmp-reply"]').count()) > 0,
    routeStep + 1,
  );
  expect(icmpReplyStep).toBeGreaterThan(routeStep);
  const replyMarker = page.locator('.flow-packet-circle[data-packet-kind="icmp-reply"]');
  await expect(replyMarker).toHaveAttribute("data-packet-icon", "reply");
  await expect(replyMarker).toHaveAttribute("data-packet-direction", "left");
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveText("ICMP reply");

  // 6. Autoplay animates the packet marker; pausing restores stable centered static marker.
  await seekToStep(page, Math.max(0, icmpReqStep - 1));
  await page.getByRole("button", { name: "Play simulation", exact: true }).click();
  await expect(
    page.locator('.flow-packet-circle[data-packet-animated="true"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause simulation", exact: true }).click();
  const pausedMarkers = page.locator(".flow-packet-circle");
  if ((await pausedMarkers.count()) > 0) {
    await expect(pausedMarkers.first()).toHaveAttribute("data-packet-animated", "false");
    await expect(pausedMarkers.first()).toHaveAttribute("data-packet-progress", "0.50");
  }

  // 7. prefers-reduced-motion keeps autoplay markers static and centered.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seekToStep(page, Math.max(0, icmpReqStep - 1));
  await page.getByRole("button", { name: "Play simulation", exact: true }).click();
  await expect(
    page.locator('.flow-packet-circle[data-packet-kind="icmp-request"]'),
  ).toHaveAttribute("data-packet-animated", "false");
  await expect(
    page.locator('.flow-packet-circle[data-packet-kind="icmp-request"]'),
  ).toHaveAttribute("data-packet-progress", "0.50");
  await page.getByRole("button", { name: "Pause simulation", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // 8. Reset returns the canvas cleanly to idle with no lingering highlights or labels.
  await page.getByRole("button", { name: "Reset network state", exact: true }).click();
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator("[data-edge-label='transfer']")).toHaveCount(0);
  await expect(page.locator("[data-device-activity]")).toHaveCount(0);
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);
  await expect(page.locator("[data-device-node][data-dimmed='true']")).toHaveCount(0);
  await expect(page.locator("[data-device-node][data-highlight='none']")).toHaveCount(4);
});

test("smoothly transitions into and out of packet-in-flight steps and honors reduced motion immediately", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await buildRouted(page);

  await openComposer(page);
  await page.getByLabel("Source host", { exact: true }).selectOption("host-1");
  await page
    .getByLabel("Destination IPv4", { exact: true })
    .fill("192.168.2.10");
  await page.getByRole("button", { name: "Start ping", exact: true }).click();
  expect(await finishOperation(page)).toBe("completed");

  const slider = page.getByRole("slider", { name: "Known events" });
  const total = Number((await slider.getAttribute("max")) ?? "0");
  const nextButton = page.getByRole("button", { name: "Next step", exact: true });
  const prevButton = page.getByRole("button", { name: "Previous step", exact: true });

  // Locate the first ARP request link transfer preceded by a local device step.
  const arpStep = await findStepMatching(page, total, async () =>
    (await page.locator('.flow-packet-circle[data-packet-kind="arp-request"]').count()) > 0,
  );
  expect(arpStep).toBeGreaterThan(1);

  // Start on the local step immediately before the packet-in-flight step.
  await seekToStep(page, arpStep - 1);
  await expect(page.locator("[data-device-activity]")).toHaveCount(1);
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  // Observe actual animation starts even if the exit finishes before the next assertion.
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "flow-packet-exit" || event.animationName === "flow-device-activity-exit") {
        document.body.setAttribute("data-observed-" + event.animationName, "true");
      }
    });
  });

  // Transition INTO packet-in-flight via Next: motion styles active, marker centered, no stale activity semantics.
  await nextButton.click();
  const arpMarker = page.locator('.flow-packet-circle[data-packet-kind="arp-request"]');
  await expect(arpMarker).toHaveCount(1);
  await expect(arpMarker).toHaveAttribute("data-packet-progress", "0.50");
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveCount(1);
  await expect(page.locator("[data-device-activity]")).toHaveCount(0);

  const motionStyles = await page.evaluate(() => {
    const packetBody = document.querySelector(".flow-packet-body");
    const transferLabel = document.querySelector(".flow-edge-label-transfer");
    const casing = document.querySelector(".flow-edge-casing.is-active");
    const glow = document.querySelector(".flow-edge-glow.is-active");
    return {
      packetAnimation: packetBody ? getComputedStyle(packetBody).animationName : "none",
      labelAnimation: transferLabel ? getComputedStyle(transferLabel).animationName : "none",
      casingTransition: casing ? getComputedStyle(casing).transitionDuration : "0s",
      glowTransition: glow ? getComputedStyle(glow).transitionDuration : "0s",
    };
  });
  expect(motionStyles.packetAnimation).not.toBe("none");
  expect(motionStyles.labelAnimation).not.toBe("none");
  expect(motionStyles.casingTransition).not.toBe("0s");
  expect(motionStyles.glowTransition).not.toBe("0s");

  // Exiting ghosts settle cleanly without lingering.
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  // Transition OUT OF packet-in-flight via Next: no stale packet/label semantics, clean ghost settlement.
  await nextButton.click();
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator('[data-edge-label="transfer"]')).toHaveCount(0);
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  await expect(page.locator("body")).toHaveAttribute("data-observed-flow-device-activity-exit", "true");
  await expect(page.locator("body")).toHaveAttribute("data-observed-flow-packet-exit", "true");

  // Transition back INTO and OUT OF packet-in-flight via Previous.
  await prevButton.click();
  await expect(arpMarker).toHaveCount(1);
  await expect(arpMarker).toHaveAttribute("data-packet-progress", "0.50");
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  await prevButton.click();
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await expect(page.locator("[data-device-activity]")).toHaveCount(1);
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  // Reduced motion disables enter/exit animations and never mounts exit ghosts.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await nextButton.click();
  await expect(arpMarker).toHaveCount(1);
  await expect(page.locator("[data-flow-transition='exiting']")).toHaveCount(0);

  const reducedStyles = await page.evaluate(() => {
    const packetBody = document.querySelector(".flow-packet-body");
    const transferLabel = document.querySelector(".flow-edge-label-transfer");
    const casing = document.querySelector(".flow-edge-casing.is-active");
    const glow = document.querySelector(".flow-edge-glow.is-active");
    return {
      packetAnimation: packetBody ? getComputedStyle(packetBody).animationName : "",
      labelAnimation: transferLabel ? getComputedStyle(transferLabel).animationName : "",
      casingTransition: casing ? getComputedStyle(casing).transitionDuration : "",
      glowTransition: glow ? getComputedStyle(glow).transitionDuration : "",
    };
  });
  expect(reducedStyles.packetAnimation).toBe("none");
  expect(reducedStyles.labelAnimation).toBe("none");
  expect(reducedStyles.casingTransition).toBe("0s");
  expect(reducedStyles.glowTransition).toBe("0s");

  await nextButton.click();
  expect(await page.locator("[data-flow-transition='exiting']").count()).toBe(0);
  await expect(page.locator(".flow-packet-circle")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
});
