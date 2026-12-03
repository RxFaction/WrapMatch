import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage();
  const external = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1") &&
      !r.url().startsWith("blob:") &&
      !r.url().startsWith("data:")
    )
      external.push({ url: r.url(), method: r.method() });
  });
  await page.goto(process.env.WRAPMATCH_TEST_URL || "http://127.0.0.1:5173");
  await page.getByRole("button", { name: "Find your music match." }).click();
  await page.getByText("Read my screenshots", { exact: false }).click();
  await page.getByLabel("Screenshot language").selectOption("eng");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 650;
    const ctx = canvas.getContext("2d");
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
    ].forEach((s, i) => ctx.fillText(s, 50, 70 + i * 80));
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "synthetic-english.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page
    .getByLabel("Recognized text (editable, unverified)")
    .waitFor({ timeout: 120000 });
  const text = await page
    .getByLabel("Recognized text (editable, unverified)")
    .inputValue();
  assert.match(text, /Lorde/i);
  assert.match(text, /Billie Eilish/i);
  await page.getByRole("button", { name: "Apply suggestions" }).click();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 1", exact: true })
      .inputValue(),
    "Lorde",
  );
  const recognized = page.getByLabel("Recognized text (editable, unverified)");
  await recognized.fill(
    readFileSync("tests/fixtures/wrapped-summary.txt", "utf8"),
  );
  await page
    .getByRole("button", { name: "Apply suggestions", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Applied 5 artists, 5 songs, 1 genres, and 1" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 5", exact: true })
      .inputValue(),
    "BNYX®",
  );
  await page
    .getByText("Top songs, genres & listening minutes", { exact: false })
    .click();
  assert.equal(
    await page.getByLabel("Song title", { exact: true }).nth(2).inputValue(),
    "Who Will Fix Me...",
  );
  assert.equal(
    await page.getByLabel("Song artist", { exact: true }).first().inputValue(),
    "",
  );
  assert.equal(
    await page.getByLabel("Listening minutes · display only").inputValue(),
    "21701",
  );
  assert.equal(
    await page
      .getByLabel("Genres in ranked order", { exact: false })
      .inputValue(),
    "Emo Rap",
  );
  await recognized.fill("Unstructured OCR without field labels");
  await page
    .getByRole("button", { name: "Apply suggestions", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "No supported fields found" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("textbox", { name: "Artist rank 1", exact: true })
      .inputValue(),
    "Mike Klubnika",
  );
  console.log(
    "Supplied OCR capture: five artists, five songs, genre, minutes, and visible no-op feedback passed.",
  );
  if (process.argv[2]) {
    await recognized.fill("");
    await page.locator("input[type=file]").setInputFiles(process.argv[2]);
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .waitFor({ timeout: 120000 });
    const actual = await recognized.inputValue();
    console.log("Actual screenshot OCR:", actual);
    await page
      .getByRole("button", { name: "Apply suggestions", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Applied 5 artists, 5 songs, 1 genres, and 1" })
      .waitFor();
    assert.match(
      await page
        .getByRole("textbox", { name: "Artist rank 1", exact: true })
        .inputValue(),
      /Mike/i,
    );
    assert.equal(
      await page.getByLabel("Listening minutes · display only").inputValue(),
      "21701",
    );
    console.log(
      "Supplied real English summary screenshot OCR and Apply flow passed.",
    );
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
  console.log(
    "Synthetic English OCR engine, numbered extraction, browser-only image flow: passed. Asset hosts:",
    [...new Set(external.map((r) => new URL(r.url).hostname))].join(", "),
  );
} finally {
  await browser.close();
}
