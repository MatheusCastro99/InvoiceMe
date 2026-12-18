# InvoiceMe Business Management System

A comprehensive, production-ready CRUD application for managing customers and generating invoices for a small businesses.

**Version:** 2.61
**Status:** Production-ready MVP
**Stack:** MERN (MongoDB, Express.js, React.js, Node.js) + Tailwind CSS and MUI

## Project Health

[![Dependabot](https://img.shields.io/badge/Dependabot-passing-brightgreen)](../.github/dependabot.yml)
[![CodeQL](https://github.com/MatheusCastro99/InvoiceMe/actions/workflows/codeql.yml/badge.svg?branch=master)](https://github.com/MatheusCastro99/InvoiceMe/actions/workflows/codeql.yml)
[![Node.js CI](https://github.com/MatheusCastro99/InvoiceMe/actions/workflows/node.js.yml/badge.svg?branch=master)](https://github.com/MatheusCastro99/InvoiceMe/actions/workflows/node.js.yml)

[![Status](https://img.shields.io/badge/Status-Production--Ready-brightgreen)](https://github.com/MatheusCastro99/InvoiceMe)
[![Node.js](https://img.shields.io/badge/Node.js-API-blue)](https://nodejs.org/learn/)
[![React](https://img.shields.io/badge/React.js-UI-blue)](https://react.dev/learn)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-blue)](https://learn.mongodb.com)

## Project Overview

InvoiceMe is a full-stack business management app for small businesses that need a lightweight way to manage customer records and generate invoice workflows.

Current delivery includes:

- **Sign-in** with Microsoft Entra External ID: every page and every `/api/v2/` request needs a signed-in user
- **API versioning** with `/api/v2/` routes
- **Customer CRUD** with validation and duplicate protection
- **Business profile**: each user saves their business name, contact details, accepted payment methods and the invoice PDF's layout (Letterhead, Side column or Emerald band) on the Business screen; the invoice PDF prints them
- **Invoice creation and history** with tax-aware business logic
- **PDF-ready invoice flow** and frontend invoice views
- **MongoDB-backed persistence** and health checks for runtime validation
- **React UI** built with Vite, Tailwind and MUI, for desktop and tablet windows
- **Environment-based configuration** for local development and deployment

---

# Project Status

## Current Release Status

The project is currently in an active MVP / production-ready iteration for small-business workflows. Core backend and frontend capabilities are implemented, and the repository includes automated dependency and security checks alongside the main Node.js workflow.

## Features

**Customer Management**

- View customers with pagination support
- Create customer records with validation
- Edit existing profiles
- Delete records with confirmation flows
- Prevent duplicate phone numbers among your own customers on create/update, whatever the format they are typed in

**Invoice Management**

- Create invoices from customer and service data
- Calculate tax by state
- Keep an invoice history: search by number or customer, filter by month or deleted customers, and delete
- Generate invoice data ready for export and PDF rendering
- Track invoice numbers to avoid duplicates among your own invoices

**Sign-in**

- Sign in, create an account and sign out through Microsoft Entra External ID
- A sign-in page with clear messages when a session ends or sign-in fails
- Each user sees only their own customers and invoices (API v2.2); the same phone or invoice number can be used by two different users
- The API checks the access token on every `/api/v2/` request
- A local dev signer for development with no tenant

**User Interface**

- Layout for desktop and tablet windows, 768px and wider; there is no phone layout
- Toast notifications and alert dialogs
- Smooth interaction feedback
- Tailwind styling with MUI components

## Validation

**Customer:**

- Company name: required
- Phone: Valid US format
- Email: Valid email (optional)
- Zip: 5 or 9 digits (optional)
- State: 2-letter code (optional)

**Invoice:**

- Company name: required
- Phone: Valid US format
- Date of service: required, a real date written YYYY-MM-DD
- Invoice number: required and unique among your own invoices
- State: a code in the tax table
- Line items: each with a description, a quantity above 0 and a price in whole cents; without line items, a subtotal in whole cents, 0 or more

## API Testing Example

Every `/api/v2/` request needs an access token. Without a tenant, `npm run dev:auth` in `NODEAPI/` prints a dev token (see "Sign-in setup"); replace `<access-token>` with it.

```bash
# Get all customers
curl http://localhost:3000/api/v2/customers \
  -H "Authorization: Bearer <access-token>"

# Create customer
curl -X POST http://localhost:3000/api/v2/customers \
  -H "Authorization: Bearer <access-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Tech Corp",
    "phoneNumber": "(555) 123-4567"
  }'
```

## Expected Response Format

**Success:**

```json
{
  "success": true,
  "message": "Operation completed",
  "data": {},
  "pagination": {}
}
```

**Error:**

```json
{
  "success": false,
  "message": "Error description",
  "statusCode": 400,
  "errors": ["Error 1", "Error 2"]
}
```

## Version History

### v2.61 (current)

The API answers an unknown path in its usual error shape (#153).

### v2.6

The invoice PDF has three layouts, Letterhead, Side column and Emerald band, chosen once on the Business page and used by every PDF, including one downloaded again for an older invoice. The PDF is US Letter, repeats its column headings on each page, never splits a row across pages, prints "Invoice #<n>, page x of y" on invoices of two or more pages and leaves out a line whose field is empty. The preview page has a header panel, a loading skeleton and failed and empty states. The business profile gains `invoiceLayout` (API v2.6).

### v2.51

Small backlog fixes (#153): a request with no body answers 400 like an empty one instead of 500, and updating a customer deleted a moment earlier answers 404. On the screens: the invoice form shows "—%" until a company's rate arrives, Home says "Loading" until the customers arrive, "Deleted Companies" (now "Only deleted customers") lists only invoices whose customer is gone, a profile honors the month filter, error messages from the API are shown as they are, buttons and switches show a focus ring when tabbed to, and an unknown address shows a "Page not found" page.

### v2.5

`npm run migrate:v2` also gives a database from before the multi-user versions to a first user: it names the user with `MIGRATION_OWNER_OID`, owns every unowned customer and invoice, links old invoices to their customers and replaces the database-wide unique indexes. The procedure is in "Migrating a database from before v2.5" below. The full history is in [`NODEAPI/VersionLog.md`](../NODEAPI/VersionLog.md).

### v2.4

Each user has a business profile, edited on a new Business screen (new users are sent there once after their first sign-in, and can skip it), that the invoice PDF prints in place of its placeholders. The full history is in [`NODEAPI/VersionLog.md`](../NODEAPI/VersionLog.md).

### v2.3

Every new invoice names its customer by id, and `GET /invoices?customerId=` lists one customer's invoices. Invoices saved before this version have no customer id until the migration links them (v2.5). The full history is in [`NODEAPI/VersionLog.md`](../NODEAPI/VersionLog.md).

### v2.2

Every customer and invoice belongs to the signed-in user, who sees and changes only their own; phone and invoice numbers are unique per user. A database created before this version shows no data to any user until the migration gives the records an owner (v2.5). The full history is in [`NODEAPI/VersionLog.md`](../NODEAPI/VersionLog.md).

### v2.1

Every `/api/v2/` request needs a signed-in user (Microsoft Entra External ID), and the frontend has a sign-in page. A local dev signer runs the app without a tenant. The full history is in [`NODEAPI/VersionLog.md`](../NODEAPI/VersionLog.md).

### v2.0

**Released Features:**

- API versioning via `/api/v2/`
- Centralized error handling and validation middleware
- Environment-based backend configuration
- Customer CRUD with duplicate prevention
- Invoice management and tax-aware calculations
- React frontend for customer and invoice workflows
- Documentation and roadmap structure in the repo

**Key Improvements:**

- CORS and runtime-health support for local app development
- Backend route organization by resource
- Pagination and validation for customer listing and create flows
- Security and dependency update checks via GitHub workflows

## Planned Improvements

The project roadmap is tracked in [Project_Roadmap.md](../Docs/Project_Roadmap.md). Current focus areas include:

- AI-assisted development environment
- In-memory cache for customer list and tax lookups
- MailTo share/email invoice capability
- Optional Redis-backed cache layer for production use
- Potential architecture refactor for greater modularity
---

# Documentation

## Graphify Documentation Support

Graphify is available as a tool to support documentation and exploration of the codebase. It can help surface relationships between modules, identify documentation hotspots, and provide a structured knowledge map for the project.

Generated outputs are written to a local `graphify-out/` directory, including a persistent graph and report files for documentation-oriented analysis. That directory is gitignored and not committed; regenerate it locally when you need it.

## Key Documentation Files

| File | Purpose |
| --- | --- |
| [./PRD.md](./PRD.md) | Product requirements: what InvoiceMe does and for whom |
| [./Project_Vision.md](./Project_Vision.md) | Why the project exists and where it is heading |
| [../Docs/Project_Roadmap.md](../Docs/Project_Roadmap.md) | Planned improvements and near-term feature roadmap |
| [../Harness_Config/Context/Architecture_Decision_Record.md](../Harness_Config/Context/Architecture_Decision_Record.md) | Architecture Decision Record: the standing rules (ADRs) |
| [../NODEAPI/API_DOCUMENTATION.md](../NODEAPI/API_DOCUMENTATION.md) | Complete API reference with examples |

## Project Architecture

The current codebase follows a small full-stack MVC-style layout with separate API and frontend concerns.

```
InvoiceMe/
├── NODEAPI/
│   ├── controllers/    # Business logic
│   ├── models/         # MongoDB schemas
│   ├── routes/         # Route handlers
│   ├── middlewares/    # Sign-in check, user record, validation and error handling
│   ├── utils/          # Validators, error classes, tax table, money and response messages
│   ├── scripts/        # Dev signer (dev:auth), the sandbox launcher (dev:sandbox) and the v2 data migration
│   ├── tests/          # Jest + Supertest suite; setup in tests/setup/
│   ├── app.js          # Express app: middleware, routes, error handling
│   ├── server.js       # Bootstrap: env, MongoDB connection, user, business, customer and invoice indexes, listen
│   ├── jest.config.js
│   ├── API_DOCUMENTATION.md # API reference
│   ├── VersionLog.md   # API change log
│   ├── package.json
│   └── .env.example
├── FRONTEND/
│   ├── src/
│   │   ├── components/ # UI blocks and reusable views
│   │   ├── pages/      # Page-level screens
│   │   ├── context/    # The business profile, loaded once after sign-in
│   │   ├── pdf/        # The invoice PDF and its three layouts
│   │   ├── config/     # API endpoints and sign-in configuration
│   │   ├── utils/      # Sign-in session, interceptors and useAuth; customer list paging; phone, date and money checks and display formats; the business profile checks
│   │   └── App.jsx
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.js
│   ├── eslint.config.js
│   ├── postcss.config.js
│   ├── index.html
│   └── public/
├── Docs/
│   ├── README.md           # This file
│   ├── PRD.md              # Product requirements
│   ├── Project_Vision.md   # Vision and direction
│   └── Project_Roadmap.md  # Planned work
├── Harness_Config/Context/
│   ├── Architecture_Decision_Record.md # Standing rules (ADRs)
│   ├── Architecture_Design.md          # Structure and key files
│   ├── DataFlow.md                     # How a request moves and fails
│   └── UI_Guidelines.md                # UI authority
├── package.json        # Root scripts to run API + frontend together
└── .github/
    ├── workflows/
    └── dependabot.yml
```

## API Versioning

All endpoints use versioning: `/api/v2/{resource}`

**Customer Endpoints:**

```
GET    /api/v2/customers              # List
GET    /api/v2/customers/:id          # Get one
POST   /api/v2/customers              # Create
PUT    /api/v2/customers/:id          # Update
DELETE /api/v2/customers/:id          # Delete
```

**Invoice Endpoints:**

```
GET    /api/v2/invoices               # List (?customerId= for one customer's)
POST   /api/v2/invoices               # Create
DELETE /api/v2/invoices/:id           # Delete
```

**Business Profile Endpoints:**

```
GET    /api/v2/business               # Get the profile (or null)
PUT    /api/v2/business               # Create or replace
POST   /api/v2/business/skip          # Skip the first-sign-in prompt
```

**Tax Endpoints:**

```
POST   /api/v2/tax/rate               # Get state rate
POST   /api/v2/tax/calculate          # Calculate
```

---

# Quick Start

### Prerequisites

- Node.js 20.19+ required (Mongoose 9); the API tests need Node 24.9+
- MongoDB Atlas or local MongoDB instance
- npm

## Quick Start (recommended)

From the repository root, install dependencies and run the app in development mode:

```bash
npm install
npm run dev
```

This uses the root scripts, which run the API and the frontend together with `concurrently`.

## Backend Setup

```bash
cd NODEAPI
npm install
cp .env.example .env
# Edit .env with your MongoDB URL and the four ENTRA_* sign-in values (see Configuration below).
# If you do not have MongoDB Atlas, use a local MongoDB instance:
# MONGO_URL=mongodb://127.0.0.1:27017/API-test
npm run dev
# Server runs on http://localhost:3000

# Tests (need Node 24.9+; no .env or database needed; npm install downloads a MongoDB binary the first time)
npm test
```

## Frontend Setup

```bash
cd FRONTEND
npm install
npm run dev
# App runs on http://localhost:5173
```

> Note: The frontend is a Vite app and should be started with `npm run dev` or `npm start` inside the `FRONTEND` folder. Avoid launching `index.html` directly because the app relies on Vite's module system.

## Configuration

### Backend (.env)

```bash
MONGO_URL=mongodb+srv://...
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
API_VERSION=v2          # in .env.example, not read by the code yet; routes are fixed at /api/v2/
# Sign-in (Microsoft Entra External ID): every /api/v2/ request needs an access token for this API.
# Without all four, the API answers 500 on every /api/v2/ request.
ENTRA_ISSUER=https://<tenant-id>.ciamlogin.com/<tenant-id>/v2.0
ENTRA_JWKS_URI=https://<tenant-subdomain>.ciamlogin.com/<tenant-id>/discovery/v2.0/keys
ENTRA_API_AUDIENCE=<api-client-id>
ENTRA_API_SCOPE=<scope-name>
# Read only by `npm run migrate:v2`: the Entra oid of the user who gets the data stored before v2.5. Leave it empty otherwise.
MIGRATION_OWNER_OID=
```

> Sign-in: the API refuses every `/api/v2/` request without a valid access token (401 `Sign-in required`). The frontend signs users in by redirect to Microsoft and sends the token; its settings are the `VITE_ENTRA_*` variables below. `/` and `/health` stay open.

### Frontend (.env.local)

```bash
VITE_API_BASE_URL=http://localhost:3000
# Sign-in (Microsoft Entra External ID); see "Sign-in setup" below. Without the three, /signin says sign-in isn't set up.
VITE_ENTRA_CLIENT_ID=<spa-client-id>
VITE_ENTRA_AUTHORITY=https://<tenant-subdomain>.ciamlogin.com/
VITE_ENTRA_API_SCOPE=api://<api-client-id>/<scope-name>
```

`FRONTEND/.env.example` lists these with placeholders. The frontend holds no client secret, and nothing secret belongs in a `VITE_` variable.

## Sign-in setup

Every page needs a signed-in user, and the API checks the access token on every `/api/v2/` request. There are three ways to run it locally.

### With a Microsoft Entra External ID tenant

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), create an **external tenant**. Its sign-in address is `https://<tenant-subdomain>.ciamlogin.com/`.
2. **Register the API app.** Under App registrations, add an app and note its application (client) ID. Under Expose an API, set the Application ID URI (the default `api://<api-client-id>` is fine) and add a scope, for example `access_as_user`. The API's `ENTRA_API_AUDIENCE` is the client ID and its `ENTRA_API_SCOPE` is the bare scope name.
3. **Register the SPA app.** Add a second app with the **Single-page application** platform and the redirect URIs `http://localhost:5173/` and `http://localhost:5173/signin`. Under API permissions, add the delegated permission for the API's scope and grant admin consent. Note its client ID.
4. **Create a user flow** for sign-up and sign-in (email and password) and add the SPA app to it.
5. Fill both `.env` files:
   - `NODEAPI/.env`: the four `ENTRA_*` values (`ENTRA_ISSUER`, `ENTRA_JWKS_URI`, `ENTRA_API_AUDIENCE`, `ENTRA_API_SCOPE`), as in the Backend block above.
   - `FRONTEND/.env.local`: `VITE_ENTRA_CLIENT_ID` (the SPA app's client ID), `VITE_ENTRA_AUTHORITY` and `VITE_ENTRA_API_SCOPE` (the full `api://<api-client-id>/<scope-name>`).
6. Run the app. "Sign in" and "Create account" on `/signin` redirect to Microsoft's hosted page; "Create account" opens the sign-up form.

### Fastest: the sandbox

To see the app on made-up data, with no tenant, no `.env` files and no real database, run `npm run dev:sandbox` in `NODEAPI` (after `npm ci` in `NODEAPI` and in `FRONTEND`). It starts, in order, an in-memory MongoDB, the dev signer below, the API on port 3100, the made-up data (a business profile, 25 customers and 20 invoices over five months, two of them for a customer who was then deleted; all sent through the API) and the Vite dev server on port 5180. Open http://localhost:5180 and press "Sign in": it starts a dev session with no Microsoft page.

The API's database is always the in-memory one: nothing in a local `NODEAPI/.env` can change it. It runs beside `npm run dev` (ports 3000 and 5173), and a taken port 3100 or 5180 stops it with a message that names the port. The data lives in memory and dies with the process: Ctrl+C stops everything, and so does any part failing.

### Without a tenant: the local dev signer

To run `npm run dev` against your own database with no Entra tenant, run the signer by hand: the API's own sign-in check then runs against a throwaway key.

1. In `NODEAPI`, run `npm run dev:auth`. It serves a throwaway public key on `127.0.0.1:3999` and prints dev values for the four `ENTRA_*` variables and a dev token (valid 8 hours). Leave it running; the key and the token go when it stops.
2. Paste the four `ENTRA_*` lines into `NODEAPI/.env` and start the API.
3. Put `VITE_DEV_AUTH_TOKEN=<the printed token>` in `FRONTEND/.env.development.local` (a git-ignored file) and start the frontend. "Sign in" on `/signin` now starts a dev session ("Dev user") with no Microsoft page.

The API code is the same as in production: it verifies that token like any other. The dev token is read only by `npm run dev`; a production build ignores it. The token lasts 8 hours: after that, "Sign in" reuses the expired token and the app keeps returning to the "session ended" message. Stop the signer (Ctrl+C), run `npm run dev:auth` again, paste the new `VITE_DEV_AUTH_TOKEN` into `FRONTEND/.env.development.local` and restart the frontend. Never commit the token or the `.env` files.

## Migrating a database from before v2.5

A database written before v2.5 is converted once, by hand, with `NODEAPI/scripts/v2Migration.js` (`npm run migrate:v2`). One run does all of it:

- **The v2 formats** (API v2.0): phone numbers as 10 digits, dates at UTC midnight and money as integer cents.
- **The first user** (v2.2): every customer and invoice without an owner is given to one user, the one named by `MIGRATION_OWNER_OID`. Until then no user sees them. A record that belongs to another user is never changed.
- **Customer ids** (v2.3): an invoice with no customer id is linked to the one customer of the same owner with the same phone number (compared as its 10 digits). If the company name differs, it is still linked and listed as a notice to check. An invoice that matches no customer (a deleted customer is a normal reason), or more than one, is listed as a notice and keeps no customer id.
- **The indexes** (v2.2): the per-owner unique indexes `ownerId_1_phoneNumber_1` and `ownerId_1_invoiceNumber_1` are built, and then the old database-wide ones (`phoneNumber_1`, `invoiceNumber_1`) are dropped, so a second user can save a phone number or an invoice number the first user already has. An old index stays while the per-owner one is blocked.

The script deletes and merges nothing: a record it cannot convert is left as it is and listed with its `_id` and the reason, and you fix it by hand. It never prints a stored value or the oid, so look a record up by its `_id` in `mongosh` or Compass. All the data goes to one user; it cannot split a database between several.

Use your own connection string in place of the placeholders below, and keep it out of commits and chats.

1. **Find the first user's `oid`.** It is the Object ID on that user's page in the Microsoft Entra admin center (Users, then the user). The user must be one who will sign in to this app. With the dev signer (`npm run dev:auth`, see "Sign-in setup"), the user is the fixed "Dev user", whose oid is `DEV_USER_ID` in `NODEAPI/scripts/devAuth.js`. Put it in `NODEAPI/.env` (a git-ignored file), next to `MONGO_URL`:

   ```bash
   MIGRATION_OWNER_OID=<the user's oid>
   ```

   Without it the script refuses to run. If no `users` record has that oid yet, the run creates it, and the user's first sign-in then uses it.
2. **Stop the API.** Nothing should write to the database during the migration.
3. **Back up.** The backup is the only way back, because the migration removes the old money fields and the old indexes. This needs the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/):

   ```bash
   mongodump --uri "<your MONGO_URL>" --out <backup-folder>
   ```

4. **Dry run.** It writes nothing (no user record, no field, no index built or dropped) and lists every change, every record it cannot convert, every invoice whose final price changes because the money is recomputed by today's rules, and every invoice that is linked with a different company name or finds no customer:

   ```bash
   cd NODEAPI
   npm run migrate:v2 -- --dry-run
   ```

   `MONGO_URL` and `MIGRATION_OWNER_OID` come from `NODEAPI/.env` or the environment; without either the script refuses to run. It prints the host and database it will use, never the credentials. Fix each problem by hand, for example two customers with the same phone number or two invoices with the same number, and run the dry run again. A record that clashes with one the first user already owns, or with an identical copy of itself, stays unowned until you fix it. A phone or invoice number that would equal another record's value, while the old index still exists, is held back and listed: run the migration again once the old index is dropped and it converts. It exits 0 only when nothing is reported as a problem, the per-owner indexes can be built and the old ones can be dropped. Notices do not change the exit code.
5. **Run.**

   ```bash
   npm run migrate:v2
   ```

   It prints the same report and then writes. A record that was reported stays untouched, and a unique index that duplicates block is not built (the old one stays in place); fix the data and run it again, which builds it.
6. **Check.** A second dry run lists no changes and exits 0 (invoices that match no customer are listed as notices again, which is fine). If step 5 held back a phone or invoice number, it lists that conversion instead: run the migration once more, and the next dry run lists no changes. Then start the API with `npm start`: it builds the unique indexes before it listens. Sign in as the first user and check that the old customers and invoices are there, open an old invoice and check its date and amounts, and open a customer's profile to see its invoices. A second user sees none of them.
7. **Restore, if it went wrong.** Stop the API and restore the backup over the database (`--drop` replaces what is there). The backup folder holds one subfolder per database, so the address has no database name. Keep the query options in your `MONGO_URL`, such as `?authSource=<database>`:

   ```bash
   mongorestore --uri "<your MONGO_URL with the database name removed and its query options kept>" --drop <backup-folder>
   ```

---

# Troubleshooting First steps

**MongoDB connection error:**

- Verify MONGO_URL in .env
- Check IP whitelist on MongoDB Atlas

**CORS error:**

- Verify FRONTEND_URL matches your frontend domain
- Both must be running

## Documentation Support

- API questions → [API_DOCUMENTATION.md](../NODEAPI/API_DOCUMENTATION.md)
