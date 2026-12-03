import { afterEach, expect, it, vi } from "vitest";
import { publicShareUrl, shareWrapMatch } from "../src/share";

afterEach(() => vi.unstubAllGlobals());

it("shares only the public homepage even on a private return URL", async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("location", {
    href: "https://wrap-match.vercel.app/#manage=secret",
  });
  vi.stubGlobal("navigator", { share });
  expect(await shareWrapMatch("Join me!")).toBe("shared");
  expect(share).toHaveBeenCalledWith({
    title: "WrapMatch",
    text: "Join me!",
    url: publicShareUrl,
  });
  expect(publicShareUrl).toBe("https://wrap-match.vercel.app/");
});

it("does not copy anything when someone cancels native sharing", async () => {
  const writeText = vi.fn();
  vi.stubGlobal("navigator", {
    share: vi
      .fn()
      .mockRejectedValue(new DOMException("Cancelled", "AbortError")),
    clipboard: { writeText },
  });
  expect(await shareWrapMatch("Join me!")).toBe("cancelled");
  expect(writeText).not.toHaveBeenCalled();
});

it("copies the public link when native sharing is unavailable or fails", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(await shareWrapMatch("Join me!")).toBe("copied");
  expect(writeText).toHaveBeenCalledWith(publicShareUrl);
  vi.stubGlobal("navigator", {
    share: vi.fn().mockRejectedValue(new Error("Unavailable")),
    clipboard: { writeText },
  });
  expect(await shareWrapMatch("Join me!")).toBe("copied");
});

it("allows manual copying when the clipboard is unavailable", async () => {
  vi.stubGlobal("navigator", {});
  expect(await shareWrapMatch("Join me!")).toBe("manual");
});
