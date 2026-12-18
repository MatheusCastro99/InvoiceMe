# Architecture Decision Record

Last updated: 2026-12-18

The standing rules every change to InvoiceMe must follow. A one-off choice is not a rule: it goes in its issue or pull request.

### ADR-001
Every request to a resource under `/api/v2/` takes one path: the sign-in check (`authMiddleware`), the user record (`userMiddleware`, ADR-015), router, validation middleware where the route has one, controller wrapped in `express-async-handler`, Mongoose model where the resource is stored. Errors are thrown as the error classes in `NODEAPI/utils/errors.js` and answered by `errorMiddleware`.

Reason:
- One path means one place to add a check, and one shape for every answer the frontend reads.
- A controller that answers an error itself bypasses the logging and the error shape.

Rules:
- A success answers `{ success: true, data, message? }`; a list may add `count` or `pagination`.
- An error answers `{ success: false, message, statusCode, errors? }`, built by `errorMiddleware`.
- A controller, middleware or validator never calls `res.status(4xx|5xx)` itself; it throws `ValidationError`, `NotFoundError`, `ConflictError` or another `AppError` subclass.
- Resource routes are mounted under `/api/v2/`. Only `/`, `/health` and the 404 handler live outside it, in `app.js`.

Examples:
- `routes/customerRoute.js` → `validateCustomerInput` → `postCustomer` → `CustomerModel.create`
- `routes/taxRoute.js` → `calculateTax`, which checks its own input and throws `ValidationError`; nothing is stored

Status: Accepted, current

### ADR-002
Every API URL the frontend calls is defined once, in `API_ENDPOINTS` in `FRONTEND/src/config/apiConfig.js`.

Reason:
- The base URL comes from `VITE_API_BASE_URL`; a URL written inside a page ignores it.
- One list shows every endpoint the frontend depends on.

Rules:
- A new endpoint adds its route in `NODEAPI/routes/` and its entry in `API_ENDPOINTS` in the same change.
- Pages and components never write an API URL as a string.

Status: Accepted, current

### ADR-003
The server's validators in `NODEAPI/utils/validators.js` are the source of truth for what a valid customer, invoice or business profile is.

Reason:
- Only the server's check protects what is stored.

Rules:
- A change to a validation rule is made on the server first; the client's checks follow it and never accept what the server rejects, or reject what it accepts.

Status: Accepted, current (the invoice form's client checks mirror `utils/validators.js`, each pair listed in #209)

### ADR-004
The server is the source of the tax rate and the invoice's final price. The rate table, `STATE_TAX_RATES` in `NODEAPI/utils/constants.js`, is the only source of tax rates.

Reason:
- A final price computed in two places drifts apart.
- One table to update when a rate changes.

Rules:
- The frontend gets the rate and the final price from `/api/v2/tax/rate` and `/api/v2/tax/calculate`, and never computes either itself.
- The frontend may derive what it only displays: the line totals and the subtotal; the tax and the final price come from the server, except a $0 subtotal, which shows a $0 tax and total without a call (#153).

Status: Accepted, current

### ADR-005
User-facing messages from the API come from `RESPONSE_MESSAGES` in `NODEAPI/utils/constants.js`.

Reason:
- One place to read and change what the user is told.

Status: Accepted, pending (the literal messages in `utils/validators.js`, the `Invalid value for` path messages and the fallback message in `middlewares/errorMiddleware.js` moved to `RESPONSE_MESSAGES`)

### ADR-006
API files follow one naming pattern.

Reason:
- A reader finds a resource's route, controller and model by name alone.

Rules:
- Files are camelCase with their role as suffix: `customerRoute.js`, `customerController.js`, `customerModel.js`.
- Handlers for a stored resource are named by verb: `getX`, `postX`, `updateX`, `delX`. Other handlers say what they do: `calculateTax`.
- Mongoose models are exported as `XModel`.
- Route, controller, middleware and utility files open with a JSDoc banner, and each route carries `@route` JSDoc.

Status: Accepted, current

### ADR-007
Configuration and secrets come from environment variables. `.env` files are never committed. `NODEAPI/.env.example` lists every API variable by name, and `FRONTEND/.env.example` every frontend variable.

Reason:
- A connection string in the code or in git is exposed to anyone who can read the repository.
- Vite reads `FRONTEND/.env`, not the API's file, so each project lists its own variables.

Rules:
- A new variable is added to its project's `.env.example` in the same change, without a real value.
- Frontend variables use the `VITE_` prefix.

Status: Accepted, current

### ADR-008
An invoice stores a copy of the customer's fields as they were when it was saved, and the id of the customer it was made for. The copy is what the invoice shows; the id is used only to find a customer's invoices.

Reason:
- An invoice is a record of what was billed, to whom, at that time; a later change to the customer must not rewrite it.
- Matching invoices by a copied field loses them when that field changes (a renamed customer, #153); an id doesn't change.

Rules:
- A change to a customer never updates their existing invoices.
- Deleting a customer leaves their invoices, and the id on them, untouched; the id then names no customer.
- The id is never used to show or rewrite an invoice's customer details.

Status: Accepted, pending (#186 gives it to existing invoices)

### ADR-009
Components change what the page shows through React state. They never read or change the DOM directly (`document.getElementById`, `classList`).

Reason:
- Direct DOM changes are lost or overwritten when React renders again, and the page's state can no longer be read from the component.

Rules:
- New code follows this rule now.
- Field validity and its styling are state, rendered through MUI's `error` and `helperText` props for an invalid field, and through a state-driven `className` for a valid field's edge.
- Mounting the app on `#root` in `main.jsx` is the one exception.

Status: Accepted, current

### ADR-010
Every API endpoint has tests.

Reason:
- Tests pin every endpoint's answers, so a change that alters one (such as the Schema epic's migration) fails a test instead of shipping unnoticed.

Rules:
- A new or changed endpoint comes with tests for its success and its error answers.
- Tests import `app.js`, which opens no database connection on load.

Status: Accepted, current

### ADR-011
MUI is the component library for the frontend. New screens and components use MUI components; `flowbite-react` is not used.

Reason:
- Two component libraries give the screens two looks and two ways of doing the same thing.
- Epic 4 moved every screen to MUI and removed `flowbite-react`.

Rules:
- An interactive control MUI provides (a button, field, select, picker, switch, dialog or pagination) is taken from MUI, not rebuilt or taken from another library.
- Toasts come from `react-toastify`.
- Tables, skeletons, tags and the initials avatar are Tailwind on plain HTML, as `UI_Guidelines.md` describes them.

Status: Accepted, current

### ADR-012
Every money amount (line-item price, subtotal, tax, final price) is an integer number of cents in the database and the API; only the frontend's input and display convert to and from dollars.

Reason:
- Floating-point dollars round inconsistently, and tax math compounds the error.

Status: Accepted, current

### ADR-013
A date of service is a calendar date: stored as a Date at UTC midnight, sent and accepted as ISO `YYYY-MM-DD`.

Reason:
- A string date can't be sorted, compared or validated, and a local-time Date shifts the day across time zones.

Status: Accepted, current

### ADR-014
InvoiceMe runs on Azure: the API as a container on Azure Container Apps, the frontend on Azure Static Web Apps, the data on MongoDB Atlas. People sign up and sign in with Microsoft Entra External ID (sign-in for the public, not the workforce Entra ID).

Reason:
- Epic 2 adds sign-in, and the host decides what Epic 5's containers are for, so both are decided once, before any auth code.
- At this scale the Azure stack costs about $0, runs the API's Docker image as it is, and keeps hosting and sign-in under one subscription and one bill.
- Entra External ID is free to 50,000 MAU (as large a free tier as any sign-in option weighed), with email sign-in included.

Options considered (prices read on 2026-11-19, each on the provider's own page):
- Hosting, Azure (azure.microsoft.com/en-us/pricing/details/container-apps/ and …/app-service/static/): Container Apps gives 180,000 vCPU-s, 360,000 GiB-s and 2M requests free per subscription per month, then $0.000024 per vCPU-s and $0.000003 per GiB-s (active rate), and scales to zero with no charge; one 0.25 vCPU / 0.5 GiB replica always active is about $14/month. Static Web Apps: Free (no SLA, 100 GB, 2 custom domains) or Standard at $9/app/month. Chosen.
- Hosting, Render (render.com/pricing): the free web service spins down after 15 minutes idle and takes about a minute to wake (750 h/month); Starter is $7/month (0.5 CPU, 512 MB); static sites are free.
- Hosting, Fly.io (docs.fly.io/about/pricing): no free tier for new organizations; the smallest machine is $2.19/month.
- Hosting, Vercel (vercel.com/pricing, /docs/frameworks/backend/express, /legal/terms §4): Express deploys with no configuration as one function (4.5 MB body, 300 s maximum on Hobby) or as a container; Hobby is for "personal or non-commercial use" only, so going live means Pro at $20/month.
- Hosting, Cloudflare (developers.cloudflare.com: workers/platform/pricing, containers/platform/pricing, workers/runtime-apis/tcp-sockets): static assets are free; Express is not documented on Workers and a TCP socket can't be shared across requests, so the MongoDB driver's connection pool doesn't fit; Containers need Workers Paid ($5/month, which includes 25 GiB-h memory and 375 vCPU-min).
- Data, MongoDB Atlas (mongodb.com/pricing): M0 is free (512 MB, no backups); Flex is $8–$30/month (5 GB); M10 starts at $56.94/month. Chosen at M0 for now.
- Sign-in, Microsoft Entra External ID (azure.microsoft.com/en-us/pricing/details/microsoft-entra-external-id/): free to 50,000 MAU, then $0.03 per MAU; the SMS add-on is $0.03–$0.35 per attempt; requires an Azure subscription. Chosen.
- Sign-in, Clerk (clerk.com/pricing): Hobby is free to 50,000 retained users, with no MFA, Clerk branding and 7-day sessions; Pro is $25/month.
- Sign-in, Auth0 (auth0.com/pricing): Free to 25,000 MAU without Pro MFA; Essentials starts at $35/month for 500 MAU.
- Sign-in, self-built email and password with JWTs: no vendor, but password reset, email verification and sign-in rate limiting become ours to build and secure, and the API would hold password hashes.
- Neither Vercel (Passport is Enterprise-only and guards deployments) nor Cloudflare (Access guards apps for staff) signs in an app's own public users.

Rules:
- The frontend gets an access token from Entra External ID through Microsoft's browser sign-in SDK, and every `/api/v2/` request sends it as `Authorization: Bearer <token>`. The package is `@azure/msal-browser` 5.31 with `@azure/msal-react` 5.9.
- The API verifies the token itself: signature against Entra's published signing keys, issuer, audience and expiry, and that it carries the API's scope (or app role). A missing or failing token is answered with 401 through `errorMiddleware` (ADR-001). The package is `jose` 6.
- The API stores no passwords, and the frontend holds no client secret.
- Entra settings (tenant authority, client ids, API audience and scope) are environment variables, listed in each project's `.env.example` with no real value, and `VITE_`-prefixed on the frontend (ADR-007).
- The test suite stays offline: it signs its tokens with a local test key and makes no call to Entra.

Consequences:
- Epic 5 builds a production image for Azure Container Apps.
- A scaled-to-zero API answers its first request after a cold start, unless a minimum replica is paid for.
- Atlas M0 has no backups; Epic 6 revisits this.
- Running the app locally with sign-in needs an Entra external tenant and app registrations, which the owner sets up and #172's README describes. The local dev signer (`npm run dev:auth`, #172) runs the app with sign-in and no tenant.
- `JWT_SECRET` in `NODEAPI/.env.example` was used by nothing; removed in #171.
- The user is the `oid` claim (#171); ADR-015 maps it to a local user record, whose id is `req.user.id`.

Status: Accepted, pending (the owner's walk-through against a real Entra tenant)

### ADR-015
Every customer and invoice belongs to one user, and the API reads, changes and deletes only the signed-in user's own records. A user is a record in a local `users` collection, found or created from the token's `oid` (ADR-014); records name their owner by that record's id.

Reason:
- Epic 3 opens the app to more than one business; before it, every signed-in user saw all the data.
- A local user record keeps the data's keys independent of the sign-in provider: a tenant or provider change rewrites one field per user, not every record.

Options considered (as put to the owner on 2026-12-07; the chosen one is marked):
- Owner key: the token's `oid` stored as `ownerId` on each record; or the id of a local `users` record. Chosen: the local `users` record.
- Another user's record: 404, the same answer as a missing record, so the API never reveals whether the id exists (chosen); or 403, which confirms the id exists and needs a fetch-then-compare on every route.
- Business profile: its own collection, one document per user (chosen); or fields on the user record.
- A new user's empty profile: a notice with nothing blocked; the PDF blocked until the business is named; or the profile screen after the first sign-in, which the user can skip. Chosen: the profile screen.
- User record: found or created on every request, right after `authMiddleware` (chosen); or created by an explicit sign-in call, which adds a client step and a race on first load.
- Migration's first user: a script argument; an environment variable (chosen); or whoever signs in first, which lets anyone claim all the data.

Rules:
- `users` has one record per `oid`, unique on `oid`. A step right after `authMiddleware` finds or creates it from the verified token and sets `req.user.id` to the local user's id; the `oid` stays available beside it.
- `ownerId` is set from `req.user.id` only, never from the request body, and never changed.
- In the API, every customer and invoice query, counts, duplicate checks and pagination included, is filtered by `ownerId`.
- Another user's record answers 404 with the missing-record message (`CUSTOMER_NOT_FOUND`, `INVOICE_NOT_FOUND`) through `errorMiddleware` (ADR-001, ADR-005).
- A customer's phone number and an invoice number are unique within one owner's data: compound unique indexes on `ownerId` and the field. A duplicate within one owner answers 409.
- The business profile is its own collection, one document per user, unique on the user's id, read and saved only by that user.
- After their first sign-in a new user goes to the profile screen and can skip it; once they save or skip, they aren't sent there again. A PDF made with no profile prints no placeholder text.
- The migration's first user is named by `MIGRATION_OWNER_OID`, an environment variable holding that user's `oid`, listed with no value in `NODEAPI/.env.example` (ADR-007). The script finds or creates that user record and gives it the unowned data.

Consequences:
- Until `npm run migrate:v2` runs on it, a database created before Epic 3 shows no data to any user and keeps its database-wide unique indexes.
- Each `/api/v2/` request makes one more indexed query.
- Epic 6's account deletion and data export work by the user's id.

Status: Accepted, pending (#183–#186)
