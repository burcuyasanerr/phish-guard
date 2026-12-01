// Validates a hostname received in a message before it is stored.
// Returns the lowercase hostname, or null if the value is not a plain hostname
// (empty, not a string, contains a path, port, credentials or invalid characters).
export function normalizeHostname(value) {
  if (typeof value !== "string" || value === "" || value.length > 253) return null;
  let parsed;
  try {
    parsed = new URL(`https://${value}`).hostname;
  } catch {
    return null;
  }
  return parsed === value.toLowerCase() ? parsed : null;
}
