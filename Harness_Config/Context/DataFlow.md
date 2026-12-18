# Data Flow

Last updated: 2026-12-18

Every request to `/api/v2/` takes the same path: a page calls the API with axios, using a URL from `API_ENDPOINTS` (`FRONTEND/src/config/apiConfig.js`); `authMiddleware` first checks the `Authorization: Bearer` access token and answers 401 `Sign-in required` without it, and `userMiddleware` then finds or creates the signed-in user's local record (ADR-015: `req.user.id` is that record's id, `req.user.oid` the token's `oid`; the flows below show the path after these two steps; the frontend's global axios interceptor adds the token to every request to `API_ENDPOINTS.BASE`, and a 401 sends the user to `/signin?reason=expired`; the pages are behind `RequireAuth`, which sends a signed-out visitor to `/signin`); an Express router under `/api/v2/` runs the validation middleware, where the route has one, then a controller wrapped in `express-async-handler`; the controller reads or writes through a Mongoose model, for customers and invoices, and every query it makes is filtered by `ownerId: req.user.id`, so another user's record answers 404 like a missing one (the owner is never read from the request body); it answers with `{ success, data, message? }`. Any error a controller throws or passes on reaches `errorMiddleware`, which answers with `{ success: false, message, statusCode, errors? }`. It turns a Mongoose cast or validation error into 400 and a duplicate-key error into 409; any other unexpected error answers 500 with a generic message, and the real message is only logged.

## Save a new customer

```mermaid
flowchart TD
    A["CustomerForm.jsx<br/>the user fills the form and clicks Create customer"] --> B{"validateCustomerValues<br/>utils/customers.js<br/>do the values pass the server's rules?"}
    B -- "no" --> B1["CustomerForm.jsx<br/>shows each message beside its field;<br/>nothing is sent"]
    B -- "yes" --> C["CreatePage.jsx, axios.post<br/>API_ENDPOINTS.CUSTOMERS.CREATE"]
    C --> D["customerRoute.js<br/>POST /api/v2/customers"]
    C -- "no answer" --> C1["CreatePage.jsx<br/>toast with the axios error message;<br/>the form keeps what was entered"]
    D --> E{"validateCustomerInput<br/>utils/validators.js"}
    E -- "no" --> E1["errorMiddleware<br/>400 with the list of errors"]
    E -- "yes" --> F{"postCustomer<br/>is the phone number, as its 10 digits,<br/>already used?"}
    F -- "yes" --> F1["errorMiddleware<br/>409, duplicate customer"]
    F -- "no" --> G[("CustomerModel.create<br/>MongoDB")]
    G -- "fails" --> G1["errorMiddleware<br/>400 (invalid value), 409 (duplicate key)<br/>or 500 with a generic message"]
    G -- "succeeds" --> H["postCustomer<br/>201 with the new customer"]
    E1 --> I["CreatePage.jsx<br/>toast with the API's message"]
    F1 --> I
    G1 --> I
    H --> K["CreatePage.jsx<br/>success toast, then the home page"]
```

Notes:
- The client and the server validate separately, with the same rules (ADR-003): `validateCustomerValues` in `FRONTEND/src/utils/customers.js` mirrors the server's `validateCustomerData` field by field, so a save the form lets through is not refused for its format. The server's check stays the authority, and a duplicate phone is only known to it (409).
- The page shows the `message` the API returns when there is one, and axios's `error.message` otherwise (no answer at all).
- Editing a customer (`EditPage.jsx`, with the same `CustomerForm`, sends the form's eight fields by `PUT /api/v2/customers/:id`) takes the same path through `validateCustomerInput` and `updateCustomer`, which also returns 404 when the customer does not exist.

## Business profile: read, save and the first sign-in

```mermaid
flowchart TD
    A["BusinessProvider.jsx<br/>once the user is signed in: axios.get<br/>API_ENDPOINTS.BUSINESS"] --> B["businessRoute.js, getBusiness<br/>the user's profile or null, and showWelcome<br/>(true while the user's businessPromptDoneAt is unset)"]
    B --> C{"RequireAuth.jsx<br/>showWelcome, and not yet sent this app load?"}
    C -- "yes" --> D["navigates to /business once<br/>(BusinessPage.jsx: welcome notice, Skip for now,<br/>Save and continue)"]
    C -- "no" --> E["the requested page"]
    D --> F{"the user"}
    F -- "Save" --> G["BusinessPage.jsx checks the values<br/>(utils/business.js, the server's rules),<br/>then axios.put API_ENDPOINTS.BUSINESS"]
    F -- "Skip for now" --> H["axios.post<br/>API_ENDPOINTS.BUSINESS_SKIP"]
    G --> I{"validateBusinessInput<br/>utils/validators.js"}
    I -- "no" --> I1["errorMiddleware<br/>400 with the list of errors"]
    I -- "yes" --> J[("updateBusiness<br/>one upsert by ownerId,<br/>then businessPromptDoneAt set once")]
    H --> K[("skipBusinessPrompt<br/>businessPromptDoneAt set once")]
    J --> L["BusinessProvider.jsx<br/>replaces its state from the answer;<br/>the nav link and the PDF follow"]
    K --> L
    I1 --> M["BusinessPage.jsx<br/>toast with the API's message"]
    L --> N["a first sign-in goes to Home;<br/>an edit stays and toasts 'Business details saved.'"]
```

Notes:
- "Once" lives on the user record (`businessPromptDoneAt`), so it holds across browsers and devices; within one app load the redirect fires at most once, so the home link is never a trap.
- A user with no profile gets `profile: null` with a 200, not a 404.
- The PDF prints the profile as it is when the PDF is made (`PdfPage.jsx` and `TableInvoice.jsx` read it from `useBusiness` and pass it to `pdf/InvoiceDocument.jsx` as `business`); invoices keep no copy of it. The profile's `invoiceLayout` picks how the PDF looks, so changing it also changes how an older invoice looks when it is downloaded again; no profile, or no saved choice, is Letterhead. With no profile the PDF has no business block and no payment-methods lines. When the profile read failed (`status` is `error`), no PDF is made: the two download buttons toast "Your business details couldn't be loaded. Reload the page and try again." and `PdfPage.jsx` shows that sentence in place of the viewer.
- The client's checks mirror `validateBusinessData` exactly (ADR-003). Every query on the profile is by `ownerId: req.user.id`; the body's `ownerId` is ignored.

## Save an invoice

```mermaid
flowchart TD
    A["InvoicePage.jsx<br/>the user picks a customer and enters line items or a subtotal in dollars;<br/>the state comes from the customer's address"] --> T["InvoicePage.jsx, axios.post<br/>tax/rate, then tax/calculate with subtotalCents,<br/>only while every row is valid"]
    T --> T1["taxController.js<br/>rate from STATE_TAX_RATES, tax and final price in cents"]
    T1 --> A2["InvoicePage.jsx<br/>Generate PDF: navigates to /pdfPage<br/>with the invoice in router state"]
    A2 --> B{"PdfPage.jsx, saveInvoice<br/>are the customer (with its _id), date and final price set?"}
    B -- "no" --> B1["PdfPage.jsx<br/>toast: some of the invoice's details are missing"]
    B -- "yes" --> C["axios.post<br/>API_ENDPOINTS.INVOICES.CREATE"]
    C --> D["invoiceRoute.js<br/>POST /api/v2/invoices"]
    C -- "no answer" --> C1["PdfPage.jsx<br/>toast with the axios error message"]
    D --> E{"validateInvoiceInput<br/>utils/validators.js"}
    E -- "no" --> E1["errorMiddleware<br/>400 with the list of errors"]
    E -- "yes" --> F["postInvoice<br/>CustomerModel.exists by customerId and owner"]
    F -- "not the user's customer" --> F1["errorMiddleware<br/>404 Customer not found"]
    F -- "found" --> G[("InvoiceModel.create<br/>MongoDB")]
    G -- "fails" --> G1["errorMiddleware<br/>400 (invalid value), 409 (duplicate key)<br/>or 500 with a generic message"]
    G -- "succeeds" --> H["postInvoice<br/>201 with the new invoice"]
    E1 --> I["PdfPage.jsx<br/>toast with the API's message"]
    F1 --> I
    G1 --> I
    H --> K["PdfPage.jsx<br/>toast 'Invoice saved'; Save leaves,<br/>focus goes to Download PDF"]
    B -. "Edit invoice" .-> A3["InvoicePage.jsx<br/>opens filled in from the invoice in router state"]
```

Notes:
- The server computes every stored figure (ADR-004, ADR-012): `postInvoice` takes the tax rate from the invoice's state, each line total, the subtotal, the tax and the final price, all in integer cents, and ignores any such figure the client sends. The page sends the lines (`description`, `quantity`, `unitPriceCents`), the customer's `_id` as `customerId` and the customer's copy, and only derives the line totals and the subtotal it displays.
- The date of service travels as `YYYY-MM-DD` (ADR-013). `InvoicePage.jsx` enters it with a date picker and checks it with `isValidDateOfService` (`utils/date.js`, the server's rule); the invoice table and the PDF show it as `MM/DD/YYYY` by cutting the string. The server stores it as a date at UTC midnight and sends it back as `YYYY-MM-DD`.
- The invoice number is required and unique among the user's own invoices (exact match after trimming). `InvoicePage.jsx` blocks a blank number and one already in the loaded list (except the number the form was opened with from "Edit invoice", which it does not flag), and only warns about a gap or a lower number; the server's unique index is the guard when two saves race, and its 409 reaches the toast on `PdfPage.jsx`.
- The invoice stores a copy of the customer's name, phone, email and address at the time it is saved, and the customer's id as `customerId`. A later change to the customer does not change the invoice. The id is used only to find a customer's invoices (ADR-008): the server requires it, answers 404 when it is not one of the user's customers, and `PdfPage.jsx` refuses to save without the picked customer's `_id`.
- A customer's profile (`ProfilePage.jsx`) lists that customer's invoices with `GET /api/v2/invoices?customerId=<id>` (`API_ENDPOINTS.INVOICES.BY_CUSTOMER`), not by matching the company name, so a renamed customer keeps them. `TableInvoice.jsx` shows every invoice the profile gives it, narrowed by the Month filter (a month and year, taken from the `YYYY-MM` start of the date) when one is picked. Invoices saved before #184 have no id and show only on the home page until `npm run migrate:v2` links them to the customer with the same phone number (one that matches no customer stays on the home page).
- "Edit invoice" on `PdfPage.jsx` returns to `/invoice` with the invoice it received in router state, whether it came from `InvoicePage.jsx` (after a failed save, say) or from a stored invoice in an invoice list (`TableInvoice.jsx`). Both invoice lists (the home page's and a customer's profile) carry the customer's fields as the invoice stored them, with no id; only an invoice coming from `InvoicePage.jsx` carries `customerInfo` with its `_id`. Both lists carry the invoice number and line items. `InvoicePage.jsx` fills the form from it, selects the customer by `_id` or, without one, by the one customer whose phone digits match, then loads that customer's current record and asks the server for the rate and the total again; the carried number is not flagged as a duplicate of itself (saving that copy is still refused by the server's unique index). Nothing stored is changed: a stored invoice only starts a new one.
- The preview and the download happen in the browser with `@react-pdf/renderer` and do not call the API. `PdfPage.jsx` derives "unsaved" from its router state (it carries `customerInfo`) and from whether a save has succeeded; `components/InvoicePreview.jsx` makes the PDF once, when it mounts, so neither a save nor a download renders it again, and the page mounts afresh for each history entry, so a jump between two previews never mixes their invoices. "Download PDF" there and in both invoice tables is `downloadInvoicePdf` (`pdf/downloadInvoicePdf.jsx`), which saves `#<n> - <customer>.pdf`; a PDF that can't be made toasts "The PDF couldn't be made. Try again." With no invoice in the router state (a reload after an expired session, say), `PdfPage.jsx` shows "No invoice to preview" and no request is made.
