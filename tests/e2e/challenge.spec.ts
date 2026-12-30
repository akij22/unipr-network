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

test("the learner inspects hints, repairs the unchanged fault and finds the solve after reload", async ({ page, isMobile }) => {
  await page.goto("/");
  await menuAction(page, "Labs");
  await page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ }).click();
  const brief = page.locator(".lab-brief");
  const check = brief.getByRole("button", { name: "Check solution" });
  await expect(check).toBeEnabled();
  const recall = page.getByRole("button", { name: /Lab brief: Missing Default Gateway/i });
  const gateway = page.getByLabel("Default gateway", { exact: true });
  const inspectTopology = async () => {
    await expect(page.locator(".react-flow__node")).toHaveCount(3);
    await expect(page.locator(".react-flow__edge")).toHaveCount(2);
    const ports = page.locator(".port-card > summary");
    const settings = [];
    for (const name of ["Router 1", "Host 2", "Host 1"]) {
      await selectDevice(page, name);
      await expect(ports).toHaveCount(name === "Router 1" ? 2 : 1);
      settings.push({
        name,
        // The inspector lists each port, IPv4 prefix and connected peer port.
        interfaces: await ports.allTextContents(),
        gateway: name === "Router 1" ? null : await gateway.inputValue(),
      });
    }
    await recall.click();
    await expect(brief).toBeVisible();
    return settings;
  };
  const before = await inspectTopology();
  if (isMobile) await check.tap();
  else await check.click();
  await expect(brief).toContainText("Verification failed");
  await brief.getByRole("button", { name: "Show hint" }).click();
  await expect(brief).toContainText("Try both pings");
  await expect(brief).not.toContainText("Compare Host 1");
  await brief.getByRole("button", { name: "Close lab brief" }).click();
  await expect(gateway).toHaveValue("");
  await recall.click();
  await brief.getByRole("button", { name: "Show next hint" }).click();
  await expect(brief).toContainText("Compare Host 1");
  await expect(brief).not.toContainText("Inspect Router 1’s interface");
  await brief.getByRole("button", { name: "Show next hint" }).click();
  await expect(brief).toContainText("Inspect Router 1’s interface");
  await expect(brief.getByRole("button", { name: "Show next hint" })).toHaveCount(0);
  const reveal = brief.getByRole("button", { name: "Show explanation" });
  await reveal.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("dialog[aria-label='Show explanation']")).toHaveCount(0);
  await expect(reveal).toBeFocused();
  await expect(brief).not.toContainText("Host 1 has no default gateway");
  expect(await inspectTopology()).toEqual(before);
  if (isMobile) await reveal.tap();
  else await reveal.press("Enter");
  await page.getByRole("button", { name: "Reveal explanation" }).click();
  await expect(brief).toContainText("Host 1 has no default gateway");
  expect(await inspectTopology()).toEqual(before);
  await check.click();
  await expect(brief).toContainText("Verification failed");
  await brief.getByRole("button", { name: "Close lab brief" }).click();
  await expect(gateway).toHaveValue("");
  await gateway.fill("192.168.1.1");
  await expect(page.locator('.apply-status[data-state="clean"]')).toBeVisible();
  await recall.click();
  await check.click();
  await expect(brief).toContainText("Solved");
  await brief.getByRole("button", { name: "Reset lab" }).click();
  await page.getByRole("button", { name: "Discard edits and reset" }).click();
  await expect(brief.getByRole("button", { name: "Show hint" })).toBeVisible();
  await expect(reveal).toBeVisible();
  await expect(brief).not.toContainText("Verification failed");
  await page.reload();
  await menuAction(page, "Labs");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Missing Default Gateway/ })).toContainText("Solved");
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
