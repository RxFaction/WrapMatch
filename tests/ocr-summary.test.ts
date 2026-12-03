import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { extract } from "../src/ocr";
const capture = readFileSync("tests/fixtures/wrapped-summary.txt", "utf8");
it("extracts the supplied side-by-side summary OCR without inventing corrections", () => {
  const e = extract(capture);
  expect(e.artists).toEqual([
    "Mike Klubnika",
    "Yeat",
    "RioDaYung Og",
    "$uicideboy$",
    "BNYX®",
  ]);
  expect(e.songs).toEqual(
    [
      "Youare an Angel",
      "GOAGAIN",
      "Who Will Fix Me...",
      "Everglades",
      "just drifting",
    ].map((title) => ({ title, artist: "" })),
  );
  expect(e.minutes).toBe(21701);
  expect(e.genres).toEqual(["Emo Rap"]);
});
it("supports localized ranks in paired rows and keeps unrelated player text out", () => {
  const e = extract(
    "Now playing: Someone Else\nTop Artists Top Songs\n١ Artist A ١ Song A\n٢ Artist B ٢ Song B\nMinutes Listened Top Genre\n٢١٬٧٠١ Emo Rap\nSPOTIFY.COM/WRAPPED",
  );
  expect(e.artists).toEqual(["Artist A", "Artist B"]);
  expect(e.minutes).toBe(21701);
  expect(e.songs[0].artist).toBe("");
});
it("does not guess ambiguous boundaries, missing ranks or unknown fields", () => {
  expect(
    extract("Top Artists Top Songs\n1 Artist 1 Extra 1 Song").artists,
  ).toEqual([]);
  expect(extract("Top Artists Top Songs\n1 Artist 2 Song").songs).toEqual([]);
  expect(extract("21,701 Emo Rap").minutes).toBeNull();
  expect(
    extract("Minutes Listened Top Genre\n21,70 Emo Rap").minutes,
  ).toBeNull();
  expect(extract("Top Artists Top Songs\n1 Boy 1 1 Song").artists).toEqual([]);
  expect(
    extract("Top Artists\n1 Artist\nplayer footer\n2 Noise").artists,
  ).toEqual(["Artist"]);
});
it("also extracts labeled minutes and a singular genre in separate sections", () => {
  const e = extract(
    "Minutes Listened\n21,701\nTop Genre\nEmo Rap\nSPOTIFY.COM/WRAPPED",
  );
  expect(e.minutes).toBe(21701);
  expect(e.genres).toEqual(["Emo Rap"]);
});
it("recovers fields from noisy headings without pretending text-only suffixes can be corrected", () => {
  const e = extract(
    readFileSync("tests/fixtures/wrapped-summary-noisy.txt", "utf8"),
  );
  expect(e.artists).toEqual([
    "Mike Klubnika",
    "Yeat",
    "RioDaYung Og",
    "$uicideboy$",
    "BNYX®",
  ]);
  expect(e.songs).toHaveLength(5);
  expect(e.minutes).toBe(21701);
  // Position information is lost in pasted text: preserve these for review instead of guessing.
  expect(e.songs[0].title).toBe("You are an Angel M");
  expect(e.genres).toEqual(["Emo Rap L"]);
});

it("preserves ranked lists when a focused reading joins the number to a name", () => {
  const e = extract(
    "Top Artists\n1Mike Klubnika\n2Yeat\n3RioDaYung Og\n4$uicideboy$\n5BNYX®\nTop Songs\n1 You are an Angel\n2GOAGAIN\n3 Who Will Fix Me...\n4 Everglades\n5 just drifting",
  );
  expect(e.artists).toHaveLength(5);
  expect(e.artists[3]).toBe("$uicideboy$");
  expect(e.songs).toHaveLength(5);
  expect(e.songs[1].title).toBe("GOAGAIN");
  expect(extract("2GOAGAIN").songs).toEqual([]);
});
