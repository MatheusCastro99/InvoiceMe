# Project Roadmap

InvoiceMe is being reworked to go live publicly, for many small businesses at once. The epics run in the order below; each one is planned when the one before it closes.

## Epic 0: Automated API tests [CONCLUDED]

- Split the Express App from the Server bootstrap in order to make the app importable without a DB connection
- Every NODEAPI endpoint has automated HTTP-level tests that run locally and in CI
- Harnesses: Jest + Supertest

## Epic 1: Schema Types Correction ([#136](https://github.com/MatheusCastro99/InvoiceMe/issues/136)) [CONCLUDED]

Sub-issues, done in order:

1. Client errors answer 4xx, not 500 ([#69](https://github.com/MatheusCastro99/InvoiceMe/issues/69))
2. Customer integrity: normalized phone numbers and a capped page size ([#137](https://github.com/MatheusCastro99/InvoiceMe/issues/137))
3. Date of service as a calendar date, ADR-013 ([#138](https://github.com/MatheusCastro99/InvoiceMe/issues/138))
4. Unique invoice numbers ([#139](https://github.com/MatheusCastro99/InvoiceMe/issues/139))
5. Money in integer cents, ADR-012 ([#140](https://github.com/MatheusCastro99/InvoiceMe/issues/140))
6. Migrate existing data and cut over to `/api/v2` ([#141](https://github.com/MatheusCastro99/InvoiceMe/issues/141))

Sub-issues 2–4 split the integrity gaps in [#70](https://github.com/MatheusCastro99/InvoiceMe/issues/70), which closed when the last of them merged.

## Before the next epic: small fixes [CONCLUDED]

Done in [#168](https://github.com/MatheusCastro99/InvoiceMe/issues/168) (PR [#174](https://github.com/MatheusCastro99/InvoiceMe/pull/174)). Independent issues, each small:

- Turn on GitHub secret scanning and push protection (the repository is already public), and scan the git history once.
- Fix the open `npm audit` finding in the API's dependencies.
- Pagination on the customer list and the invoice's customer picker: today both see only the first 20 customers.

## Decision: hosting and authentication

Decided on 2026-11-19 and recorded as ADR-014: the API runs as a container on Azure Container Apps, the frontend on Azure Static Web Apps, and the data on MongoDB Atlas. People sign up and sign in with Microsoft Entra External ID. The ADR holds the options weighed (Render, Fly.io, Vercel, Cloudflare, Clerk, Auth0 and self-built sign-in) with their prices.

## Epic 2: Authentication

- Sign-up, sign-in and sign-out with Microsoft Entra External ID.
- The API checks every `/api/v2/` request for a signed-in user.
- The new screens follow the palette and tokens of Epic 4, agreed in `UI_Guidelines.md` before they are built.
- The owner's walk-through against a real Entra tenant, not yet run: sign up, sign in, open every page, let a session expire (the app returns to the sign-in page with its message), and sign out. The checks run without a tenant (dev signer, signed-out screens), so this is the one check of the real sign-in.

## Epic 3: Multiple users (data ownership) ([#181](https://github.com/MatheusCastro99/InvoiceMe/issues/181)) [CONCLUDED]

- Every customer and invoice belongs to one user; every query is scoped to the signed-in user.
- Uniqueness becomes per user: a customer's phone number and an invoice number are unique within one user's data, not across the database.
- A business profile per user (company name, address, contact, payment methods), printed on the invoice PDF in place of today's placeholders.
- From the bug backlog ([#153](https://github.com/MatheusCastro99/InvoiceMe/issues/153)): a customer id on invoices, so a renamed customer's older invoices stay on their profile (ADR-008 keeps the copy of the customer's fields).
- A migration that gives existing data to a first user.

## Epic 4: UI Overhaul ([#204](https://github.com/MatheusCastro99/InvoiceMe/issues/204)) [CONCLUDED]

- Redesign on all pages to hold clear green (tech) color palette. The palette and tokens settled early, before Epic 2's screens ([#170](https://github.com/MatheusCastro99/InvoiceMe/issues/170)), stay as they are.
- Finance theme design and adoption
- Card pattern, modern look, molten-glass effect.
- The invoice PDF follows the same theme, without the glass effect, so it prints well.
- Done in order:
  - 4.0 [#201](https://github.com/MatheusCastro99/InvoiceMe/issues/201): one command that starts the app on throwaway data
  - 4.1 [#205](https://github.com/MatheusCastro99/InvoiceMe/issues/205): settle the finance theme, cards and glass effect in `UI_Guidelines.md`
  - 4.2 [#206](https://github.com/MatheusCastro99/InvoiceMe/issues/206): theme, navigation and shared cards
  - 4.3 [#207](https://github.com/MatheusCastro99/InvoiceMe/issues/207): home and customer profile
  - 4.4 [#208](https://github.com/MatheusCastro99/InvoiceMe/issues/208): create and edit customer
  - 4.5 [#209](https://github.com/MatheusCastro99/InvoiceMe/issues/209): invoice form
  - 4.6 [#210](https://github.com/MatheusCastro99/InvoiceMe/issues/210): invoice preview and the invoice PDF
  - 4.7 [#214](https://github.com/MatheusCastro99/InvoiceMe/issues/214): hold-to-confirm deletes, the invoice search, and interaction motion

## Epic 5: Dockerization and staging

- Containers for local development (API, frontend, MongoDB) with Docker Compose.
- A production image for Azure Container Apps.
- A deploy pipeline from CI to a live staging environment, so the go-live epic starts from a running deployment.

## Epic 6: Last pass before InvoiceMe goes live

- Security hardening: rate limiting on the API, security headers, request size limits, CORS for the production domain.
- Operations: database backups, logging and error monitoring, a production environment and its deploy.
- Privacy: a privacy policy and terms, account deletion and data export (users store their own customers' personal details).
- End-to-end tests of the main flows (sign in, create a customer, create an invoice, open the PDF).
- A last pass for UX fixes.

## Open product questions

- Sales tax: `STATE_TAX_RATES` holds one rate per state, but real rates vary by city and county, and services are often not taxed. Whether users may override the rate is to be decided before going live.

## Deferred from the bug backlog ([#153](https://github.com/MatheusCastro99/InvoiceMe/issues/153))

- A saved invoice can't be updated in place: there is no update endpoint, so "Edit invoice" makes a copy that must take a new invoice number. Add an update endpoint and use it from the edit flow.
