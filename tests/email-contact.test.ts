import { expect, it } from "vitest";
import { emptyProfile, matches, validate, type Profile } from "../shared/core";
import { fromRow, toColumns } from "../shared/storage";
const profile = (extra: Partial<Profile> = {}): Profile => ({
  ...emptyProfile(),
  adult: true,
  name: "Listener",
  artists: ["A", "B", "C", "D", "E"],
  ...extra,
});
const row = (id: string, p: Profile) => ({ id, profile: p, token_hash: "" });

it("keeps email consent separate from Instagram and requires three shared artists", () => {
  const me = row("me", profile());
  const other = row(
    "other",
    profile({
      email: "listener@example.com",
      shareContact: true,
      instagram: "hello",
    }),
  );
  expect(matches(me, [other], "global")[0].email).toBe("");
  other.profile.shareEmail = true;
  other.profile.shareContact = false;
  expect(matches(me, [other], "global")[0]).toMatchObject({
    email: "listener@example.com",
    instagram: "",
  });
  other.profile.artists = ["A", "B", "C", "X", "Y"];
  expect(matches(me, [other], "global")[0].email).toBe("listener@example.com");
  other.profile.artists = ["A", "B", "X", "Y", "Z"];
  expect(matches(me, [other], "global")[0].email).toBe("");
  other.profile.participating = false;
  expect(matches(me, [other], "global")).toEqual([]);
});

it("validates addresses without allowing header/query injection or consent without an address", () => {
  expect(validate(profile({ email: "  Me+music@example.com  " })).email).toBe(
    "Me+music@example.com",
  );
  for (const email of [
    "not-email",
    "a@b",
    "a@example.com?bcc=other@example.com",
    "a@example.com\r\nBcc: other@example.com",
    "x".repeat(255),
  ]) {
    expect(() => validate(profile({ email }))).toThrow();
  }
  expect(() => validate(profile({ shareEmail: true }))).toThrow();
  expect(() => validate({ ...profile(), shareEmail: "true" })).toThrow();
  const { email: _, shareEmail: __, ...legacy } = profile();
  expect(validate(legacy)).toMatchObject({ email: "", shareEmail: false });
});

it("round trips email columns and defaults contact-free candidates to nonsharing", () => {
  const p = profile({ email: "hello@example.com", shareEmail: true });
  expect(fromRow({ id: "id", ...toColumns(p) }).profile).toEqual(p);
  const { email_address: _, share_email: __, ...candidate } = toColumns(p);
  expect(fromRow({ id: "id", ...candidate }).profile).toMatchObject({
    email: "",
    shareEmail: false,
  });
});
