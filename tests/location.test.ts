import { it, expect } from "vitest";
import { emptyProfile, validate, inScope } from "../shared/core";
import { countries, countryByName } from "../shared/location";
const profile = (
  city: string,
  region = "Oregon",
  country = "United States",
) => ({
  ...emptyProfile(),
  name: "Test",
  adult: true,
  artists: ["A", "B", "C", "D", "E"],
  country,
  region,
  city,
});
it("provides country-specific region lists with no live location lookup", () => {
  expect(countries).toHaveLength(249);
  expect(countryByName("United States")?.regions).toContain("California");
  expect(countryByName("Canada")?.regions).toContain("Ontario");
  expect(countryByName("Canada")?.regions).not.toContain("California");
  expect(countryByName("United Kingdom")?.regions).toContain("England");
  for (const c of countries) {
    expect(new Set(c.regions).size).toBe(c.regions.length);
  }
});
it("rejects tampered dropdown values on the shared server validation path", () => {
  expect(() =>
    validate(profile("Toronto", "Ontario", "United States")),
  ).toThrow("belonging");
  expect(() => validate(profile("London", "England", "Fake country"))).toThrow(
    "country",
  );
  expect(() => validate(profile("Portland", "", "United States"))).toThrow(
    "before entering",
  );
  expect(validate(profile("Toronto", "Ontario", "Canada")).city).toBe(
    "Toronto",
  );
});
it("preserves international city names and legitimate apostrophes", () => {
  for (const city of [
    "O'Fallon",
    "St. John's",
    "L’Haÿ-les-Roses",
    "São Paulo",
    "東京都",
    "الرياض",
    "نیم‌ور",
    "6th of October",
    "Winston–Salem",
  ])
    expect(validate(profile(city)).city).toBe(city);
});
it("rejects markup, code punctuation, control characters and oversized city values", () => {
  for (const city of [
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "x'); DROP TABLE profiles;--",
    "London\u0000",
    "London\u202e",
    "x".repeat(81),
    "123",
  ])
    expect(() => validate(profile(city))).toThrow();
});
it("keeps same-name cities in different states separate", () => {
  expect(
    inScope(
      profile("Portland", "Oregon"),
      profile("Portland", "Maine"),
      "city",
    ),
  ).toBe(false);
  expect(
    inScope(
      profile("Portland", "Oregon"),
      profile("Portland", "Oregon"),
      "city",
    ),
  ).toBe(true);
});
