export type Route =
  | { name: "account" }
  | { name: "dashboard" }
  | { name: "deck"; deckId: string }
  | { name: "review"; deckId: string; reviewTypeId: string };

export function routeFromLocation(): Route {
  if (window.location.pathname === "/account") return { name: "account" };

  const deckMatch = window.location.pathname.match(/^\/deck\/([^/]+)$/);
  if (deckMatch) return { name: "deck", deckId: deckMatch[1] };

  const reviewMatch = window.location.pathname.match(/^\/deck\/([^/]+)\/review\/([^/]+)$/);
  if (reviewMatch) {
    return { name: "review", deckId: reviewMatch[1], reviewTypeId: reviewMatch[2] };
  }

  return { name: "dashboard" };
}

/** Path of a review session, optionally restricted to some review groups. */
export function reviewPath(deckId: string, reviewTypeId: string, groups: string[] = []) {
  const query = groups.length > 0 ? `?${new URLSearchParams({ groups: groups.join(",") })}` : "";
  return `/deck/${deckId}/review/${reviewTypeId}${query}`;
}

export function navigate(path: string) {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
