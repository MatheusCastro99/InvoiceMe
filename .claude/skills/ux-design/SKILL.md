---
name: ux-design
description: UX and UI lens for InvoiceMe. Checks screens, interface changes, flows and copy against the product identity, the UI guidelines, the shared style tokens and basic accessibility. Use when designing or reviewing a screen or component, touching styling, writing user-facing text (messages, labels, empty states), or planning a redesign.
---

# UX Design

This skill adds a UX lens on top of the session context. It produces a **recommendation**. The project owner decides.

## 1. Load context

- `Harness_Config/Context/UI_Guidelines.md` is **the authority**: identity, principles, palette, typography, screen purposes. Don't restate it; apply it.
- Styles: Tailwind utility classes in the JSX, with Tailwind v4's default theme (there is no `tailwind.config`), the six color tokens in the `@theme` block of `FRONTEND/src/index.css` (the surface tokens `canvas`, `glass`, `glass-dark`, `glass-edge`, `line`, `field-border`, `danger-soft` and the `shadow-card` shadow are there too), the MUI theme in `FRONTEND/src/theme.js` (its palette points at those CSS variables), and the few custom classes in `index.css`, including the `paper` and `glass-panel` utilities. The PDF has its own styles in `FRONTEND/src/pdfStyle.jsx`.
- The source of the screen or component being changed, in `FRONTEND/src/pages/` and `FRONTEND/src/components/`.

This lens works from the source. Base findings on it and say what the owner should look at on screen; the builder's UI check (section 4) is where the running app is seen.

## 2. Check

**Identity.** Does it feel the way the guidelines say the product should feel? Name the guideline a finding goes against.

**Screen purpose.** Does the screen still answer the question the guidelines give it?

**Design system.**
- Use the existing styles and tokens. A hardcoded color or size in **new or changed** interface code is a finding.
- Known existing debt; don't report it as a regression: the custom colors in `FRONTEND/src/index.css`, the sweetalert2 button colors in `Customer.jsx` and `TableInvoice.jsx`, and the colors in `pdfStyle.jsx`.
- A new color uses a token (`primary`, `primary-hover`, `primary-soft`, `ink`, `muted`, `danger`, or a surface token: `canvas`, `glass`, `glass-dark`, `glass-edge`, `line`, `field-border`, `danger-soft`) or `white` (paper, and text on `primary`, `primary-hover`, `danger` and dark glass), and a new size uses a Tailwind default class. Anything else is raised with the owner before it is added.
- Paper (`white`, `line` border, `rounded-xl`, `shadow-card`) holds anything read or typed into. Glass is only the navigation bar and the page header panels; a finding if it is on a card, table, form, dialog, toast or the PDF, or if `primary` text sits on it.
- Prefer reusing an existing layout pattern over a one-off.

**Accessibility.** This is never traded for looks.
- Text contrast is at least 4.5:1 (3:1 for large text), measured on glass at its worst case. A field's edge is at least 3:1 (`field-border` on white, never on `canvas`).
- Touch targets are at least 24×24 CSS pixels.
- Interactive elements carry an accessible name or description where the visual isn't self-explanatory.
- State is never shown by color alone.

**Flow.** One clear primary action per screen, and no hidden actions or deep navigation. The tax rate and the final price shown on screen come from the API; a component may only derive the displayed line totals and subtotal; the tax and the final price come from the server (ADR-004). Field state and styling live in React state, not in the DOM (ADR-009). New components come from MUI (ADR-011).

**Copy.** Short and specific, in the voice the guidelines set.

**Platform caveats.** InvoiceMe runs in a desktop browser on the developer's machine, at window widths of 768px and wider (desktop down to tablet); there is no phone layout. The downloaded PDF can differ from what the screen shows.

## 3. Output

- **Design goal:** the problem being solved
- **Identity alignment:** Low / Medium / High
- **Findings,** each with `file:line`, what's wrong, and the suggested change to the interface code or the copy
- **Accessibility result:** pass, or the specific failures
- **Recommendation:** Approve / Adjust / Redesign, with advantages and disadvantages
- **Check on screen:** the specific things the owner should look at while running the app

## 4. The UI check

A UI sub-phase's check drives the app in the built-in browser pane. The `ui-check` agent runs it in `review`, at the handed-off SHA, on either tier (harness D26); the builder doesn't.

- **Data:** a throwaway database, never the owner's. Start a `MongoMemoryServer` from `NODEAPI/node_modules/mongodb-memory-server` on a free port, from a script in the session's scratchpad, and seed what the plan needs. From API v2.2 every customer and invoice belongs to a user: seed through the API with the dev signer's token, or upsert the `users` record for the dev signer's `oid` and set `ownerId` on each seeded row; a row without it is not shown. The check never writes to the owner's database, even to undo a change. Unless the check covers the welcome flow, also set `businessPromptDoneAt` on that `users` record (or save or skip the profile once through the API): otherwise `RequireAuth` sends the first page to `/business`.
- **Run:** **Fastest:** `npm run dev:sandbox` in `NODEAPI/` does all of this on throwaway data: an in-memory database, the dev signer, the API on 3100 and the frontend on 5180, seeded through the API ("Sign-in setup" in `Docs/README.md`). Use the steps below only when the check needs data the sandbox doesn't seed. Every page needs a signed-in user, so use the dev signer (no tenant; "Sign-in setup" in `Docs/README.md`). If port 3999 is busy or `FRONTEND/.env.development.local` already exists, the owner's own signer may be running: back the file up and restore it afterwards, or stop and ask the owner.
  1. In `NODEAPI/`, run `npm run dev:auth` and keep it running. It prints the four `ENTRA_*` values and a `VITE_DEV_AUTH_TOKEN`.
  2. In `NODEAPI/`, start `server.js` with those four `ENTRA_*` values and the throwaway database, so the real `.env` database isn't used: `MONGO_URL=<the memory server's URL> PORT=3000 ENTRA_ISSUER=<...> ENTRA_JWKS_URI=<...> ENTRA_API_AUDIENCE=<...> ENTRA_API_SCOPE=<...> node server.js`.
  3. Put `VITE_DEV_AUTH_TOKEN=<the printed token>` in `FRONTEND/.env.development.local` (git-ignored), then run `npm run dev` in `FRONTEND/`.
  4. Open the app and click "Sign in" on `/signin`.

  Then drive each step the plan names in the browser pane, and stop all three servers afterwards (the signer too), and remove `FRONTEND/.env.development.local` if you created it.
- **Evidence:** a screenshot per step under `.harness/work/<n>/ui/`, listed in the `ui-check` report for G2.
- **Limits:**
  - The pane may not draw the PDF viewer or the invoice table. Check the PDF through the component tree or the page's contents, and say so in the handoff.
  - The browser runs in one time zone. A date shown on screen in a zone ahead of UTC needs a Node check of the display helpers.
