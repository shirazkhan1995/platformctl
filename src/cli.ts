#!/usr/bin/env node

// This file is wiring only: it describes the command line, hands plain data to
// a command function, and turns what comes back into output and an exit code.
// No business logic lives here, and nothing below this layer knows commander
// exists.

// commander is the library that reads what the user typed and hands it to us
// in a usable shape. `Command` is the class we build our CLI out of.
import { Command } from "commander";
import { createService } from "./commands/create-service.js";

// The flags commander parses for create-service. This is deliberately not the
// same type as CreateServiceInput: that one is what the command needs, this one
// is what the terminal gives us, and translating between them is this file's job.
type CreateServiceFlags = { lang: string; dir: string };
type GlobalOptions = { json: boolean; dryRun: boolean };

// `program` is the root command — it represents `platformctl` itself.
const program = new Command();

program
  .name("platformctl")
  .description("A self service developer productivity tool.")
  .version("0.1.0")
  // If the user mistypes something, print the help text along with the error
  // instead of making them run --help as a second step.
  .showHelpAfterError();

// Flags defined on `program` are global: they work with any subcommand.
// The third argument is the default value. Without it, a flag that the user
// did not type comes back as `undefined` rather than `false`.
program
  .option("--json", "print machine-readable JSON instead of prose", false)
  // commander converts multi-word flags to camelCase, so --dry-run is read
  // back as `dryRun`.
  .option("--dry-run", "show what would happen without changing anything", false);

program
  .command("create-service")
  .description("scaffold a new service from a template")

  // .argument() declares a positional argument. Angle brackets mean required,
  // square brackets would mean optional. `name` is positional because there is
  // no sensible default — you cannot create a service without naming it.
  .argument("<name>", "name of the service to create")

  // .option() declares a flag. `<lang>` after the flag name means it takes a
  // value; a flag with nothing after it (like --json above) is a boolean.
  // We only support "ts" today, but making it a flag now means adding another
  // language later won't change how anyone already calls this command.
  .option("--lang <lang>", "language template to scaffold from", "ts")
  .option("--dir <dir>", "directory to create the service in", ".")

  // commander calls this with: each argument in the order declared, then this
  // command's options, then the command object itself. We take that third
  // parameter so our errors can be reported against create-service rather than
  // against the root program.
  .action(async (name: string, flags: CreateServiceFlags, command: Command) => {
    // Global flags belong to `program`, not to this subcommand.
    const globals = program.opts<GlobalOptions>();

    const result = await createService({
      name,
      lang: flags.lang,
      dir: flags.dir,
      dryRun: globals.dryRun,
    });

    // .error() prints to stderr and exits non-zero, which is how a script or a
    // CI job knows we failed. Calling it on `command` rather than `program`
    // means the usage line it prints is create-service's — the thing the user
    // actually got wrong. Its return type is `never`, so after this block
    // TypeScript knows `result.plan` exists.
    if (!result.ok) {
      command.error(result.error);
    }

    const { plan } = result;

    if (globals.json) {
      // In JSON mode nothing else may go to stdout, or piping our output into
      // another tool (`platformctl ... --json | jq`) would break.
      console.log(JSON.stringify(plan, null, 2));
      return;
    }

    console.log(`Would create service "${plan.name}"`);
    console.log(`  template   ${plan.lang}`);
    console.log(`  directory  ${plan.dir}`);
    console.log(`  dry run    ${plan.dryRun}`);
  });

// Everything above only *described* the CLI. parseAsync() reads the real command
// line and runs the matching action. We await it so that a failure inside an
// async action surfaces as an error rather than an unhandled rejection.
await program.parseAsync();
