# InvoiceMe

A customer and invoice tracking web application for small businesses: it keeps their customers in one place and turns a job into an invoice they can save and download as a PDF. React frontend, Express API, MongoDB; runs locally only.

## Repository facts

- Stack: three npm projects, no workspaces: the root (dev scripts only), `FRONTEND/` (React + Vite + Tailwind 4 + MUI, ES modules) and `NODEAPI/` (Express + Mongoose, CommonJS). Node.js 20.19 or later
- GitHub: MatheusCastro99/InvoiceMe (public). Default branch: `master`
- CI on every PR: "Node.js CI" (frontend lint and build; API syntax and load check and API tests; all on Node 24.x) and CodeQL
- Project config for the harness: `.claude/harness.json` (checks, docs, CI checks)

## Where things are

Docs are read when the work needs them, never all up front.

- `FRONTEND/src/pages/` — one file per route; `FRONTEND/src/components/` — tables, cards, forms; `FRONTEND/src/pdf/` — the invoice PDF and its layouts
- `FRONTEND/src/config/apiConfig.js` — every API URL, as `API_ENDPOINTS`
- `NODEAPI/app.js` — the Express app, with no side effects (loads without a database); `server.js` connects and listens
- `NODEAPI/{routes,controllers,models,middlewares,utils}/` — one router and controller per resource under `/api/v2/`; validators, error classes, the tax table and the response messages in `utils/`
- `Harness_Config/Context/Architecture_Decision_Record.md` — the standing rules (ADRs) and their status; read the ADRs a change touches
- `Harness_Config/Context/Architecture_Design.md` — structure and key files; `DataFlow.md` — how a request moves and fails
- `Harness_Config/Context/UI_Guidelines.md` — the UI authority (essentials in `.claude/rules/ui.md`)
- `Docs/README.md`, `Docs/PRD.md`, `Docs/Project_Vision.md`, `Docs/Project_Roadmap.md` — the public project docs
- `NODEAPI/API_DOCUMENTATION.md` — the API reference; `NODEAPI/VersionLog.md` — the API's change log

## Commands

Run project checks through the runner, never by hand: `node .claude/scripts/check.cjs <fast|full|id>`. It keeps the real exit code and trims the output. Check IDs are in `.claude/harness.json`; `api-load` checks that `app.js` loads without opening a database connection.

- Install: `npm install` in the root, `NODEAPI/` and `FRONTEND/`; copy `NODEAPI/.env.example` to `NODEAPI/.env` and `FRONTEND/.env.example` to `FRONTEND/.env.local`. With no Entra tenant, `npm run dev:auth` in `NODEAPI/` is the local signer ("Sign-in setup" in `Docs/README.md`)
- Run everything: `npm run dev` from the root (API on port 3000, then the frontend on 5173)
- Tests: `npm test` in `NODEAPI/` runs the Jest + Supertest suite on an in-memory MongoDB (needs Node 24.9+; no `.env` or database needed; `npm install` downloads a MongoDB binary the first time), or `node .claude/scripts/check.cjs api-test`. Also `npm run test:watch` and `npm run test:coverage`. Each sub-phase names an observable check, automated through the runner where possible.

Scripting runtime: Node only; no Python. Script with it; don't reach for another first.

A command moved to the background at its timeout may be waiting on input: check its output file (or stop it with `TaskStop`) before relying on it, and never end a turn waiting on one you expected to finish in seconds.

## Workflow

Every issue starts with `/route <n> [small]`. It decides what the issue needs and starts the first step: `/scope`, `/close <n> epic`, or a draft, audit or diagnosis first. `/layout-epic <n>` lays out a new Epic. Each block ends where its skill says.

- **Standard:**
  1. `/scope <n>`, from `/route` — plan mode, one plan, gate G1
  2. `build` — autonomous, forked on a Sonnet `builder`; draft PR and handoff. After G1 and `/clear`, "continue <n>" means: invoke `build` for <n> at once. The fork reads the plan; don't read it first or wait for a go.
  3. `review`, in the same session as the build — red-team, gate G2. It starts by itself when the plan says `Before review: none`
  4. the owner merges, then `/close <n>`, here or after `/clear`, as the ready note says
- **An Epic's close** is one command, `/close <n> epic`: the audit, the fixes the owner picks, and after their merge, the cleanup.
- **Small:** `/scope <n> small` — the same gates, in one session. After a G2 fixes round (`build <n> amend`), review's narrow re-review follows the build instead.

Working state lives in `.harness/work/<n>/` (gitignored). The approved plan and the handoff are also posted to the issue. If `.harness/work/<n>/BLOCKED` exists, stop and tell the owner.

When the forked build's reply has a `MAIN SESSION:` line, do what it says before you reply: the fork can't reach the app's PR tools. The UI check runs in `review`, on the `ui-check` agent.

**Between the build and the review (D28):**
- **The plan's `Before review:` step is the owner's.** Ask for it and wait. After one round of fixes from its results, run `review`, which triages them with the red-team's. The owner can say "hold the review" at any time.
- **New scope goes through the builder,** whatever its size: append `### <k>. Added scope` (`- Files:`, `- Change:`, `- Check:`) to the plan's sub-phases, validate it with `handoff-check.cjs … --plan`, rename `handoff.md` to `handoff-<k>.md`, and invoke `build` with `<n> amend`.
- **Stays here:** doc and rule text, fixes of a few lines that answer a result, and what the owner explicitly asks to keep here. After such a commit, push, wait for CI on the new head, rewrite the handoff's `PR head` line and run `handoff-check … --verify-head`, before you end the turn. Once `review` has started, its step 5 applies instead.

Project skills: `guardrails-review` checks a change against the ADRs (the red-team preloads it); `ux-design` reviews interface and copy changes. `frontend-design` guides visual design on UI sub-phases, with `UI_Guidelines.md` as its brief; it is vendored from Anthropic and pinned by the harness installer, so don't edit it here (D24; a standing rule since D26).

## Standing rules

The full rules and their status are in `Architecture_Decision_Record.md`. A pending rule is a target: new code follows it; existing code is brought in line only by an issue that says so. Frontend rules are in `.claude/rules/ui.md`.

- Every `/api/v2/` request takes one path: the sign-in check (`authMiddleware`), the user record (`userMiddleware`, ADR-015), router, validation middleware where the route has one, a controller wrapped in `express-async-handler`, the Mongoose model. Controllers, middlewares and validators throw the error classes in `NODEAPI/utils/errors.js` and never call `res.status(4xx|5xx)`; `errorMiddleware` builds every error answer. Success answers `{ success: true, data, message? }` (ADR-001).
- A new endpoint adds its route in `NODEAPI/routes/` and its entry in `API_ENDPOINTS` in the same change (ADR-002).
- The server's validators in `NODEAPI/utils/validators.js` are the source of truth; a validation change is made there first, and the client never accepts what the server rejects, or rejects what it accepts (ADR-003).
- The server computes the tax rate and the final price, from `STATE_TAX_RATES` only; the frontend may derive only the displayed line totals and subtotal; the tax and the final price come from the server (ADR-004).
- User-facing API messages come from `RESPONSE_MESSAGES` in `NODEAPI/utils/constants.js` (ADR-005).
- API files are camelCase with their role as suffix; stored-resource handlers are `getX`/`postX`/`updateX`/`delX`; models export `XModel`; new files open with a JSDoc banner and routes carry `@route` (ADR-006).
- Configuration comes from environment variables; a new one is added to its project's `.env.example` in the same change, with no real value; frontend variables start with `VITE_` (ADR-007).
- An invoice stores a copy of the customer's fields and the customer's id, used only to find their invoices; a customer change never updates existing invoices (ADR-008).
- A new or changed endpoint comes with tests for its success and error answers (ADR-010).
- Every customer, invoice and business profile belongs to one user. `ownerId` is set from `req.user.id` only, never from the body, and never changed. Every query, count and duplicate check is filtered by `ownerId`. Another user's record answers 404 with the missing-record message. Phone numbers and invoice numbers are unique per owner (ADR-015).
- Put new code where `Architecture_Design.md` says it belongs. Prefer small, plain changes: no files, abstractions or dependencies the issue didn't ask for.

## Working agreements

1. The owner makes every project decision: scope, architecture, product, priorities, wording. Recommend; never assume or decide.
2. A decision that affects direction or scope comes as 2–3 options, one marked recommended, each with trade-offs and why it fits this project. Asked for a recommendation, give one clear pick. A large piece of work comes with a recommendation to split it into more issues.
3. Say so when a path looks sub-optimal, and recommend an alternative from evidence. Still don't choose.
4. Anything the plan doesn't cover stops the work: a behaviour change, a new dependency, a scope change. Ask first. A scope change goes into the issue before it goes into the code.
5. Fix what was asked and name what else you found. The owner decides whether the scope grows.
6. For each finding, before proposing a fix: can it be reached today? Does it affect the people who use the project? Is the fix worth its cost? The owner decides on every finding. The same check applies to an issue's acceptance criteria: flag one that conflicts with how the project is used; don't implement it literally.
7. Verify a claim before relying on it (a small test, the source file); don't trust memory.
8. For small implementation choices (naming, formatting), take a reasonable default and proceed.
9. Standing rules belong to the owner. Propose or draft one; don't add, reword or change one yourself, or its status. Directional decisions go on the issue, as a comment titled "Scope decisions (<date>)".
10. Write to the owner in precise technical terms: the plan, dialogs, the handoff, the ready note, the PR body and reports name each process, data structure, algorithm and strategy by its standard term, used only when it is what the code does. Describe; don't paste code: point to `file:line` or the symbol.

## Branches and commits

- One issue, one branch, one PR into `master`: `<type>/<n>-<short-name>`, with `feat`, `fix`, `docs` or `chore`. When planning spans several issues, the planning docs get their own small PR, merged before the first issue starts.
- One commit per sub-phase: `<type>: <summary> (#<n>)`. Docs that a change makes untrue are updated in the same commit.
- Pushing a feature branch, opening a **draft** PR and commenting on the issue are pre-authorized. Never push to the default branch, force-push, or merge: the owner merges.

## Safety

- Public repository: no secrets (`NODEAPI/.env`, a connection string, a key), no personal notes, no unfixed security findings in commits, comments or PRs. Report security findings to the owner directly.
- Never edit the hooks, `.claude/scripts/` or `harness.json` to make a check pass.

## Compact instructions

When compacting, keep: the issue number and tier, the plan's sub-phase list with each one's status, the last check results, the open owner decisions, and any BLOCKED state. Drop file contents and tool output.
