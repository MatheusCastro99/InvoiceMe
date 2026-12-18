# Product Requirements Document: InvoiceMe

## Purpose

InvoiceMe is a customer and invoice tracking web application for small businesses. The vision is in [Project Vision](Project_Vision.md).

## Audience

- Small businesses

## Technical Specifications

- **Frontend**: React single-page app, built with Vite and styled with Tailwind CSS and MUI components
- **API**: Node.js with Express
- **Storage**: MongoDB, through Mongoose
- **Sign-in**: Microsoft Entra External ID; the browser signs in with MSAL and the API checks every access token with `jose` (ADR-014)
- **Runtime**: Node.js 20.19 or later
- **Hosting**: local only; the API and the frontend run on the developer's machine
- **CI**: GitHub Actions (frontend lint and build, API load check and API tests) and CodeQL

The structure and the key files are in [Architecture Design](../Harness_Config/Context/Architecture_Design.md).

## What it does today

### Customers
- List the customers
- Add a customer: only the company name and phone are required, in the form and in the API; the form's checks are the API's. A phone number belongs to one of the user's customers only.
- Edit and delete a customer
- Open a customer's profile, with their invoices

### Invoices
- Build an invoice for a customer: date of service, line items, job description and price
- Compute the tax rate from the customer's US state and the final price, on the server
- Preview the invoice, save it, and download it as a PDF
- List, search and delete invoices: Home finds an invoice by its number or its customer's name and can list only deleted customers' invoices; both invoice lists filter by month

### Sign-in
- Sign up, sign in and sign out with Microsoft Entra External ID; every page needs a signed-in user, and the API refuses any request without a valid access token
- A signed-out visitor lands on the sign-in page; an ended session is explained there, and signing in again returns to the page they asked for

### Your business and your data
- Each signed-in user sees and changes only their own customers, invoices and business profile
- Business profile: business name, phone, email, address, payment methods and the invoice PDF's layout (Letterhead, Side column or Emerald band). It is offered after the first sign-in (it can be skipped) and printed on the invoice PDF

## Not built

- Editing a saved invoice
