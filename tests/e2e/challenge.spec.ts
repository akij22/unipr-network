import { expect, test } from "@playwright/test";
import { finishOperation, menuAction, openComposer, selectDevice } from "../helpers/ui";

test("the empty canvas offers six presets and a beginner challenge", async ({ page, isMobile }) => {
  await page.goto("/");
  const shortcut = page.getByRole("button", { name: "Open Lab Library", exact: true });
  await expect(shortcut).toBeInViewport();
  if (isMobile) await shortcut.tap();
  else await shortcut.press("Enter");
  const library = page.getByRole("dialog", { name: "Lab Library" });
  await expect(library.getByRole("heading", { name: "Presets" })).toBeVisible();
  await expect(library.getByRole("button", { name: /Preset/ })).toHaveCount(6);
  await expect(library.getByRole("heading", { name: "Challenges" })).toBeVisible();
  const challenge = library.getByRole("button", { name: /Missing Default Gateway/ });
  await expect(challenge).toContainText("Beginner");
  await challenge.click();
  await expect(library).toBeHidden();
  await expect(shortcut).toBeHidden();
  await expect(page.getByRole("button", { name: "Check solution" })).toBeVisible();
});

test("checking the broken challenge leaves the live simulator idle", async ({ page }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ }).click();
  const check = page.getByRole("button", { name: "Check solution" });
  await check.click();
  await expect(page.locator(".lab-brief")).toContainText(/Ping to 192\.168\.2\.10 failed/i);
  await expect(check).toBeEnabled();
  await expect(page.locator("[data-sim-status]")).toHaveAttribute("data-sim-status", "idle");
  await expect(page.getByRole("navigation", { name: "Simulation controls" })).toHaveCount(0);
});

test("only an explicit check solves the repaired challenge at a historical step", async ({ page }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ }).click();
  await selectDevice(page, "Host 1");
  await page.getByLabel("Default gateway", { exact: true }).fill("192.168.1.1");
  await expect(page.locator('.apply-status[data-state="clean"]')).toBeVisible();
  await openComposer(page);
  await page.getByLabel("Source host", { exact: true }).selectOption("host-1");
  await page.getByLabel("Destination IPv4", { exact: true }).fill("192.168.2.10");
  await page.getByRole("button", { name: "Start ping", exact: true }).click();
  expect(await finishOperation(page)).toBe("completed");
  const slider = page.getByRole("slider", { name: "Known events" });
  await slider.fill("1");
  await expect(slider).toHaveValue("1");
  const frontier = await slider.getAttribute("max");
  await page.getByRole("button", { name: /Lab brief: Missing Default Gateway/i }).click();
  const brief = page.locator(".lab-brief");
  await expect(brief).not.toContainText("Solved");
  await brief.getByRole("button", { name: "Check solution" }).click();
  await expect(brief).toContainText("Solved");
  await expect(slider).toHaveValue("1");
  await expect(slider).toHaveAttribute("max", frontier!);
  await page.getByRole("button", { name: "Next step", exact: true }).click();
  await expect(slider).toHaveValue("2");
});

test("hints survive inspection and an explanation never applies the repair", async ({ page }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ }).click();
  const brief = page.locator(".lab-brief");
  await brief.getByRole("button", { name: "Show hint" }).click();
  await expect(brief).toContainText("Try both pings");
  await expect(brief).not.toContainText("Compare Host 1");
  await selectDevice(page, "Host 1");
  await page.getByRole("button", { name: /Lab brief: Missing Default Gateway/i }).click();
  await brief.getByRole("button", { name: "Show next hint" }).click();
  await expect(brief).toContainText("Compare Host 1");
  const reveal = brief.getByRole("button", { name: "Show explanation" });
  await reveal.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(brief).not.toContainText("Host 1 has no default gateway");
  await reveal.click();
  await page.getByRole("button", { name: "Reveal explanation" }).click();
  await expect(brief).toContainText("Host 1 has no default gateway");
  await brief.getByRole("button", { name: "Check solution" }).click();
  await expect(brief).toContainText("Verification failed");
  await brief.getByRole("button", { name: "Reset lab" }).click();
  await expect(brief.getByRole("button", { name: "Show hint" })).toBeVisible();
  await expect(reveal).toBeVisible();
  await expect(brief).not.toContainText("Verification failed");
});

test("every challenge opens with a fault and keeps its explanation behind confirmation", async ({ page }) => {
  await page.goto("/");
  for (const [title, difficulty] of [
    ["Missing Default Gateway", "Beginner"],
    ["Subnet Mask Mismatch", "Beginner"],
    ["Missing Return Route", "Intermediate"],
    ["Ethernet Switching Loop", "Intermediate"],
    ["Broken DHCP Configuration", "Intermediate"],
    ["NAT Boundary Misconfiguration", "Advanced"],
  ]) {
    await test.step(title, async () => {
      await menuAction(page, "Labs");
      const library = page.getByRole("dialog", { name: "Lab Library" });
      const card = library.getByRole("button").filter({ hasText: title });
      await expect(card).toContainText(difficulty);
      await card.click();
      const brief = page.getByRole("region", { name: title + " lab brief" });
      await expect(brief.getByRole("heading", { name: "Objective" })).toBeVisible();
      await brief.getByRole("button", { name: "Check solution" }).click();
      await expect(brief).toContainText(/Verification failed|Topology requirement not met/);
      await expect(brief.getByRole("button", { name: "Show hint", exact: true })).toBeVisible();
      await brief.getByRole("button", { name: "Show explanation" }).click();
      const dialog = page.getByRole("dialog", { name: "Show explanation" });
      await dialog.getByRole("button", { name: "Reveal explanation" }).click();
      await expect(dialog).toBeHidden();
      await expect(brief.getByRole("button", { name: "Show explanation" })).toHaveCount(0);
    });
  }
});
