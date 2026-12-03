// Geometry is used only when all four English summary headings identify the same
// two-column card. No image percentages or artist/song catalog are assumed.
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type ReadWord = { text: string; bbox: Box };
export type ReadLine = { words: ReadWord[] };
export type Crop = { left: number; top: number; width: number; height: number };
export type SummaryCrops = {
  artists: Crop;
  songs: Crop;
  minutes: Crop;
  genre: Crop;
};
function headings(lines: ReadLine[], label: string): Box[] {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const found: Box[] = [];
  for (const { words } of lines)
    for (let i = 0; i < words.length; i++) {
      for (const size of [1, 2]) {
        const group = words.slice(i, i + size);
        if (
          group.length !== size ||
          clean(group.map((w) => w.text).join(" ")) !== label
        )
          continue;
        if (
          size === 2 &&
          group[1].bbox.x0 - group[0].bbox.x1 >
            Math.max(1, group[0].bbox.y1 - group[0].bbox.y0) * 2.5
        )
          continue;
        found.push({
          x0: Math.min(...group.map((w) => w.bbox.x0)),
          y0: Math.min(...group.map((w) => w.bbox.y0)),
          x1: Math.max(...group.map((w) => w.bbox.x1)),
          y1: Math.max(...group.map((w) => w.bbox.y1)),
        });
      }
    }
  return found;
}
export function summaryCrops(
  lines: ReadLine[],
  width: number,
  height: number,
): SummaryCrops | null {
  if (width <= 0 || height <= 0) return null;
  const artists = headings(lines, "topartists"),
    songs = headings(lines, "topsongs"),
    minutes = headings(lines, "minuteslistened"),
    genres = headings(lines, "topgenre");
  // Bound work for images containing repeated headings; ambiguous collages use the ordinary read.
  if ([artists, songs, minutes, genres].some((group) => group.length > 8))
    return null;
  const matches: SummaryCrops[] = [];
  for (const a of artists)
    for (const s of songs)
      for (const m of minutes)
        for (const g of genres) {
          const gap = s.x0 - a.x0,
            h = Math.max(a.y1 - a.y0, s.y1 - s.y0, m.y1 - m.y0, g.y1 - g.y0, 1);
          if (
            gap < width * 0.15 ||
            gap > width * 0.65 ||
            Math.abs(a.y0 - s.y0) > h ||
            Math.abs(m.y0 - g.y0) > h ||
            Math.abs(m.x0 - a.x0) > gap * 0.16 ||
            Math.abs(g.x0 - s.x0) > gap * 0.16 ||
            Math.min(m.y0, g.y0) - Math.max(a.y1, s.y1) < h * 3
          )
            continue;
          // Leave padding around the first column, and stop the second after one column
          // width. The neighboring carousel card lies outside that bound.
          const pad = Math.max(4, gap * 0.025),
            left = Math.max(0, a.x0 - pad),
            middle = s.x0 - pad,
            right = Math.min(width, s.x0 + gap - pad);
          const top = Math.max(0, Math.min(a.y0, s.y0) - h * 0.35),
            listBottom = Math.min(m.y0, g.y0) - h * 0.5;
          const statsTop = Math.max(m.y1, g.y1) + h * 0.25,
            statsBottom = Math.min(
              height,
              statsTop + Math.max(h * 3.5, gap * 0.36),
            );
          if (
            right <= middle ||
            middle <= left ||
            statsBottom <= statsTop ||
            listBottom <= top ||
            a.x1 >= middle ||
            s.x1 >= right
          )
            continue;
          const crop = (
            x0: number,
            y0: number,
            x1: number,
            y1: number,
          ): Crop => ({
            left: Math.floor(x0),
            top: Math.floor(y0),
            width: Math.ceil(x1) - Math.floor(x0),
            height: Math.ceil(y1) - Math.floor(y0),
          });
          matches.push({
            artists: crop(left, top, middle, listBottom),
            songs: crop(middle, top, right, listBottom),
            minutes: crop(
              left,
              Math.max(0, m.y0 - h * 0.35),
              middle,
              statsBottom,
            ),
            genre: crop(middle, statsTop, right, statsBottom),
          });
        }
  // More than one plausible card is ambiguous. Keep the ordinary editable read.
  return matches.length === 1 ? matches[0] : null;
}
