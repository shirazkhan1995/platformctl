# platformctl

An internal developer platform in miniature, built as the flagship portfolio project for a
career transition from Senior SDET into Developer Productivity / Developer Infrastructure
engineering. Everything in this file is context another Claude session needs to continue the
work exactly where it left off.

---

## 1. Who this is for and why the project exists

**The user:** Shiraz Khan. Senior SDET, ~5.5 years. Strong in TypeScript/JavaScript + Node,
Playwright, GitHub Actions, Docker, GCP, k6, Pact, LLM evaluation. Currently between roles.

**The goal:** land a Developer Productivity Engineer / Developer Infrastructure Engineer /
Developer Platform Engineer / Platform Engineer (Test Infra, DevEx) role. Target companies are
the eBay / Weave / HeyGen class, Google EngProd, and Series B–D SaaS.

**The diagnosis this project is built around:** the user is *not skill-poor*. They are
**evidence-poor and coding-round-fragile**. This repo fixes the first problem. A parallel daily
LeetCode practice track ("Track A", 75 min every morning) fixes the second.

**Critical framing that must not be lost:** four interview processes (Microsoft, PayPay,
ConveGenius, Panasonic) have ended in the *coding round*, not the infrastructure round. This
project must never be allowed to eat the daily coding practice. A beautiful repo plus the same
rejection pattern is the specific failure mode being designed against. If the user seems to be
using this project to avoid Track A, say so.

**Secondary framing:** recruiting debrief data shows the top rejection reason in platform
hiring-manager rounds is "lack of product thinking", not lack of Kubernetes depth. So every
feature discussion should end by naming *the developer who benefits* and *the measured effect*.
Practise language like: "I'd make this opt-in for two teams, instrument time-to-green, and only
then flip the default."

**Source plan:** `devprod-interview-readiness-12-week-plan.md` (supplied by the user as a
document; not committed to this repo). Its essentials are reproduced in sections 5–7 below.

**Orientation document written for this project:**
https://claude.ai/code/artifact/11c003e7-da9c-4acf-aab9-53abb23b715a
(Covers what platformctl is, the nine components, build order, week-1 checklist, glossary.)

---

## 2. HOW TO WORK WITH THE USER IN THIS REPO — read this first

This is the single most important operational section.

**Default mode is coaching, not implementing.** The user explicitly asked to be coached "as a
fresher", to be told *how* to implement each piece **and why we are doing what we are doing**.
They are a strong engineer but new to platform/infrastructure work. Do not write implementation
code unless they explicitly ask for it in that turn.

**The coaching pattern that has been working:**

1. Name the concept and the *reason* it matters, before any instruction.
2. Give the map (what the stages are), then go deep on the current one only.
3. End with a concrete, checkable **Checkpoint** — a list of commands and expected outputs.
4. Stop. Wait for them to report green before moving on.

**When they do ask for code:** they asked once for it to be "more beginner friendly... like maybe
from the documentation" — meaning fewer clever abstractions, comments that explain the library
API in plain language, and code shaped the way the official docs shape it. Comment density in
this repo is deliberately **much higher than normal production code**, because the comments are
teaching material. Preserve that. Do not "clean up" the comments.

**Verify claims by running things.** The user asked "check yourself" more than once. Build, run
the CLI, run the tests, and report actual output rather than asserting that something works.
Several real bugs in this repo were found exactly this way.

**Be honest about defects, including your own.** Two of the bugs found so far were in code Claude
wrote. Report them plainly and fix them.

**Do not spawn subagents** unless the user asks.

---

## 3. What platformctl is — the mental model

> platformctl is an internal developer platform in miniature: a CLI, plus the automation behind
> it, that takes an engineer from "I need a new service" to "it is running, reachable, and
> monitored" — without that engineer having to learn Kubernetes, Terraform, or the CI system.

**The single most important idea:** *you are not building infrastructure, you are building the
interface to infrastructure.* Kubernetes already schedules containers. Terraform already
provisions cloud resources. Helm already templates manifests. platformctl decides *which* tool
runs, in what order, with what values, and translates the result into something a developer can
act on.

Consequences of that idea, which govern every design decision:

- Most of the code is **glue, templates and policy**, not systems programming. The CLI will be
  roughly 2,000 lines of TypeScript. The value is in the decisions it encodes.
- **Hard rule:** the moment you find yourself implementing something a tool already does — your
  own YAML applier, your own state store, your own container builder — stop. That is the wrong
  end of the project and it eats the weeks needed for everything else.
- **The platform is stateless.** There is no database anywhere in this design. Git is the source
  of truth for intent, Terraform state is the truth about cloud resources, and the cluster is the
  truth about what is running.
- **The user is another engineer**, not a customer. Every design question resolves against that:
  is the error readable by someone who has never seen Terraform? Can they run it twice safely?
  Does it work when a robot (CI) calls it? Can they see what it *would* do first?
- **Two callers, one binary.** A human at a terminal and a GitHub Actions job invoke the same
  executable with the same flags. This is why `--json` and honest exit codes were week-1
  requirements rather than polish.

---

## 4. The golden path (the target behaviour, and the week-11 demo script)

```
$ platformctl create-service payments-api --lang ts
  ✓ scaffolded ./payments-api from template node-ts-service
  ✓ Dockerfile, tests, Helm chart, CI workflow written
  ✓ branch pushed, PR #142 opened

  PR #142 opened
    → CI: lint · test · build image · scan · push ghcr.io/…:a3f91c2
    → platformctl create-env pr-142
        · terraform apply  (namespace, DNS record, per-PR state)
        · helm upgrade --install payments-api-pr-142
    → bot comments:  https://pr-142.preview.yourdomain.dev   (ready in 3m12s)

  PR #142 merged
    → ArgoCD syncs the same image digest to the main cluster
    → Grafana dashboard + SLO auto-provisioned

  PR #142 closed
    → platformctl destroy-env pr-142
    → bot comments: torn down · 4h18m alive · est. $0.31

$ platformctl doctor        # diagnoses a broken dev environment
$ platformctl destroy-env pr-142
$ platformctl ci-stats      # p50/p95 duration, success rate, queue time
```

The gap between one command and the eleven systems it drove **is** the product.

**Every environment created is a debt until destroyed.** Build the destroy path in the same
sitting as the create path, never later. The interesting failure modes live there: name
collisions, orphaned cloud resources when teardown half-fails, thirty PRs open at once, a
`terraform destroy` that leaves state locked, and the TTL reaper that covers the case where the
close event never arrives.

---

## 5. The nine components

| # | Component | Week | What it is |
|---|-----------|------|------------|
| 1 | **The CLI** | 1 | TypeScript + commander. The only thing a developer touches. Subcommands, flags, exit codes, `--dry-run`, `--json`. Published to npm as a scoped package. |
| 2 | **Service templates** | 1 | A folder of files with `{{placeholders}}`. This folder *is* the golden path — every opinion about how a service should be built lives here as a real file, not a wiki page. |
| 3 | **CI infrastructure** | 2 | Reusable workflows and composite actions that generated services *call* rather than copy. This is the line between QA engineer and platform engineer: one commit fixes CI for forty repos. |
| 4 | **Image supply chain** | 2 | Build once, tag by commit SHA, push to GHCR, promote the *same digest* through environments. Deploying by tag means dev and prod can silently run different bytes. |
| 5 | **The runtime** | 3 | Kubernetes — `kind`/`k3d` locally, `k3s` on one small EC2 later. Deployment, Service, Ingress, ConfigMap, Secret, three probe kinds, requests/limits. Namespaces are the isolation boundary. |
| 6 | **Packaging layer** | 3 | One Helm chart, many values files. Turns "deploy this service to that environment" into one parameterised operation. |
| 7 | **Cloud substrate** | 4–5 | Terraform modules (`network`, `cluster`, `service-env`), remote state in S3 + DynamoDB locking, OIDC federation so CI holds no long-lived AWS key. |
| 8 | **Environment lifecycle manager** | 6 | create / update / report / destroy / reap. The flagship story. Cannot be built early — it composes all seven layers beneath it. |
| 9 | **Observability + diagnostics** | 7 | Prometheus/Grafana instrumenting *the platform*. Real SLOs with error budgets. `ci-stats`, DORA dashboard, `doctor`. |

---

## 6. The 12-week build order and why it is that order

Governing principle: **build the narrowest thing that works end to end, then widen. Never learn
two new things at once — when it breaks you will not know which one broke.**

| Week | Ships | Why here |
|------|-------|----------|
| 1 | CLI + template + a service that builds | Need something to deploy before anything else has a subject. Laptop only, costs nothing. |
| 2 | CI as reusable infrastructure | A service now exists to give a pipeline to; make the pipeline itself a shared artifact. |
| 3 | Local Kubernetes + Helm + ten break/fix drills | `kind` is free and speaks the identical API to real clusters. Learn to debug K8s before also paying for it. |
| 4 | AWS by hand, then k3s on one t3.small | Click it once so you know what Terraform generates. Billing alarm at **$20 on day one**, tear down nightly. |
| 5 | Terraform: modules, remote state, drift, OIDC | Codify week 4. A failure is then a Terraform bug, not an AWS mystery. |
| 6 | Ephemeral per-PR environments | Composes every layer below, so it can only work once they all do. |
| 7 | Prometheus, Grafana, SLOs, DORA, `ci-stats` | You instrument something, not nothing. Cannot claim "reduced X by N%" without having measured it here. |
| 8 | Chaos gym: Linux + networking break/fix | Break what you built and fix it blind, timed, with a written RCA. Direct rehearsal for the practical round. |
| 9 | Port platformctl to Go | The port is easy if the command boundaries were clean. If it is hard, that is a real finding about the design. |
| 10–12 | System design drills, demo, applications | The repo stops growing and starts being explained. |

**The four ordering rules:** scaffold before pipeline · local before cloud · by hand before
codified · compose last.

**Cost control:** AWS free tier + k3s on a single small EC2 instance rather than EKS (~$75/mo
saved). Billing alarm at $20 on day one. `terraform destroy` nightly — and make *that* a
`platformctl` command, because nightly teardown/rebuild is itself a good interview story.

---

## 7. The six stages of the CLI (week 1 internal breakdown)

1. Make the word `platformctl` do something in a terminal — **DONE**
2. Parse arguments into a typed options object — **DONE**
3. Push all behaviour out of `cli.ts` into command modules (+ tests) — **DONE**
4. Output discipline — stdout vs stderr, and `--json` — *half done*
5. Exit codes and errors a human can act on — *half done*
6. `--dry-run` as a cross-cutting concern — *plumbed through, nothing acts on it*

Stages 4–6 are stuck at half for the same reason: the command does not *do* anything yet. They
finish themselves during stage 3b (section 12).

Note that scaffolding a service — the thing that looks like "the feature" — is deliberately not
stage 1. Stages 1, 4 and 5 are what make this a tool something else can call.

---

## 8. Current state of the repo

```
platformctl/
├── CLAUDE.md                          this file
├── LICENSE                            ISC
├── README.md                          stub — still needs rewriting FOR A USER
├── .nvmrc                             22
├── .gitignore                         node_modules, dist
├── package.json                       v0.1.0
├── tsconfig.json                      editor + typecheck config (INCLUDES tests)
├── tsconfig.build.json                build config (EXCLUDES tests)
└── src/
    ├── cli.ts                         wiring only: commander → command fn → render → exit
    ├── commands/
    │   ├── create-service.ts          pure-ish command function, returns a result union
    │   └── create-service.test.ts     6 tests
    └── lib/
        ├── names.ts                   naming rules (validate + suggest)
        └── names.test.ts              24 tests
```

**Green as of last session:** 30 tests pass, `npm run typecheck` clean, `npm run build` clean,
the linked `platformctl` command works end to end.

**Git:** branch `main`. Last commit `98f1f61 feat: initialize platformctl CLI tool with
TypeScript and commander`. Everything after that (the stage-3 refactor, both test files,
`tsconfig.build.json`, the script changes) is **uncommitted**.

**Current CLI behaviour:** `create-service` validates the name and prints the plan it *would*
execute. It writes nothing to disk yet — that is stage 3b, deliberately kept separate so that
when scaffolding breaks, the argument handling is known-good.

---

## 9. Environment and toolchain

| Tool | Version | Notes |
|------|---------|-------|
| node | **22.23.2 required** | The system default shell is on **18.20.8**, which is EOL. `.nvmrc` says 22. **Always run `nvm use` first** (`export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use`) — non-interactive shells do not pick it up automatically. |
| npm | 10.9.8 | |
| typescript | 7.0.2 | The native port. Does **not** reliably set the exec bit on shebang files. |
| vitest | 5.0.0 | |
| commander | 15.0.0 | |
| tsx | 4.23.13 | devDependency **forever** — never let it reach `dependencies`. |
| docker | 29.7.2 | Needed from week 1 (building the scaffolded service's image). |
| gh | 2.4.0 (2022) | **Outdated** — several PR/workflow subcommands needed in week 2 do not exist in it. Upgrade before week 2. |
| kubectl, kind/k3d, helm | not installed | Week 3. |
| aws cli | not installed | Week 4. Set the $20 billing alarm the same day. |
| terraform | not installed | Week 5. |
| go | not installed | Week 9. |

**Install nothing before its week.** Every unused tool is a thing to keep current for no reason.

### How the installed command resolves

`npm link` created a two-hop symlink chain:

```
~/.nvm/versions/node/v22.23.2/bin/platformctl
    → ../lib/node_modules/platformctl/dist/cli.js
~/.nvm/versions/node/v22.23.2/lib/node_modules/platformctl
    → ~/Documents/platformctl
```

The second hop lands in the working directory, so `npm run build` makes changes live instantly
with no reinstall. **nvm keeps global packages per Node version** — this link exists only under
22. `nvm use 18` and the command silently disappears.

### The three-rung verification ladder

Each rung adds exactly one link to the chain, so a failure identifies the layer:

```
npm run dev                          # rung 1: does my code run at all? (no compiler, no PATH)
npm run build && node dist/cli.js    # rung 2: did tsc emit a runnable file where bin claims?
head -1 dist/cli.js                  # rung 2b: did the shebang survive compilation?
platformctl                          # rung 3: does PATH/symlink/exec-bit resolution work?
```

Use this discipline beyond the CLI. In week 6 it becomes "was it the image build, the Terraform
apply, or the Helm install?"

---

## 10. Commands

```bash
nvm use                # ALWAYS first — reads .nvmrc
npm run dev -- create-service payments-api --lang ts    # fast loop, no build (note the bare --)
npm run build          # tsc -p tsconfig.build.json && chmod +x dist/cli.js
npm run typecheck      # tsc --noEmit  — the ONLY type gate for test files
npm test               # vitest run    — `run`, not bare `vitest` (watch mode hangs CI)
npm link               # global symlink; npm unlink -g platformctl to remove
npm pack               # simulate what a user receives — run before ever publishing
```

The bare `--` in `npm run dev -- …` matters: it tells npm to pass everything after it to the
script rather than consuming the flags itself.

---

## 11. Architecture and conventions — every decision and its reason

### Layering

```
src/cli.ts                 WIRING ONLY. commander lives here and nowhere else.
                           Translates flags → command input, renders result, maps to exit code.
src/commands/*.ts          Plain functions. No commander import. No console.log. No process.exit.
src/lib/*.ts               Pure helpers owning domain rules. Imported by multiple commands.
```

**The heuristic for whether the boundary is right:** *could you call this command function from a
web server, or from a GitHub Action's JavaScript, without changing a line of it?* If yes, correct.
If you would have to strip out printing or catch a process exit, it is not. Ask this of every
module added for the next twelve weeks.

This boundary is not primarily about testability. It is what makes the **week 9 Go port** a
mechanical translation, function by function, with the same test cases — rather than a rewrite
that produces new bugs.

### Errors: return values, not exceptions

Commands return a **discriminated union**:

```ts
export type CreateServiceResult =
  | { ok: true; plan: CreateServiceInput }
  | { ok: false; error: string };
```

TypeScript narrows on `ok`, so a caller **cannot** read `plan` without handling failure first. A
forgotten error check becomes a compile error rather than a runtime bug. (This was adopted after
`Promise<any>` allowed a real bug — `serviceParams.names` instead of `.name` — to reach the
terminal as `Would create service "undefined"`.)

`command.error()` in commander is typed `never`, so control-flow analysis narrows the union
automatically after an `if (!result.ok) { command.error(...) }` block. No extra `return` needed.

### Input objects, not positional parameters

Command functions take one object (`CreateServiceInput`), never positional parameters. Adding a
field later then does not break existing callers — the identical argument to flags-versus-
positionals on the command line. **The principle recurses all the way down.**

### CLI-layer types are separate from command-layer types

`CreateServiceFlags` (what the terminal gives us: `{ lang, dir }`) is deliberately a different
type from `CreateServiceInput` (what the command needs: `{ name, lang, dir, dryRun }`).
Translating between them is the adapter layer's job. Collapsing them would leak commander's shape
into the domain.

### Positional arguments vs flags — a promise, not a preference

- **Positional** if the command is meaningless without it. `create-service <name>`.
- **Flag** if a sensible default exists. `--lang ts`, `--dir .`.

Positionals are identified by *order*, flags by *name*. Adding a flag is backwards-compatible
forever; adding or reordering a positional silently changes what every existing caller means, with
no error. So positionals are the part of the interface that can essentially never change — be
stingy, one or two at most.

This is not academic: in week 6 a GitHub Actions workflow will call `platformctl create-env`. Once
other repos copy that workflow, every YAML invoking the CLI is a caller that cannot be grepped for
or fixed. **Design the surface now as though it cannot be changed.**

`--lang` has exactly one valid value today and is a flag anyway, precisely so that adding Go later
changes nothing for existing callers.

### Global flags

`--json` and `--dry-run` are defined on `program`, not per-command, because they are
cross-cutting and users expect a global flag to work anywhere on the line. Read them via
`program.opts<GlobalOptions>()`.

Commander walks up the parent chain for options a subcommand does not recognise, so both
`platformctl --json create-service x` and `platformctl create-service x --json` work. Users will
type both; neither should surprise them.

`.showHelpAfterError()` is set once on `program` and is inherited by subcommands.

### Output discipline

- **stdout carries the result. stderr carries narration and errors.**
- In `--json` mode nothing else may reach stdout, or `platformctl … --json | jq` breaks for
  callers. This is verified by piping the output through a JSON parser.
- Both output modes render from the same `result`, never from the closure — otherwise the two can
  silently disagree (this was a real defect, since fixed).
- Rendering belongs to `cli.ts` because that is the layer that knows whether `--json` was set. If
  commands printed directly, every command would carry an `if (json)` branch forever.

### Validation at the boundary, against the strictest downstream consumer

A service name becomes a Kubernetes resource name, a DNS label in a preview URL, and a container
image tag. All three require **DNS-1123**: lowercase alphanumerics and hyphens, must start and end
with an alphanumeric, 63 characters max. Regex: `/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/`.

Accepting `Payments_API` in week 1 means discovering in week 6 that Kubernetes rejects it, by
which point it is committed in someone's repo and it becomes a migration. This principle
generalises well beyond names and is worth stating out loud in an interview.

### `src/lib/names.ts` owns the rules

The constants live **in** the module, not passed in by callers. Passing them in means every caller
must know the rules — exactly what centralising was meant to prevent, and they drift. In week 6,
`create-env` imports these same rules rather than restating them.

Two pure functions, each doing what its name says:

- `validateServiceName(name): string | null` — `null` when usable, otherwise **the reason**.
  Returning the reason rather than a boolean is what lets the caller write an error naming the
  rule that was broken.
- `suggestServiceName(name): string` — best-effort repair (`"Payments_API"` → `"payments-api"`).
  Returns `""` when nothing is salvageable (e.g. `"___"`), so callers must check before offering
  it.

**Their linking invariant: whatever we suggest, we must be willing to accept.** Asserted directly
in the tests. This caught a real bug — `slice()` ran *after* the hyphen trim, so truncating a long
name could reintroduce a trailing hyphen and produce a suggestion that failed its own validation.
The pipeline order is now: lowercase → replace illegal runs with `-` → **slice** → trim hyphens.

### Error messages

A good error message answers two questions: *what is wrong* and *what do I type instead*. Format
in use:

```
error: "Payments_API" is not a valid service name: it may only contain lowercase letters, digits
and hyphens, and must start and end with a letter or digit.
Did you mean "payments-api"?
```

Call `.error()` on the **subcommand**, not on `program` — otherwise the usage line printed is the
root's rather than the one the user actually got wrong.

### Comments

Comment density here is deliberately far above normal production code because the comments are
teaching material for the user. Explain the library API in plain language and state the reason
behind each decision. **Do not strip or condense them.**

---

## 12. TypeScript / ESM configuration and its gotchas

The project is **ESM** (`"type": "module"`, `module: "nodenext"`). Consequences that will bite:

- **Relative imports need a `.js` extension in TypeScript source**: `import { x } from
  "./lib/names.js"` while the file on disk is `names.ts`. TypeScript does not rewrite module
  specifiers — whatever string is typed is emitted verbatim, and Node's ESM resolver requires a
  real extension. You are writing the specifier for the *output*, not the input.
- **`__dirname` does not exist.** Use `import.meta.dirname` (Node ≥20.11). This matters in stage
  3b for locating the templates directory.
- **Top-level `await` works** — `await program.parseAsync()` at module scope.
- **`verbatimModuleSyntax: true`** means type-only imports must be written `import type { … }`.
- Also on: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `isolatedModules`,
  `moduleDetection: "force"`, `noUncheckedSideEffectImports`.
- `rootDir: "./src"`, `outDir: "./dist"`. `rootDir` is pinned so the output path stays a stable
  contract — without it, adding a file outside `src/` silently shifts `dist/cli.js` to
  `dist/src/cli.js` and breaks the `bin` mapping.

### Why there are two tsconfigs

- `tsconfig.json` — used by the **editor and `npm run typecheck`**. It **includes** test files.
- `tsconfig.build.json` — extends it, **excludes** `**/*.test.ts`. Used by `npm run build` so
  tests never reach `dist/` and never get published.

The reason this split exists: **vitest strips types with esbuild without checking them**, and the
original config excluded tests from tsconfig entirely. A type error in a test file was therefore
invisible to every tool including the editor. `npm run typecheck` is the only gate for test files
— run it.

Note that `exclude` in an extending config **replaces** the parent's list rather than adding to
it, which is why `dist` and `node_modules` are repeated in `tsconfig.build.json`.

### Known packaging gotchas

- **`chmod +x` is part of the build.** tsc 7.0.2 set the exec bit on one build and not the next;
  the failure mode is nasty because the code is perfect, the tests pass, and the installed command
  dies with `Permission denied`. Anything users depend on must be produced by the build, not by a
  compiler side effect.
- **`files: ["dist"]` in package.json.** In stage 3b, `"templates"` **must** be added, or
  publishing ships a CLI with no templates. Run `npm pack` and install the tarball once before
  publishing — that is the check that catches it.
- **Version is duplicated**: `package.json` and the `.version()` call in `cli.ts` both say
  `0.1.0`. They must be kept in sync manually for now. Reading it from package.json needs JSON
  import attributes plus a `rootDir` workaround, so it was deferred.

---

## 13. Testing conventions

**Placement: co-located** — `src/lib/names.test.ts` beside `names.ts`. The test moves with the
file during refactors, a directory listing shows instantly which modules lack tests, and vitest
finds them with zero config. There is no `vitest.config.ts` and none is needed until coverage
thresholds are wanted.

**Format:** vitest with explicit imports (`import { describe, expect, it } from "vitest"`), not
`globals: true` — no config needed and it is obvious where things came from.

**Naming:** `it(...)` states one observable behaviour as a sentence. `it("rejects uppercase
letters")`, never `it("suggestName works")`. When it fails in CI six weeks from now the test name
is all you get in the log, and it must be enough.

**The division of labour between the two spec files** (this was analysed deliberately and the
reasoning should be preserved):

| File | Tests | Never mentions |
|---|---|---|
| `names.test.ts` | the rules — every boundary, exhaustively | error-message wording |
| `create-service.test.ts` | the wiring — pass-through, no-throw, message composition | more than one invalid name |

`names.ts` earns its own spec file because (a) it will have a **second consumer** in week 6
(`create-env`), and a module with multiple consumers is a shared contract rather than an
implementation detail of one caller; (b) its contract — the reason string, the empty suggestion —
is **not observable** from `createService`, which exposes only one composed English sentence, so
testing the rules through it would mean asserting substrings of prose and breaking every time the
copy is reworded; and (c) eight boundary cases cost one synchronous line each there, versus a full
input object plus an async call plus a narrowing helper through `createService`.

The generalisable question is not "is this covered?" but **"does this module have a contract that
something other than its current caller will depend on?"** Purity alone would not justify a spec
file; the second consumer does.

**Test helpers in use** (keep this pattern):

- An `input()` factory with `Partial<>` overrides, so each test shows only the field it cares
  about.
- `expectSuccess()` / `expectFailure()` helpers that do the union narrowing once and throw a
  descriptive error otherwise, keeping assertions about behaviour rather than type guards.

**Invariant tests over enumerated cases where a relationship exists.** The eight enumerated
boundary cases all passed on first run; the bug was caught by the invariant "whatever we suggest,
we must be willing to accept", expressed with `it.each`. Enumerated cases test the values you
thought of; an invariant tests the property that must hold for values you did not. When two
functions have linked contracts, assert the relationship directly. Most candidates only ever write
example-based tests, so this is worth being able to describe in an interview.

**Mutation-check tests you are unsure of.** Deliberately break the source, confirm the suite goes
red on the right test, then restore. A test that never fails is documentation, not a test. This
has been done twice in this repo and both times confirmed the suite bites.

---

## 14. NEXT STEP — stage 3b: actually scaffold a service

Six steps, in this order:

1. **Build the template.** `templates/node-ts-service/` with `.tmpl` files: `package.json.tmpl`,
   `src/index.ts.tmpl` (HTTP server with **separate** `/healthz` and `/readyz`), a test,
   `Dockerfile.tmpl` (multi-stage, non-root, <150MB), `README.md.tmpl`. The `.tmpl` suffix matters:
   without it the parent repo's compiler, linter and npm all try to interpret template files as
   real source and fail confusingly.

   `/healthz` (liveness: is the process alive) and `/readyz` (readiness: can it serve traffic) must
   be genuinely distinct endpoints — week 3's probe drills depend on it.

2. **Add `"templates"` to `files` in package.json.** Currently `["dist"]` only.

3. **Write `src/lib/template.ts`** — a pure function taking a string and a variables object,
   returning the rendered string. Decision to make deliberately: what happens to a `{{token}}`
   that was not supplied? **Fail loudly.** A silently un-substituted placeholder in a Dockerfile is
   a bug that reaches a cluster.

4. **Locating templates at runtime is the tricky part.** The code runs from `dist/cli.js` but
   templates sit at the package root, so the path is relative to the *installed package* — not the
   working directory and not `dist`. Use `import.meta.dirname` plus a step up.

5. **Split compute from apply.** `createService` builds a plan — a list of `{ path, contents }` —
   with **no I/O at all**. A separate thin function writes it. 90% of the logic stays pure and
   testable; about ten lines do the filesystem work.

   This hands over three things at once: `--dry-run` becomes "print the plan, skip the apply"
   rather than an `if` scattered through the code; tests stay fast and need no temp directories;
   and the CLI can be described as **plan-then-apply, the same model as Terraform** — a framing
   worth having ready for interviews.

6. **The failure modes are the interesting part** and are what interviewers push on:
   - Target directory already exists and is not empty → **refuse**. Never merge into someone's
     directory silently.
   - A write fails on file six of eight → a half-scaffolded mess is left behind. Computing the
     whole plan first means you write everything or nothing.
   - Distinct exit codes now have something to distinguish: invalid name is a **usage** error,
     "directory exists" is a **precondition** failure, a failed write is something else. This is
     how stage 5 completes itself.

### After 3b, to finish week 1

- The generated service's own CI workflow (`.github/workflows/ci.yml.tmpl`): lint → test → build
  image → push to GHCR.
- Rewrite `README.md` **for a developer who wants to use the tool**, not for a recruiter reading a
  portfolio. The difference is visible in about four seconds.
- Publish to npm as a scoped package and tag `v0.1.0`.

### Week 1 definition of done (all five)

1. `platformctl create-service payments-api --lang ts` produces a folder where `npm test` passes
   with no edits.
2. `docker build` on that folder succeeds, the image is under 150MB, and the container runs as a
   **non-root** user.
3. platformctl's own CI is green on a pull request.
4. Published to npm under the user's scope and tagged `v0.1.0`, so `npx` works from a clean
   machine.
5. The README addresses a user, not a grader.

---

## 15. Scope traps — things that have eaten other people's twelve weeks

- **A web UI.** Weeks of work proving the user can write React, which nobody doubts. CLI plus PR
  comments is the whole interface a real platform team ships first anyway.
- **Multi-cloud.** One cloud done properly beats two done shallowly, and the second teaches
  nothing new about platform design.
- **Many language templates.** One template — Node/TS — to a high standard. A second is
  copy-paste that looks like breadth and reads as padding.
- **Writing your own anything** — YAML applier, secrets manager, state store, container builder.
- **The Kubernetes controller, too early.** A CRD + reconciler for `PreviewEnvironment` is a
  genuinely strong signal, but it is week 9's *optional* stretch and will happily consume weeks
  10–12.

---

## 16. What makes this interview-grade rather than a toy

- **Something other than the user calls it.** Once CI invokes `platformctl create-env` on a real
  PR, there is a machine consumer with a contract that cannot be casually broken. That is what
  makes it a platform rather than a script.
- **It has a versioned contract.** Semver, a changelog, and at least one deliberate breaking
  change shipped with a deprecation path. "How did you handle a breaking change?" is asked in
  almost every loop.
- **It fails well.** Idempotent commands, dry-run, actionable errors, and a teardown that works
  when the create half-failed.
- **It is measured.** `ci-stats` and the SLO dashboard are what allow "p95 provision time is
  3m12s" instead of "it's pretty fast".
- **It has an adoption story.** Even with a fake second team: made it opt-in, instrumented
  time-to-green, then flipped the default.
- **The docs address a user.**

### Platform system-design axes (weight answers toward these, not Kubernetes trivia)

Cache key correctness / hermeticity · multi-tenancy and isolation · blast radius · migration path
and backwards compatibility · adoption mechanics (opt-in vs mandate) · cost (runner minutes,
egress, retention) · measurement.

### Metrics vocabulary

DORA — deployment frequency, lead time for change, change failure rate, time to restore. Plus
local ones: p50/p95 CI duration, time-to-first-green-build for a new hire, flake rate, queue wait
time.

### Honesty constraint (from the user's plan — hold this line)

Terraform, Helm, ArgoCD and Go go on the résumé as **project evidence with the project linked**,
never as professional experience. One follow-up question exposes the difference and the exposure
costs more than the keyword gains.

---

## 17. Story bank — how this project gets talked about

The user has eight rehearsed stories, each ≤90 seconds with a number in it. The ones this repo
feeds:

- **Ephemeral environments** — Cyndx, and now `platformctl`. Cost, teardown failures, what happens
  at 30 concurrent PRs.
- **Building for other engineers** — adoption count, handling a breaking change, versioning.
- **A tool you published** — FlakyGuard (npm), and now platformctl. Downloads, issues filed by
  strangers, a design decision you would reverse.
- **Feedback loop compression** — Jenkins → GitHub Actions, ~35% pipeline runtime reduction. Who
  felt it, how many engineers, what they could do afterwards that they could not before.

The rule: **every technical answer ends by naming the user and the measured effect.** The
protagonist is the engineer whose feedback loop got shorter, not the bug that got caught.
