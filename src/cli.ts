#!/usr/bin/env node

// commander is the library that reads what the user typed and hands it to us
// in a usable shape. `Command` is the class we build our CLI out of.
import { Command } from "commander";

// The shape of the flags we define below. Writing them down as types means
// TypeScript catches typos like `options.langauge` instead of us finding out
// at runtime.
type CreateServiceOptions = { lang: string; dir: string };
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

// The name the user gives us ends up as a Kubernetes resource name, a DNS label
// in the preview URL, and a container image tag. All three only accept lowercase
// letters, digits and hyphens, starting and ending with a letter or digit.
// So we check it here, at the front door, rather than failing three layers down.
const VALID_NAME = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;
const MAX_NAME_LENGTH = 63;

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
  .action((name: string, options: CreateServiceOptions, command: Command) => {
    // Global flags belong to `program`, not to this subcommand, so we read
    // them from there.
    const globals = program.opts<GlobalOptions>();

    if (name.length > MAX_NAME_LENGTH || !VALID_NAME.test(name)) {
      // Turn what they typed into something that would have worked, so the
      // error can suggest a fix instead of just complaining.
      const suggestion = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-") // anything not allowed becomes a hyphen
        .replace(/^-+|-+$/g, "") // no leading or trailing hyphens
        .slice(0, MAX_NAME_LENGTH);

      // .error() prints to stderr and exits with a non-zero code, which is how
      // a script or a CI job knows the command failed. Calling it on `command`
      // rather than `program` means the usage line it prints is the one for
      // create-service, which is what the user actually got wrong.
      command.error(
        `error: "${name}" is not a valid service name.\n` +
          `Use lowercase letters, digits and hyphens (max ${MAX_NAME_LENGTH} characters).` +
          (suggestion ? ` Did you mean "${suggestion}"?` : ""),
      );
    }

    // For now we just report what we worked out. Writing the files is the next
    // step — keeping them separate means that when scaffolding breaks, we
    // already know the argument parsing is fine.
    if (globals.json) {
      // In JSON mode nothing else may go to stdout, or piping our output into
      // another tool (`platformctl ... --json | jq`) would break.
      console.log(
        JSON.stringify(
          { name, lang: options.lang, dir: options.dir, dryRun: globals.dryRun },
          null,
          2,
        ),
      );
      return;
    }

    console.log(`Would create service "${name}"`);
    console.log(`  template   ${options.lang}`);
    console.log(`  directory  ${options.dir}`);
    console.log(`  dry run    ${globals.dryRun}`);
  });

// Everything above only *described* the CLI. parse() reads the real command line
// and runs the matching action.
program.parse();
