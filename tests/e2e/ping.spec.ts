import { expect, test } from "@playwright/test";
import {
  addDevice,
  buildRouted,
  configureHost,
  finishOperation,
  openComposer,
  selectDevice,
} from "../helpers/ui";
test("runs a routed ping through the real worker and replays history", async ({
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
  await expect(
    page.getByText("Communication complete", { exact: true }),
  ).toBeVisible();
  await page.getByRole("slider", { name: "Known events" }).fill("0");
  await expect(page.getByRole("slider", { name: "Known events" })).toHaveValue(
    "0",
  );
  await page.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(page.getByRole("slider", { name: "Known events" })).toHaveValue(
    "1",
  );
  await page
    .getByRole("slider", { name: "Known events" })
    .fill(
      (await page
        .getByRole("slider", { name: "Known events" })
        .getAttribute("max")) ?? "0",
    );
  await page
    .getByRole("button", { name: "Previous step", exact: true })
    .click();
  await openComposer(page);
  await expect(
    page.getByRole("button", { name: "Start ping", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Jump to latest step", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Start ping", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Close packet composer", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Reset network state", exact: true })
    .click();
  await expect(page.locator("[data-sim-status]")).toHaveAttribute(
    "data-sim-status",
    "idle",
  );
  // Reset clears the operation, so the playback row disappears again.
  await expect(page.locator('[data-simulation-visible="false"]')).toBeAttached();
  await expect(page.getByRole("navigation", { name: "Simulation controls", exact: true })).toHaveCount(0);
});

test("shows address feedback, distinct errors, and quick picks in Ping simulation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-scene-ready="true"]')).toBeVisible();

  await addDevice(page, "host");
  await openComposer(page);

  const dialog = page.getByRole("dialog", { name: "Ping simulation", exact: true });
  await expect(dialog).toBeVisible();

  // Unconfigured manual host shows full-width amber warning with host name and recovery guidance.
  const addressFeedback = dialog.locator(".ping-address-feedback");
  await expect(addressFeedback).toHaveAttribute("data-state", "missing");
  await expect(dialog.getByText("Host 1 has no IPv4 address", { exact: true })).toBeVisible();
  await expect(addressFeedback).toContainText("manual");

  // Invalid destination shows a distinct validation alert.
  await dialog.getByLabel("Destination IPv4", { exact: true }).fill("not-an-ip");
  await dialog.getByRole("button", { name: "Start ping", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Enter a valid IPv4 destination");

  await dialog.getByRole("button", { name: "Close packet composer", exact: true }).click();

  // DHCP host awaiting a lease suggests explicitly requesting DHCP.
  await selectDevice(page, "Host 1");
  await page.getByRole("button", { name: "Automatic (DHCP)", exact: true }).click();
  await expect(page.locator('.apply-status[data-state="clean"]')).toBeVisible();
  await openComposer(page);
  await expect(dialog.locator(".ping-address-feedback")).toHaveAttribute("data-state", "missing");
  await expect(dialog.getByText("Host 1 has no IPv4 address", { exact: true })).toBeVisible();
  await expect(dialog.locator(".ping-address-feedback")).toContainText("DHCP");
  await dialog.getByRole("button", { name: "Close packet composer", exact: true }).click();

  // Configured host shows configured address with check mark, and quick picks populate destination.
  await selectDevice(page, "Host 1");
  await page.getByRole("button", { name: "Manual", exact: true }).click();
  await configureHost(page, "Host 1", "192.168.1.10");
  await addDevice(page, "host");
  await configureHost(page, "Host 2", "255.255.255.254");
  await openComposer(page);

  await expect(dialog.locator(".ping-address-feedback")).toHaveAttribute("data-state", "configured");
  await expect(dialog.locator(".ping-address-feedback")).toContainText("192.168.1.10");
  await expect(dialog.getByText("Host 1 has no IPv4 address", { exact: true })).toHaveCount(0);

  const quickPick = dialog.getByRole("button", { name: /Host 2.*255\.255\.255\.254/ });
  await expect(quickPick).toBeVisible();
  await quickPick.click();
  await expect(quickPick).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Destination IPv4", { exact: true })).toHaveValue("255.255.255.254");
});

test("places ping endpoints in one row on desktop and stacks them on narrow viewports", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator('[data-scene-ready="true"]')).toBeVisible();
  await addDevice(page, "host");
  await openComposer(page);

  const dialog = page.getByRole("dialog", { name: "Ping simulation", exact: true });
  // Wait for the opening transition before comparing geometry across frames.
  const source = dialog.getByLabel("Source host", { exact: true });
  await source.click({ trial: true });
  const sourceBox = await source.boundingBox();
  const destBox = await dialog.getByLabel("Destination IPv4", { exact: true }).boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(destBox).not.toBeNull();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.width).toBeGreaterThanOrEqual(500);
  expect(dialogBox!.width).toBeLessThanOrEqual(530);
  expect(Math.abs(sourceBox!.y - destBox!.y)).toBeLessThanOrEqual(4);
  expect(destBox!.x).toBeGreaterThan(sourceBox!.x + sourceBox!.width);

  // Narrow mobile viewport stacks Source host above Destination IPv4 with no horizontal overflow.
  await page.setViewportSize({ width: 375, height: 667 });
  const narrowSource = await dialog.getByLabel("Source host", { exact: true }).boundingBox();
  const narrowDest = await dialog.getByLabel("Destination IPv4", { exact: true }).boundingBox();
  const narrowDialog = await dialog.boundingBox();
  const submitBox = await dialog.getByRole("button", { name: "Start ping", exact: true }).boundingBox();
  expect(narrowSource).not.toBeNull();
  expect(narrowDest).not.toBeNull();
  expect(narrowDialog).not.toBeNull();
  expect(submitBox).not.toBeNull();
  expect(narrowDest!.y).toBeGreaterThanOrEqual(narrowSource!.y + narrowSource!.height);
  expect(narrowDialog!.x).toBeGreaterThanOrEqual(0);
  expect(narrowDialog!.x + narrowDialog!.width).toBeLessThanOrEqual(375);
  expect(submitBox!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
