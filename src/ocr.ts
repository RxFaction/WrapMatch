import { digits } from "../shared/core";
import { summaryCrops, type ReadLine } from "./ocr-layout";
export const languages = [
  ["eng", "English", "en"],
  ["spa", "Español", "es"],
  ["por", "Português", "pt"],
  ["fra", "Français", "fr"],
  ["deu", "Deutsch", "de"],
  ["ita", "Italiano", "it"],
  ["nld", "Nederlands", "nl"],
  ["swe", "Svenska", "sv"],
  ["pol", "Polski", "pl"],
  ["tur", "Türkçe", "tr"],
  ["ind", "Bahasa Indonesia", "id"],
  ["jpn", "日本語", "ja"],
  ["kor", "한국어", "ko"],
  ["chi_sim", "简体中文", "zh"],
  ["chi_tra", "繁體中文", "zh-TW"],
  ["ara", "العربية", "ar"],
  ["hin", "हिन्दी", "hi"],
];
export function defaultLanguage() {
  const l = navigator.language;
  return (
    languages.find((x) => x[2] === l)?.[0] ||
    languages.find((x) => x[2] === l.split("-")[0])?.[0] ||
    "eng"
  );
}
// Extract only labeled fields. Never repair OCR spelling or expand truncated titles.
export function extract(text: string) {
  const out: {
    artists: string[];
    songs: { title: string; artist: string }[];
    genres: string[];
    minutes: number | null;
  } = { artists: [], songs: [], genres: [], minutes: null };
  type Section =
    | "artists"
    | "songs"
    | "genres"
    | "paired"
    | "minutes"
    | "stats";
  let section: Section | null = null;
  let statsNoise = 0;
  const rankLine = /^([1-5])[.)、:\s-]+(.+?)\s*$/;
  const song = (value: string) => {
    const [title, ...artist] = value.split(/\s+[—–-]\s+/);
    return { title, artist: artist.join(" - ") };
  };
  for (const rawLine of digits(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (
      /^(?:your )?top artists\s*:?\s+(?:your )?top songs\s*:?(?:\s+.*)?$/i.test(
        line,
      )
    ) {
      section = "paired";
      continue;
    }
    if (
      /^(?:(?:your )?top artists|artistas principales|artistes préférés|top-künstler)\s*:?$/i.test(
        line,
      )
    ) {
      section = "artists";
      continue;
    }
    if (
      /^(?:(?:your )?top songs|canciones principales|titres préférés)\s*:?$/i.test(
        line,
      )
    ) {
      section = "songs";
      continue;
    }
    if (/^minutes listened\s*:?\s+top genre\s*:?(?:\s+.*)?$/i.test(line)) {
      section = "stats";
      statsNoise = 0;
      continue;
    }
    if (/^minutes listened\s*:?$/i.test(line)) {
      section = "minutes";
      statsNoise = 0;
      continue;
    }
    if (/^top genres?\s*:?$/i.test(line)) {
      section = "genres";
      continue;
    }
    if (section === "stats" || section === "minutes") {
      // Require unambiguous English thousands grouping, not a guessed decimal value.
      const m = line.match(/^(\d{1,3}(?:[,٬]\d{3})+|\d+)(?:\s+(.+))?$/u);
      if (m && (section === "stats" ? !!m[2] : !m[2])) {
        const value = Number(m[1].replace(/[,٬]/g, ""));
        if (value <= 527040) {
          out.minutes = value;
          if (section === "stats" && !/^\d/.test(m[2])) out.genres = [m[2]];
        }
      }
      if (!m && !/spotify|swipe|wrapped/i.test(line) && statsNoise++ < 2)
        continue;
      section = null;
      continue;
    }
    if (section === "paired") {
      const row = line.match(rankLine);
      if (!row) {
        section = null;
        continue;
      }
      const rank = Number(row[1]);
      if (rank !== out.artists.length + 1 || rank !== out.songs.length + 1)
        continue;
      // Both columns repeat the same rank. Reject ambiguous boundaries instead of guessing.
      const boundaries = [
        ...row[2].matchAll(new RegExp("\\s+" + rank + "[.)、:-]?(?=\\s)", "g")),
      ];
      if (boundaries.length !== 1) continue;
      const boundary = boundaries[0];
      const artist = row[2].slice(0, boundary.index).trim();
      const title = row[2].slice(boundary.index! + boundary[0].length).trim();
      if (artist && title) {
        out.artists.push(artist);
        out.songs.push(song(title));
      }
      continue;
    }
    // A focused list can join a rank directly to a name (for example 2GOAGAIN).
    // Only accept this under a labeled section and in the expected rank order.
    const m = line.match(rankLine) || line.match(/^([1-5])(?=[\p{L}$])(.+?)$/u);
    if (section === "artists" || section === "songs" || section === "genres") {
      if (m) {
        if (Number(m[1]) !== out[section].length + 1) continue;
        if (section === "songs") out.songs.push(song(m[2]));
        else out[section].push(m[2]);
      } else {
        // A singular genre card has one unranked value. Stop before footer/UI noise.
        if (
          section === "genres" &&
          !out.genres.length &&
          !/spotify|swipe|wrapped/i.test(line)
        )
          out.genres.push(line);
        section = null;
      }
    }
  }
  return out;
}
export async function recognize(
  files: File[],
  language: string,
  onProgress: (n: number) => void,
  signal: AbortSignal,
) {
  const { createWorker } = await import("tesseract.js");
  if (signal.aborted) throw Error("Reading cancelled.");
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  let cancelled = false;
  let progressBase = 0,
    progressSpan = 1;
  const cancel = () => {
    cancelled = true;
    void worker?.terminate().catch(() => {});
  };
  signal.addEventListener("abort", cancel);
  try {
    worker = await createWorker(
      language === "eng" ? "eng" : `${language}+eng`,
      1,
      {
        workerPath:
          "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js",
        corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",
        langPath: "https://tessdata.projectnaptha.com/4.0.0",
        cacheMethod: "none",
        logger: (m) => {
          if (m.status === "recognizing text")
            onProgress(progressBase + progressSpan * m.progress);
        },
      },
    );
    if (cancelled) throw Error("Reading cancelled.");
    let text = "";
    for (const [fileIndex, file] of files.entries()) {
      progressBase = fileIndex / files.length;
      progressSpan = 0.55 / files.length;
      if (cancelled) throw Error("Reading cancelled.");
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width * bitmap.height > 50000000)
          throw Error("Image is too large. Use a cropped screenshot.");
        const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height)),
          canvas = document.createElement("canvas");
        try {
          canvas.width = Math.round(bitmap.width * scale);
          canvas.height = Math.round(bitmap.height * scale);
          const ctx = canvas.getContext("2d")!;
          ctx.filter = "grayscale(1) contrast(1.15)";
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          await worker.setParameters({
            tessedit_pageseg_mode: "3" as import("tesseract.js").PSM,
          });
          const full = await worker.recognize(
            canvas,
            {},
            { text: true, blocks: true },
          );
          if (cancelled) throw Error("Reading cancelled.");
          const lines: ReadLine[] =
            full.data.blocks?.flatMap((b) =>
              b.paragraphs.flatMap((p) => p.lines),
            ) || [];
          const crops = summaryCrops(lines, canvas.width, canvas.height);
          let readText = full.data.text;
          if (crops) {
            const pieces: string[] = [];
            const sections = [
              ["Top Artists", crops.artists, "6"],
              ["Top Songs", crops.songs, "6"],
              ["Minutes Listened", crops.minutes, "6"],
              ["Top Genre", crops.genre, "7"],
            ] as const;
            for (const [
              index,
              [label, rectangle, mode],
            ] of sections.entries()) {
              if (cancelled) throw Error("Reading cancelled.");
              progressBase = (fileIndex + 0.55 + index * 0.1125) / files.length;
              progressSpan = 0.1125 / files.length;
              await worker.setParameters({
                tessedit_pageseg_mode: mode as import("tesseract.js").PSM,
              });
              const part = await worker.recognize(
                canvas,
                { rectangle },
                { text: true },
              );
              // Labels come from the detected headings; field values remain actual recognized text.
              const content = part.data.text.trim();
              const [first, ...rest] = content.split(/\r?\n/);
              const sameHeading =
                first
                  .trim()
                  .replace(/:$/, "")
                  .replace(/\s+/g, " ")
                  .toLowerCase() === label.toLowerCase();
              pieces.push(
                `${label}\n${sameHeading ? rest.join("\n").trim() : content}`,
              );
            }
            const before = extract(readText);
            let focused = pieces.join("\n"),
              after = extract(focused);
            // Retain a valid, explicitly labeled full-card minutes reading if
            // the focused numeric crop is unreadable; never manufacture digits.
            if (after.minutes === null && before.minutes !== null) {
              pieces[2] = `Minutes Listened\n${before.minutes}`;
              focused = pieces.join("\n");
              after = extract(focused);
            }
            if (
              after.artists.length >= before.artists.length &&
              after.songs.length >= before.songs.length &&
              after.artists.length > 0
            )
              readText = focused;
          }
          text += readText + "\n";
          onProgress((fileIndex + 1) / files.length);
        } finally {
          canvas.width = canvas.height = 0;
        }
      } finally {
        bitmap.close();
      }
    }
    return text;
  } finally {
    signal.removeEventListener("abort", cancel);
    await worker?.terminate().catch(() => {});
  }
}
