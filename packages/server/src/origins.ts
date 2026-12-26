/**
 * The pages, besides the one this server gives, that may open a game: `https://a.example, https://b.example`. Throws if one
 * is not written exactly as browsers send it, because it would never match.
 */
export function parseOrigins(list: string): Set<string> {
  const origins = list
    .split(',')
    .map((text) => text.trim())
    .filter(Boolean);
  for (const origin of origins)
    if (!/^https?:[^*]+$/.test(origin) || !URL.canParse(origin) || new URL(origin).origin !== origin)
      throw new Error(
        `"${origin}" is not an origin: write it like https://example.com, without a path or a final slash`,
      );
  return new Set(origins);
}

/**
 * Whether a connection may play. Browsers always say which page opens a WebSocket, and let any page open one anywhere. Any
 * website could then fill the rooms from the addresses of its visitors, which the limits per address would not see.
 * What is not a browser sends no origin, or the one it likes: this is not for them, the limits are.
 */
export function mayConnect(
  origin: string | undefined,
  host: string | undefined,
  allowed: ReadonlySet<string>,
): boolean {
  if (origin === undefined || allowed.has(origin)) return true;
  // Without the scheme: behind a proxy, this server does not know that the visitor uses https.
  return URL.canParse(origin) && new URL(origin).host === host?.toLowerCase();
}
