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
  page.setDefaultTimeout(10000);
  let failMatches = true,
    profile;
  const calls = [];
  // Fulfill every service request locally. Never send a test profile to the real project.
  await page.route("**/*.supabase.co/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers":
            "content-type,apikey,x-management-token",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
      });
    const body = req.postDataJSON();
    calls.push(body.action);
    if (body.action === "create") {
      profile = body.profile;
      return route.fulfill({
        status: 200,
        json: { profile, token: "c".repeat(64) },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
    if (body.action === "read")
      return route.fulfill({
        status: 200,
        json: { profile },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (body.action === "matches")
      return route.fulfill({
        status: failMatches ? 503 : 200,
        json: failMatches
          ? { error: "Postgres backend API error detail must stay private" }
          : { matches: [] },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    return route.fulfill({
      status: 503,
      json: { error: "Service error" },
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto(
    process.env.WRAPMATCH_PRODUCTION_URL || "http://127.0.0.1:5181",
  );
  // An unconfigured production build must stop here rather than offering sample persistence.
  const cta = page.getByRole("button", {
    name: "Find your music match.",
    exact: true,
  });
  if (await cta.isDisabled()) {
    await page
      .getByRole("alert")
      .filter({ hasText: "temporarily unavailable" })
      .waitFor();
    assert.equal(calls.length, 0);
    console.log(
      "Unconfigured production build fails closed without service requests or sample data.",
    );
  } else {
    await page
      .getByRole("button", { name: "Enter my results manually", exact: true })
      .click();
    for (const [i, a] of ["A", "B", "C", "D", "E"].entries())
      await page
        .getByRole("textbox", { name: `Artist rank ${i + 1}`, exact: true })
        .fill(a);
    await page
      .getByRole("button", { name: "Continue to my profile", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Display name", exact: true })
      .fill("Browser check");
    await page
      .getByRole("checkbox", {
        name: "I confirm I am 18 or older.",
        exact: true,
      })
      .check();
    await page
      .getByRole("checkbox", {
        name: "I choose to take part in music matching.",
        exact: false,
      })
      .check();
    await page
      .getByRole("button", { name: "Save & find matches", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: "Your matches couldn’t load.",
        exact: true,
      })
      .waitFor();
    assert.equal(
      await page
        .getByRole("heading", { name: "No close matches yet.", exact: true })
        .count(),
      0,
    );
    assert(
      !/Postgres|backend|\bAPI\b|demo|sample data/.test(
        await page.locator("body").innerText(),
      ),
    );
    await page
      .getByRole("button", { name: "Copy private link", exact: true })
      .waitFor();
    await page.screenshot({
      path: "test-results/service-error-390.png",
      fullPage: true,
    });
    failMatches = false;
    await page
      .locator(".empty-state")
      .getByRole("button", { name: "Refresh matches", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "No close matches yet.", exact: true })
      .waitFor();
    assert.deepEqual(calls, ["create", "matches", "matches"]);
    console.log(
      "Production build uses service requests, retains the private link after a match failure, masks technical errors, and recovers to an honest empty state. No requests forwarded to live Supabase.",
    );
  }
} finally {
  await browser.close();
}
