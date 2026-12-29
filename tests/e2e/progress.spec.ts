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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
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
