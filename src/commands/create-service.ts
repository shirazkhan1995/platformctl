import { suggestServiceName, validateServiceName } from "../lib/names.js";

// Everything the command needs, as one object rather than positional
// parameters. Adding a field later then doesn't break existing callers — the
// same reasoning that made `--lang` a flag instead of a second argument.
export type CreateServiceInput = {
  name: string;
  lang: string;
  dir: string;
  dryRun: boolean;
};

// A discriminated union: `ok` is the field TypeScript narrows on, so the caller
// cannot read `plan` without having checked for failure first. A forgotten
// error check becomes a compile error instead of a bug at runtime.
//
// `plan` is just the resolved input for now. Once we actually write files it
// will grow the path we wrote to and the list of files created.
export type CreateServiceResult =
  | { ok: true; plan: CreateServiceInput }
  | { ok: false; error: string };

/**
 * Works out what creating this service would involve, and reports it.
 *
 * Knows nothing about commander, prints nothing, and never exits the process —
 * it takes plain data and returns plain data, so it is callable from a test, a
 * CI script, or a web server without changing a line.
 *
 * Async because the next step is writing files; the signature is already the
 * shape it needs to be.
 */
export async function createService(
  input: CreateServiceInput,
): Promise<CreateServiceResult> {
  const problem = validateServiceName(input.name);

  if (problem !== null) {
    const suggestion = suggestServiceName(input.name);
    return {
      ok: false,
      error:
        `error: "${input.name}" is not a valid service name: ${problem}.` +
        (suggestion ? `\nDid you mean "${suggestion}"?` : ""),
    };
  }

  // Writing the files is the next step. Keeping it separate means that when
  // scaffolding breaks, we already know the argument handling is sound.
  return { ok: true, plan: input };
}
