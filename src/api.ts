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
  type Match,
} from "../shared/core";
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
if (Boolean(url) !== Boolean(key))
  throw Error(
    "Configure both Supabase frontend variables, or leave both empty for demo.",
  );
export const demo = !url;
const STORE = "wrapmatch-demo-v1",
  RETURN = demo ? "wrapmatch-demo-link" : "wrapmatch-live-link";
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
export function resetDemo() {
  if (!demo) return;
  localStorage.removeItem(STORE);
  localStorage.removeItem(RETURN);
  location.hash = "";
  location.reload();
}
export function savedToken() {
  return location.hash.startsWith("#manage=")
    ? location.hash.slice(8)
    : (() => {
        try {
          return localStorage.getItem(RETURN) || "";
        } catch {
          return "";
        }
      })();
}
export function remember(token: string) {
  location.hash = "manage=" + token;
  try {
    localStorage.setItem(RETURN, token);
  } catch {
    /* Fragment still preserves the private link when storage is unavailable. */
  }
}
export function forget() {
  try {
    localStorage.removeItem(RETURN);
  } catch {
    /* The server-side deletion still takes effect. */
  }
  history.replaceState(null, "", location.pathname);
}
export async function request(
  action: string,
  token = "",
  profile?: Profile,
  scope: Scope = "global",
): Promise<{ profile?: Profile; token?: string; matches?: Match[] }> {
  if (!demo) {
    const response = await fetch(`${url}/functions/v1/wrapmatch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key!,
        "X-Management-Token": token,
      },
      body: JSON.stringify({ action, profile, scope }),
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Request failed. Try again.");
    return result;
  }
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
  if (action === "matches") return { matches: matches(me, all, scope) };
  if (action === "revoke-contact") me.profile.shareContact = false;
  else if (action === "update") me.profile = validate(profile);
  else if (action === "withdraw") {
    me.profile.participating = false;
    me.profile.shareContact = false;
  } else if (action === "delete") all.splice(all.indexOf(me), 1);
  else throw Error("Unknown operation.");
  localStorage.setItem(STORE, JSON.stringify(all));
  return { profile: action === "delete" ? undefined : me.profile };
}
