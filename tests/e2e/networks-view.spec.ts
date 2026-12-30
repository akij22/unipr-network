import { expect, test } from "@playwright/test";
import { buildRouted } from "../helpers/ui";

test("highlights networks and boundary router ports on the canvas", async ({
  page, isMobile,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-scene-ready="true"]')).toBeVisible();

  // Off by default
  const toggle = page.locator('[data-networks-trigger="canvas"]');
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-networks-overlay="active"]')).toHaveCount(0);

  // Build two LANs (192.168.1.0/24 and 192.168.2.0/24) separated by Router 1
  await buildRouted(page);
  if (isMobile) {
    await page.getByRole("button", { name: "Close inspector", exact: true }).click();
  }

  // Topbar count updates to 2 networks
  await expect(toggle.locator(".networks-count-pill")).toHaveText("2");

  // Toggle canvas highlight ON
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const overlay = page.locator('[data-networks-overlay="active"]');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator("text", { hasText: "192.168.1.0/24" })).toBeVisible();
  await expect(overlay.locator("text", { hasText: "192.168.2.0/24" })).toBeVisible();
  await expect(overlay.locator("text", { hasText: "eth0" })).toBeVisible();
  await expect(overlay.locator("text", { hasText: "eth1" })).toBeVisible();

  // No bottom summary box is rendered
  await expect(page.locator(".net-split-dock")).toHaveCount(0);

  // Toggle canvas highlight OFF
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-networks-overlay="active"]')).toHaveCount(0);
});
