import {
  CONFIG,
  validate,
  matches,
  hashToken,
  newToken,
  validToken,
  type Scope,
} from "../../../shared/core.ts";
import {
  PROFILE_SELECT,
  fromRow,
  toColumns,
  indexKeys,
  createArguments,
  type ProfileRow,
} from "../../../shared/storage.ts";
const env = (k: string) => Deno.env.get(k) || "";
const origins = () =>
  env("ALLOWED_ORIGINS")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
async function db(path: string, method = "GET", body?: unknown) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: env("SUPABASE_SERVICE_ROLE_KEY"),
      Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw Error("Database operation unavailable.");
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "",
    allowed = origins().includes(origin);
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store, private",
    Vary: "Origin",
    ...(allowed
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers":
            "content-type,apikey,x-management-token",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        }
      : {}),
  };
  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers });
  if (origin && !allowed) return respond({ error: "Origin not allowed." }, 403);
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return respond({ error: "Use POST." }, 405);
  try {
    if (!env("RATE_LIMIT_SALT") || !env("ALLOWED_ORIGINS"))
      return respond({ error: "Service configuration incomplete." }, 503);
    // Supabase gateway supplies x-forwarded-for. Verify this remains gateway-controlled before alternate hosting.
    const ip = (req.headers.get("x-forwarded-for") || "unknown")
      .split(",")[0]
      .trim();
    const ipHash = await hashToken(env("RATE_LIMIT_SALT") + ip);
    if (
      !(await db("rpc/consume_rate", "POST", {
        bucket: "ip:" + ipHash,
        max_hits: 120,
        seconds: 3600,
      }))
    )
      return respond({ error: "Too many requests. Try again later." }, 429);
    const reader = req.body?.getReader();
    if (!reader) return respond({ error: "Missing request body." }, 400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16000) {
        await reader.cancel();
        return respond({ error: "Request too large." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let pos = 0;
    for (const c of chunks) {
      bytes.set(c, pos);
      pos += c.length;
    }
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return respond({ error: "Invalid JSON." }, 400);
    }
    if (!body || typeof body !== "object")
      return respond({ error: "Invalid request." }, 400);
    const { action } = body;
    if (
      ![
        "create",
        "read",
        "matches",
        "update",
        "revoke-contact",
        "withdraw",
        "delete",
      ].includes(action)
    )
      return respond({ error: "Invalid operation." }, 400);
    if (action === "create") {
      if (
        !(await db("rpc/consume_rate", "POST", {
          bucket: "signup:" + ipHash,
          max_hits: 5,
          seconds: 86400,
        }))
      )
        return respond(
          { error: "Signup limit reached. Try another day." },
          429,
        );
      let p;
      try {
        p = validate(body.profile);
        if (!p.participating)
          throw Error("Choose participation to create a matching profile.");
      } catch (e) {
        return respond({ error: (e as Error).message }, 400);
      }
      const token = newToken();
      try {
        await db(
          "rpc/create_profile",
          "POST",
          createArguments(p, await hashToken(token)),
        );
      } catch {
        return respond(
          { error: "Signups are paused or unavailable. Please try later." },
          503,
        );
      }
      return respond({ token, profile: p });
    }
    const token = req.headers.get("x-management-token") || "";
    if (!validToken(token))
      return respond({ error: "Unable to authorize this private link." }, 401);
    const hash = await hashToken(token);
    const rows = await db(
      `profiles?token_hash=eq.${hash}&select=${PROFILE_SELECT}`,
    );
    const me = rows[0] ? fromRow(rows[0] as ProfileRow) : undefined;
    if (!me)
      return respond({ error: "Unable to authorize this private link." }, 401);
    if (
      !(await db("rpc/consume_rate", "POST", {
        bucket: "token:" + hash,
        max_hits: 60,
        seconds: 3600,
      }))
    )
      return respond({ error: "Too many requests. Try again later." }, 429);
    if (action === "read") return respond({ profile: me.profile });
    if (action === "matches") {
      if (
        body.prioritizeContact !== undefined &&
        typeof body.prioritizeContact !== "boolean"
      )
        return respond({ error: "Invalid match preference." }, 400);
      const prioritizeContact = body.prioritizeContact === true;
      if (!["global", "country", "region", "city"].includes(body.scope))
        return respond({ error: "Invalid location filter." }, 400);
      if (
        !(await db("rpc/consume_rate", "POST", {
          bucket: "match:" + hash,
          max_hits: 20,
          seconds: 3600,
        }))
      )
        return respond(
          { error: "Match refresh limit reached. Try later." },
          429,
        );
      if (!me.profile.participating) return respond({ matches: [] });
      // Fetch bounded pages so a single database API response cannot truncate
      // the larger pool at its default row limit. Score after collecting pages.
      const candidates: ProfileRow[] = [];
      const keys = indexKeys(me.profile);
      const pageSize = 500;
      for (let offset = 0; offset < CONFIG.candidateLimit; offset += pageSize) {
        const limit = Math.min(pageSize, CONFIG.candidateLimit - offset);
        const page: ProfileRow[] = await db(
          `rpc/match_candidates?offset=${offset}&limit=${limit}`,
          "POST",
          {
            keys: keys.artist_keys,
            songs: keys.song_keys,
            own_id: me.id,
            cap: CONFIG.candidateLimit,
          },
        );
        candidates.push(...page);
        if (page.length < limit) break;
      }
      let found = matches(
        me,
        candidates.map((r: ProfileRow) => fromRow(r)),
        body.scope as Scope,
        prioritizeContact,
      );
      // Re-read each returned candidate to honor deletion, withdrawal and consent changes since retrieval.
      const fresh = await Promise.all(
        found.map(async (m) => {
          const rs = await db(
            `profiles?id=eq.${m.id}&participating=eq.true&select=${PROFILE_SELECT}`,
          );
          if (!rs[0]) return null;
          return fromRow(rs[0]);
        }),
      );
      found = matches(
        me,
        fresh.filter((m): m is NonNullable<typeof m> => m !== null),
        body.scope,
        prioritizeContact,
      );
      return respond({ matches: found });
    }
    if (action === "delete") {
      await db(`profiles?id=eq.${me.id}&token_hash=eq.${hash}`, "DELETE");
      return respond({});
    }
    // Consent and withdrawal touch only their own columns, so they cannot overwrite
    // concurrent music/location edits or require repairing legacy location labels.
    if (action === "withdraw" || action === "revoke-contact") {
      const patch =
        action === "withdraw"
          ? { participating: false, share_contact: false, share_email: false }
          : { share_contact: false, share_email: false };
      const updated = await db(
        `profiles?id=eq.${me.id}&token_hash=eq.${hash}&select=${PROFILE_SELECT}`,
        "PATCH",
        patch,
      );
      return respond({ profile: fromRow(updated[0]).profile });
    }
    let p;
    try {
      p = validate(body.profile);
    } catch (e) {
      return respond({ error: (e as Error).message }, 400);
    }
    await db(`profiles?id=eq.${me.id}&token_hash=eq.${hash}`, "PATCH", {
      ...toColumns(p),
      ...indexKeys(p),
    });
    return respond({ profile: p });
  } catch {
    return respond({ error: "Service unavailable. Please try again." }, 503);
  }
});
