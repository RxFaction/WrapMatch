import { describe, it, expect } from "vitest";
import {
  emptyProfile,
  validate,
  compare,
  matches,
  normalize,
  digits,
  inScope,
  hashToken,
  newToken,
  validToken,
  type Profile,
  type Stored,
} from "../shared/core";
import { extract } from "../src/ocr";
const profile = (extra: Partial<Profile> = {}): Profile => ({
  ...emptyProfile(),
  name: "Test",
  adult: true,
  artists: ["Björk", "SZA", "宇多田ヒカル", "Lorde", "أم كلثوم"],
  ...extra,
});
const row = (id: string, p: Profile): Stored => ({
  id,
  profile: p,
  token_hash: "",
});
describe("music evidence", () => {
  it("weights ranked artist overlap", () => {
    const a = profile(),
      b = profile({ artists: ["Björk", "Other", "A", "B", "C"] }),
      c = profile({ artists: ["Other", "A", "B", "C", "Björk"] });
    expect(compare(a, b).score).toBeGreaterThan(compare(a, c).score);
  });
  it("rejects one artist and unrelated profiles", () => {
    expect(
      compare(profile(), profile({ artists: ["Björk", "A", "B", "C", "D"] }))
        .meaningful,
    ).toBe(false);
    expect(
      compare(profile(), profile({ artists: ["A", "B", "C", "D", "E"] })).score,
    ).toBe(0);
  });
  it("does not penalize missing optional categories; coverage stays separate", () => {
    const a = profile({ songs: [{ title: "Green Light", artist: "Lorde" }] });
    const e = compare(a, profile());
    expect(e.score).toBe(1);
    expect(e.coverage.songs).toBe(0);
  });
  it("weights ranked songs and exact artist metadata", () => {
    const a = profile({
      songs: [
        { title: "One", artist: "A" },
        { title: "Two", artist: "B" },
      ],
    });
    expect(compare(a, a).score).toBe(1);
    const swapped = profile({
      songs: [
        { title: "Two", artist: "B" },
        { title: "One", artist: "A" },
      ],
    });
    expect(compare(a, swapped).score).toBeLessThan(1);
    const wrong = profile({ songs: [{ title: "One", artist: "Wrong" }] });
    expect(compare(a, wrong).songs).toHaveLength(0);
  });
  it("treats title-only evidence as weaker, without double counting", () => {
    const a = profile({ songs: [{ title: "One", artist: "A" }] }),
      b = profile({ songs: [{ title: "One", artist: "" }] }),
      c = profile({ songs: [{ title: "One", artist: "A" }] });
    expect(compare(a, b).score).toBeLessThan(compare(a, c).score);
  });
  it("ignores minutes and location in music score", () =>
    expect(
      compare(profile(), profile({ minutes: 40000, country: "Japan" })).score,
    ).toBe(1));
  it("preserves Unicode and punctuation conservatively", () => {
    expect(normalize("  BJÖRK  ")).toBe(normalize("Björk"));
    expect(normalize("أم كلثوم")).not.toBe("");
    expect(normalize("宇多田ヒカル")).not.toBe(normalize("宇多田"));
    expect(normalize("Guns N’ Roses")).toBe("guns n' roses");
    expect(digits("١٢۳４")).toBe("1234");
  });
});
describe("privacy and filtering", () => {
  it("distinguishes same-name cities with region and country", () => {
    const a = profile({ city: "Portland", region: "Oregon", country: "US" }),
      b = profile({ city: "Portland", region: "Maine", country: "US" });
    expect(inScope(a, b, "city")).toBe(false);
    expect(inScope(a, b, "country")).toBe(true);
    expect(inScope(profile(), profile(), "city")).toBe(false);
  });
  it("excludes self and withdrawn entries", () => {
    const me = row("me", profile());
    expect(
      matches(
        me,
        [me, row("other", profile({ participating: false }))],
        "global",
      ),
    ).toEqual([]);
    expect(
      matches(
        row("me", profile({ participating: false })),
        [row("b", profile())],
        "global",
      ),
    ).toEqual([]);
  });
  it("only exposes consented handles above threshold; revocation is immediate", () => {
    const me = row("me", profile()),
      other = row("other", profile({ instagram: "hello", shareContact: true }));
    expect(matches(me, [other], "global")[0].instagram).toBe("hello");
    other.profile.shareContact = false;
    expect(matches(me, [other], "global")[0].instagram).toBe("");
    other.profile.shareContact = true;
    other.profile.artists = ["Björk", "SZA", "A", "B", "C"];
    expect(matches(me, [other], "global")[0].instagram).toBe("");
  });
  it("hides location unless explicitly enabled and omits full profiles", () => {
    const m = matches(
      row("a", profile()),
      [row("b", profile({ country: "UK" }))],
      "global",
    )[0];
    expect(m.location).toBe("");
    expect(m).not.toHaveProperty("profile");
    expect(m).not.toHaveProperty("token_hash");
  });
  it("generates strong token shapes and deterministic non-raw hashes", async () => {
    const t = newToken();
    expect(validToken(t)).toBe(true);
    expect(t).not.toBe(newToken());
    expect(await hashToken(t)).not.toBe(t);
    expect(await hashToken(t)).toBe(await hashToken(t));
    expect(validToken("guess")).toBe(false);
  });
});
describe("validation and conservative extraction", () => {
  it("requires adult confirmation and five distinct artists", () => {
    expect(() => validate(profile({ adult: false }))).toThrow();
    expect(() => validate(profile({ artists: ["A"] }))).toThrow();
    expect(() =>
      validate(profile({ artists: ["A", "a", "B", "C", "D"] })),
    ).toThrow();
  });
  it("validates ranks, input lengths, consent and location context", () => {
    expect(() =>
      validate(
        profile({
          songs: [
            { title: "", artist: "" },
            { title: "Gap", artist: "" },
          ],
        }),
      ),
    ).toThrow();
    expect(() => validate(profile({ shareContact: true }))).toThrow();
    expect(() => validate(profile({ name: "x".repeat(61) }))).toThrow();
    expect(() =>
      validate(profile({ city: "Portland", country: "US" })),
    ).toThrow();
    expect(() =>
      validate(profile({ instagram: "https://evil.test" })),
    ).toThrow();
  });
  it("normalizes safe handles", () =>
    expect(validate(profile({ instagram: "@Hello.There" })).instagram).toBe(
      "hello.there",
    ));
  it("reads localized ranks without inventing missing fields", () => {
    const e = extract(
      "Top Artists\n١. Björk\n٢. 宇多田ヒカル\nTop Songs\n1. Song — Artist",
    );
    expect(e.artists).toEqual(["Björk", "宇多田ヒカル"]);
    expect(e.songs).toEqual([{ title: "Song", artist: "Artist" }]);
    expect(extract("unstructured screenshot text").artists).toEqual([]);
  });
});
