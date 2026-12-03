import { it, expect } from "vitest";
import { emptyProfile } from "../shared/core";
import { toColumns, fromRow, createArguments } from "../shared/storage";
it("round trips profile fields through typed columns without losing Unicode, ranking, or blank song slots", () => {
  const profile = {
    ...emptyProfile(),
    adult: true,
    name: "موسيقى",
    artists: ["宇多田ヒカル", "Björk", "SZA", "Lorde", "أم كلثوم"],
    songs: [
      { title: "One", artist: "Artist" },
      { title: "Song...", artist: "" },
      { title: "", artist: "" },
    ],
    genres: ["Pop", "R&B"],
    minutes: 21701,
    country: "United States",
    region: "Oregon",
    city: "O'Fallon",
    showLocation: true,
    shareContact: true,
    instagram: "example",
  };
  const columns = toColumns(profile);
  expect(columns).not.toHaveProperty("profile");
  expect(fromRow({ id: "id", token_hash: "hash", ...columns })).toEqual({
    id: "id",
    token_hash: "hash",
    profile,
  });
  expect(createArguments(profile, "hash")).not.toHaveProperty("p_profile");
});
it("treats candidate projections without contact columns as non-sharing", () => {
  const {
    instagram_handle: _,
    share_contact: __,
    ...columns
  } = toColumns({ ...emptyProfile(), shareContact: true, instagram: "secret" });
  const candidate = fromRow({ id: "candidate", ...columns } as Parameters<
    typeof fromRow
  >[0]);
  expect(candidate.profile.instagram).toBe("");
  expect(candidate.profile.shareContact).toBe(false);
});
