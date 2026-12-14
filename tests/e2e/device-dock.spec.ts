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
    const box = await target.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await catalog.getByText("Close").click();
  await expect(catalog).toBeHidden();
  await expect(page.getByRole("button", { name: "Topology", exact: true })).toBeFocused();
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
