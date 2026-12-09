# UI Guidelines

Last updated: 2026-12-08

## Purpose
The interface and experience guardrails for InvoiceMe. They keep every screen in line with the [Project Vision](../../Docs/Project_Vision.md): a customer and invoice tracking web application for small businesses.

## Identity
Feels:
- Intuitive: a small-business owner finds and finishes a task without instructions
- Finance-like: the look and palette of a financial tool

## Visual direction
- Color: "Clear emerald", six semantic tokens (below). States such as valid, invalid and selected are never shown by color alone: they also carry text or an icon.
- Typeface: Tailwind's default system sans (`font-sans`); no web font. Money is shown in tabular figures (`tabular-nums`) and right-aligned in tables.
- Type scale: roles on Tailwind's default sizes, with no size tokens.
- Spacing: Tailwind's 4px steps, with no spacing tokens.

### Palette
| Token | Hex | Use | Contrast measured |
|---|---|---|---|
| `primary` | `#047857` | primary buttons, links, header accent, valid-field border, selected state | white text on it 5.48:1 |
| `primary-hover` | `#065F46` | hover and pressed state of `primary` | white text on it 7.68:1 |
| `primary-soft` | `#ECFDF5` | highlighted or selected rows, quiet info surfaces | `primary` on it 5.21:1, `ink` on it 16.95:1 |
| `ink` | `#0F172A` | body text and headings | none measured |
| `muted` | `#475569` | supporting text, labels, captions | on white 7.58:1 |
| `danger` | `#B42318` | delete buttons, invalid-field border and message, error text | white text on it 6.57:1 |

The contrast figures assume content on a white surface; `white` is the text color on `primary`, `primary-hover` and `danger`.

### Type scale
| Role | Classes |
|---|---|
| Page title | `text-2xl font-semibold` |
| Section title | `text-lg font-semibold` |
| Body | `text-base` |
| Label | `text-sm font-medium` |
| Caption | `text-xs` |

### Spacing
- Inside controls: 8px (`p-2`)
- Between fields: 16px (`gap-4`)
- Between sections: 32px (`gap-8`)

## Screens

### Sign in (`/signin`)
Purpose: sign in or create an account; the one screen open to a signed-out visitor, and where the app sends the user when a session ends

Answers:
- How do I get to my customers and invoices?

Messages (the only three; each stays on this screen):
- Session ended: "Your session has ended. Sign in again to pick up where you left off." (comes with `?reason=expired`)
- Sign-in failed: "Sign-in didn't finish. Please try again."
- Not set up: "Sign-in isn't set up yet. Add the VITE_ENTRA_ settings described in the README."

### Home (`/`)
Purpose: the list of customers, and the starting point for every other task

Answers:
- Who are my customers?

### Create customer (`/create`)
Purpose: add a customer: company, contact, phone, email and address

### Edit customer (`/edit/:id`)
Purpose: change a customer's details

### Invoice (`/invoice`)
Purpose: build an invoice: pick the customer, the date of service and the line items; the tax follows the customer's state

Answers:
- What does this job cost, with tax?

### Invoice preview (`/pdfPage`)
Purpose: check the invoice, save it, and download it as a PDF, or go back to change it

### Customer profile (`/profilePage/:id`)
Purpose: one customer's details and their invoices

Answers:
- What have I billed this customer?

### Business (`/business`)
Purpose: the user's business profile: name, phone, email, address and the payment methods they accept; the invoice PDF prints it

Answers:
- Who do my invoices say they're from?

Notes:
- The title and the navigation link show the saved business name, or "Add your business" with none; the link carries a building icon, and below the `sm` width only the icon shows.
- Business name and phone are required; the rest is optional, and the PDF leaves out a line whose field is empty. Payment methods are checkboxes from a fixed list.
- A new user lands here once after their first sign-in, with a welcome notice and "Skip for now" beside "Save and continue"; both go to Home.

### Not found (any unknown path)
Purpose: tell a visitor that no page lives at the address they typed or followed; open to a signed-out visitor too

Notes:
- Copy: "Page not found", "There's no page at this address. Check the link, or go to your home page.", and one "Go to home" button, which opens Home (or Sign in when no one is signed in).
- It is the sign-in card's layout; the API's own "Route not found" answer is separate and never shown here.

## Interaction patterns
- Confirmations: a sweetalert2 dialog before a customer or an invoice is deleted
- Feedback: react-toastify toasts for success and failure
- Keyboard focus: every MUI button, pagination item and switch shows a 2px `ink` ring with a 2px offset (white inside the dark navigation bar); the rule is in `FRONTEND/src/index.css`
- Account: while signed in, the navigation bar shows the signed-in name and a "Sign out" button

## Design system
Lives in: Tailwind utility classes in the JSX, and `FRONTEND/src/index.css` for the few custom classes. Components come from MUI (`@mui/material`, `@mui/x-date-pickers`) and `flowbite-react`, with FontAwesome icons. The six color tokens live in the `@theme` block of `FRONTEND/src/index.css`. New screens use them, and Tailwind's default steps, preferring the roles above. Existing pages keep their current classes until Epic 5.

Rules:
- New screens and components take their components from MUI (ADR-011).
- New screens and components take their colors from these tokens, plus `white` for text on `primary`, `primary-hover` and `danger` and for the surfaces content sits on.

## Review questions
Before approving an interface change, ask:
- Can a small-business owner finish the task without instructions?
- Does it look and feel like a financial tool?
- Does it use the same confirmation and feedback patterns as the other screens?
