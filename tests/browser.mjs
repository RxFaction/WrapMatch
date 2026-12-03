import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.env.WRAPMATCH_TEST_URL || "http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Find your music match." }).click();
  for (const [i, a] of [
    "Charli xcx",
    "Billie Eilish",
    "Chappell Roan",
    "SZA",
    "Lorde",
  ].entries())
    await page
      .getByRole("textbox", { name: `Artist rank ${i + 1}`, exact: true })
      .fill(a);
  await page
    .getByRole("textbox", { name: "Display name", exact: true })
    .fill("موسيقى");
  assert.equal(
    await page
      .getByRole("textbox", { name: "Display name", exact: true })
      .getAttribute("dir"),
    "auto",
  );
  const country = page.getByRole("combobox", {
    name: "Country (optional)",
    exact: true,
  });
  const region = page.getByRole("combobox", {
    name: "State / province / region (optional)",
    exact: true,
  });
  const city = page.getByRole("textbox", {
    name: "City (optional)",
    exact: true,
  });
  assert.equal(await region.isDisabled(), true);
  assert.equal(await city.isDisabled(), true);
  await country.selectOption("United States");
  await region.selectOption("Oregon");
  await city.fill("Portland");
  await country.selectOption("Canada");
  assert.equal(await region.inputValue(), "");
  assert.equal(await city.inputValue(), "");
  assert.equal(await city.isDisabled(), true);
  assert.equal(await region.locator('option[value="California"]').count(), 0);
  await region.selectOption("Ontario");
  await city.fill("Toronto");
  await country.selectOption("");
  assert.equal(await region.isDisabled(), true);
  assert.equal(await city.inputValue(), "");
  await country.selectOption("United States");
  await region.selectOption("Oregon");
  await city.fill("Portland");
  await region.selectOption("California");
  assert.equal(await city.inputValue(), "");
  await city.fill("<img src=x onerror=alert(1)>");
  await page
    .getByRole("textbox", {
      name: "Instagram handle (optional, without a URL)",
      exact: true,
    })
    .fill("example");
  const consent = page.getByRole("checkbox", {
    name: "I consent to sharing my Instagram handle",
    exact: false,
  });
  assert.equal(await consent.isChecked(), false);
  await consent.check();
  await page.getByText("I confirm I am 18 or older.").click();
  await page
    .getByRole("button", { name: "Save demo profile & find matches" })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Enter a city name" })
    .waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await city.fill("San Jose");
  await page
    .getByRole("button", { name: "Save demo profile & find matches" })
    .click();
  await page.getByRole("heading", { name: "Your kind of people" }).waitFor();
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  assert.match(page.url(), /#manage=[a-f0-9]{64}$/);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({
    path: "test-results/mobile-matches.png",
    fullPage: true,
  });
  await page.reload();
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  // Simulate hostile text in a legacy record to verify React still renders it inertly.
  const payload = '<img src=x onerror="window.__wrapmatchInjected=1">';
  await page.evaluate((payload) => {
    const records = JSON.parse(localStorage.getItem("wrapmatch-demo-v1"));
    records.find((r) => r.id === "demo-alex").profile.city = payload;
    localStorage.setItem("wrapmatch-demo-v1", JSON.stringify(records));
  }, payload);
  await page.reload();
  await page.getByText(payload, { exact: false }).waitFor();
  assert.equal(await page.locator(".match img").count(), 0);
  assert.equal(
    await page.evaluate(() => window.__wrapmatchInjected),
    undefined,
  );
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("wrapmatch-demo-v1"));
    records.find((r) => r.id === "demo-alex").profile.city = "London";
    localStorage.setItem("wrapmatch-demo-v1", JSON.stringify(records));
  });
  await page.getByRole("button", { name: "Edit my profile" }).click();
  assert.equal(await country.inputValue(), "United States");
  assert.equal(await region.inputValue(), "California");
  assert.equal(await city.inputValue(), "San Jose");
  await page
    .getByRole("textbox", { name: "Display name", exact: true })
    .fill("Updated");
  await page
    .getByRole("button", { name: "Save demo profile & find matches" })
    .click();
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Revoke contact sharing", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Contact sharing is off." })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Revoke contact sharing", exact: true })
      .isDisabled(),
    true,
  );
  await page
    .getByRole("button", { name: "Withdraw from matching", exact: true })
    .click();
  await page.getByText("You are withdrawn.", { exact: false }).waitFor();
  await page
    .getByRole("button", { name: "Delete profile", exact: true })
    .click();
  await page.getByRole("button", { name: "Yes, permanently delete" }).click();
  await page.getByRole("button", { name: "Find your music match." }).waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await page.getByRole("button", { name: "Find your music match." }).waitFor();
  assert.equal(await page.locator("header").count(), 1);
  await page.screenshot({
    path: "test-results/desktop-home.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "Dependent country/state dropdowns, reset/persistence, city validation and inert XSS rendering, mobile signup, RTL input, matches, reload, edit, withdrawal, deletion, desktop layout: passed.",
  );
} finally {
  await browser.close();
}
