// Signals the content script can report from inside a page.
// The content script sends only signal ids; descriptions and weights live here,
// in the service worker, so a page cannot change how much a signal counts.
export const PAGE_SIGNALS = {
  "password-over-http": {
    description: "Password field on an unencrypted (HTTP) page",
    weight: 30
  },
  "cross-domain-form": {
    description: "Password form submits to a different domain",
    weight: 25
  }
};

// Turns the ids reported by the content script into scored signals.
// Unknown ids and non-string values are ignored, duplicates count once.
export function resolvePageSignals(reported) {
  if (!Array.isArray(reported)) return [];
  const ids = new Set(
    reported.filter((id) => typeof id === "string" && Object.hasOwn(PAGE_SIGNALS, id))
  );
  return [...ids].map((id) => ({ id, ...PAGE_SIGNALS[id] }));
}
