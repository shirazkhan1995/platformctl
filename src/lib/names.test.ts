import { describe, expect, it } from "vitest";

import { MAX_NAME_LENGTH, suggestServiceName, validateServiceName } from "./names.js";

// These tests are about the naming rules themselves, so nothing here asserts on
// error message wording — that belongs to create-service.test.ts. Rewording a
// message must never break a test about what a valid DNS label is.

describe("validateServiceName", () => {
  describe("accepts", () => {
    it("a lowercase hyphenated name", () => {
      expect(validateServiceName("payments-api")).toBeNull();
    });

    it("a single character", () => {
      // The regex's middle group is optional, which is the only reason a
      // one-character name works. Easy to break in a rewrite.
      expect(validateServiceName("a")).toBeNull();
    });

    it("digits only", () => {
      expect(validateServiceName("123")).toBeNull();
    });

    it("a name of exactly the maximum length", () => {
      expect(validateServiceName("a".repeat(MAX_NAME_LENGTH))).toBeNull();
    });
  });

  describe("rejects", () => {
    it("an empty name", () => {
      expect(validateServiceName("")).not.toBeNull();
    });

    it("a name one character over the maximum", () => {
      expect(validateServiceName("a".repeat(MAX_NAME_LENGTH + 1))).not.toBeNull();
    });

    it("uppercase letters", () => {
      expect(validateServiceName("Payments-Api")).not.toBeNull();
    });

    it("underscores", () => {
      expect(validateServiceName("payments_api")).not.toBeNull();
    });

    it("a leading hyphen", () => {
      expect(validateServiceName("-payments")).not.toBeNull();
    });

    it("a trailing hyphen", () => {
      expect(validateServiceName("payments-")).not.toBeNull();
    });
  });

  it("explains an over-length name in terms of the actual length", () => {
    // The reason string is what lets a caller build a useful message, so the
    // fact that it carries the real number is part of the contract.
    const reason = validateServiceName("a".repeat(MAX_NAME_LENGTH + 5));

    expect(reason).toContain(String(MAX_NAME_LENGTH + 5));
  });
});

describe("suggestServiceName", () => {
  it("lowercases and replaces illegal characters", () => {
    expect(suggestServiceName("Payments_API")).toBe("payments-api");
  });

  it("collapses a run of illegal characters into a single hyphen", () => {
    expect(suggestServiceName("a___b")).toBe("a-b");
  });

  it("trims leading and trailing hyphens", () => {
    expect(suggestServiceName("_payments_")).toBe("payments");
  });

  it("returns an empty string when nothing can be salvaged", () => {
    expect(suggestServiceName("___")).toBe("");
  });

  it("leaves an already-valid name unchanged", () => {
    expect(suggestServiceName("payments-api")).toBe("payments-api");
  });

  it("shortens a name that is too long", () => {
    expect(suggestServiceName("a".repeat(MAX_NAME_LENGTH + 10))).toHaveLength(MAX_NAME_LENGTH);
  });

  // The contract that ties the two functions together: whatever we suggest, we
  // must be willing to accept. Without this, we can offer a "fix" that fails
  // validation the moment the user types it.
  it.each([
    "Payments_API",
    "  spaces  ",
    "UPPER",
    "trailing---",
    "---leading",
    "a".repeat(MAX_NAME_LENGTH + 10),
    // A long name whose truncation point lands on a hyphen.
    `${"a".repeat(MAX_NAME_LENGTH - 1)}__x`,
  ])("suggests a name that passes validation: %j", (input) => {
    const suggestion = suggestServiceName(input);

    if (suggestion === "") {
      return; // nothing salvageable is a valid outcome; there is just nothing to check
    }
    expect(validateServiceName(suggestion)).toBeNull();
  });
});
