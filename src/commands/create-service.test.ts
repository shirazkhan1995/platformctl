import { describe, expect, it } from "vitest";

import {
  createService,
  type CreateServiceInput,
  type CreateServiceResult,
} from "./create-service.js";

// A factory for the input, so each test shows only the field it cares about.
// Without it every test restates all four fields and the interesting one is
// hard to spot.
const input = (overrides: Partial<CreateServiceInput> = {}): CreateServiceInput => ({
  name: "payments-api",
  lang: "ts",
  dir: ".",
  dryRun: false,
  ...overrides,
});

// createService returns a discriminated union, so TypeScript will not let us
// read `plan` or `error` until we have checked `ok`. These two helpers do the
// check once and hand back the narrowed shape, which keeps the assertions in
// each test about behaviour rather than about type guards.
const expectSuccess = (result: CreateServiceResult) => {
  if (!result.ok) {
    throw new Error(`expected success but got: ${result.error}`);
  }
  return result;
};

const expectFailure = (result: CreateServiceResult) => {
  if (result.ok) {
    throw new Error(`expected a failure but the name was accepted`);
  }
  return result;
};

describe("createService", () => {
  describe("with a valid name", () => {
    it("reports success", async () => {
      const result = await createService(input());

      expect(result.ok).toBe(true);
    });

    it("returns a plan carrying every option through unchanged", async () => {
      // The whole job of this layer today is to resolve inputs into a plan, so
      // the thing worth asserting is that nothing gets dropped or rewritten on
      // the way through.
      const result = await createService(
        input({ name: "billing", lang: "go", dir: "/tmp/services", dryRun: true }),
      );

      expect(expectSuccess(result).plan).toEqual({
        name: "billing",
        lang: "go",
        dir: "/tmp/services",
        dryRun: true,
      });
    });
  });

  describe("with an invalid name", () => {
    it("returns a failure rather than throwing", async () => {
      // A command must never throw or exit — the CLI layer decides what a
      // failure looks like to the user. `resolves` proves the promise settled
      // normally instead of rejecting.
      await expect(createService(input({ name: "Payments_API" }))).resolves.toMatchObject({
        ok: false,
      });
    });

    it("quotes the name it rejected", async () => {
      const result = await createService(input({ name: "Payments_API" }));

      expect(expectFailure(result).error).toContain(`"Payments_API"`);
    });

    it("suggests a corrected name", async () => {
      const result = await createService(input({ name: "Payments_API" }));

      expect(expectFailure(result).error).toContain(`Did you mean "payments-api"?`);
    });

    it("omits the suggestion when nothing can be salvaged", async () => {
      // "___" repairs to an empty string, so there is no suggestion to offer.
      // Without this test, a refactor that drops the guard would ship the
      // message `Did you mean ""?` and nothing would notice.
      const result = await createService(input({ name: "___" }));

      expect(expectFailure(result).error).not.toContain("Did you mean");
    });
  });
});
