import { validateLocation } from "./location.ts";
export type Song = { title: string; artist: string };
export type Profile = {
  name: string;
  adult: boolean;
  participating: boolean;
  artists: string[];
  songs: Song[];
  genres: string[];
  minutes: number | null;
  country: string;
  region: string;
  city: string;
  showLocation: boolean;
  instagram: string;
  shareContact: boolean;
  email: string;
  shareEmail: boolean;
};
export type Stored = {
  id: string;
  profile: Profile;
  token_hash: string;
  contactAvailable?: boolean;
};
export type Scope = "global" | "country" | "region" | "city";
export const CONFIG = {
  artistWeight: 0.75,
  songWeight: 0.2,
  genreWeight: 0.05,
  minArtists: 2,
  contactArtists: 3,
  candidateLimit: 5000,
  maxMatches: 5,
};
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLocaleLowerCase("und")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}
export function digits(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[٠-٩۰-۹]/g, (c) =>
      String(c.charCodeAt(0) - (c >= "۰" ? 1776 : 1632)),
    );
}
export const emptyProfile = (): Profile => ({
  name: "",
  adult: false,
  participating: true,
  artists: Array(5).fill(""),
  songs: Array.from({ length: 5 }, () => ({ title: "", artist: "" })),
  genres: [],
  minutes: null,
  country: "",
  region: "",
  city: "",
  showLocation: false,
  instagram: "",
  shareContact: false,
  email: "",
  shareEmail: false,
});
export function validate(input: unknown): Profile {
  if (!input || typeof input !== "object") throw Error("Profile is required.");
  const p = input as Record<string, unknown>;
  const str = (v: unknown, max: number, required = false) => {
    if (
      typeof v !== "string" ||
      v.length > max ||
      (required && !v.trim()) ||
      /[\u0000-\u001f]/.test(v)
    )
      throw Error("Check required fields and text lengths.");
    return v.trim();
  };
  if (p.adult !== true) throw Error("You must confirm you are 18 or older.");
  for (const k of ["participating", "showLocation", "shareContact"])
    if (typeof p[k] !== "boolean") throw Error("Confirm your sharing choices.");
  if (!Array.isArray(p.artists) || p.artists.length !== 5)
    throw Error("Enter exactly five ranked artists.");
  const artists = p.artists.map((a) => str(a, 120, true));
  if (new Set(artists.map(normalize)).size !== 5)
    throw Error("Enter five different artists.");
  if (
    !Array.isArray(p.songs) ||
    p.songs.length > 5 ||
    !Array.isArray(p.genres) ||
    p.genres.length > 5
  )
    throw Error("Use at most five songs and genres.");
  const songs = p.songs.map((s) => {
    if (!s || typeof s !== "object") throw Error("Invalid song.");
    return { title: str(s.title, 160), artist: str(s.artist, 120) };
  });
  let gap = false;
  for (const s of songs) {
    if (!s.title) {
      gap = true;
      if (s.artist) throw Error("Add a song title for its artist.");
    } else if (gap) throw Error("Fill songs in ranked order without gaps.");
  }
  if (
    new Set(
      songs
        .filter((s) => s.title)
        .map((s) => normalize(s.title) + "|" + normalize(s.artist)),
    ).size !== songs.filter((s) => s.title).length
  )
    throw Error("Remove duplicate songs.");
  const genres = p.genres.map((g) => str(g, 80, true));
  if (new Set(genres.map(normalize)).size !== genres.length)
    throw Error("Remove duplicate genres.");
  const country = str(p.country, 80),
    region = str(p.region, 80),
    city = str(p.city, 80);
  validateLocation(country, region, city);
  const instagram = str(p.instagram, 31).replace(/^@/, "");
  if (
    instagram &&
    !/^[A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?$/.test(instagram)
  )
    throw Error("Enter a valid Instagram handle (no URL).");
  if (p.shareContact && !instagram)
    throw Error("Add a handle or turn contact sharing off.");
  // Omitted choices from older clients never enable email sharing.
  const email = str(p.email ?? "", 254);
  if (p.shareEmail !== undefined && typeof p.shareEmail !== "boolean")
    throw Error("Confirm your sharing choices.");
  if (
    email &&
    !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(
      email,
    )
  )
    throw Error("Enter a valid email address.");
  if (p.shareEmail && !email)
    throw Error("Add an email address or turn email sharing off.");
  if (
    p.minutes !== null &&
    (typeof p.minutes !== "number" ||
      !Number.isInteger(p.minutes) ||
      p.minutes < 0 ||
      p.minutes > 527040)
  )
    throw Error("Listening minutes must be between 0 and 527040.");
  return {
    name: str(p.name, 60, true),
    adult: true,
    participating: p.participating as boolean,
    artists,
    songs,
    genres,
    minutes: p.minutes as number | null,
    country,
    region,
    city,
    showLocation: p.showLocation as boolean,
    instagram: instagram.toLowerCase(),
    shareContact: p.shareContact as boolean,
    email,
    shareEmail: p.shareEmail === true,
  };
}
const rank = (i: number) => 5 - i;
function overlap(a: string[], b: string[]) {
  let numerator = 0;
  const shared: { name: string; a: number; b: number }[] = [];
  a.forEach((x, i) => {
    const j = b.findIndex((y) => normalize(x) === normalize(y));
    if (j >= 0) {
      numerator += Math.min(rank(i), rank(j));
      shared.push({ name: x, a: i + 1, b: j + 1 });
    }
  });
  return {
    score:
      numerator /
      Math.max(
        a.reduce((s, _, i) => s + rank(i), 0),
        b.reduce((s, _, i) => s + rank(i), 0),
        1,
      ),
    shared,
  };
}
export function compare(a: Profile, b: Profile) {
  const artists = overlap(a.artists, b.artists);
  const as = a.songs.filter((s) => s.title),
    bs = b.songs.filter((s) => s.title);
  let songSum = 0;
  const used = new Set<number>();
  const songs: Song[] = [];
  as.forEach((s, i) => {
    const candidates = bs
      .map((t, j) => ({ t, j }))
      .filter(
        ({ t, j }) =>
          !used.has(j) &&
          normalize(t.title) === normalize(s.title) &&
          (!s.artist ||
            !t.artist ||
            normalize(t.artist) === normalize(s.artist)),
      );
    candidates.sort(
      (x, y) =>
        Number(!!y.t.artist && !!s.artist) - Number(!!x.t.artist && !!s.artist),
    );
    const m = candidates[0];
    if (m) {
      used.add(m.j);
      songSum +=
        Math.min(rank(i), rank(m.j)) * (s.artist && m.t.artist ? 1 : 0.5);
      songs.push(s);
    }
  });
  const songScore =
    songSum /
    Math.max(
      as.reduce((s, _, i) => s + rank(i), 0),
      bs.reduce((s, _, i) => s + rank(i), 0),
      1,
    );
  const genres = overlap(a.genres, b.genres);
  let weight = CONFIG.artistWeight,
    total = artists.score * weight;
  if (as.length && bs.length) {
    weight += CONFIG.songWeight;
    total += songScore * CONFIG.songWeight;
  }
  if (a.genres.length && b.genres.length) {
    weight += CONFIG.genreWeight;
    total += genres.score * CONFIG.genreWeight;
  }
  return {
    score: total / weight,
    artists: artists.shared,
    songs,
    genres: genres.shared.map((g) => g.name),
    coverage: {
      songs: Math.min(as.length, bs.length),
      genres: Math.min(a.genres.length, b.genres.length),
    },
    meaningful: artists.shared.length >= CONFIG.minArtists,
  };
}
export function inScope(a: Profile, b: Profile, scope: Scope) {
  if (scope === "global") return true;
  const keys: ("country" | "region" | "city")[] =
    scope === "country"
      ? ["country"]
      : scope === "region"
        ? ["country", "region"]
        : ["country", "region", "city"];
  return keys.every(
    (k) => !!normalize(a[k]) && normalize(a[k]) === normalize(b[k]),
  );
}
export function matches(
  me: Stored,
  records: Stored[],
  scope: Scope,
  prioritizeContact = false,
) {
  if (!me.profile.participating) return [];
  return records
    .filter(
      (r) =>
        r.id !== me.id &&
        r.profile.participating &&
        inScope(me.profile, r.profile, scope),
    )
    .map((r) => {
      const e = compare(me.profile, r.profile);
      const reachable =
        e.artists.length >= CONFIG.contactArtists &&
        (r.contactAvailable ??
          Boolean(
            (r.profile.shareContact && r.profile.instagram) ||
              (r.profile.shareEmail && r.profile.email),
          ));
      return { r, e, reachable };
    })
    .filter((x) => x.e.meaningful)
    .sort(
      (a, b) =>
        (prioritizeContact ? Number(b.reachable) - Number(a.reachable) : 0) ||
        b.e.score - a.e.score ||
        a.r.id.localeCompare(b.r.id),
    )
    .slice(0, CONFIG.maxMatches)
    .map(({ r, e }) => ({
      id: r.id,
      name: r.profile.name,
      evidence: e,
      location: r.profile.showLocation
        ? [r.profile.city, r.profile.region, r.profile.country]
            .filter(Boolean)
            .join(", ")
        : "",
      email:
        r.profile.shareEmail && e.artists.length >= CONFIG.contactArtists
          ? r.profile.email
          : "",
      instagram:
        r.profile.shareContact && e.artists.length >= CONFIG.contactArtists
          ? r.profile.instagram
          : "",
    }));
}
export type Match = ReturnType<typeof matches>[number];
export function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function hashToken(token: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export function validToken(token: string) {
  return /^[a-f0-9]{64}$/.test(token);
}
