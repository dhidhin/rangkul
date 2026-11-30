export function getQuickExitUrl(): string {
  const candidate = process.env.NEXT_PUBLIC_QUICK_EXIT_URL;
  if (!candidate) {
    return "https://www.wikipedia.org";
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to neutral safe site.
  }
  return "https://www.wikipedia.org";
}
