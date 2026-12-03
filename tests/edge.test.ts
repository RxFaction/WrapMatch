import { beforeEach, it, expect, vi } from "vitest";
import { emptyProfile, newToken, hashToken, type Stored } from "../shared/core";
import { fromRow, toColumns } from "../shared/storage";
let handler: (r: Request) => Promise<Response>,
  rows: Stored[] = [],
  rateAllowed = true;
const env: Record<string, string> = {
  SUPABASE_URL: "https://db.test",
  SUPABASE_SERVICE_ROLE_KEY: "server-only",
  ALLOWED_ORIGINS: "https://app.test",
  RATE_LIMIT_SALT: "test-salt",
};
vi.stubGlobal("Deno", {
  env: { get: (key: string) => env[key] },
  serve: (h: typeof handler) => (handler = h),
});
vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
  const u = new URL(url),
    path = u.pathname.split("/").pop(),
    body = options.body ? JSON.parse(options.body as string) : null;
  let result: unknown = null;
  if (path === "consume_rate") result = rateAllowed;
  else if (path === "create_profile") {
    const columns = Object.fromEntries(
      Object.entries(body)
        .filter(([k]) => k.startsWith("p_"))
        .map(([k, v]) => [k.slice(2), v]),
    );
    expect(body).not.toHaveProperty("p_profile");
    rows.push(
      fromRow({
        id: crypto.randomUUID(),
        ...columns,
        token_hash: body.p_hash,
      } as Parameters<typeof fromRow>[0]),
    );
    result = rows.at(-1)!.id;
  } else if (path === "match_candidates")
    result = rows
      .filter((r) => r.profile.participating && r.id !== body.own_id)
      .slice(0, body.cap)
      .slice(
        Number(u.searchParams.get("offset") || 0),
        Number(u.searchParams.get("offset") || 0) +
          Number(u.searchParams.get("limit") || 500),
      )
      .map((r) => {
        const {
          instagram_handle: _,
          share_contact: __,
          email_address: ___,
          share_email: ____,
          ...columns
        } = toColumns(r.profile);
        return {
          id: r.id,
          ...columns,
          contact_available: Boolean(
            (r.profile.shareContact && r.profile.instagram) ||
              (r.profile.shareEmail && r.profile.email),
          ),
        };
      });
  else if (path === "profiles") {
    let selected = rows.filter(
      (r) =>
        (!u.searchParams.has("token_hash") ||
          u.searchParams.get("token_hash") === "eq." + r.token_hash) &&
        (!u.searchParams.has("id") ||
          u.searchParams.get("id") === "eq." + r.id) &&
        (!u.searchParams.has("participating") || r.profile.participating),
    );
    if (options.method === "DELETE") {
      rows = rows.filter((r) => !selected.includes(r));
    } else if (options.method === "PATCH") {
      selected.forEach((r) => {
        expect(body).not.toHaveProperty("profile");
        r.profile = fromRow({
          id: r.id,
          ...toColumns(r.profile),
          ...body,
        }).profile;
      });
    }
    result = selected.map((r) => ({ id: r.id, ...toColumns(r.profile) }));
  }
  return new Response(JSON.stringify(result), { status: 200 });
});
await import("../supabase/functions/wrapmatch/index");
const call = (
  action: string,
  token = "",
  extra: Record<string, unknown> = {},
) =>
  handler(
    new Request("https://edge.test", {
      method: "POST",
      headers: { origin: "https://app.test", "x-management-token": token },
      body: JSON.stringify({ action, scope: "global", ...extra }),
    }),
  );
const p = {
  ...emptyProfile(),
  name: "Actual participant",
  adult: true,
  artists: ["A", "B", "C", "D", "E"],
};
beforeEach(() => {
  rows = [];
  rateAllowed = true;
});
it("production starts empty and never fabricates participants", async () => {
  const r = await call("create", "", { profile: p });
  const { token } = await r.json();
  expect(r.status).toBe(200);
  expect(rows).toHaveLength(1);
  expect(rows[0].token_hash).not.toBe(token);
  expect((await (await call("matches", token)).json()).matches).toEqual([]);
});
it("requires authorization on every private operation with generic errors", async () => {
  for (const action of [
    "read",
    "matches",
    "update",
    "revoke-contact",
    "withdraw",
    "delete",
  ]) {
    const a = await call(action, "guessed"),
      b = await call(action, newToken());
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(await a.json()).toEqual(await b.json());
  }
});
it("enforces adult confirmation, limits, and origins", async () => {
  expect(
    (await call("create", "", { profile: { ...p, adult: false } })).status,
  ).toBe(400);
  rateAllowed = false;
  expect((await call("create", "", { profile: p })).status).toBe(429);
  expect(
    (
      await handler(
        new Request("https://edge.test", {
          method: "POST",
          headers: { origin: "https://evil.test" },
        }),
      )
    ).status,
  ).toBe(403);
});
it("checks consent from fresh records; editing, withdrawal and deletion take effect", async () => {
  const { token } = await (await call("create", "", { profile: p })).json();
  rows.push({
    id: crypto.randomUUID(),
    token_hash: await hashToken(newToken()),
    profile: {
      ...p,
      name: "Other",
      instagram: "shared",
      shareContact: true,
      email: "other@example.com",
      shareEmail: true,
    },
  });
  expect(
    (await (await call("matches", token)).json()).matches[0].instagram,
  ).toBe("shared");
  rows[1].profile.shareContact = false;
  expect((await (await call("matches", token)).json()).matches[0].email).toBe(
    "other@example.com",
  );
  rows[1].profile.shareEmail = false;
  expect((await (await call("matches", token)).json()).matches[0].email).toBe(
    "",
  );
  expect(
    (await (await call("matches", token)).json()).matches[0].instagram,
  ).toBe("");
  expect(
    (await call("update", token, { profile: { ...p, name: "Edited" } })).status,
  ).toBe(200);
  expect((await (await call("read", token)).json()).profile.name).toBe(
    "Edited",
  );
  await call("withdraw", token);
  expect((await (await call("matches", token)).json()).matches).toEqual([]);
  await call("delete", token);
  expect((await call("read", token)).status).toBe(401);
});
it("rejects oversized bodies and invalid filters, sends no-store", async () => {
  expect(
    (await call("create", "", { profile: { ...p, name: "x".repeat(17000) } }))
      .status,
  ).toBe(413);
  const { token } = await (await call("create", "", { profile: p })).json();
  expect((await call("matches", token, { scope: "radius" })).status).toBe(400);
  expect((await call("read", token)).headers.get("cache-control")).toContain(
    "no-store",
  );
});
it("rejects city injection attempts and forged state selections at the backend boundary", async () => {
  for (const city of [
    "<img src=x onerror=alert(1)>",
    "x'); DROP TABLE profiles;--",
  ]) {
    const r = await call("create", "", {
      profile: { ...p, country: "United States", region: "Oregon", city },
    });
    expect(r.status).toBe(400);
    expect(rows).toHaveLength(0);
  }
  expect(
    (
      await call("create", "", {
        profile: {
          ...p,
          country: "United States",
          region: "Ontario",
          city: "Toronto",
        },
      })
    ).status,
  ).toBe(400);
  const r = await call("create", "", {
    profile: {
      ...p,
      country: "United States",
      region: "Oregon",
      city: "O'Fallon",
    },
  });
  expect(r.status).toBe(200);
  expect(rows[0].profile.city).toBe("O'Fallon");
});

it("lets legacy profiles revoke contact without first correcting old location labels", async () => {
  const token = newToken();
  rows.push({
    id: crypto.randomUUID(),
    token_hash: await hashToken(token),
    profile: {
      ...p,
      country: "US",
      region: "custom state",
      city: "Old city",
      shareContact: true,
      instagram: "example",
      email: "example@example.com",
      shareEmail: true,
    },
  });
  const r = await call("revoke-contact", token);
  expect(r.status).toBe(200);
  expect(rows[0].profile.shareContact).toBe(false);
  expect(rows[0].profile.shareEmail).toBe(false);
});

it("saves optional email and withdraws both contact consents", async () => {
  const result = await call("create", "", {
    profile: { ...p, email: "music@example.com", shareEmail: true },
  });
  expect(result.status).toBe(200);
  const { token } = await result.json();
  expect((await (await call("read", token)).json()).profile).toMatchObject({
    email: "music@example.com",
    shareEmail: true,
  });
  await call("withdraw", token);
  expect(rows[0].profile).toMatchObject({
    participating: false,
    shareEmail: false,
    shareContact: false,
  });
});

it("scores candidates beyond the first page before selecting the best five", async () => {
  const { token } = await (await call("create", "", { profile: p })).json();
  for (let i = 0; i < 501; i++) {
    rows.push({
      id: crypto.randomUUID(),
      token_hash: "",
      profile: { ...p, name: "Earlier", artists: [...p.artists].reverse() },
    });
  }
  const newestId = crypto.randomUUID();
  rows.push({
    id: newestId,
    token_hash: "",
    profile: { ...p, name: "Newest strongest match" },
  });
  const response = await call("matches", token);
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.matches).toHaveLength(5);
  expect(result.matches[0].id).toBe(newestId);
});

it("prioritizes a sixth reachable candidate and honors subsequent consent revocation", async () => {
  const { token } = await (await call("create", "", { profile: p })).json();
  for (let i = 0; i < 5; i++)
    rows.push({
      id: crypto.randomUUID(),
      token_hash: "",
      profile: { ...p, name: "Closest" },
    });
  const sixth: Stored = {
    id: crypto.randomUUID(),
    token_hash: "",
    profile: {
      ...p,
      name: "Reachable",
      artists: ["A", "B", "C", "X", "Y"],
      email: "hello@example.com",
      shareEmail: true,
    },
  };
  rows.push(sixth);
  expect(
    (await (await call("matches", token)).json()).matches.some(
      (m: { id: string }) => m.id === sixth.id,
    ),
  ).toBe(false);
  const prioritized = (
    await (await call("matches", token, { prioritizeContact: true })).json()
  ).matches;
  expect(prioritized).toHaveLength(5);
  expect(prioritized[0]).toMatchObject({
    id: sixth.id,
    email: "hello@example.com",
  });
  expect(prioritized[0]).not.toHaveProperty("contact_available");
  sixth.profile.shareEmail = false;
  expect(
    (
      await (await call("matches", token, { prioritizeContact: true })).json()
    ).matches.some((m: { id: string }) => m.id === sixth.id),
  ).toBe(false);
  expect(
    (await call("matches", token, { prioritizeContact: "true" })).status,
  ).toBe(400);
});
