import { countries } from "./data/countries.ts";
export { countries };
export const countryByName = (name: string) =>
  countries.find((c) => c.name === name);

// Location labels come from our bundled list, not a client-supplied list or an external request.
export function validateLocation(
  country: string,
  region: string,
  city: string,
) {
  const selected = countryByName(country);
  if (country && !selected) throw Error("Choose a country from the list.");
  if (region && !selected?.regions.includes(region))
    throw Error(
      "Choose a state / province / region belonging to the selected country.",
    );
  if ((city || region) && !country)
    throw Error("Add a country with your city or region.");
  if (city && !region)
    throw Error("Choose a state / province / region before entering a city.");
  // A data-quality boundary, not a replacement for safe database binding and text rendering.
  // Keep Unicode, accents, apostrophes and joiners used in real place names.
  if (
    city &&
    (!/\p{L}/u.test(city) ||
      !/^[\p{L}\p{M}\p{N}\p{Pd} .,'’‘()/\u200c\u200d]+$/u.test(city))
  ) {
    throw Error(
      "Enter a city name using letters, numbers, spaces and place-name punctuation (no markup or code).",
    );
  }
}
