import { type Profile, type Scope, type Match } from "../shared/core";
import copy from "./locales/en.json";
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?.trim()
  .replace(/\/+$/, "");
const key = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
)?.trim();
// Production always uses the live service. Missing configuration never enables local data.
export const demo =
  import.meta.env.DEV && import.meta.env.VITE_LOCAL_PREVIEW === "true";
export const serviceAvailable = demo || Boolean(url && key);
const RETURN = demo ? "wrapmatch-demo-link" : "wrapmatch-live-link";
export class PublicError extends Error {
  constructor(
    message: string,
    public kind = "request",
  ) {
    super(message);
  }
}
export function savedToken() {
  if (location.hash.startsWith("#manage=")) return location.hash.slice(8);
  try {
    return localStorage.getItem(RETURN) || "";
  } catch {
    return "";
  }
}
export function remember(token: string) {
  history.replaceState(null, "", `${location.pathname}#manage=${token}`);
  try {
    localStorage.setItem(RETURN, token);
  } catch {
    /* The private link remains available in the address bar. */
  }
}
export function forget() {
  try {
    localStorage.removeItem(RETURN);
  } catch {
    /* Deletion on the service still takes effect. */
  }
  history.replaceState(null, "", location.pathname);
}
export function publicMessage(error: unknown) {
  if (error instanceof PublicError) return error.message;
  const message = error instanceof Error ? error.message : "";
  return (
    (copy.validation as Record<string, string>)[message] ||
    copy.errors.unavailable
  );
}
export async function request(
  action: string,
  token = "",
  profile?: Profile,
  scope: Scope = "global",
  prioritizeContact = false,
): Promise<{ profile?: Profile; token?: string; matches?: Match[] }> {
  if (import.meta.env.DEV && import.meta.env.VITE_LOCAL_PREVIEW === "true") {
    const { previewRequest } = await import("./preview");
    try {
      return await previewRequest(
        action,
        token,
        profile,
        scope,
        prioritizeContact,
      );
    } catch (e) {
      if (e instanceof Error && e.message.includes("Unable to authorize"))
        throw new PublicError(copy.errors.privateLink, "authorization");
      throw e;
    }
  }
  if (!url || !key)
    throw new PublicError(copy.errors.unavailable, "configuration");
  let response: Response;
  try {
    response = await fetch(`${url}/functions/v1/wrapmatch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        "X-Management-Token": token,
      },
      body: JSON.stringify({
        action,
        profile,
        scope,
        ...(prioritizeContact ? { prioritizeContact: true } : {}),
      }),
      cache: "no-store",
    });
  } catch {
    throw new PublicError(copy.errors.connection, "connection");
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new PublicError(copy.errors.unavailable);
  }
  if (!response.ok) {
    if (response.status === 401)
      throw new PublicError(copy.errors.privateLink, "authorization");
    if (response.status === 429)
      throw new PublicError(copy.errors.rateLimit, "rate");
    const validation = (copy.validation as Record<string, string>)[
      result?.error
    ];
    if (response.status === 400 && validation)
      throw new PublicError(validation, "validation");
    if (
      result?.error === "Signups are paused or unavailable. Please try later."
    )
      throw new PublicError(copy.errors.paused);
    throw new PublicError(copy.errors.unavailable);
  }
  return result;
}
