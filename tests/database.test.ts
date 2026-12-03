import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, afterEach, it, expect } from "vitest";
import { emptyProfile, hashToken, matches, type Profile } from "../shared/core";
import {
  indexKeys,
  toColumns,
  createArguments,
  fromRow,
  type ProfileRow,
} from "../shared/storage";
const db = new PGlite();
const legacyToken = "1".repeat(64);
let legacyId: string;
const p: Profile = {
  ...emptyProfile(),
  name: "موسيقى",
  adult: true,
  artists: ["Björk", "宇多田ヒカル", "SZA", "Lorde", "أم كلثوم"],
  songs: [
    { title: "Song...", artist: "Björk" },
    { title: "Another", artist: "" },
    { title: "", artist: "" },
  ],
  genres: ["Pop"],
  minutes: 21701,
  country: "United States",
  region: "Oregon",
  city: "O'Fallon",
  showLocation: true,
  instagram: "example",
  shareContact: true,
};
const createSql =
  "select public.create_profile(" +
  Array.from({ length: 19 }, (_, i) => "$" + (i + 1)).join(",") +
  ") as id";
const args = (p: Profile, hash: string) =>
  Object.values(createArguments(p, hash));
beforeAll(async () => {
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await db.exec(
    readFileSync("supabase/migrations/202612020001_wrapmatch.sql", "utf8"),
  );
  await db.exec("update public.app_settings set signups_paused=false");
  const r = await db.query<{ create_profile: string }>(
    "select public.create_profile($1,$2,$3,$4)",
    [
      await hashToken(legacyToken),
      p,
      indexKeys(p).artist_keys,
      indexKeys(p).song_keys,
    ],
  );
  legacyId = r.rows[0].create_profile;
  await db.query("select public.create_profile($1,$2,$3,$4)", [
    "b".repeat(64),
    {
      ...p,
      participating: false,
      shareContact: false,
      songs: [],
      genres: [],
      minutes: null,
    },
    indexKeys(p).artist_keys,
    indexKeys(p).song_keys,
  ]);
  await db.exec("update public.app_settings set signups_paused=true");
  await db.exec(
    readFileSync("supabase/migrations/202612020002_typed_profiles.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612030001_email_contact.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612030002_candidate_limit.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612030003_contact_priority.sql",
      "utf8",
    ),
  );
});
beforeEach(async () => db.exec("begin"));
afterEach(async () => {
  await db.exec("reset role");
  await db.exec("rollback");
});
afterAll(async () => db.close());
it("backfills all legacy data, ranked song pairings, tokens and IDs without stored JSON", async () => {
  const r = await db.query<ProfileRow>(
    "select * from public.profiles where token_hash=$1",
    [await hashToken(legacyToken)],
  );
  expect(fromRow(r.rows[0])).toEqual({
    id: legacyId,
    token_hash: await hashToken(legacyToken),
    profile: p,
  });
  const cols = await db.query<{ column_name: string; data_type: string }>(
    "select column_name,data_type from information_schema.columns where table_schema='public' and table_name='profiles'",
  );
  expect(cols.rows.some((c) => ["json", "jsonb"].includes(c.data_type))).toBe(
    false,
  );
  expect(cols.rows.some((c) => c.column_name === "profile")).toBe(false);
  expect(
    cols.rows.find((c) => c.column_name === "adult_confirmed")?.data_type,
  ).toBe("boolean");
  expect(
    cols.rows.find((c) => c.column_name === "listening_minutes")?.data_type,
  ).toBe("integer");
  const withdrawn = (
    await db.query<ProfileRow>(
      "select * from public.profiles where token_hash=$1",
      ["b".repeat(64)],
    )
  ).rows[0];
  expect(fromRow(withdrawn).profile).toEqual({
    ...p,
    participating: false,
    shareContact: false,
    songs: [],
    genres: [],
    minutes: null,
  });
});
it("retains RLS and denies direct access and privileged RPCs to public roles", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec("savepoint denied; set role " + role);
    await expect(db.query("select * from public.profiles")).rejects.toThrow();
    await db.exec("rollback to savepoint denied");
    await db.exec("savepoint rpc_denied; set role " + role);
    await expect(
      db.query("select public.consume_rate('a',2,60)"),
    ).rejects.toThrow();
    await db.exec("rollback to savepoint rpc_denied");
  }
  expect(
    (
      await db.query<{ relrowsecurity: boolean }>(
        "select relrowsecurity from pg_class where oid='public.profiles'::regclass",
      )
    ).rows[0].relrowsecurity,
  ).toBe(true);
});
it("starts paused and preserves the cap under the new typed create RPC", async () => {
  await db.exec("savepoint paused");
  await expect(db.query(createSql, args(p, "c".repeat(64)))).rejects.toThrow(
    "Signups",
  );
  await db.exec("rollback to savepoint paused");
  await db.exec(
    "update public.app_settings set signups_paused=false,max_profiles=3",
  );
  await db.query(createSql, args(p, "c".repeat(64)));
  await db.exec("savepoint cap");
  await expect(db.query(createSql, args(p, "d".repeat(64)))).rejects.toThrow(
    "Signups",
  );
  await db.exec("rollback to savepoint cap");
});
it("returns bounded typed candidates without contact columns, tokens, self or withdrawn profiles", async () => {
  const rows = await db.query<ProfileRow>(
    "select * from public.match_candidates($1,$2,$3,300)",
    [
      indexKeys(p).artist_keys,
      indexKeys(p).song_keys,
      "00000000-0000-0000-0000-000000000000",
    ],
  );
  expect(rows.rows).toHaveLength(1);
  expect(rows.rows[0]).not.toHaveProperty("instagram_handle");
  expect(rows.rows[0]).not.toHaveProperty("share_contact");
  expect(rows.rows[0]).not.toHaveProperty("email_address");
  expect(rows.rows[0]).not.toHaveProperty("share_email");
  expect(rows.rows[0].contact_available).toBe(true);
  expect(rows.rows[0]).not.toHaveProperty("token_hash");
  expect(rows.rows[0]).not.toHaveProperty("profile");
  expect(
    (
      await db.query("select * from public.match_candidates($1,$2,$3,300)", [
        indexKeys(p).artist_keys,
        indexKeys(p).song_keys,
        legacyId,
      ])
    ).rows,
  ).toHaveLength(0);
  const me = { id: "me", token_hash: "", profile: p };
  expect(matches(me, rows.rows.map(fromRow), "global")[0].instagram).toBe("");
});
it("supports typed editing, consent revocation, withdrawal and deletion", async () => {
  await db.query(
    "update public.profiles set display_name=$1,share_contact=false where id=$2",
    ["Edited", legacyId],
  );
  let r = (
    await db.query<ProfileRow>("select * from public.profiles where id=$1", [
      legacyId,
    ])
  ).rows[0];
  expect(fromRow(r).profile.name).toBe("Edited");
  expect(fromRow(r).profile.shareContact).toBe(false);
  await db.query("update public.profiles set participating=false where id=$1", [
    legacyId,
  ]);
  expect(
    (
      await db.query("select * from public.match_candidates($1,$2,$3,300)", [
        indexKeys(p).artist_keys,
        indexKeys(p).song_keys,
        "00000000-0000-0000-0000-000000000000",
      ])
    ).rows,
  ).toHaveLength(0);
  await db.query("delete from public.profiles where id=$1", [legacyId]);
  expect(
    (
      await db.query("select id from public.profiles where token_hash=$1", [
        await hashToken(legacyToken),
      ])
    ).rows,
  ).toHaveLength(0);
});
it("enforces typed list limits, song pair lengths, adulthood, minutes and contact constraints", async () => {
  for (const [column, value] of [
    ["top_artists", ["A"]],
    ["top_artists", [["A", "B", "C", "D", "E"]]],
    ["song_artists", []],
    ["adult_confirmed", false],
    ["listening_minutes", -1],
    ["instagram_handle", ""],
  ] as const) {
    await db.exec("savepoint invalid");
    await expect(
      db.query(`update public.profiles set ${column}=$1 where id=$2`, [
        value,
        legacyId,
      ]),
    ).rejects.toThrow();
    await db.exec("rollback to savepoint invalid");
  }
});
it("preserves old signup calls and independently stores email consent", async () => {
  await db.exec("update public.app_settings set signups_paused=false");
  const legacySql =
    "select public.create_profile(" +
    Array.from({ length: 17 }, (_, i) => "$" + (i + 1)).join(",") +
    ") as id";
  await db.query(legacySql, args(p, "c".repeat(64)).slice(0, 17));
  const old = (
    await db.query<ProfileRow>("select * from profiles where token_hash=$1", [
      "c".repeat(64),
    ])
  ).rows[0];
  expect(fromRow(old).profile).toMatchObject({ email: "", shareEmail: false });
  await db.query(
    createSql,
    args(
      {
        ...p,
        email: "music@example.com",
        shareEmail: true,
        shareContact: false,
      },
      "d".repeat(64),
    ),
  );
  const fresh = (
    await db.query<ProfileRow>("select * from profiles where token_hash=$1", [
      "d".repeat(64),
    ])
  ).rows[0];
  expect(fromRow(fresh).profile).toMatchObject({
    email: "music@example.com",
    shareEmail: true,
    shareContact: false,
  });
  for (const patch of [
    "email_address=''",
    "email_address='bad address'",
    "email_address=E'a@example.com\\r\\nBcc: x@example.com'",
  ]) {
    await db.exec("savepoint bad_email");
    await expect(
      db.query(`update profiles set ${patch} where id=$1`, [fresh.id]),
    ).rejects.toThrow();
    await db.exec("rollback to savepoint bad_email");
  }
});

it("allows more than 300 candidates while enforcing the new 5000 ceiling", async () => {
  const columns = { ...toColumns(p), ...indexKeys(p) };
  const placeholders = Object.keys(columns).map((_, i) => "$" + (i + 1));
  await db.query(
    `insert into profiles(token_hash,${Object.keys(columns).join(",")}) select md5(g::text)||md5(g::text),${placeholders.join(",")} from generate_series(1,5001) g`,
    Object.values(columns),
  );
  for (const [cap, expected] of [
    [301, 301],
    [5000, 5000],
    [10000, 5000],
    [0, 0],
  ]) {
    const result = await db.query<{ count: number }>(
      "select count(*)::integer as count from public.match_candidates($1,$2,$3,$4)",
      [indexKeys(p).artist_keys, [], legacyId, cap],
    );
    expect(result.rows[0].count).toBe(expected);
  }
});

it("returns only a consent-aware contact flag for candidate ranking", async () => {
  const candidate = async () =>
    (
      await db.query<ProfileRow>(
        "select * from public.match_candidates($1,$2,$3,5000)",
        [indexKeys(p).artist_keys, [], "00000000-0000-0000-0000-000000000000"],
      )
    ).rows[0];
  await db.query(
    "update profiles set share_contact=false, email_address='music@example.com',share_email=false where id=$1",
    [legacyId],
  );
  expect((await candidate()).contact_available).toBe(false);
  await db.query("update profiles set share_email=true where id=$1", [
    legacyId,
  ]);
  const shared = await candidate();
  expect(shared.contact_available).toBe(true);
  expect(shared).not.toHaveProperty("email_address");
  expect(shared).not.toHaveProperty("instagram_handle");
  await db.query("update profiles set share_email=false where id=$1", [
    legacyId,
  ]);
  expect((await candidate()).contact_available).toBe(false);
});
it("binds hostile city text as data, without executing SQL", async () => {
  const hostile = "x'); DROP TABLE public.profiles;--";
  await db.exec("update public.app_settings set signups_paused=false");
  await db.query(createSql, args({ ...p, city: hostile }, "c".repeat(64)));
  expect(
    (
      await db.query<{ city: string }>(
        "select city from public.profiles where token_hash=$1",
        ["c".repeat(64)],
      )
    ).rows[0].city,
  ).toBe(hostile);
  expect((await db.query("select * from public.profiles")).rows).toHaveLength(
    3,
  );
});
it("keeps persistent rate limits intact", async () => {
  expect(
    (
      await db.query<{ consume_rate: boolean }>(
        "select consume_rate('test',1,60)",
      )
    ).rows[0].consume_rate,
  ).toBe(true);
  expect(
    (
      await db.query<{ consume_rate: boolean }>(
        "select consume_rate('test',1,60)",
      )
    ).rows[0].consume_rate,
  ).toBe(false);
});
it("allows the service role to use new constraints and RPCs", async () => {
  await db.exec(
    "update public.app_settings set signups_paused=false; set role service_role",
  );
  expect(
    (await db.query(createSql, args(p, "c".repeat(64)))).rows,
  ).toHaveLength(1);
});
