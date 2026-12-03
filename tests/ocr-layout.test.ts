import { it, expect } from "vitest";
import { summaryCrops, type ReadLine } from "../src/ocr-layout";
const word = (text: string, x: number, y: number, width = 90) => ({
  text,
  bbox: { x0: x, y0: y, x1: x + width, y1: y + 25 },
});
const lines: ReadLine[] = [
  {
    words: [
      word("Top", 220, 1300, 40),
      word("Artists", 270, 1300),
      word("Top", 600, 1300, 40),
      word("Songs", 650, 1300),
      word("19p", 1100, 1300),
    ],
  },
  {
    words: [
      word("Minutes", 220, 1650, 100),
      word("Listened", 330, 1650, 100),
      word("Top", 600, 1650, 40),
      word("Genre", 650, 1650),
      word("Bl", 1100, 1650),
    ],
  },
];
it("finds card-local columns from heading geometry, excluding the sidebar", () => {
  const crops = summaryCrops(lines, 1170, 2532)!;
  expect(crops).not.toBeNull();
  expect(crops.artists.left + crops.artists.width).toBeLessThanOrEqual(600);
  expect(crops.songs.left + crops.songs.width).toBeLessThan(1050);
  expect(crops.minutes.top).toBeLessThan(1650);
  expect(crops.artists.top + crops.artists.height).toBeLessThan(1650);
});
it("scales with actual heading locations instead of using screenshot coordinates", () => {
  const scaled = lines.map((l) => ({
    words: l.words.map((w) => ({
      text: w.text,
      bbox: Object.fromEntries(
        Object.entries(w.bbox).map(([k, v]) => [k, v * 0.5]),
      ) as typeof w.bbox,
    })),
  }));
  const crops = summaryCrops(scaled, 585, 1266)!;
  expect(crops.songs.left + crops.songs.width).toBeLessThan(525);
  expect(crops.minutes.top).toBeLessThan(825);
});
it("keeps ordinary recognition for missing, misaligned, or ambiguous headings", () => {
  expect(summaryCrops(lines.slice(0, 1), 1170, 2532)).toBeNull();
  expect(summaryCrops([...lines, ...lines], 1170, 2532)).toBeNull();
  expect(
    summaryCrops(
      [
        {
          words: [word("Top Artists", 220, 1300), word("Top Songs", 600, 1500)],
        },
        lines[1],
      ],
      1170,
      2532,
    ),
  ).toBeNull();
});
