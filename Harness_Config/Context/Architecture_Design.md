# Architecture Design

Last updated: 2026-12-18

## Structure

Three npm projects in one repository, with no workspaces: the root holds only the scripts that start the other two together.

```text
InvoiceMe/
├── .github/
│   └── workflows/
├── FRONTEND/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── config/
│       ├── context/
│       ├── pages/
│       ├── pdf/
│       │   └── layouts/
│       └── utils/
└── NODEAPI/
    ├── controllers/
    ├── middlewares/
    ├── models/
    ├── routes/
    ├── scripts/
    ├── tests/
    └── utils/
```

## Key files

### ./
- package.json: dev scripts only, which start the API and the frontend together

### .github/
- workflows/node.js.yml: CI on pushes and pull requests to `master`; on Node 24.x only, lints and builds the frontend, syntax-checks the API, loads `app.js` without a database, and runs the API tests (`npm test`) on an in-memory MongoDB (the API tests need Node 24.9+, see `tests/` below)
- workflows/codeql.yml: CodeQL code scanning
- dependabot.yml: weekly npm updates for `FRONTEND` and `NODEAPI`, monthly for GitHub Actions
  - Accepted dev-only findings in `NODEAPI/` (`npm audit`, checked 2026-11-14): `glob` and `minimatch` (under `jest` and `nodemon`; fixed only in new majors that those tools don't declare yet, and `jest` and `nodemon` are on their latest releases) and `deepmerge` (under `jest-config`; no fixed release exists). All three are development tooling that is never shipped or run in production. Revisit when `jest` or `nodemon` release an update. `npm audit fix --force` is not used: it would downgrade `jest` to 25 and break the suite

### FRONTEND/
React single-page app built with Vite (ES modules), styled with Tailwind.
- src/main.jsx: installs the auth interceptors, finishes a sign-in that came back from Microsoft, and mounts the app inside `BrowserRouter` (and `MsalProvider` when Entra is configured), wrapped in MUI's `StyledEngineProvider` (its styles in the `mui` CSS layer) and the `ThemeProvider` for `theme.js`
- src/theme.js: the MUI theme: its palette points at the color CSS variables in `index.css` (no color is defined here) and its component defaults are the button kinds, the field edges and the selected pagination item
- src/App.jsx: the routes (`/signin` outside the guard, the seven pages inside `RequireAuth`), the business profile provider around everything, the navigation bar (one link to Home, "Customers", "New invoice", the link to `/business`, the signed-in name and "Sign out"), the page frame and the toast container
- src/config/apiConfig.js: every API endpoint URL, as `API_ENDPOINTS`, built from `VITE_API_BASE_URL`
- src/config/authConfig.js: the sign-in settings from the `VITE_ENTRA_*` variables (ADR-014), `AUTH_MODE` (`entra`, `dev` or `none`) and the MSAL client; the dev mode exists only in a dev-server run
- src/utils/authSession.js: the current account, the API access token, the dev sign-in flag, and the return path kept in `sessionStorage` across the redirect to Microsoft
- src/utils/useAuth.js: one hook for the sign-in state (`status`, `name`, `signIn`, `signUp`, `signOut`), in the mode `AUTH_MODE` picks
- src/utils/authInterceptors.js: two global axios interceptors: the bearer token on requests to `API_ENDPOINTS.BASE` only, and a 401 (or a session that cannot be renewed) sends the user to `/signin?reason=expired`
- src/utils/phone.js: the phone check (the server's pattern, ADR-003) and the `(555) 123-4567` display format
- src/utils/date.js: the date-of-service check (the server's rule, ADR-003), the `MM/DD/YYYY` display format, the month-and-year key (`YYYY-MM`) and its name ("December 2026"), all read from the `YYYY-MM-DD` string without parsing it into a `Date` (ADR-013)
- src/utils/money.js: the dollars-to-cents parsers (the server's rules, ADR-003), the display-only line total and the `$1,234.56` display format; amounts are integer cents everywhere else (ADR-012)
- src/utils/business.js: the business profile's client rules (the server's, ADR-003), the payment-method list, in the order the screen and the PDF show them, and the invoice layouts (value, name and line) the Business page offers
- src/utils/customers.js: `fetchAllCustomers`, which walks every page of `GET /api/v2/customers` (100 a page, the server's cap) and returns one array; the home page and the invoice picker use it; `initialsOf`, the avatar's letters on the customer card and the profile; and the customer form's rules (`validateCustomerValues`, `valuesFromCustomer`, `EMPTY_CUSTOMER_VALUES`), which mirror the server's `validateCustomerData` (ADR-003) and share their patterns with `business.js`
- eslint.config.js: ESLint flat config
- .env.example: the `VITE_` variables to copy into `.env.local`: the API base URL and the `VITE_ENTRA_*` sign-in settings, with placeholders (ADR-007, ADR-014)

### FRONTEND/src/context/
- BusinessProvider.jsx: reads the signed-in user's business profile once, after sign-in, and holds it for the whole app (`profile`, `showWelcome`, `save`, `skip`); a save or a skip replaces its state from the API's answer, so the navigation link and the PDF follow
- useBusiness.js: the context object and the `useBusiness` hook

### FRONTEND/src/pages/
One file per route.
- HomePage.jsx: `/`, the header panel, the customer cards (20 to a page, with a page control) and the invoice table; the customers and the invoices each keep a `loading`, `ready` or `error` status
- CreatePage.jsx: `/create`, a new customer: the header panel and `CustomerForm`
- EditPage.jsx: `/edit/:id`, an existing customer: loads it (`loading`, `ready`, `notFound` or `error`), then the header panel and `CustomerForm`
- InvoicePage.jsx: `/invoice`, the invoice form: customer, line items, tax
- PdfPage.jsx: `/pdfPage`, the invoice preview: the header panel with Save invoice (while unsaved), Edit invoice and Download PDF, the preview, and the empty state with no invoice in the router state
- ProfilePage.jsx: `/profilePage/:id`, one customer and their invoices; the customer (`loading`, `ready`, `notFound` or `error`) and the invoices each keep a status
- BusinessPage.jsx: `/business`, the business profile form, with the payment methods and the invoice layout (three cards in a radio group); with a first sign-in it carries the welcome notice and "Skip for now"
- NotFoundPage.jsx: any path with no route (`*`), outside the guard: "Page not found" and a "Go to home" button
- SignInPage.jsx: `/signin`, outside the guard: "Sign in" and "Create account" hand off to Microsoft's hosted page by redirect, and it shows the expired-session, failed-sign-in and not-set-up messages

### FRONTEND/src/components/
- RequireAuth.jsx: the route guard: a signed-out visitor goes to `/signin` (the path they asked for is remembered and used once after sign-in); it holds a page back until the business profile is read, sends a user who has not saved or skipped it to `/business` once per app load, and exports the loading state
- PageBackdrop.jsx: the decorative molten backdrop at the top of every page (blurred `primary` shapes fading into `canvas`, `aria-hidden`), rendered once by `App.jsx`
- Customer.jsx, CustomerProfile.jsx: customer cards and details; the profile's header panel and details card
- ConfirmDeleteDialog.jsx: the delete confirmation Customer, CustomerProfile and TableInvoice share: a MUI `Dialog` (`alertdialog`) whose danger button deletes on a 1s hold or two presses (one press under reduced motion); it takes `open`, `title`, `body`, `confirmLabel`, `onConfirm` and `onClose`
- RollingFigure.jsx: a formatted figure whose changed digits roll like odometer reels (`text` in, a plain copy for screen readers, plain text under reduced motion); the invoice form's tax and total use it
- CustomerInfo.jsx: the invoice form's bill-to summary of the picked customer
- CustomerForm.jsx: the customer form Create and Edit share: the sections, fields, state-by-state messages and validity (React state, from `validateCustomerValues`); its `Field` is also the invoice form's invoice number and amount field
- InvoicePreview.jsx: the PDF in an iframe of its own (made with `pdf()`, as a download is): a skeleton while it is made, a failed state with "Try again" when it can't be, and the PDF fading in
- LayoutThumbnail.jsx: the drawn sketch of one PDF layout on the Business page's layout cards (inline SVG in the tokens, `aria-hidden`)
- ListState.jsx: `EmptyState`, `FailedState` ("Try again") and `FadeIn`, the shared states of a list (UI_Guidelines.md)
- TableInvoice.jsx, TableDescription.jsx: the invoice and line-item tables; `TableInvoice` takes `invoices`, `status`, `onRetry`, `getInvoices`, `customers`, `customersStatus` and `showCustomer` (Home passes it; a profile does not)

### FRONTEND/src/pdf/
The invoice PDF, drawn in the browser with `@react-pdf/renderer`, in files of its own (UI_Guidelines.md, "The invoice PDF"). Nothing here calls the API or computes a figure.
- InvoiceDocument.jsx: the document; it takes `invoice` (a new invoice as the router state carries it, or a stored one) and `business` (the user's profile or null) and draws the layout named by `business.invoiceLayout`; no profile, or an unknown name, is Letterhead
- layouts/Letterhead.jsx, SideColumn.jsx, EmeraldBand.jsx: the three layouts (`letterhead`, `side-column`, `emerald-band`)
- parts.jsx: the blocks the layouts share: contact lines, the customer block, the line-item table, the totals, the payment methods and the page line
- invoiceValues.js: `normalizeInvoice` (the invoice as one plain shape: customer fields from `customerInfo` when it has them, text fields always strings, `lineItems` always a list) and the text helpers (address lines, payment methods in list order, the tax label, `cutLines`)
- pdfStyles.js: the palette (hex copies of the tokens, which the renderer can't read from CSS), the `StyleSheet` and the hyphenation rule
- downloadInvoicePdf.jsx: makes the PDF and saves it as `#<n> - <customer>.pdf`; the preview's and the invoice tables' download buttons both call it

### NODEAPI/
Express API (CommonJS) over MongoDB with Mongoose.
- server.js: loads `.env`, connects to MongoDB, builds the user, customer, invoice and business unique indexes (it exits if it cannot), then listens (port 3000 by default)
- app.js: builds the Express app, CORS, the sign-in check and the user step on `/api/v2/`, routes, the 404 handler and the error handler; it has no side effects, so it loads without a database or a network call
- .env.example: the environment variables to copy into `.env`, including the four `ENTRA_*` sign-in variables (ADR-014)
- scripts/v2Migration.js: the one-off data migration (`npm run migrate:v2`, `--dry-run` first): the v2 shapes, the unowned records given to the first user (`MIGRATION_OWNER_OID`, ADR-015), customer ids on old invoices, and the per-owner indexes in place of the database-wide ones; it reads and writes the raw collections, is run by hand and is never loaded by `app.js` or `server.js`
- scripts/devAuth.js: the local dev signer (`npm run dev:auth`, #172): a throwaway signing key and JWKS on 127.0.0.1 plus a signed token, so the unchanged sign-in check works with no Entra tenant; run by hand and never loaded by `app.js` or `server.js`
- scripts/devSandbox.js: the sandbox launcher (`npm run dev:sandbox`, #201): starts an in-memory MongoDB, the dev signer, `server.js` as a child process (its environment carries no `DOTENV_*` variable and the in-memory `MONGO_URL`), the made-up data sent through the API with the dev token, and the Vite dev server; API on port 3100, frontend on 5180; never loaded by `app.js` or `server.js`
- tests/: the Jest + Supertest suite (`npm test`), run against an in-memory MongoDB; its setup is in `tests/setup/`. Jest loads the ESM-only `jose` through `require()`, which needs Node 24.9+ and `--experimental-vm-modules` (set in the `npm test` scripts). The setup also generates a signing key, serves its public half from a loopback JWKS and signs the test tokens (`tokenHelper.js`, `authedRequest.js`), so no test calls Entra

### NODEAPI/routes/
One router per resource under `/api/v2/`: customerRoute.js, invoiceRoute.js, taxRoute.js, businessRoute.js.

### NODEAPI/controllers/
One controller per router: customerController.js, invoiceController.js, taxController.js, businessController.js (read and save the user's business profile, and record that the first-sign-in prompt is done).

### NODEAPI/models/
- userModel.js: the User collection, one record per Entra `oid` (ADR-015); `businessPromptDoneAt` is set once, by a business save or skip
- customerModel.js: the Customer collection; `ownerId` (the User it belongs to), and the phone number is unique per owner
- businessModel.js: the Business collection, the user's business profile (ADR-015); `ownerId` is unique, so a user has one profile, `paymentMethods` holds labels from `PAYMENT_METHODS`, and `invoiceLayout` is one of `INVOICE_LAYOUTS` (default `letterhead`, also filled in when a profile saved before v2.6 is read)
- invoiceModel.js: the Invoice collection; `ownerId`, and the invoice number is unique per owner; an invoice stores a copy of the customer's fields and the customer's `customerId`, which only finds a customer's invoices (ADR-008), and its money as integer cents with `lineItems`

### NODEAPI/middlewares/
- authMiddleware.js: on every `/api/v2/` request, verifies the Entra access token (signature, issuer, audience, expiry, scope, `oid`) and sets `req.user.oid`; answers 401 `Sign-in required`, or 500 when its configuration or the key set is unavailable (ADR-014)
- userMiddleware.js: right after `authMiddleware` on every `/api/v2/` request, finds or creates the user record for `req.user.oid` in one atomic upsert and sets `req.user = { id, oid }`, where `id` is the local user's id, the only value controllers use as `ownerId` (ADR-015)
- validationMiddleware.js: runs the validators on a request body before the controller
- errorMiddleware.js: turns any error into the JSON error response

### NODEAPI/utils/
- validators.js: the server's validation rules
- money.js: the integer-cent math (line total, tax, final price) behind `postInvoice` and `/tax/calculate`
- errors.js: the error classes, each with its HTTP status
- constants.js: the state tax-rate table, the payment-method list and the response messages

## Overview

```mermaid
flowchart LR
    A["FRONTEND<br/>React SPA (Vite)"] -- "axios, JSON over HTTP" --> B["NODEAPI<br/>Express API /api/v2"]
    B -- "Mongoose" --> C[("MongoDB<br/>User, Customer, Invoice, Business")]
    A -- "@react-pdf/renderer" --> D["PDF file<br/>in the browser"]
    A -- "MSAL: sign-in" --> E["Microsoft Entra<br/>External ID"]
    B -- "jose: token check<br/>against Entra's keys" --> E
```

The project runs locally only: the API on port 3000 and the frontend on Vite's dev server.

How data moves through these parts: [Data Flow](DataFlow.md)
