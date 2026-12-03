import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
mkdirSync("test-results", { recursive: true });
const base = process.env.WRAPMATCH_TEST_URL || "http://127.0.0.1:5180";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const artistNames = [
  "Charli xcx",
  "Billie Eilish",
  "Chappell Roan",
  "SZA",
  "Lorde",
];
const forbidden =
  /\b(?:MVP|prototype|beta|demo|seed data|mock data|OCR|Tesseract|backend|API|tokens?|hashes|deployment|environment variables|TODO)\b/i;
const assertLayout = async (page) => {
  const overflow = await page.evaluate(() => ({
    viewport: innerWidth,
    scroll: document.documentElement.scrollWidth,
    offenders: [...document.querySelectorAll("body *")]
      .filter((n) => {
        const r = n.getBoundingClientRect();
        return r.right > innerWidth + 1 && r.width > 0;
      })
      .slice(0, 12)
      .map((n) => ({
        tag: n.tagName,
        class: n.className?.baseVal ?? n.className,
        right: n.getBoundingClientRect().right,
        width: n.getBoundingClientRect().width,
      })),
  }));
  if (overflow.scroll > overflow.viewport) {
    await page.screenshot({
      path: `test-results/overflow-${overflow.viewport}.png`,
      fullPage: true,
    });
    assert.fail(JSON.stringify(overflow));
  }
  const small = await page
    .locator("button:visible:not(:disabled), a:visible, summary:visible")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => {
          const r = n.getBoundingClientRect();
          return (
            r.y >= 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5)
          );
        })
        .map((n) => ({
          text: n.textContent?.trim(),
          width: n.getBoundingClientRect().width,
          height: n.getBoundingClientRect().height,
        })),
    );
  assert.deepEqual(small, [], "touch targets below 44px");
  const body = await page.locator("body").innerText();
  assert.equal(
    forbidden.test(body),
    false,
    "technical/development copy in public flow",
  );
};
try {
  for (const width of [360, 390, 430, 768, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width > 700 ? 1000 : 844 },
      reducedMotion: "reduce",
    });
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    await assertLayout(page);
    await page.screenshot({
      path: `test-results/landing-${width}.png`,
      fullPage: true,
    });
    await page.close();
  }
  console.log(
    "Landing: 360, 390, 430, 768, 1440px, touch targets and copy passed.",
  );
  const responsive = async (page, label) => {
    for (const width of [360, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: width > 700 ? 1000 : 844 });
      await assertLayout(page);
      if (width === 360 || width === 1440)
        await page.screenshot({
          path: `test-results/${label}-${width}.png`,
          fullPage: true,
        });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["clipboard-read", "clipboard-write"],
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*.supabase.co/**", (route) => {
    errors.push("Preview attempted a live request");
    return route.abort();
  });
  await page.goto(base);
  await page
    .getByRole("button", { name: "Find your music match.", exact: true })
    .waitFor();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .locator(".skip-link")
      .evaluate((n) => n === document.activeElement),
    true,
  );
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).hash, "");
  await page
    .getByRole("button", { name: "Find your music match.", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Bring your music.", exact: true })
    .waitFor();
  await assertLayout(page);
  await page.screenshot({ path: "test-results/add-390.png", fullPage: true });
  await responsive(page, "add");
  await page
    .getByRole("button", { name: "Enter my results", exact: true })
    .click();
  const fillArtists = async (names) => {
    for (const [i, name] of names.entries())
      await page
        .getByRole("textbox", { name: `Artist rank ${i + 1}`, exact: true })
        .fill(name);
  };
  await fillArtists(artistNames);
  await page
    .getByRole("button", { name: "Move artist 2 up", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 1", exact: true })
      .inputValue(),
    "Billie Eilish",
  );
  await page
    .getByRole("button", { name: "Move artist 2 up", exact: true })
    .click();
  await page.locator("summary").filter({ hasText: "Top songs" }).click();
  await page
    .getByRole("textbox", { name: "Song title, rank 1", exact: true })
    .fill("One");
  await page
    .getByRole("textbox", { name: "Song artist, rank 1", exact: true })
    .fill("Björk");
  await page
    .getByRole("textbox", { name: "Song title, rank 2", exact: true })
    .fill("Two");
  await page
    .getByRole("button", { name: "Move song 2 up", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Song title, rank 1", exact: true })
      .inputValue(),
    "Two",
  );
  await page
    .getByRole("button", { name: "Move song 2 up", exact: true })
    .click();
  await page
    .locator("summary")
    .filter({ hasText: "A little more of your year" })
    .click();
  await page.getByLabel("Top genres", { exact: true }).fill("Art pop\nR&B");
  await page.getByLabel("Listening minutes", { exact: true }).fill("٢١٧٠١");
  assert.equal(
    await page.getByLabel("Listening minutes", { exact: true }).inputValue(),
    "21701",
  );
  await assertLayout(page);
  await page.screenshot({
    path: "test-results/review-390.png",
    fullPage: true,
  });
  await responsive(page, "review");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .getByRole("button", { name: "Enter my results", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 1", exact: true })
      .inputValue(),
    "Charli xcx",
  );
  await page
    .getByRole("button", { name: "Continue to my profile", exact: true })
    .click();
  const name = page.getByRole("textbox", { name: "Display name", exact: true });
  await name.fill("موسيقى");
  assert.equal(await name.getAttribute("dir"), "auto");
  const adult = page.getByRole("checkbox", {
      name: "I confirm I am 18 or older.",
      exact: true,
    }),
    participation = page.getByRole("checkbox", {
      name: "I choose to take part in music matching.",
      exact: false,
    });
  assert.equal(await adult.isChecked(), false);
  assert.equal(await participation.isChecked(), false);
  await page.locator("summary").filter({ hasText: "Closer to home" }).click();
  const country = page.getByRole("combobox", {
      name: "Country (optional)",
      exact: true,
    }),
    region = page.getByRole("combobox", {
      name: "State / province / region (optional)",
      exact: true,
    }),
    city = page.getByRole("textbox", { name: "City (optional)", exact: true });
  assert.equal(
    await country.locator("option").nth(1).textContent(),
    "United States",
  );
  assert.equal(await region.isDisabled(), true);
  assert.equal(await city.isDisabled(), true);
  await country.selectOption("United States");
  await region.selectOption("Oregon");
  await city.fill("Portland");
  await country.selectOption("Canada");
  assert.equal(await region.inputValue(), "");
  assert.equal(await city.inputValue(), "");
  assert.equal(await region.locator('option[value="California"]').count(), 0);
  await region.selectOption("Ontario");
  await city.fill("Toronto");
  await country.selectOption("United States");
  await region.selectOption("Oregon");
  await city.fill("Portland");
  const showLocation = page.getByRole("checkbox", {
    name: "Show my approximate location",
    exact: false,
  });
  assert.equal(await showLocation.isChecked(), false);
  await showLocation.check();
  await page
    .locator("summary")
    .filter({ hasText: "Keep the conversation going" })
    .click();
  await page
    .getByLabel("Instagram handle (optional)", { exact: true })
    .fill("example");
  const consent = page.getByRole("checkbox", {
    name: "I consent to sharing my Instagram handle",
    exact: false,
  });
  assert.equal(await consent.isChecked(), false);
  await consent.check();
  await adult.check();
  await participation.check();
  await page
    .getByRole("button", { name: "privacy information", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "A little clarity.", exact: true })
    .waitFor();
  assert.match(await page.locator("body").innerText(), /Josh’s Web Solutions/);
  await assertLayout(page);
  await page.screenshot({
    path: "test-results/privacy-390.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  assert.equal(await name.inputValue(), "موسيقى");
  await page.setViewportSize({ width: 390, height: 500 });
  await name.focus();
  await name.scrollIntoViewIfNeeded();
  const inputBox = await name.boundingBox();
  assert(
    inputBox.y >= 0 && inputBox.y + inputBox.height <= 500,
    "focused field clipped in a reduced viewport",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await assertLayout(page);
  await page.screenshot({
    path: "test-results/profile-390.png",
    fullPage: true,
  });
  await responsive(page, "profile");
  await city.fill("<img src=x onerror=alert(1)>");
  await page
    .getByRole("button", { name: "Save & find matches", exact: true })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Enter a city name" })
    .waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await city.fill("Portland");
  await page
    .getByRole("button", { name: "Save & find matches", exact: true })
    .click();
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  assert.match(page.url(), /#manage=[a-f0-9]{64}$/);
  await page
    .getByRole("button", { name: "Copy private link", exact: true })
    .click();
  const privateLink = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(privateLink, /#manage=[a-f0-9]{64}$/);
  await assertLayout(page);
  await page.screenshot({
    path: "test-results/results-390.png",
    fullPage: true,
  });
  for (const width of [360, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: width > 700 ? 1000 : 844 });
    await assertLayout(page);
    await page.screenshot({
      path: `test-results/results-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    }),
  );
  await page
    .getByRole("button", { name: "Copy private link", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "We couldn’t copy the link." })
    .waitFor();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Your private return link", exact: true })
      .inputValue(),
    privateLink,
  );
  const savedFile = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Save link file", exact: true })
    .click();
  const download = await savedFile;
  assert.equal(download.suggestedFilename(), "wrapmatch-private-link.txt");
  await download.cancel();
  const filter = page.getByRole("combobox", {
    name: "Find your people",
    exact: true,
  });
  await filter.selectOption("city");
  await page.getByRole("heading", { name: "River", exact: true }).waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "Alex", exact: true }).count(),
    0,
  );
  await filter.selectOption("country");
  await page.getByRole("heading", { name: "River", exact: true }).waitFor();
  await filter.selectOption("region");
  await page.getByRole("heading", { name: "River", exact: true }).waitFor();
  await filter.selectOption("global");
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  await page.goto(privateLink);
  await page.getByRole("heading", { name: "Alex", exact: true }).waitFor();
  // Untrusted legacy display strings must remain inert even if already stored.
  const payload = '<img src=x onerror="window.__wrapmatchInjected=1">';
  await page.evaluate((payload) => {
    const records = JSON.parse(localStorage.getItem("wrapmatch-demo-v1"));
    const alex = records.find((r) => r.id === "demo-alex");
    alex.profile.city = payload;
    alex.profile.name = "宇多田ヒカルとビョークの音楽が大好きな人 ".repeat(3);
    localStorage.setItem("wrapmatch-demo-v1", JSON.stringify(records));
  }, payload);
  await page.reload();
  await page.getByText(payload, { exact: false }).waitFor();
  await assertLayout(page);
  assert.equal(await page.locator(".match-card img").count(), 0);
  assert.equal(
    await page.evaluate(() => window.__wrapmatchInjected),
    undefined,
  );
  await page.screenshot({
    path: "test-results/long-names-390.png",
    fullPage: true,
  });
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("wrapmatch-demo-v1"));
    const alex = records.find((r) => r.id === "demo-alex");
    alex.profile.city = "London";
    alex.profile.name = "Alex";
    localStorage.setItem("wrapmatch-demo-v1", JSON.stringify(records));
  });
  await page
    .getByRole("button", { name: "Edit my profile", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 1", exact: true })
      .inputValue(),
    "Charli xcx",
  );
  await page
    .getByRole("button", { name: "Continue to my profile", exact: true })
    .click();
  assert.equal(await name.inputValue(), "موسيقى");
  assert.equal(await country.inputValue(), "United States");
  assert.equal(await region.inputValue(), "Oregon");
  assert.equal(await city.inputValue(), "Portland");
  await name.fill("Updated");
  await page
    .getByRole("button", { name: "Save my changes", exact: true })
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
    .getByRole("button", { name: "Edit my profile", exact: true })
    .click();
  await fillArtists([
    "Unrelated A",
    "Unrelated B",
    "Unrelated C",
    "Unrelated D",
    "Unrelated E",
  ]);
  await page
    .getByRole("button", { name: "Continue to my profile", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save my changes", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "No close matches yet.", exact: true })
    .waitFor();
  await filter.selectOption("city");
  await page
    .getByText("No close matches in this location yet.", { exact: false })
    .waitFor();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data) => {
        window.wrapmatchShared = data;
      },
    });
  });
  await page
    .getByRole("button", { name: "Share WrapMatch", exact: true })
    .click();
  assert.equal(
    await page.evaluate(() => window.wrapmatchShared.url),
    "https://wrap-match.vercel.app/",
  );
  assert.equal(await filter.inputValue(), "city");
  await assertLayout(page);
  await page.screenshot({ path: "test-results/empty-390.png", fullPage: true });
  await page
    .getByRole("button", { name: "See worldwide matches", exact: true })
    .click();
  assert.equal(await filter.inputValue(), "global");
  await page
    .getByRole("button", { name: "Withdraw from matching", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Taking a little break.", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Edit my participation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue to my profile", exact: true })
    .click();
  assert.equal(await participation.isChecked(), false);
  await participation.check();
  await page
    .getByRole("button", { name: "Save my changes", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "No close matches yet.", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Delete profile", exact: true })
    .click();
  await page.getByRole("dialog").waitFor();
  await page.screenshot({
    path: "test-results/delete-390.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog").isVisible(), false);
  await page
    .getByRole("button", { name: "Delete profile", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Yes, permanently delete", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Find your music match.", exact: true })
    .waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await page
    .locator("header")
    .getByRole("link", { name: "The project", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Music is a good beginning.", exact: true })
    .waitFor();
  await assertLayout(page);
  await page.screenshot({ path: "test-results/about-390.png", fullPage: true });
  await page.keyboard.press("Tab");
  assert.deepEqual(errors, []);
  console.log(
    "Staged entry/review, artist/song reordering, consent, RTL, dependent location, signup, private-link copy/reload, local filters, empty state, legacy XSS, edit, revocation, withdrawal/rejoin, deletion dialog, policies: passed.",
  );
  const scripts = readdirSync("dist/assets")
    .filter((f) => f.endsWith(".js"))
    .map((f) => readFileSync("dist/assets/" + f, "utf8"))
    .join("\n");
  for (const marker of [
    "demo-alex",
    "wrapmatch-demo-v1",
    "synthetic-unmanageable",
    "Local demo",
    "Before public launch:",
    "No public deployment has been made.",
  ])
    assert.equal(
      scripts.includes(marker),
      false,
      `production contains ${marker}`,
    );
  console.log(
    "Production bundle contains no sample records, preview storage, or old launch placeholders.",
  );
  await context.close();
} finally {
  await browser.close();
}
