// Always share the public homepage, never the current private return URL.
export const publicShareUrl = "https://wrap-match.vercel.app/";

export async function shareWrapMatch(
  text: string,
): Promise<"shared" | "copied" | "manual" | "cancelled"> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "WrapMatch", text, url: publicShareUrl });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError")
        return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(publicShareUrl);
    return "copied";
  } catch {
    return "manual";
  }
}
