import { expect, test, type Page } from "@playwright/test";
import { menuAction, selectDevice } from "../helpers/ui";

async function solve(page: Page) {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ }).click();
  await selectDevice(page, "Host 1");
  await page.getByLabel("Default gateway", { exact: true }).fill("192.168.1.1");
  await expect(page.locator('.apply-status[data-state="clean"]')).toBeVisible();
  await page.getByRole("button", { name: /Lab brief: Missing Default Gateway/ }).click();
  await page.getByRole("button", { name: "Check solution" }).click();
  await expect(page.locator(".lab-brief")).toContainText("Solved");
}

test("a previous solve survives reload without passing a fresh attempt", async ({ page }) => {
  await solve(page);
  await page.reload();
  await menuAction(page, "Labs");
  const card = page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ });
  await expect(card).toContainText("Solved");
  await card.click();
  const status = page.getByRole("button", { name: /Lab brief: Missing Default Gateway/ });
  await expect(status).toHaveAccessibleName(/Solved previously/i);
  await page.getByRole("button", { name: "Check solution" }).click();
  await expect(page.locator(".lab-brief")).toContainText("Verification failed");
  await expect(status).toHaveAccessibleName(/Solved previously/i);
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const help = await page.getByRole("button", { name: "Help", exact: true }).boundingBox();
    expect(help!.x + help!.width, `Help overlaps the lab at ${width}px`).toBeLessThanOrEqual((await status.boundingBox())!.x);
    const badge = status.locator(".topbar-lab-status");
    await expect(badge).toBeInViewport({ ratio: 1 });
    expect((await badge.boundingBox())!.width).toBeGreaterThan(30);
    await expect(page.getByRole("button", { name: "Start simulation" })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("blocked progress writes keep the solve only for this page", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "unipr.solved-challenges.v1") throw new DOMException("Blocked", "SecurityError");
      write.call(this, key, value);
    };
  });
  await solve(page);
  await expect(page.locator(".lab-brief")).toContainText("Progress cannot be saved in this browser");
  await menuAction(page, "Labs");
  await expect(page.getByRole("dialog")).toContainText("Progress cannot be saved");
  await expect(page.getByRole("dialog")).not.toContainText("remembers completed challenges");
  const card = page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ });
  await expect(card).toContainText("Solved");
  await page.reload();
  await menuAction(page, "Labs");
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("Solved");
});

test("corrupt progress is preserved when a learner completes a challenge", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("unipr.solved-challenges.v1", "{");
  });
  await solve(page);
  expect(await page.evaluate(() => localStorage.getItem("unipr.solved-challenges.v1"))).toBe("{");
});

test("the browser progress record contains only verified IDs", async ({ page }) => {
  await solve(page);
  await page.getByRole("button", { name: "Check solution" }).click();
  await expect(page.locator(".lab-brief")).toContainText("Solved");
  expect(await page.evaluate(() => localStorage.getItem("unipr.solved-challenges.v1")))
    .toBe('["missing-default-gateway"]');
});

test("checks a repair when browser storage is unavailable to both page and worker", async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["localStorage", "indexedDB"]) {
      Object.defineProperty(window, key, {
        get() { throw new DOMException("Storage blocked", "SecurityError"); },
      });
    }
  });
  // Page init scripts do not run in dedicated workers.
  let intercepted = false;
  await page.route("**/simulation.worker.ts*", async (route) => {
    const response = await route.fetch();
    const blockStorage = `Object.defineProperty(self, "indexedDB", {
      get() { throw new DOMException("Storage blocked", "SecurityError"); }
    });`;
    intercepted = true;
    await route.fulfill({ response, body: blockStorage + "\n" + await response.text() });
  });
  await solve(page);
  expect(intercepted).toBe(true);
  await expect(page.locator(".lab-brief")).toContainText("Progress cannot be saved");
});
