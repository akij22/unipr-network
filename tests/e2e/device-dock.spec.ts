import { expect, test } from "@playwright/test";
import { addDevice, menuAction, selectDevice } from "../helpers/ui";

const kinds = [
  { kind: "host", name: "Host 1" },
  { kind: "router", name: "Router 1" },
  { kind: "switch", name: "Switch 1" },
  { kind: "bridge", name: "Bridge 1" },
  { kind: "hub", name: "Hub 1" },
];

test("places every device from the sidebar without a floating add button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator(".device-rail")).toBeVisible();
  await expect(page.locator(".device-dock-toggle")).toHaveCount(0);
  for (const { kind, name } of kinds) {
    await page.getByRole("button", { name: `Add ${kind}`, exact: true }).click();
    await expect(page.getByRole("group", { name, exact: true })).toBeAttached();
  }
});

test("fits all device choices and a close action on a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const catalog = page.getByRole("region", { name: "Device catalog" });
  await expect(catalog).toBeHidden();
  await menuAction(page, "Add device");
  for (const { kind } of kinds) {
    const target = catalog.getByRole("button", { name: `Add ${kind}`, exact: true });
    await expect(target).toBeInViewport({ ratio: 1 });
    await expect(target.locator(".device-rail-summary")).toBeVisible();
    await expect(target.locator(".device-rail-meta")).not.toHaveAttribute("aria-hidden", "true");
    const describedBy = await target.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const box = await target.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  const catalogBox = await catalog.boundingBox();
  const statusBox = await page.locator(".terminal-status").boundingBox();
  // Anchored as a bottom sheet flush above the terminal status bar, within thumb reach.
  expect(Math.abs(catalogBox!.y + catalogBox!.height - statusBox!.y)).toBeLessThanOrEqual(2);
  await expect(page.locator(".device-preview")).toHaveCount(0);
  await catalog.getByText("Close").click();
  await expect(catalog).toBeHidden();
  await expect(page.getByRole("button", { name: "Topology", exact: true })).toBeFocused();
});

test("shows a foreground preview card with description on desktop hover and keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const rail = page.locator(".device-rail");
  await expect(rail).toBeVisible();

  // While the first-run WorkspaceTour is open, hovering the rail stays calm and does not cover the tour.
  const hostButton = rail.getByRole("button", { name: "Add host", exact: true });
  const hostIdleBox = await hostButton.boundingBox();
  await hostButton.hover();
  await page.waitForTimeout(200);
  await expect(page.locator(".workspace-tour")).toBeVisible();
  await expect(page.locator(".device-preview")).toHaveCount(0);
  const hostTourHoverBox = await hostButton.boundingBox();
  expect(Math.abs(hostTourHoverBox!.width - hostIdleBox!.width)).toBeLessThanOrEqual(1);

  // Dismissing the tour enables the anchored description card cleanly.
  await page.getByRole("button", { name: "Skip tour", exact: true }).click();
  await expect(page.locator(".workspace-tour")).toHaveCount(0);

  const routerButton = rail.getByRole("button", { name: "Add router", exact: true });
  const idleBox = await routerButton.boundingBox();
  await routerButton.hover();

  const preview = page.locator('[data-device-preview="router"]');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveRole("tooltip");
  await expect(preview).toContainText("Router");
  await expect(preview).toContainText("L3 · Boundary");
  await expect(preview).toContainText("2 ports · eth0–eth1");
  await expect(preview).toContainText("longest-prefix match");
  // Screen-reader tooltip text is punctuated with action hint, and every badge/tag meets the 11px floor.
  await expect(preview.locator(".sr-only")).toContainText(
    "Capabilities: Routing, DHCP server, ICMP NAT/PAT. Click to add to canvas.",
  );
  // Active foreground item stays at full opacity (1), never dimmed by sibling rules.
  const routerOpacity = await routerButton.evaluate((el) => getComputedStyle(el).opacity);
  expect(routerOpacity).toBe("1");
  const minFontSize = await preview.evaluate((root) => {
    const els = root.querySelectorAll(".device-preview-layer, .device-preview-tag, .device-preview-ports, .device-preview-hint");
    return Math.min(...Array.from(els).map((el) => parseFloat(getComputedStyle(el).fontSize)));
  });
  expect(minFontSize).toBeGreaterThanOrEqual(11);

  // Wait for the in-rail magnification transition to settle and verify the
  // hovered component enlarges on the vertical sidebar without overlapping the description card.
  await expect
    .poll(async () => (await routerButton.boundingBox())!.width)
    .toBeGreaterThan(idleBox!.width * 1.15);
  const hoveredBox = await routerButton.boundingBox();
  const previewBox = await preview.boundingBox();
  expect(hoveredBox!.height).toBeGreaterThan(idleBox!.height * 1.15);
  expect(previewBox!.x).toBeGreaterThan(hoveredBox!.x + hoveredBox!.width);

  // Moving to another device updates the shared preview without flicker.
  const switchButton = rail.getByRole("button", { name: "Add switch", exact: true });
  await switchButton.hover();
  const switchPreview = page.locator('[data-device-preview="switch"]');
  await expect(switchPreview).toBeVisible();
  await expect(switchPreview).toContainText("L2 · Switching");
  await expect(switchPreview).toContainText("MAC learning");

  // Moving onto the canvas dismisses the preview.
  await page.mouse.move(720, 450);
  await expect(page.locator(".device-preview")).toHaveCount(0);

  // Keyboard focus opens the preview and Escape dismisses it.
  await page.keyboard.press("Tab");
  const hubButton = rail.getByRole("button", { name: "Add hub", exact: true });
  await hubButton.focus();
  const hubPreview = page.locator('[data-device-preview="hub"]');
  await expect(hubPreview).toBeVisible();
  await expect(hubPreview).toContainText("L1 · Repeating");
  await page.keyboard.press("Escape");
  await expect(page.locator(".device-preview")).toHaveCount(0);

  // Clicking places the device and keeps the preview dismissed.
  await hubButton.click();
  await expect(page.locator(".device-preview")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Hub 1", exact: true })).toBeAttached();
});

test("keeps rail, magnified Hub, and preview clear of Highlight networks at 1280x540", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 540 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip tour", exact: true }).click();

  const rail = page.locator(".device-rail");
  const toggle = page.locator(".networks-canvas-toggle");
  const hubButton = rail.getByRole("button", { name: "Add hub", exact: true });
  await hubButton.hover();

  const hubPreview = page.locator('[data-device-preview="hub"]');
  await expect(hubPreview).toBeVisible();

  const railBox = await rail.boundingBox();
  const hubBox = await hubButton.boundingBox();
  const toggleBox = await toggle.boundingBox();
  const previewBox = await hubPreview.boundingBox();

  // Highlight networks aligns flush with the left rail column, stays clear below the magnified Hub, and preview clamps strictly above it.
  expect(Math.abs(toggleBox!.x - railBox!.x)).toBeLessThanOrEqual(2);
  expect(hubBox!.y + hubBox!.height).toBeLessThan(toggleBox!.y);
  expect(previewBox!.x).toBeGreaterThanOrEqual(railBox!.x + railBox!.width);
  await expect
    .poll(async () => {
      const box = await hubPreview.boundingBox();
      return box!.y + box!.height;
    })
    .toBeLessThanOrEqual(toggleBox!.y - 12);
});

test("fits all device choices in a 2-column bottom sheet on short landscape mobile", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await menuAction(page, "Add device");
  const catalog = page.getByRole("region", { name: "Device catalog" });
  await expect(catalog).toBeVisible();
  for (const { kind } of kinds) {
    const target = catalog.getByRole("button", { name: `Add ${kind}`, exact: true });
    await expect(target).toBeInViewport({ ratio: 1 });
    const summary = target.locator(".device-rail-summary");
    await expect(summary).toBeVisible();
    const overflows = await summary.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(overflows).toBe(false);
  }
  const catalogBox = await catalog.boundingBox();
  const statusBox = await page.locator(".terminal-status").boundingBox();
  expect(Math.abs(catalogBox!.y + catalogBox!.height - statusBox!.y)).toBeLessThanOrEqual(2);
  const hubBox = await catalog.getByRole("button", { name: "Add hub", exact: true }).boundingBox();
  const closeBox = await catalog.getByRole("button", { name: "Close", exact: true }).boundingBox();
  // Close shares the third row with Hub to eliminate the orphan grid slot.
  expect(Math.abs(hubBox!.y - closeBox!.y)).toBeLessThan(8);
  // Highlight networks toggle hides while the landscape bottom sheet is open so it is never sliced behind the sheet.
  const toggleOpacity = await page.locator(".networks-canvas-toggle").evaluate((el) => getComputedStyle(el).opacity);
  expect(toggleOpacity).toBe("0");
  await expect(page.locator(".device-preview")).toHaveCount(0);
});

test("opens the inspector only after explicit canvas selection", async ({ page, isMobile }) => {
  await page.goto("/");
  const close = page.getByRole("button", { name: "Close inspector", exact: true });
  await addDevice(page, "host");
  await expect(close).toBeHidden();
  const node = page.getByRole("group", { name: "Host 1", exact: true });
  if (isMobile) await node.tap();
  else await node.click();
  await expect(page.getByRole("heading", { name: "Host 1", exact: true })).toBeVisible();

  // Topology insertion also clears a previously opened device inspector.
  await addDevice(page, "switch");
  await expect(close).toBeHidden();
  await expect(page.locator("[data-device-node]")).toHaveCount(2);
  await selectDevice(page, "Host 1");
  await close.click();
  await expect(close).toBeHidden();

  await addDevice(page, "router");
  await expect(close).toBeHidden();
  await expect(page.locator("[data-device-node]")).toHaveCount(3);
  // Enter is the keyboard alternative to clicking or tapping a device.
  await selectDevice(page, "Router 1");
  await expect(page.getByRole("heading", { name: "Router 1", exact: true })).toBeVisible();
});
