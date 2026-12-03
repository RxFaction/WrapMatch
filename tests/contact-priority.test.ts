import { expect, it } from "vitest";
import { emptyProfile, matches, type Stored } from "../shared/core";
const me: Stored = {
  id: "me",
  token_hash: "",
  profile: {
    ...emptyProfile(),
    adult: true,
    name: "Me",
    artists: ["A", "B", "C", "D", "E"],
  },
};
const record = (
  id: string,
  extra: Partial<Stored["profile"]> = {},
): Stored => ({ id, token_hash: "", profile: { ...me.profile, ...extra } });

it("promotes a sixth contactable match only when the option is enabled", () => {
  const records = [1, 2, 3, 4, 5].map((i) => record(String(i)));
  records.push(
    record("sixth", {
      artists: ["A", "B", "C", "X", "Y"],
      email: "music@example.com",
      shareEmail: true,
    }),
  );
  expect(matches(me, records, "global").map((r) => r.id)).not.toContain(
    "sixth",
  );
  const preferred = matches(me, records, "global", true);
  expect(preferred).toHaveLength(5);
  expect(preferred[0]).toMatchObject({
    id: "sixth",
    email: "music@example.com",
  });
  expect(matches(me, records, "global", false).map((r) => r.id)).not.toContain(
    "sixth",
  );
});

it("requires contact consent, three shared artists and the selected location", () => {
  const records = [
    record("best"),
    record("two", {
      artists: ["A", "B", "X", "Y", "Z"],
      email: "two@example.com",
      shareEmail: true,
    }),
    record("unshared", {
      artists: ["A", "B", "C", "X", "Y"],
      email: "private@example.com",
    }),
    record("instagram", {
      artists: ["A", "B", "C", "X", "Y"],
      instagram: "hello",
      shareContact: true,
    }),
    record("withdrawn", {
      participating: false,
      email: "x@example.com",
      shareEmail: true,
    }),
  ];
  const result = matches(me, records, "global", true);
  expect(result[0].id).toBe("instagram");
  expect(result.find((r) => r.id === "two")?.email).toBe("");
  expect(result.find((r) => r.id === "unshared")?.email).toBe("");
  expect(result.some((r) => r.id === "withdrawn")).toBe(false);
  const localMe = {
    ...me,
    profile: { ...me.profile, country: "United States" },
  };
  expect(matches(localMe, records, "country", true)).toEqual([]);
});

it("uses music similarity within each group and does not expose the internal availability flag", () => {
  const records = [
    record("weaker", { artists: ["A", "B", "C", "X", "Y"] }),
    record("stronger"),
    record("plain"),
  ];
  records[0].contactAvailable = true;
  records[1].contactAvailable = true;
  const result = matches(me, records, "global", true);
  expect(result.map((r) => r.id)).toEqual(["stronger", "weaker", "plain"]);
  expect(result[0]).not.toHaveProperty("contactAvailable");
  expect(result[0]).toMatchObject({ email: "", instagram: "" });
});
