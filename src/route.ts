// The views the URL hash can point to.
export type Route =
  | { kind: "home" }
  | { kind: "list" }
  | { kind: "activity"; id: number }
  | { kind: "overview" };

export function parseRoute(hash: string): Route {
  if (hash.startsWith("#/overview")) return { kind: "overview" };
  if (hash.startsWith("#/list")) return { kind: "list" };
  const match = hash.match(/^#\/a\/(\d+)/);
  if (match) return { kind: "activity", id: Number(match[1]) };
  return { kind: "home" };
}

/** The hash an old one should be replaced with, or null */
export function canonicalHash(hash: string): string | null {
  return hash.startsWith("#/coach") ? "#/" : null;
}
