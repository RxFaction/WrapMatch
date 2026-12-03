import { beforeEach, it, expect, vi } from "vitest";
beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("DEV", false);
  vi.stubEnv("VITE_LOCAL_PREVIEW", "false");
  vi.stubEnv("VITE_SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
  vi.stubGlobal("fetch", vi.fn());
});
it("fails closed without production configuration, even when local preview is requested", async () => {
  vi.stubEnv("VITE_LOCAL_PREVIEW", "true");
  const { request, demo, serviceAvailable } = await import("../src/api");
  expect(demo).toBe(false);
  expect(serviceAvailable).toBe(false);
  await expect(request("create")).rejects.toThrow("temporarily unavailable");
  expect(fetch).not.toHaveBeenCalled();
});
it("requires both frontend values rather than silently changing persistence", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  const { request, serviceAvailable } = await import("../src/api");
  expect(serviceAvailable).toBe(false);
  await expect(request("create")).rejects.toThrow("temporarily unavailable");
  expect(fetch).not.toHaveBeenCalled();
});
it("turns network errors into recovery copy without exposing provider diagnostics", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
  const { request } = await import("../src/api");
  await expect(request("read", "private")).rejects.toThrow(
    "couldn’t reach WrapMatch",
  );
});
it("keeps the private link in a header and preserves the live request format", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co/");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  vi.mocked(fetch).mockResolvedValue(
    new Response(JSON.stringify({ matches: [] })),
  );
  const { request } = await import("../src/api");
  await request("matches", "private", undefined, "city");
  expect(fetch).toHaveBeenCalledWith(
    "https://example.supabase.co/functions/v1/wrapmatch",
    expect.objectContaining({
      headers: expect.objectContaining({ "X-Management-Token": "private" }),
      body: JSON.stringify({ action: "matches", scope: "city" }),
      cache: "no-store",
    }),
  );
});
it("does not display unexpected service errors verbatim", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  vi.mocked(fetch).mockResolvedValue(
    new Response(
      JSON.stringify({ error: "Postgres database backend debug detail" }),
      { status: 503 },
    ),
  );
  const { request } = await import("../src/api");
  await expect(request("read", "private")).rejects.toThrow(
    "temporarily unavailable",
  );
});

it("sends the optional contact-priority preference to the backend", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  vi.mocked(fetch).mockResolvedValue(
    new Response(JSON.stringify({ matches: [] })),
  );
  const { request } = await import("../src/api");
  await request("matches", "private", undefined, "global", true);
  expect(
    JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string),
  ).toMatchObject({ prioritizeContact: true });
});
