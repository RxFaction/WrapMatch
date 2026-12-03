import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { emptyProfile } from "../shared/core";
import { fromRow, type ProfileRow } from "../shared/storage";
const legacy = readFileSync(
  "supabase/migrations/202612020001_wrapmatch.sql",
  "utf8",
);
const typed = readFileSync(
  "supabase/migrations/202612020002_typed_profiles.sql",
  "utf8",
);
const reverse = readFileSync(
  "supabase/rollback/typed_profiles_to_json.sql",
  "utf8",
);
const {
  email: _email,
  shareEmail: _shareEmail,
  ...legacyDefaults
} = emptyProfile();
const p = {
  ...legacyDefaults,
  name: "Björk fan",
  adult: true,
  artists: ["A", "B", "C", "D", "E"],
  songs: [
    { title: "Song", artist: "Artist" },
    { title: "", artist: "" },
  ],
  genres: ["Pop"],
  minutes: 21701,
};
async function initial(db: PGlite) {
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;",
  );
  await db.exec(legacy);
  await db.exec("update public.app_settings set signups_paused=false");
}
it("rolls back the entire migration on invalid existing data, preserving the original row and RPC", async () => {
  const db = new PGlite();
  try {
    await initial(db);
    await db.query("select public.create_profile($1,$2,$3,$4)", [
      "a".repeat(64),
      { ...p, name: "" },
      p.artists,
      [],
    ]);
    await expect(db.exec(typed)).rejects.toThrow();
    await db.exec("rollback");
    const r = await db.query<{ profile: typeof p }>(
      "select profile from public.profiles",
    );
    expect(r.rows[0].profile).toEqual({ ...p, name: "" });
    expect(
      (
        await db.query("select public.create_profile($1,$2,$3,$4)", [
          "b".repeat(64),
          p,
          p.artists,
          [],
        ])
      ).rows,
    ).toHaveLength(1);
  } finally {
    await db.close();
  }
});
it("reverses and reapplies the migration without changing IDs, hashes, timestamps or profile fields", async () => {
  const db = new PGlite();
  try {
    await initial(db);
    await db.query("select public.create_profile($1,$2,$3,$4)", [
      "a".repeat(64),
      p,
      p.artists,
      [],
    ]);
    const before = (
      await db.query<{
        id: string;
        token_hash: string;
        created_at: string;
        profile: typeof p;
      }>("select id,token_hash,created_at,profile from public.profiles")
    ).rows[0];
    await db.exec(typed);
    const indexes = await db.query<{ indexdef: string }>(
      "select indexdef from pg_indexes where tablename='profiles' and indexname in ('profile_artists','profile_songs')",
    );
    expect(indexes.rows).toHaveLength(2);
    expect(
      indexes.rows.every(
        (i) =>
          i.indexdef.includes("USING gin") &&
          i.indexdef.includes("participating"),
      ),
    ).toBe(true);
    await db.exec(reverse);
    expect(
      (
        await db.query(
          "select id,token_hash,created_at,profile from public.profiles",
        )
      ).rows[0],
    ).toEqual(before);
    await db.exec(typed);
    const row = (await db.query<ProfileRow>("select * from public.profiles"))
      .rows[0];
    expect(fromRow(row).profile).toEqual({
      ...p,
      email: "",
      shareEmail: false,
    });
    expect(row.id).toBe(before.id);
    expect(row.token_hash).toBe(before.token_hash);
  } finally {
    await db.close();
  }
});
