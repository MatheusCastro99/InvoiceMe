# InvoiceMe API Documentation

## API Version: v2.61

### Base URL

```
http://localhost:3000/api/v2
```

### Authentication

Every endpoint under `/api/v2/` needs a signed-in user: send the access token in the `Authorization` header as `Bearer <token>`. A request without a valid token answers 401 and nothing runs. `GET /`, `GET /health` and CORS preflight (`OPTIONS`) need no token. See "Authentication & Security" below.

### Your data only

Each customer and invoice belongs to the user who created it (v2.2, ADR-015). A request sees, changes and deletes only the signed-in user's own records: the lists hold only them, and the id of another user's customer or invoice answers 404 `Customer not found` or `Invoice not found`, the same as an id that does not exist. Every customer and invoice answer carries the stored `ownerId` (the local user record's id). The owner is set by the API; an `ownerId` in a request body is ignored.

### Request bodies

A request with no body is treated as an empty one (v2.51): a route that needs fields answers 400 with the same messages as a `{}` body. Malformed JSON answers 400 as well.

### Response Format

All endpoints return JSON responses with the following structure:

**Success Response (2xx):**

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {},
  "pagination": {} // Optional
}
```

**Error Response (4xx/5xx):**

```json
{
  "success": false,
  "message": "Error description",
  "statusCode": 400,
  "errors": [] // Optional, for validation errors
}
```

---

## Customer Endpoints

### 1. Get All Customers

**GET** `/customers`

**Query Parameters:**

- `page` (optional): Page number, default: 1. A value that is not a whole number of 1 or more falls back to 1
- `limit` (optional): Items per page, default: 20, maximum: 100. A value that is not a whole number of 1 or more falls back to 20; a value above 100 is capped at 100. The answer's `pagination.limit` is the value used

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "companyName": "Acme Corp",
      "phoneNumber": "5551234567",
      "companyEmail": "info@acme.com",
      "contactName": "John Doe",
      "streetAddress": "123 Main St",
      "cityAddress": "Springfield",
      "stateAddress": "IL",
      "zipAddress": "62701",
      "image": "https://...",
      "ownerId": "507f1f77bcf86cd799439001",
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 50,
    "pages": 3
  }
}
```

---

### 2. Get Customer by ID

**GET** `/customers/:id`

**Parameters:**

- `id` (required): MongoDB Customer ID

**Response:**

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "companyName": "Acme Corp",
    "phoneNumber": "5551234567",
    ...
  }
}
```

**Error Response (404):**

```json
{
  "success": false,
  "message": "Customer not found",
  "statusCode": 404
}
```

---

### 3. Create Customer

**POST** `/customers`

**Request Body:**

```json
{
  "companyName": "Acme Corp",
  "phoneNumber": "(555) 123-4567",
  "companyEmail": "info@acme.com",
  "contactName": "John Doe",
  "streetAddress": "123 Main St",
  "cityAddress": "Springfield",
  "stateAddress": "IL",
  "zipAddress": "62701",
  "image": "https://..."
}
```

**Validation Rules:**

- `companyName` (required): String, max 100 chars, no special chars except &.,()-
- `phoneNumber` (required): String, valid US phone format (10 digits or formatted). It is stored and answered as its 10 digits (`"(555) 123-4567"` becomes `"5551234567"`)
- `companyEmail` (optional): Valid email format, max 150 chars
- `stateAddress` (optional): 2-letter state abbreviation
- `zipAddress` (optional): Valid 5 or 9-digit zip code

**Response (201):**

```json
{
  "success": true,
  "message": "Customer created successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439012",
    "companyName": "Acme Corp",
    ...
  }
}
```

**Error Response (400 - Validation):**

```json
{
  "success": false,
  "message": "Invalid phone number format; Invalid email format",
  "statusCode": 400,
  "errors": ["Invalid phone number format", "Invalid email format"]
}
```

**Error Response (409 - Duplicate):**

The phone number is compared as its 10 digits, so `"(555) 123-4567"` and `"5551234567"` are the same number. Customers stored before v1.23 keep the number as it was typed, and are matched only once their numbers are normalized, which `npm run migrate:v2` does (see "Migrating a database from before v2.5" in `Docs/README.md`). The number only has to be unique among the signed-in user's own customers: another user can have a customer with the same number. The database also refuses a duplicate within one user (a unique index on the owner and the number); a duplicate that reaches it answers 409 `A record with this value already exists`.

```json
{
  "success": false,
  "message": "A customer with this phone number already exists",
  "statusCode": 409
}
```

---

### 4. Update Customer

**PUT** `/customers/:id`

**Parameters:**

- `id` (required): MongoDB Customer ID

**Request Body:**

```json
{
  "companyName": "New Company Name",
  "phoneNumber": "(555) 987-6543",
  "contactName": "Jane Smith"
}
```

The body is validated like Create Customer: `companyName` and `phoneNumber` are required on every update.

`phoneNumber` follows the same rules as on create: it is stored as its 10 digits, and a number that another of the user's customers already has, in any format, answers 409.

**Response (200):**

```json
{
  "success": true,
  "message": "Customer updated successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "companyName": "New Company Name",
    ...
  }
}
```

---

### 5. Delete Customer

**DELETE** `/customers/:id`

**Parameters:**

- `id` (required): MongoDB Customer ID

**Response (200):**

```json
{
  "success": true,
  "message": "Customer deleted successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    ...
  }
}
```

---

## Invoice Endpoints

### 1. Get All Invoices

**GET** `/invoices`

**Query parameters:**

- `customerId` (optional): the id of a customer. Only the signed-in user's invoices saved with that customer id are returned, newest first, in the same answer shape. A value that is not a valid id (anything but 24 hexadecimal characters, or the parameter given twice) answers 400 `Invalid id format`. An id that no customer has, or that belongs to another user's customer, matches nothing and answers an empty list (`"data": []`, `"count": 0`); the filter does not look the customer up. Without the parameter, the list is every one of the user's invoices, as before. Invoices stored before v2.3 have no `customerId` and are not returned by the filter, until `npm run migrate:v2` links them to the customer with the same phone number (an invoice that matches no customer, or more than one, keeps none).

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439020",
      "customerId": "507f1f77bcf86cd799439011",
      "companyName": "Acme Corp",
      "phoneNumber": "(555) 123-4567",
      "dateOfService": "2024-01-10",
      "invoiceNumber": "INV-001",
      "stateAddress": "IL",
      "jobDescription": "Roof inspection and repairs",
      "lineItems": [
        { "description": "Service call", "quantity": 2, "unitPriceCents": 50000, "lineTotalCents": 100000 }
      ],
      "subtotalCents": 100000,
      "taxRate": 6.25,
      "taxCents": 6250,
      "finalPriceCents": 106250,
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "count": 25
}
```

Every money amount is an integer number of cents (ADR-012): `106250` is $1,062.50. `taxRate` is a percentage (`6.25` is 6.25%). An invoice stored before v1.26 keeps its old dollar fields (`finalPrice`, `subtotal`, `tableData`) as they were and has none of the cents fields, until `npm run migrate:v2` converts it (see "Migrating a database from before v2.5" in `Docs/README.md`).

---

### 2. Create Invoice

**POST** `/invoices`

**Request Body:**

```json
{
  "customerId": "507f1f77bcf86cd799439011",
  "companyName": "Acme Corp",
  "phoneNumber": "(555) 123-4567",
  "companyEmail": "info@acme.com",
  "streetAddress": "123 Main St",
  "cityAddress": "Springfield",
  "stateAddress": "IL",
  "zipAddress": "62701",
  "dateOfService": "2024-01-10",
  "invoiceNumber": "INV-001",
  "jobDescription": "Roof inspection and repairs",
  "lineItems": [
    {
      "description": "Service call",
      "quantity": 2,
      "unitPriceCents": 50000
    }
  ]
}
```

The server computes every figure. With the lines above in IL (6.25%), the answer holds `lineTotalCents: 100000`, `subtotalCents: 100000`, `taxRate: 6.25`, `taxCents: 6250` and `finalPriceCents: 106250`. A `lineTotalCents`, `subtotalCents` (when there are lines), `taxRate`, `taxCents` or `finalPriceCents` in the request is ignored.

**Validation Rules:**

- `customerId` (required): the id of one of the signed-in user's customers, as a string of 24 hexadecimal characters. A missing value, or one that is not an id (a list, an object, a number, a shorter string), answers 400 `A valid customer id is required`. An id that no customer has, or that belongs to another user, answers 404 `Customer not found`, the same for both. The invoice stores the id only so that the customer's invoices can be found (`GET /invoices?customerId=`); it never changes afterwards. The fields below are still a copy of the customer's fields taken when the invoice is saved, so renaming or deleting the customer later leaves the invoice, its fields and its `customerId` as they were (ADR-008)
- `companyName` (required): String
- `phoneNumber` (required): String, valid US phone format
- `dateOfService` (required): a real calendar date written `YYYY-MM-DD` (a string; `10/27/2026`, `2026-02-30` and a number are refused with 400 `Date of service must be a real date in YYYY-MM-DD format`). It is stored as a date at UTC midnight and every answer that returns an invoice (list, create, delete) sends it back as `YYYY-MM-DD`, whatever the server's time zone. An invoice stored before v1.24 with a non-date value in this field still lists, but its answer leaves out `dateOfService`, until `npm run migrate:v2` converts it (see "Migrating a database from before v2.5" in `Docs/README.md`). A value stored as `MM/DD/YYYY` before v1.24 is read in the server's local time and can come back a day off, until `npm run migrate:v2` converts it
- `invoiceNumber` (required): a non-blank string (a missing, blank or non-string value is refused with 400 `Invoice number is required`). It is stored trimmed and must be unique among the signed-in user's own invoices (another user can use the same number): the comparison is an exact match on the trimmed value, so `"INV-001"` and `" INV-001 "` are the same number, and `"042"` and `"42"` are different. A number that another of the user's invoices already has answers 409 `A record with this value already exists`. Invoices stored before v1.25 without a number are kept as they are and do not collide with each other
- `stateAddress` (required): a state code in the tax table (`CA`, `NY`, ...), exactly as written: a missing value answers 400 `State is required`, an unknown one (including `DC` and lowercase) 400 `State must be a valid state code`. The server takes the tax rate from it
- `lineItems` (optional list): each line is `{ description, quantity, unitPriceCents }`. `description` is a non-blank string (stored trimmed); `quantity` is a JSON number above 0 with at most 2 decimals; `unitPriceCents` is an integer of 0 or more. A line that fails answers 400 with `Each line item needs a description`, `Each line item quantity must be more than 0, with at most 2 decimals` or `Each line item price must be a whole number of cents, 0 or more`
- `subtotalCents` (required when there are no `lineItems`, ignored when there are): an integer of 0 or more. A missing value answers 400 `Subtotal is required when there are no line items`; a float, a negative number or a string answers 400 `Subtotal must be a whole number of cents, 0 or more`
- Amounts are JSON integers of cents (`Number.isSafeInteger`). A string (`"1999"`, `"12abc"`), a float or a negative number is refused. A result that is not a safe integer answers 400 `Amount is too large`

**How the server computes the figures** (the same functions as `/tax/calculate`):

- `lineTotalCents` = `quantity` × `unitPriceCents`, rounded half-up to a whole cent (1.5 × 333 is 500)
- `subtotalCents` = the sum of the line totals, or the sent `subtotalCents` when there are no lines
- `taxRate` = the percentage for `stateAddress` in the tax table (7.25 for CA)
- `taxCents` = `subtotalCents` × `taxRate`, rounded half-up once for the whole invoice (1000 in CT at 6.35% is 64). The rate is read as integer thousandths of a percent, so rates such as 6.875 are exact
- `finalPriceCents` = `subtotalCents` + `taxCents`

**Response (201):**

```json
{
  "success": true,
  "message": "Invoice created successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439021",
    ...
  }
}
```

**Error Response (409 - Duplicate invoice number):**

```json
{
  "success": false,
  "message": "A record with this value already exists",
  "statusCode": 409
}
```

---

### 3. Delete Invoice

**DELETE** `/invoices/:id`

**Parameters:**

- `id` (required): MongoDB Invoice ID

**Response (200):**

```json
{
  "success": true,
  "message": "Invoice deleted successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439020",
    ...
  }
}
```

---

## Business Profile Endpoints

Each user has one business profile (v2.4, ADR-015): the details the invoice PDF prints at the top, the payment methods it lists, and the layout of the PDF (v2.6). A request reads and changes only the signed-in user's own profile; an `ownerId` in a body is ignored. The answers carry the stored `ownerId`.

Every answer has the same `data` shape:

```json
{
  "success": true,
  "message": "Business details saved.",
  "data": {
    "profile": {
      "_id": "507f1f77bcf86cd799439021",
      "ownerId": "507f1f77bcf86cd799439011",
      "businessName": "Ace Plumbing & Heating",
      "phoneNumber": "5551234567",
      "email": "office@ace.example",
      "streetAddress": "12 Main St",
      "cityAddress": "Austin",
      "stateAddress": "TX",
      "zipAddress": "78702",
      "paymentMethods": ["Cash", "Zelle"],
      "invoiceLayout": "letterhead"
    },
    "showWelcome": false
  }
}
```

- `profile` is the user's profile, or `null` when they have none.
- `showWelcome` is `true` until the user saves a profile or skips the first-sign-in prompt, `false` after. The date is kept on the user's record, so it holds across browsers and devices. The frontend sends a user with `showWelcome: true` to the business screen once, after sign-in.
- `message` is sent by `PUT` only.

### 1. Get the Business Profile

**GET** `/business`

Answers 200 `{ "profile": null, "showWelcome": true }` for a new user with no profile; a missing profile is not a 404.

### 2. Save the Business Profile

**PUT** `/business`

Creates the user's profile, or replaces the one they have, and sets the user's first-sign-in date if it is unset. The profile is replaced as a whole: an optional field left out or sent empty is stored empty.

**Request Body:**

```json
{
  "businessName": "Ace Plumbing & Heating",
  "phoneNumber": "(555) 123-4567",
  "email": "office@ace.example",
  "streetAddress": "12 Main St",
  "cityAddress": "Austin",
  "stateAddress": "TX",
  "zipAddress": "78702",
  "paymentMethods": ["Cash", "Zelle"],
  "invoiceLayout": "letterhead"
}
```

**Validation Rules:**

- `businessName` (required): String, max 100 chars, no special chars except &.,()- (the customer's company name rule)
- `phoneNumber` (required): String, valid US phone format (10 digits or formatted). It is stored and answered as its 10 digits
- `email` (optional): Valid email format, max 150 chars
- `streetAddress`, `cityAddress` (optional): Text
- `stateAddress` (optional): 2 capital letters
- `zipAddress` (optional): Valid 5 or 9-digit zip code
- `paymentMethods` (optional): A list of distinct labels from the fixed list below; a missing list is the empty one. Any other value, an unknown label or a repeated one answers 400 `Invalid payment methods`

- `invoiceLayout` (optional): `letterhead`, `side-column` or `emerald-band`. It is the layout every invoice PDF uses, including a PDF of an invoice saved earlier, because the profile is read when the PDF is made. Left out, it is stored as `letterhead`, the default, also when the save replaces a profile that had another choice. A profile saved before v2.6 answers `letterhead`. Any other value, `null`, an empty string or a list answers 400 `Invalid invoice layout`

The payment methods, in the order the screen and the PDF show them: `Cash`, `Check`, `Credit card`, `Debit card`, `Bank transfer`, `Zelle`, `Venmo`, `PayPal`.

**Response (200):** the shape above, with `message: "Business details saved."`.

**Error Response (400 - Validation):**

```json
{
  "success": false,
  "message": "Business name is required; Phone number is required",
  "statusCode": 400,
  "errors": ["Business name is required", "Phone number is required"]
}
```

### 3. Skip the First-Sign-In Prompt

**POST** `/business/skip`

Sets the user's first-sign-in date if it is unset, with no body. It is safe to repeat: a second call answers 200 and keeps the first date. Answers `{ "profile": ..., "showWelcome": false }`, where `profile` is the profile as stored (`null` for a user who skipped without saving).

All three endpoints answer 401 `Sign-in required` without a valid token.

---

## Tax Endpoints

### 1. Get Tax Rate by State

**POST** `/tax/rate`

**Request Body:**

```json
{
  "state": "CA"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "state": "CA",
    "taxRate": 7.25
  }
}
```

**Error Response (400):**

```json
{
  "success": false,
  "message": "Invalid state code: XX",
  "statusCode": 400
}
```

---

### 2. Calculate Tax Amount

**POST** `/tax/calculate`

All amounts are integer cents (ADR-012). `taxRate` is a percentage.

**Request Body:**

```json
{
  "subtotalCents": 5997,
  "taxRate": 7.25
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "subtotalCents": 5997,
    "taxRate": 7.25,
    "taxCents": 435,
    "finalPriceCents": 6432
  }
}
```

**Validation Rules:**

- `subtotalCents` (required): a JSON integer of 0 or more. A missing value answers 400 `Subtotal is required`; a float, a negative number or a string (including `"12abc"`) answers 400 `Subtotal must be a whole number of cents, 0 or more`
- `taxRate` (required): a JSON number from 0 to 100 with at most 3 decimals. A missing value answers 400 `Tax rate is required`; a string, a value outside 0 to 100 or one with 4 decimals answers 400 `Tax rate must be a number from 0 to 100, with at most 3 decimals`
- A result that is not a safe integer answers 400 `Amount is too large`

**Rounding rule** (the same functions that `POST /invoices` uses):

- `taxCents` = `subtotalCents` × `taxRate` / 100, rounded half-up to a whole cent, once. The rate is read as integer thousandths of a percent, so rates such as 6.875 and 4.225 are exact (1000 at 6.35% is 64; 1999 at 6.625% is 132)
- `finalPriceCents` = `subtotalCents` + `taxCents`

**Error Response (400):**

```json
{
  "success": false,
  "message": "Tax rate must be a number from 0 to 100, with at most 3 decimals",
  "statusCode": 400
}
```

---

## Error Status Codes

| Code | Meaning                                                      |
| ---- | ------------------------------------------------------------ |
| 200  | OK - Request succeeded                                       |
| 201  | Created - Resource created successfully                      |
| 400  | Bad Request - Invalid input data                             |
| 401  | Unauthorized - Sign-in required: no valid access token       |
| 403  | Forbidden - Request origin is not allowed (CORS)             |
| 404  | Not Found - Resource not found                               |
| 409  | Conflict - Duplicate resource (e.g., duplicate phone number) |
| 500  | Internal Server Error                                        |

A path that matches no route answers 404 `Route not found` in the error shape above. An unknown `/api/v2/` path answers 401 first when there is no valid token.

---

## Common Error Messages

| Error                                            | Description                                 | Solution                                   |
| ------------------------------------------------ | ------------------------------------------- | ------------------------------------------ |
| Invalid phone number format                      | Phone number doesn't match expected pattern | Use format: (555) 123-4567 or 5551234567   |
| Invalid email format                             | Email is malformed                          | Use standard email format: user@domain.com |
| Invalid zip code format                          | Zip code is malformed                       | Use format: 12345 or 12345-6789            |
| Invalid state abbreviation                       | State code is not 2 letters                 | Use 2-letter state code (e.g., CA, NY)     |
| A customer with this phone number already exists | You already have a customer with this phone number, in any format | Use a different phone number |
| Sign-in required                                 | Missing, malformed, expired or invalid token, or the token lacks the API's scope | Sign in again and send `Authorization: Bearer <token>` |
| Customer not found                               | ID doesn't exist, or the customer is another user's | Verify the customer ID             |
| Invoice not found                                | Invoice ID doesn't exist, or the invoice is another user's | Verify the invoice ID       |
| Business name is required; Phone number is required | A required business field is empty | Send `businessName` and `phoneNumber` |
| Invalid payment methods                          | `paymentMethods` is not a list of distinct labels from the fixed list | Send labels from the list in "Business Profile Endpoints" |
| Invalid invoice layout                           | `invoiceLayout` is not `letterhead`, `side-column` or `emerald-band` | Send one of the three, or leave it out |
| Invalid id format                                | The id in the URL, or the `customerId` query parameter, is not a valid id | Use the id the API returned |
| A valid customer id is required                  | `customerId` is missing from the invoice, or is not an id | Send the `_id` of one of your customers |
| Invalid request data                             | A value could not be stored as sent         | Check the field types and formats          |
| A record with this value already exists          | A unique value is already stored for this user | Use a different value                   |
| An error occurred while processing your request  | Unexpected server error (details are logged)| Retry; check the API log if it persists    |

---

## Authentication & Security

**Current Status:** every `/api/v2/` request needs a signed-in user (ADR-014). Users sign in with Microsoft Entra External ID, and the API only checks the access token it is sent.

**What the API checks** on `Authorization: Bearer <token>`:

- the signature, against the tenant's published keys (RS256 only; any other algorithm is refused);
- the issuer, the audience (this API) and the expiry (with 60 seconds of clock tolerance);
- the API's scope, in the `scp` claim;
- a non-empty `oid` claim. `authMiddleware` sets it as `req.user.oid`; `userMiddleware` (ADR-015) then finds or creates the local user record for that `oid` and sets `req.user = { id, oid }`, where `id` is the local record's id and the only value the controllers use as `ownerId`.

**Answers:**

- A missing, malformed, expired or otherwise invalid token, a wrong issuer or audience, a missing scope or a missing `oid` all answer `401` with the same message, `Sign-in required`, in the standard error shape. The answer never says which check failed and never echoes the token.
- A missing configuration (see below) or an unreachable key set answers `500` (`An error occurred while processing your request`), and the details go to the API log.

**Configuration** (`NODEAPI/.env`, placeholders in `.env.example`): `ENTRA_ISSUER`, `ENTRA_JWKS_URI`, `ENTRA_API_AUDIENCE` and `ENTRA_API_SCOPE`. Without all four, every `/api/v2/` request answers 500.

**The frontend:** it signs users in by redirect to Microsoft's hosted page and sends the access token on every `/api/v2/` call; a 401 sends the user back to the sign-in page. There is no bypass; for local work without an Entra tenant, `npm run dev:auth` serves a throwaway key and prints a dev token the unchanged check accepts.

**Future Implementation:**

- Rate limiting
- Request logging

---

## Examples

### Create a Customer (cURL)

```bash
curl -X POST http://localhost:3000/api/v2/customers \
  -H "Authorization: Bearer <access-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Tech Solutions Inc",
    "phoneNumber": "(555) 123-4567",
    "companyEmail": "sales@techsolutions.com",
    "contactName": "John Smith",
    "streetAddress": "456 Oak Ave",
    "cityAddress": "Portland",
    "stateAddress": "OR",
    "zipAddress": "97201"
  }'
```

### Get Tax Rate (JavaScript/Fetch)

```javascript
const response = await fetch("http://localhost:3000/api/v2/tax/rate", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ state: "CA" }),
});
const data = await response.json();
console.log(data.data.taxRate); // 7.25
```

---

## Version History

The full history is in [`VersionLog.md`](./VersionLog.md).

### v2.61 (Current)

- A path that matches no route answers 404 `Route not found` in the error shape above, `{ success, message, statusCode }`; the `path` field is gone (#153).

### v2.6

- `PUT /business` and `GET /business` carry `invoiceLayout` (`letterhead`, `side-column` or `emerald-band`): the layout of every invoice PDF. Left out it is `letterhead`; an unknown value answers 400 `Invalid invoice layout`. A profile saved before this version answers `letterhead`, with no migration (#210).

### v2.51

- A request with no body is treated as an empty one: the six body routes answer 400 with the same messages as `{}`, not 500 (#153).
- `PUT /customers/:id` answers 404 `Customer not found` when the customer is deleted between the read and the update (it answered 200 with `data: null`) (#153).

### v2.5

- No endpoint changes. `npm run migrate:v2` also gives the data stored before the multi-user versions to a first user (`MIGRATION_OWNER_OID`), links old invoices to their customers by phone number and replaces the database-wide unique indexes (see "Migrating a database from before v2.5" in `Docs/README.md`).

### v2.4

- Each user has one business profile: `GET /business` (`profile` is `null` with none; `showWelcome` is `true` until the user saves or skips), `PUT /business` (creates or replaces; business name and phone required; payment methods from a fixed list) and `POST /business/skip`. The invoice PDF prints the profile (#185, ADR-015).

### v2.3

- Every new invoice names its customer: `POST /invoices` requires `customerId` (400 `A valid customer id is required` when missing or malformed; 404 `Customer not found` when the customer does not exist or belongs to another user). The invoice stores the id next to its copy of the customer's fields (ADR-008). `GET /invoices?customerId=<id>` lists one customer's invoices (400 `Invalid id format` for a malformed id; an unknown or foreign id answers an empty list).

### v2.2

- Every customer and invoice belongs to the signed-in user, who sees and changes only their own. Another user's id answers 404 like a missing one. Phone numbers and invoice numbers are unique per user. Answers include `ownerId`. A local user record is created on a user's first request (ADR-015).

### v2.1

- Every `/api/v2/` request needs a valid Microsoft Entra External ID access token (`Authorization: Bearer <token>`); without one it answers 401 `Sign-in required`. The frontend signs users in and sends the token (#172). `/`, `/health` and CORS preflight stay open.
- `GET /debug/db` is removed.

### v2.0

- Every path is now under `/api/v2/`; the version 1 paths are gone, with no alias.
- Data stored before v2.0 is converted once by `npm run migrate:v2` (see "Migrating a database from before v2.5" in `Docs/README.md`).

### v1.0

- Initial API release
- Customer CRUD operations with validation
- Invoice management
- Tax rate calculations
- Improved error handling
- Input validation
- Pagination support
