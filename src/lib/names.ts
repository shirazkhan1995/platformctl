// Naming rules live here, not in the commands that use them. A service name
// ends up as a Kubernetes resource name, a DNS label in the preview URL, and a
// container image tag — all three accept the same thing, and this is the one
// place that says what that is. When create-env needs the same rules in a few
// weeks, it imports them rather than restating them.

export const MAX_NAME_LENGTH = 63;

const VALID_NAME = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

/**
 * Returns null when the name is usable, otherwise the reason it is not.
 *
 * Returning the reason rather than true/false is what lets the caller write an
 * error message that names the rule that was broken.
 */
export function validateServiceName(name: string): string | null {
  if (name.length === 0) {
    return "it is empty";
  }
  if (name.length > MAX_NAME_LENGTH) {
    return `it is ${name.length} characters long and the limit is ${MAX_NAME_LENGTH}`;
  }
  if (!VALID_NAME.test(name)) {
    return "it may only contain lowercase letters, digits and hyphens, and must start and end with a letter or digit";
  }
  return null;
}

/**
 * Best-effort repair of a rejected name, so an error can suggest a fix instead
 * of only complaining. "Payments_API" becomes "payments-api".
 *
 * Returns an empty string when there is nothing salvageable (for example "___"),
 * so callers must check before offering the suggestion.
 */
export function suggestServiceName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-") // anything not allowed becomes a hyphen
    .slice(0, MAX_NAME_LENGTH) // shorten BEFORE trimming: cutting a name can
    .replace(/^-+|-+$/g, ""); // land on a hyphen, and that has to go too
}
