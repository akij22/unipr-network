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
