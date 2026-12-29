import { expect, test } from "@playwright/test";
import { addDevice, finishOperation, menuAction, openComposer, selectDevice } from "../helpers/ui";

test("the library returns keyboard focus to File on Escape", async ({ page }) => {
  await page.goto("/");
  const file = page.getByRole("button", { name: "File", exact: true });
  await file.press("Enter");
  await page.getByRole("button", { name: "Labs", exact: true }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Switched LAN");
  await expect(dialog).toContainText("ARP");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(file).toBeFocused();
});

test("cancel keeps the topology and saving continues into a fresh lab", async ({ page }) => {
  await page.goto("/");
  await addDevice(page, "host");
  const dialog = page.getByRole("dialog");
  await menuAction(page, "Labs");
  const open = dialog.getByRole("button", { name: /Switched LAN/i });
  await open.click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(open).toBeVisible();
  await open.click();
  await dialog.getByRole("button", { name: /Save/ }).click();
  await page.getByLabel("Network name", { exact: true }).fill("Before the LAN");
  await dialog.getByRole("button", { name: "Save configuration", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reset lab" })).toBeVisible();
  await menuAction(page, "My networks");
  await dialog.getByRole("button", { name: "Open Before the LAN" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Reset lab" })).toBeHidden();
});

for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`the brief stays reachable at ${width}×${height}`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await menuAction(page, "Labs");
    const open = page.getByRole("dialog").getByRole("button", { name: /Switched LAN/i });
    await expect(open).toBeInViewport();
    if (isMobile) {
      expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await open.tap();
    } else {
      await open.click();
    }
    const reset = page.getByRole("button", { name: "Reset lab", exact: true });
    await expect(reset).toBeVisible();
    await reset.scrollIntoViewIfNeeded();
    await expect(reset).toBeInViewport();
    await expect(page.locator(".react-flow__node").first()).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("the suggested ping teaches the switch both host ports", async ({ page }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Switched LAN/i }).click();
  await expect(page.getByText(/Select Host 1 as the source/)).toContainText("192.168.1.20");
  await openComposer(page);
  await page.getByLabel("Source host", { exact: true }).selectOption("host-1");
  await page.getByLabel("Destination IPv4", { exact: true }).fill("192.168.1.20");
  await page.getByRole("button", { name: "Start ping", exact: true }).click();
  expect(await finishOperation(page)).toBe("completed");
  await selectDevice(page, "Switch 1");
  await page.getByRole("button", { name: "Tables", exact: true }).click();
  for (const n of [1, 2]) {
    const row = page.locator(".state-entries > div").filter({ hasText: `02:00:00:00:00:0${n}` });
    await expect(row).toContainText(`p${n}`);
  }
  await page.getByRole("button", { name: /^Lab brief: Switched LAN$/i }).click();
  await expect(page.getByRole("button", { name: "Reset lab" })).toBeVisible();
  const inspector = page.getByRole("navigation", { name: "Device inspection" });
  await expect(inspector).toBeHidden();
  await page.getByRole("group", { name: "Switch 1", exact: true }).click();
  await expect(inspector).toBeVisible();
});

test("resetting a modified lab requires confirmation", async ({ page }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Switched LAN/i }).click();
  await selectDevice(page, "Host 1");
  await page.getByLabel("IPv4 address", { exact: true }).fill("192.168.1.44");
  await expect(page.locator('.apply-status[data-state="clean"]')).toBeVisible();
  await page.getByRole("button", { name: "Lab brief: Switched LAN" }).click();
  const reset = page.getByRole("button", { name: "Reset lab", exact: true });
  await reset.click();
  const dialog = page.getByRole("dialog", { name: "Reset lab" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(reset).toBeFocused();
  const host = page.getByRole("group", { name: "Host 1", exact: true });
  await expect(host).toContainText("192.168.1.44");
  await reset.click();
  await dialog.getByRole("button", { name: "Discard edits and reset" }).click();
  await expect(host).toContainText("192.168.1.10");
  await expect(dialog).toBeHidden();
});

test("a failed save cannot continue into a replacement lab", async ({ page }) => {
  await page.goto("/");
  await addDevice(page, "host");
  await menuAction(page, "Save network");
  await page.getByLabel("Network name", { exact: true }).fill("Existing network");
  await page.getByRole("button", { name: "Save configuration", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await addDevice(page, "router");
  await menuAction(page, "Labs");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Switched LAN/i }).click();
  await dialog.getByRole("button", { name: "Save network" }).click();
  await page.getByLabel("Network name", { exact: true }).fill("Existing network");
  await dialog.getByRole("button", { name: "Save configuration", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("group", { name: "Router 1", exact: true })).toBeVisible();
  await menuAction(page, "Save network");
  await page.getByLabel("Network name", { exact: true }).fill("Personal router");
  await dialog.getByRole("button", { name: "Save configuration", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("group", { name: "Router 1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Lab brief:/ })).toHaveCount(0);
});
