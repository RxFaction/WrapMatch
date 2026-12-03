import { beforeEach, it, expect, vi } from "vitest";
import { emptyProfile } from "../shared/core";
const storage = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => storage.get(k) || null,
  setItem: (k: string, v: string) => storage.set(k, v),
  removeItem: (k: string) => storage.delete(k),
});
// Keep local tests local even when the workspace is configured for a live project.
vi.stubEnv("DEV", true);
vi.stubEnv("VITE_LOCAL_PREVIEW", "true");
vi.stubEnv("VITE_SUPABASE_URL", "");
vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
const { request, demo } = await import("../src/api");
beforeEach(() => storage.clear());
it("runs creation, authorization, editing, revocation, withdrawal and deletion locally", async () => {
  expect(demo).toBe(true);
  const p = {
    ...emptyProfile(),
    name: "Me",
    adult: true,
    artists: ["Charli xcx", "Billie Eilish", "Chappell Roan", "SZA", "Lorde"],
    instagram: "me",
    shareContact: true,
  };
  const created = await request("create", "", p);
  const token = created.token!;
  await expect(request("read", "a".repeat(64))).rejects.toThrow("private link");
  expect((await request("matches", token)).matches!.length).toBeGreaterThan(0);
  await request("update", token, { ...p, name: "Edited", shareContact: false });
  expect((await request("read", token)).profile!.name).toBe("Edited");
  expect((await request("read", token)).profile!.shareContact).toBe(false);
  await request("withdraw", token);
  expect((await request("matches", token)).matches).toEqual([]);
  await request("delete", token);
  await expect(request("read", token)).rejects.toThrow("private link");
  expect(storage.has("wrapmatch-demo-v1")).toBe(true);
  expect([...storage.keys()].some((k) => k.includes("live"))).toBe(false);
  expect(storage.get("wrapmatch-demo-v1")).not.toContain(token);
});

it("revokes contact consent in demo without resubmitting legacy location data", async () => {
  const created = await request("create", "", {
    ...emptyProfile(),
    adult: true,
    name: "Legacy",
    artists: ["A", "B", "C", "D", "E"],
    shareContact: true,
    instagram: "example",
  });
  const all = JSON.parse(storage.get("wrapmatch-demo-v1")!);
  all[all.length - 1].profile.country = "old custom country";
  storage.set("wrapmatch-demo-v1", JSON.stringify(all));
  await request("revoke-contact", created.token);
  expect((await request("read", created.token)).profile!.shareContact).toBe(
    false,
  );
});
