import { expect, test } from "@playwright/test";
import { addDevice, selectDevice } from "../helpers/ui";

test("walks through a first network and remembers completion or skip", async ({ page }) => {
  await page.goto("/");
  const tour = page.getByRole("region", { name: "Workspace tour" });
  await expect(tour).toContainText("Add two hosts");
  await tour.getByText("Next", { exact: true }).click();
  await expect(tour).toContainText("Connect their ports");
  await page.getByRole("button", { name: "Topology", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Resume tour" }).click();
  await expect(tour).toContainText("Connect their ports");
  await tour.getByText("Back", { exact: true }).click();
  for (let i = 0; i < 3; i++) await tour.getByText("Next", { exact: true }).click();
  await tour.getByText("Finish").click();
  await page.reload();
  await expect(page.locator(".topbar")).toBeVisible();
  await expect(tour).toBeHidden();
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByRole("button", { name: "Workspace tour" }).click();
  await expect(tour).toContainText("Add two hosts");
  await page.evaluate(() => localStorage.clear());
  await tour.getByText("Skip tour").click();
  await page.reload();
  await expect(page.locator(".topbar")).toBeVisible();
  await expect(tour).toBeHidden();
});

test("supports quick placement, phone settings and contextual tips", async ({ page }) => {
  await page.goto("/");
  if (await page.locator(".device-rail").isVisible()) {
    await page.locator(".device-rail").getByText("Host").click();
  } else {
    await addDevice(page, "host");
  }
  await selectDevice(page, "Host 1");
  await expect(page.locator(".workspace-tour")).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Expand", exact: true }).click();
  await expect(page.getByLabel("IPv4 address", { exact: true })).toBeInViewport();
  await page.getByText("How to configure this host").click();
  await page.getByText("Next tip").click();
  await expect(page.locator(".guide")).toContainText("The prefix");
  await page.getByRole("button", { name: "Shrink", exact: true }).click();
});

test("empty canvas starter launches Switched LAN and runs the suggested ping", async ({ page }) => {
  await page.goto("/");
  const starter = page.getByRole("region", { name: "Get started" });
  await expect(starter).toBeVisible();
  await starter.getByRole("button", { name: "Try Switched LAN" }).click();

  await expect(page.locator(".workspace-tour")).toBeHidden();
  await expect(page.getByRole("region", { name: "Switched LAN lab brief" })).toBeVisible();
  await expect(page.locator(".react-flow__node")).toHaveCount(3);

  await page.getByRole("button", { name: "Run suggested ping" }).click();
  await expect(page.getByRole("button", { name: "Next step" })).toBeFocused();
  await expect(page.locator(".canvas-app")).toHaveAttribute("data-simulation-visible", "true");
});

test("workspace tour tracks progress and auto-advances when two hosts are added", async ({ page }) => {
  await page.goto("/");
  const tour = page.getByRole("region", { name: "Workspace tour" });
  await expect(tour).toContainText("0 / 2 hosts");

  if (await page.locator(".device-rail").isVisible()) {
    const addHost = page.locator(".device-rail").getByRole("button", { name: "Add host", exact: true });
    await addHost.click();
    await expect(tour).toBeVisible();
    await expect(tour).toContainText("1 / 2 hosts");
    await addHost.click();
  } else {
    await addDevice(page, "host");
    await page.getByRole("button", { name: "Resume tour" }).click();
    await expect(tour).toContainText("1 / 2 hosts");
    await addDevice(page, "host");
    await page.getByRole("button", { name: "Resume tour" }).click();
  }

  await expect(tour).toBeVisible();
  await expect(tour).toContainText("Connect their ports");
});

test("ping composer offers recovery actions on an empty topology", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-simulation-trigger="topbar"]').click();
  const dialog = page.getByRole("dialog", { name: "Ping simulation" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Try Switched LAN" })).toBeVisible();
  await dialog.getByRole("button", { name: "Add a host" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
});

test("empty canvas starter scrubs all 4 protocol frames and updates headers and MAC table", async ({ page }) => {
  await page.goto("/");
  const starter = page.getByRole("region", { name: "Get started" });
  await expect(starter).toContainText("dst ff:ff:ff:ff:ff:ff");
  await expect(starter).toContainText("p1→:01");

  await starter.getByRole("button", { name: "2. Reply" }).click();
  await expect(starter).toContainText("dst 02:00:00:00:00:01");
  await expect(starter).toContainText("p2→:02");

  await starter.getByRole("button", { name: "3. Echo" }).click();
  await expect(starter).toContainText("Echo Request");

  await starter.getByRole("button", { name: "4. Reply" }).click();
  await expect(starter).toContainText("Echo Reply");
});

test("empty canvas starter can be dismissed with the close button", async ({ page }) => {
  await page.goto("/");
  const starter = page.getByRole("region", { name: "Get started" });
  await expect(starter).toBeVisible();
  await starter.getByRole("button", { name: "Dismiss starter" }).click();
  await expect(starter).toBeHidden();
  const compact = page.getByRole("region", { name: "Empty canvas actions" });
  await expect(compact).toBeVisible();
  await expect(compact.getByRole("button", { name: "Open Lab Library" })).toBeFocused();
});

for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`empty canvas onboarding fits without horizontal overflow at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Get started" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
