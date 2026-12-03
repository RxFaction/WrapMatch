import { normalize, type Profile, type Stored } from "./core.ts";
export type ProfileColumns = {
  display_name: string;
  adult_confirmed: boolean;
  participating: boolean;
  top_artists: string[];
  song_titles: string[];
  song_artists: string[];
  genres: string[];
  listening_minutes: number | null;
  country: string;
  region: string;
  city: string;
  display_location: boolean;
  instagram_handle: string;
  share_contact: boolean;
};
export type ProfileRow = Omit<
  ProfileColumns,
  "instagram_handle" | "share_contact"
> &
  Partial<Pick<ProfileColumns, "instagram_handle" | "share_contact">> & {
    id: string;
    token_hash?: string;
  };
// Explicit projections keep future columns from accidentally entering API responses.
export const PROFILE_SELECT =
  "id,display_name,adult_confirmed,participating,top_artists,song_titles,song_artists,genres,listening_minutes,country,region,city,display_location,instagram_handle,share_contact";
export function toColumns(p: Profile): ProfileColumns {
  return {
    display_name: p.name,
    adult_confirmed: p.adult,
    participating: p.participating,
    top_artists: p.artists,
    song_titles: p.songs.map((s) => s.title),
    song_artists: p.songs.map((s) => s.artist),
    genres: p.genres,
    listening_minutes: p.minutes,
    country: p.country,
    region: p.region,
    city: p.city,
    display_location: p.showLocation,
    instagram_handle: p.instagram,
    share_contact: p.shareContact,
  };
}
export function fromRow(row: ProfileRow): Stored {
  return {
    id: row.id,
    token_hash: row.token_hash || "",
    profile: {
      name: row.display_name,
      adult: row.adult_confirmed,
      participating: row.participating,
      artists: row.top_artists,
      songs: row.song_titles.map((title, i) => ({
        title,
        artist: row.song_artists[i] || "",
      })),
      genres: row.genres,
      minutes: row.listening_minutes,
      country: row.country,
      region: row.region,
      city: row.city,
      showLocation: row.display_location,
      instagram: row.instagram_handle || "",
      shareContact: row.share_contact ?? false,
    },
  };
}
export function indexKeys(p: Profile) {
  return {
    artist_keys: p.artists.map(normalize),
    song_keys: p.songs
      .filter((s) => s.title)
      .map((s) => normalize(s.title) + "|" + normalize(s.artist)),
  };
}
export function createArguments(p: Profile, hash: string) {
  return {
    p_hash: hash,
    ...Object.fromEntries(
      Object.entries(toColumns(p)).map(([key, value]) => ["p_" + key, value]),
    ),
    p_artists: indexKeys(p).artist_keys,
    p_songs: indexKeys(p).song_keys,
  };
}
