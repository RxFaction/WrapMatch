// Development-only preview. api.ts imports this module only in an explicitly enabled development build.
import {
  emptyProfile,
  hashToken,
  newToken,
  validToken,
  validate,
  matches,
  type Profile,
  type Stored,
  type Scope,
} from "../shared/core";
const STORE = "wrapmatch-demo-v1";
const seeds = (): Stored[] =>
  [
    [
      "demo-alex",
      "Alex",
      "London",
      "England",
      "United Kingdom",
      ["Charli xcx", "Billie Eilish", "Chappell Roan", "SZA", "Lorde"],
    ],
    [
      "demo-river",
      "River",
      "Portland",
      "Oregon",
      "United States",
      [
        "SZA",
        "Frank Ocean",
        "Tyler, The Creator",
        "Kendrick Lamar",
        "Billie Eilish",
      ],
    ],
    [
      "demo-jules",
      "Jules",
      "London",
      "England",
      "United Kingdom",
      [
        "Lorde",
        "Charli xcx",
        "Caroline Polachek",
        "Chappell Roan",
        "The Marías",
      ],
    ],
  ].map(([id, name, city, region, country, artists]) => ({
    id: id as string,
    token_hash: "synthetic-unmanageable",
    profile: {
      ...emptyProfile(),
      name: name as string,
      adult: true,
      artists: artists as string[],
      city: city as string,
      region: region as string,
      country: country as string,
      showLocation: true,
    },
  }));
function records() {
  try {
    return (
      (JSON.parse(localStorage.getItem(STORE) || "null") as Stored[]) || seeds()
    );
  } catch {
    throw Error("Demo storage is unreadable. Reset demo data to continue.");
  }
}
export async function previewRequest(
  action: string,
  token = "",
  profile?: Profile,
  scope: Scope = "global",
  prioritizeContact = false,
) {
  const all = records();
  if (action === "create") {
    const p = validate(profile),
      raw = newToken();
    all.push({
      id: crypto.randomUUID(),
      profile: p,
      token_hash: await hashToken(raw),
    });
    localStorage.setItem(STORE, JSON.stringify(all));
    return { profile: p, token: raw };
  }
  if (!validToken(token)) throw Error("Unable to authorize this private link.");
  const hash = await hashToken(token);
  const me = all.find((r) => r.token_hash === hash);
  if (!me) throw Error("Unable to authorize this private link.");
  if (action === "read") return { profile: me.profile };
  if (action === "matches")
    return { matches: matches(me, all, scope, prioritizeContact) };
  if (action === "revoke-contact") {
    me.profile.shareContact = false;
    me.profile.shareEmail = false;
  } else if (action === "update") me.profile = validate(profile);
  else if (action === "withdraw") {
    me.profile.participating = false;
    me.profile.shareEmail = false;
    me.profile.shareContact = false;
  } else if (action === "delete") all.splice(all.indexOf(me), 1);
  else throw Error("Unknown operation.");
  localStorage.setItem(STORE, JSON.stringify(all));
  return { profile: action === "delete" ? undefined : me.profile };
}
