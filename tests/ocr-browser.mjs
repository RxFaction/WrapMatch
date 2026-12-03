import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
mkdirSync("test-results", { recursive: true });
const base = process.env.WRAPMATCH_TEST_URL || "http://127.0.0.1:5180";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const external = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      !r.url().startsWith(new URL(base).origin) &&
      !r.url().startsWith("blob:") &&
      !r.url().startsWith("data:")
    )
      external.push({ url: r.url(), method: r.method() });
  });
  await page.goto(base);
  await page
    .getByRole("button", { name: "Find your music match.", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Screenshot language", exact: true })
    .selectOption("eng");
  const text = page.getByRole("textbox", {
    name: "Text from your screenshots",
    exact: true,
  });
  if (!process.env.WRAPMATCH_OCR_REAL_ONLY) {
    const png = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1000;
      c.height = 650;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 1000, 650);
      ctx.fillStyle = "black";
      ctx.font = "40px Arial";
      [
        "Top Artists",
        "1. Lorde",
        "2. Billie Eilish",
        "3. SZA",
        "4. Charli xcx",
        "5. Chappell Roan",
      ].forEach((line, i) => ctx.fillText(line, 50, 70 + i * 80));
      return c.toDataURL("image/png").split(",")[1];
    });
    const generated = {
      name: "generated-english.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    };
    await page.locator("input[type=file]").setInputFiles(generated);
    await text.waitFor({ timeout: 120000 });
    assert.match(await text.inputValue(), /Lorde/);
    await page.screenshot({
      path: "test-results/screenshots-ready-390.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .click();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Artist rank 1", exact: true })
        .inputValue(),
      "Lorde",
    );
    await page
      .getByRole("button", { name: "Add or read screenshots", exact: true })
      .click();
    await text.fill(readFileSync("tests/fixtures/wrapped-summary.txt", "utf8"));
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Review your music.", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Artist rank 5", exact: true })
        .inputValue(),
      "BNYX®",
    );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Song title, rank 3", exact: true })
        .inputValue(),
      "Who Will Fix Me...",
    );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Song artist, rank 1", exact: true })
        .inputValue(),
      "",
    );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Listening minutes", exact: true })
        .inputValue(),
      "21701",
    );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Top genres", exact: true })
        .inputValue(),
      "Emo Rap",
    );
    await page
      .getByRole("button", { name: "Add or read screenshots", exact: true })
      .click();
    await text.fill("Unstructured text without music headings");
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Nothing changed." })
      .waitFor();
    await page
      .getByRole("button", { name: "Enter results instead", exact: true })
      .click();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Artist rank 1", exact: true })
        .inputValue(),
      "Mike Klubnika",
    );
    await page
      .getByRole("button", { name: "Add or read screenshots", exact: true })
      .click();
    await page.locator("input[type=file]").setInputFiles({
      name: "damaged.png",
      mimeType: "image/png",
      buffer: Buffer.from("not an image"),
    });
    await page
      .getByRole("alert")
      .filter({ hasText: "We couldn’t read that image." })
      .waitFor({ timeout: 120000 });
    await page.screenshot({
      path: "test-results/reading-failure-390.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Enter results instead", exact: true })
      .click();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Artist rank 1", exact: true })
        .inputValue(),
      "Mike Klubnika",
    );
    await page
      .getByRole("button", { name: "Add or read screenshots", exact: true })
      .click();
    await page.locator("input[type=file]").setInputFiles(generated);
    await page
      .getByRole("button", { name: "Stop reading", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Reading stopped." })
      .waitFor();
    await page
      .getByRole("button", { name: "Enter my results", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Review your music.", exact: true })
      .waitFor();
  }
  if (process.argv[2]) {
    // Start with empty fields so previous suggestions cannot hide missing extraction.
    await page.goto(base);
    await page
      .getByRole("button", { name: "Find your music match.", exact: true })
      .click();
    await page.locator("input[type=file]").setInputFiles(process.argv[2]);
    await text.waitFor({ timeout: 120000 });
    const actual = await text.inputValue();
    assert(!actual.includes("Top Artists\nTop Artists"));
    assert.match(actual, /Top Artists\n/);
    assert.match(actual, /Top Songs\n/);
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .click();
    for (let rank = 1; rank <= 5; rank++)
      assert(
        (
          await page
            .getByRole("textbox", { name: `Artist rank ${rank}`, exact: true })
            .inputValue()
        ).length > 0,
      );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Listening minutes", exact: true })
        .inputValue(),
      "21701",
    );
    assert.equal(
      await page
        .getByRole("textbox", { name: "Top genres", exact: true })
        .inputValue(),
      "Emo Rap",
    );
    const titles = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        page
          .getByRole("textbox", {
            name: `Song title, rank ${i + 1}`,
            exact: true,
          })
          .inputValue(),
      ),
    );
    assert(titles.every(Boolean));
    assert(!titles[0].endsWith(" M"));
    assert(!titles[1].endsWith(" Top"));
    assert(!titles[4].endsWith(" 5"));
    await page.screenshot({
      path: "test-results/summary-crop-review-390.png",
      fullPage: true,
    });
  }
  assert(
    external.every(
      (r) =>
        r.method === "GET" &&
        ["cdn.jsdelivr.net", "tessdata.projectnaptha.com"].includes(
          new URL(r.url).hostname,
        ),
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    process.env.WRAPMATCH_OCR_REAL_ONLY
      ? "Focused supplied-screenshot extraction and asset-only external requests passed."
      : "Browser screenshot reading, supplied summary, correction, empty suggestions, damaged-image recovery, cancellation, optional real screenshot, and asset-only external requests passed.",
  );
} finally {
  await browser.close();
}
