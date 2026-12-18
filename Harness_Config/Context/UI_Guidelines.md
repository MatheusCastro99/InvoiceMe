# UI Guidelines

Last updated: 2026-12-16

## Purpose
The interface and experience guardrails for InvoiceMe. They keep every screen in line with the [Project Vision](../../Docs/Project_Vision.md): a customer and invoice tracking web application for small businesses.

## Identity
Feels:
- Intuitive: a small-business owner finds and finishes a task without instructions
- Finance-like: the look and palette of a financial tool

## Visual direction
- Color: "Clear emerald", six semantic tokens and a few surface tokens (below). States such as valid, invalid and selected are never shown by color alone: they also carry text or an icon.
- Typeface: Tailwind's default system sans (`font-sans`); no web font. Money is shown in tabular figures (`tabular-nums`) and right-aligned in tables.
- Type scale: roles on Tailwind's default sizes, with no size tokens.
- Spacing: Tailwind's 4px steps, with no spacing tokens.
- Window widths: 768px (`md`) and wider, from a desktop down to a tablet; there is no phone layout. Content is centred, at most `max-w-7xl` wide, with `px-6` at its sides.

### Palette
| Token | Hex | Use | Contrast measured |
|---|---|---|---|
| `primary` | `#047857` | primary buttons, links, header accent, valid-field border, selected state | white text on it 5.48:1 |
| `primary-hover` | `#065F46` | hover and pressed state of `primary` | white text on it 7.68:1 |
| `primary-soft` | `#ECFDF5` | highlighted or selected rows, quiet info surfaces | `primary` on it 5.21:1, `ink` on it 16.95:1 |
| `ink` | `#0F172A` | body text and headings | none measured |
| `muted` | `#475569` | supporting text, labels, captions | on white 7.58:1 |
| `danger` | `#B42318` | delete buttons, invalid-field border and message, error text | white text on it 6.57:1 |

The figures above assume content on a white surface; "Contrast" below gives every other surface. `white` is the text color on `primary`, `primary-hover` and `danger`.

### Surface tokens
Surfaces and edges, in the `@theme` block of `FRONTEND/src/index.css` (added in Epic 4's phase 4.2, #206). "Paper" is the role name for a `white` surface, not a token.

| Token | Value | Use | Contrast measured |
|---|---|---|---|
| `canvas` | `#EEF3F1` | the page background; table header rows; the fill of a read-only field | `ink` on it 15.92:1 |
| `glass` | white at 78% | each page's header panel (see Glass) | `ink` on it 12.47:1 at its worst case |
| `glass-dark` | `primary-hover` at 86% | the navigation bar | white text on it 5.52:1 at its worst case |
| `glass-edge` | white at 55% | the 1px edge of a glass surface | decorative, none needed |
| `line` | `#D3DDD8` | borders, table rules, card dividers | on white 1.39:1: decorative only, never a field's or select's only edge |
| `field-border` | `#7F918A` | the edge of a text field and of a select | on white 3.32:1 |
| `danger-soft` | `#FEF3F2` | the hover background of a quiet delete action, and an error icon's chip | `danger` on it 6.05:1 |
| `shadow-card` | two layers tinted with `primary-hover`: `0 1px 2px` at 6% and `0 6px 20px -8px` at 18% | the shadow of paper and of glass | none |

A color the draft design used once is folded onto these: an inner table rule and an avatar edge use `line`, a read-only field uses `canvas`, a danger hover edge uses `danger`.

### Contrast
Measured with WCAG 2.x relative luminance, from the token values, compositing alpha flat over the stated backdrop. Glass is measured at its worst case: light glass is white at 78% over `primary-hover`, the darkest backdrop it can sit on (rgb 200, 220, 214); dark glass is `primary-hover` at 86% over white, the lightest backdrop it can sit on (rgb 41, 117, 96). The `saturate()` backdrop filter is not in these figures; Epic 4's UI check measures on the rendered page. Text needs 4.5:1 (3:1 for large text); the edge of a text field or select and an icon that carries meaning need 3:1. A button whose text names it needs no edge.

Where the browser can't blur or the user asks for reduced transparency, glass falls back to a solid color: light glass becomes white and dark glass becomes `primary-hover`, so the white rows and the white-on-`primary-hover` row apply.

| Pair | Use | Ratio | Needs | Result |
|---|---|---|---|---|
| `ink` on white | body text and headings on paper | 17.85:1 | 4.5:1 | allowed |
| `ink` on `canvas` | text on the page background | 15.92:1 | 4.5:1 | allowed |
| `ink` on `primary-soft` | text on a highlighted row | 16.95:1 | 4.5:1 | allowed |
| `ink` on light glass | page title on a header panel | 12.47:1 | 4.5:1 | allowed |
| `muted` on white | supporting text, labels, captions on paper | 7.58:1 | 4.5:1 | allowed |
| `muted` on `canvas` | table header text | 6.76:1 | 4.5:1 | allowed |
| `muted` on `primary-soft` | supporting text on a highlighted row; quiet button on hover | 7.19:1 | 4.5:1 | allowed |
| `muted` on light glass | a header panel's supporting line | 5.29:1 | 4.5:1 | allowed |
| `primary` on white | links, valid-field message | 5.48:1 | 4.5:1 | allowed |
| `primary` on `canvas` | a link on the page background | 4.89:1 | 4.5:1 | allowed |
| `primary` on `primary-soft` | a link on a highlighted row | 5.21:1 | 4.5:1 | allowed |
| `primary` on light glass | a link on a header panel | 3.83:1 | 4.5:1 | not allowed |
| `primary-hover` on `primary-soft` | an avatar's initials | 7.29:1 | 4.5:1 | allowed |
| `danger` on white | error text, invalid-field message | 6.57:1 | 4.5:1 | allowed |
| `danger` on `canvas` | error text on the page background | 5.86:1 | 4.5:1 | allowed |
| `danger` on `danger-soft` | a quiet delete action on hover | 6.05:1 | 4.5:1 | allowed |
| `danger` on light glass | a quiet delete action on a header panel | 4.59:1 | 4.5:1 | allowed |
| white on `primary` | primary button, current page | 5.48:1 | 4.5:1 | allowed |
| white on `primary-hover` | primary button on hover; solid navigation bar | 7.68:1 | 4.5:1 | allowed |
| white on `danger` | danger button | 6.57:1 | 4.5:1 | allowed |
| white on dark glass | navigation bar text | 5.52:1 | 4.5:1 | allowed |
| `field-border` on white | a text field's or select's edge | 3.32:1 | 3:1 | allowed |
| `field-border` on `canvas` | a field's edge on the page background | 2.96:1 | 3:1 | not allowed |
| `primary` on white | a valid field's edge, the focus outline, a check icon | 5.48:1 | 3:1 | allowed |
| `danger` on white | an invalid field's edge, an error icon | 6.57:1 | 3:1 | allowed |
| `line` on white | a border, a table rule, a divider | 1.39:1 | none | decorative only |

Rules that follow: only `ink` and `muted` text, and a quiet delete's `danger` text, sit on light glass, and only white text on dark glass; `primary` text is never placed on glass. Text fields sit on paper (white), not on `canvas`. `line` is never the only edge of a field or select or the only thing marking a state.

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

### Finance theme on screen
- Money: `tabular-nums`, right-aligned, two decimals with `$`.
- In a table the final price is `ink` and `font-semibold`; the subtotal and the tax are `muted`.
- An invoice number is `#`-prefixed, `muted` and `tabular-nums`.
- A total sits under a 2px `ink` rule. The totals panel's final figure is `text-3xl font-bold`.
- Table headers are `text-sm font-medium`, `muted`, on `canvas`; rows are divided by `line`; a row's hover is `primary-soft`.
- Headings are in sentence case, on the type scale above.

### Cards (paper)
Anything the user reads figures off or types into sits on paper: customer cards, tables, forms, the totals panel, dialogs and toasts. Paper is a `white` surface with a 1px `line` border, `rounded-xl` and `shadow-card`.

- Customer card: an initials avatar (`primary-soft` with `primary-hover` text and a `line` edge); the name, as the link to the customer's profile; the customer's state as a caption; a definition list of contact, phone and email, with `muted` labels and values that truncate with an ellipsis; and a footer row under a `line` divider with a quiet Edit and a quiet Delete.
- Customer grid: 2 columns below `lg`, 3 at `lg`, 4 at `xl`, with 16px gaps (`gap-4`).
- Invoice form: its sections share one paper card and are divided by `line`; the totals panel sits beside it on its own paper and stays in view (sticky); below `lg` the two stack.

### Glass
Glass is used in two places only:
- the navigation bar, in dark glass (`glass-dark`, white text);
- each page's header panel, in light glass (`glass`), with `rounded-2xl`, a `glass-edge` border, an inset top highlight (white at 70%) and `shadow-card`; only `ink` and `muted` text, and a quiet delete's `danger` text, sit on it. Buttons may sit on it: their text is on their own fill, so the button rows of the Contrast table apply, and a `primary` fill's edge against light glass is 3.83:1 at its worst case.

Both blur what is behind them (`backdrop-blur-lg`). Behind them, at the top of the page, is a decorative molten backdrop of blurred `primary`, `primary-hover` and `primary-soft` shapes that fades into `canvas`; it is hidden from assistive technology (`aria-hidden`).

Never glass: cards, tables, forms, dialogs, toasts and the invoice PDF, which has to print. When the browser doesn't support `backdrop-filter`, or the user asks for reduced transparency, glass uses its solid fallback (see Contrast).

### Shared parts
- Buttons:
  - Primary: `primary` fill, white text, `primary-hover` on hover. One primary action per view.
  - Secondary: white, a `line` edge, `ink` text.
  - Danger: `danger` fill, white text; only in a confirming dialog. The delete dialog's button starts outlined (white, a `danger` edge and text) and fills as it is held or armed (see "Interaction patterns").
  - Quiet: no fill, `muted` text, `primary-soft` on hover; a quiet delete is `danger` text on `danger-soft` on hover.
  - Small size for table rows and cards (`text-sm`). Disabled is half opacity. A target is at least 24×24px.
- Fields: the label sits above, in the Label role, or in an outlined field's notch (MUI's `TextField`, as on `/business` and the customer forms). A text field or select has a `field-border` edge on white; its focus is a 2px `primary` outline. A read-only field has a `canvas` fill, still sits on paper with its `field-border` edge against white, and its label or a lock icon says it can't be edited. A money field is right-aligned and `tabular-nums`. State is never by color alone:
  - Valid: a `primary` edge, a check icon and words.
  - Invalid: a `danger` edge with `aria-invalid`, an icon, and a message tied to the field with `aria-describedby`.
  - A switch is MUI's, `primary` when on.
- Tables: as in "Finance theme on screen". An expandable row has a labelled toggle with `aria-expanded`. An icon-only action carries an accessible name. The current page in the pagination is a `primary` fill with white text in `font-semibold`, marked with `aria-current="page"`. An invoice of a deleted customer carries a "Deleted customer" tag (`text-xs`, `muted`, a `line` edge, `rounded-full`).
- Empty: an icon, a title, one sentence on what to do next, and one action.
- Loading: a skeleton in `line` that keeps the shape of what will load; static under reduced motion; announced with `role="status"`.
- Failed: what happened, what to do, and a "Try again" button.
- Dialog: a MUI `Dialog` (`ConfirmDeleteDialog` for deletes) on paper, over a scrim (`ink` at 40%). The title names the item; the body states the consequence; Cancel is secondary, first and focused, and the danger button names the action.
- Toast: on paper, with a left accent bar in `primary` (success) or `danger` (failure), an icon, and the finished action named.

## Voice
Plain and direct, in sentence case.
- A button names the action as a verb and its object: "Create customer", "Delete customer".
- A message says what happened and what to do next. It doesn't blame the user and uses no technical terms.
- A toast names the finished action: "Customer created".
- Each screen's copy is revised to this voice in its own Epic 4 phase (4.2 to 4.6); the "Screens" section below keeps the wording decided so far until then.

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

Notes (phase 4.3, #207):
- Header panel: "Customers" and, once they are loaded, "<n> customers. Pick one to see their details and invoices."; the actions are "Create customer" (secondary), "Generate invoice" (primary) and a quiet "See all invoices", a plain in-page anchor to the invoices section.
- Customer cards: the initials avatar only, never the stored picture; 20 to a page with MUI pagination under the grid. A card's accessible name is the company name (the link to its profile); "Edit" and "Delete" carry the company name in their accessible names.
- Customers, empty: "No customers yet", "Add your first customer to start writing invoices for them.", and "Create customer". Failed: "Customers didn't load", "The server didn't answer. Check that it's running, then try again.", and "Try again".
- Invoices section: "All invoices", always open, below the cards. Its table has Invoice #, Customer (with the "Deleted customer" tag), Date of service, Subtotal, Tax and Final price, with a row's actions "Preview", "Download PDF #<n>" and "Delete invoice #<n>" (the last two icon-only) and a "Details" toggle that opens the job description and the stored line items. The row opens and closes with a 200ms height ease and a turning chevron (at once under reduced motion); the toggle keeps `aria-expanded`, and while the row is closed its content is `inert`.
- Search (Home only; the profile's table has none): at the right end of the filter bar, after the list note (which grows leftward), a slot 16rem wide holds a magnifier button, "Search invoices" (`aria-expanded`, `aria-controls`). It opens a field leftward inside the slot, so nothing else in the bar moves: placeholder "Invoice # or customer", label "Search invoices by number or customer", and a "Clear search" button that fades in once the field is open. Focus goes into the field; while it is closed, the field and the clear button are `inert`. It matches an invoice number (with or without "#"; digits match the start of the number) or part of the customer's name, ignoring case, together with Month and the switch, and marks the matched text with `<mark>` (`primary-soft` fill, a 1px `primary` ring, `ink` text). The list note counts the result and stays a live region. Escape clears the field, and when it is empty closes it and returns focus to the magnifier; leaving an empty field closes it. No match: "No invoices match "<text>"", "Check the spelling, or search by invoice number.", and "Clear search", which clears only the search. The width eases over 200ms (the text fades in after 80ms and the clear button after 150ms; on closing they fade first); under reduced motion it opens at once.
- Filters: "Month" lists "All months" and each month and year the list has invoices in ("December 2026"), newest first; the switch "Only deleted customers". While the customers are not loaded, no invoice is tagged and the switch is off and disabled. The list note is the count ("8 invoices", "3 of 8 invoices" when filtered) and "Newest first".
- Invoices, empty: "No invoices yet", "Generate an invoice for a job, and it will be listed here.", and "Generate invoice". Filtered empty: "No invoices in December 2026 for deleted customers" (or the variant for one filter), "Change the filters above to see more.", and "Show all invoices". Failed: "Invoices didn't load", with the customers' sentence and "Try again".
- Delete invoice: "Delete invoice #<n>?", "This can't be undone.", Cancel and "Delete invoice"; the toast is "Invoice deleted". Delete customer: "Delete <name>?", "Their invoices stay in the list under "deleted customers". This can't be undone.", Cancel and "Delete customer"; the toast is "Customer deleted".

### Create customer (`/create`)
Purpose: add a customer: company, contact, phone, email and address

Notes (phase 4.4, #208):
- Header panel: "New customer" and "Add a customer's details. Only the company name and phone are required."; the form is one paper card with two always-open sections, "Contact" (Company name, Phone, Email, Contact name) and "Address" (Street, City, State, ZIP code), and one primary button, "Create customer", disabled while the save runs. There is no image field: a new customer stores no picture.
- Fields are MUI outlined text fields with the label in the notch; required ones say "(required)" in the label. The checks are the server's (`validateCustomerData`): company name and phone are required; email, state and ZIP are optional but checked when filled. State is capitalised as it is typed. A valid phone is shown as "(555) 123-4567" once the field is left.
- A field shows its state once it was left, or once a save was tried. Invalid: a `danger` edge, `aria-invalid`, an icon and a message tied to the field: "Enter the company name", "Use letters, numbers and & . , ( ) -, up to 100 characters", "Enter a 10-digit phone number", "Enter a 10-digit phone number, like 555-123-4567", "Enter an email like name@example.com, up to 150 characters", "2 letters, like TX", "5 digits, like 78702 or 78702-1234". Valid (only on a checked field that holds a value): a `primary` edge, a check icon and "Looks good". An empty optional field stays plain; State and ZIP show their format as a quiet hint until the field shows its state.
- A save with errors posts nothing. The toast is "Customer created", then Home. A duplicate phone shows the server's message as a toast ("A customer with this phone number already exists") and the form keeps its values.

### Edit customer (`/edit/:id`)
Purpose: change a customer's details

Notes (phase 4.4, #208):
- The same form as Create (fields, checks, states and messages), prefilled; the primary button is "Save changes". Prefilled fields stay plain until they are left or a save is tried. Header panel: "Edit <company name>" and "Change this customer's details. Invoices you already made keep the details they were made with."
- A save sends the eight form fields and no `image`, so a stored picture is left as it is; the toast is "Customer updated", then Home.
- Loading: a skeleton of the header and the form, announced as "Loading customer details". A 404 or 400 (a missing or malformed id): "Customer not found", "This customer may have been deleted. Go back to your customers.", and "Go to customers". Any other failure: "Customer details didn't load", "The server didn't answer. Check that it's running, then try again.", and "Try again".

### Invoice (`/invoice`)
Purpose: build an invoice: pick the customer, the date of service and the line items; the tax follows the customer's state

Answers:
- What does this job cost, with tax?

Notes (phase 4.5, #209):
- Layout: a header panel ("Generate invoice", "Pick the customer, the date of service and the line items. The tax follows the customer's state.", and a secondary "Cancel" to Home). Under it, one paper card with three always-open sections divided by `line` ("Customer", "Job", "Line items"), and the totals panel on its own paper: sticky beside the card at `lg`, stacked below it under `lg`. The one primary action, "Generate PDF", sits in the totals panel.
- Customer: a searchable MUI `Autocomplete` labelled "Company" (type part of the name; arrow keys and Enter pick). Clearing it drops the customer, the rate and the totals. Once a customer is picked, the bill-to summary shows the company (bold), contact, phone, email and the full address, and a quiet "Edit customer" link goes to that customer's edit page.
- Job: "Date of service" (an `MM/DD/YYYY` picker whose edge is `field-border`, like the other fields; "Enter a real date as MM/DD/YYYY") and "Invoice number".
- Invoice number: shown on the field, never as a toast. Blank ("Enter an invoice number") and a number already used ("Invoice #<n> already exists. Use another number.") are errors: a `danger` edge, an icon, `aria-invalid` and the message tied by `aria-describedby`. A gap ("This skips numbers after #<newest>. You can still use it.") or a lower number ("This is lower than the last invoice, #<newest>. You can still use it.") is a quiet warning line with an icon, with no `aria-invalid`: the number stays usable. A number that passes shows a `primary` edge, a check icon and "Looks good". When an invoice exists and no error is shown, "Last invoice #<newest>" sits under the field (the newest invoice created, not the highest number). The field block keeps one height whatever the state: the message line always keeps two lines' height, which fits the longest message wrapped in the two-column layout, and when an invoice exists the hint line is always rendered, hidden during an error. Nothing below it moves. Nothing is prefilled. The number the form was opened with from "Edit invoice" is never flagged.
- Line items: an exclusive toggle, "Line items" | "One description", whose colors are the `MuiToggleButton` override in `theme.js` and whose selected segment carries a check icon (choosing the selected one changes nothing; the table keeps its rows while hidden). The table has the headers "Item", "Qty / hrs", "Each" and "Line total", rows divided by `line`, right-aligned `tabular-nums` figures, and "Add a line" and "Remove last line" (disabled at one row; it removes only the last). A row slides in (its height grows over 220ms as it fades in and moves down 8px) and its Item field takes focus; a removed row leaves the figures at the press (the subtotal, the validation and the disabled state update at once) while a copy of it slides out. Under reduced motion rows come and go at once. "One description" shows "Job description" and an "Amount" field ("Enter an amount like 19.99"); $0 is accepted, empty is refused.
- Totals panel: "Totals", "Subtotal", "Tax, <ST> at <rate>%" ("Tax" until a rate arrives), and "Total" in `text-3xl font-bold` under a 2px `ink` rule, with "—" until the server's figures arrive (the tax and the total roll their digits like odometer reels when the figures arrive: the first figure rolls every digit, later ones only the digits that changed from the last figure shown (the brief "—" while the server answers an edit doesn't count), or all of them when the length changes, stopping left to right over about 0.6s to 1.2s; the subtotal doesn't roll, screen readers get the plain figure, and under reduced motion the text changes at once), and the note "The tax and the total are worked out by the server from the customer's state."
- A Generate PDF with a problem posts nothing: the toast is "Check the date, the invoice number and the amounts" (or "Pick a company to get the tax and total" or "The total isn't ready yet"), and every field shows its state, as on the customer form; a table with no valid line says "Add a line with an item, a quantity and a price".

### Invoice preview (`/pdfPage`)
Purpose: check the invoice, save it, and download it as a PDF, or go back to change it

Answers:
- Does this invoice look right before I save it or send it?

Notes (phase 4.6, #210):
- Header panel: the title "Invoice #<n>", a caption "<customer>, <MM/DD/YYYY>", and the actions as MUI buttons that wrap and never stretch. For an unsaved invoice (the router state carries the customer, and no save has succeeded) "Save invoice" is the primary action, and "Edit invoice" and "Download PDF" are secondary. Once the invoice is stored, whether it was opened from a list or has just been saved, "Save invoice" isn't rendered and "Download PDF" is primary. "Save invoice" reads "Saving…" and is disabled while its request runs. When the save succeeds the toast shows at once and the button becomes a `primary` circle with a check drawn in and a 2px `primary` ring at a 5px offset (named "Invoice saved", `aria-disabled`, a click does nothing); about 1s later it pops away, "Download PDF" becomes primary and keyboard focus moves to it. Under reduced motion the button goes at once and the focus moves the same way. A failed save keeps the button.
- Toasts: "Invoice saved"; for a missing detail "Some of the invoice's details are missing. Edit the invoice and try again."; an answer from the API is shown as it is; "The PDF couldn't be made. Try again." when a download fails.
- Preview: on one paper card, full width and 880px high, in an iframe titled "Preview of invoice #<n>". While the PDF is made, a skeleton of one page in `line` (`role="status"`, "Loading the invoice preview", pulsing only when motion is allowed) stands in, and the PDF fades in over it. Saving does not make the PDF again.
- Failed: "The preview didn't load", "The PDF couldn't be made from this invoice. Try again, or edit the invoice.", and "Try again", which makes the PDF again. When the business profile couldn't be read, the paper card shows "Your business details couldn't be loaded. Reload the page and try again." (`role="alert"`) in place of the preview, and no PDF is made.
- No invoice (the page was reached with nothing in its router state, such as after an expired session): only a paper card with the empty state: "No invoice to preview", "Open an invoice from your list, or generate a new one.", and "Generate invoice", which opens `/invoice`.

### Customer profile (`/profilePage/:id`)
Purpose: one customer's details and their invoices

Answers:
- What have I billed this customer?

Notes (phase 4.3, #207):
- Header panel: the initials avatar, the customer's name as the title, the city and state as a caption, "Edit customer" (secondary) and "Delete customer" (quiet delete; its dialog and toast are Home's, then it goes to Home). Under it, a paper card of details: contact, phone, email and the address.
- Invoices: "Invoices", the same table as Home without its Customer column and "Only deleted customers" switch, with the same empty, loading and failed states.
- Customer not found (a 404, or a 400 for a malformed id): "Customer not found", "This customer may have been deleted. Go back to your customers.", and "Go to customers". Any other failure: "Customer details didn't load", "The server didn't answer. Check that it's running, then try again.", and "Try again".

### Business (`/business`)
Purpose: the user's business profile: name, phone, email, address, the payment methods they accept and the layout of their invoice PDF; the invoice PDF prints it

Answers:
- Who do my invoices say they're from?

Notes:
- The title and the navigation link show the saved business name, or "Add your business" with none; the link carries a building icon, and below the `sm` width only the icon shows.
- Business name and phone are required; the rest is optional, and the PDF leaves out a line whose field is empty. Payment methods are checkboxes from a fixed list.
- Invoice layout (phase 4.6, #210): a fieldset after the payment methods, legend "Invoice layout", help "Every invoice PDF uses it, including ones you download again.", and three cards in one row, which are one MUI radio group: "Letterhead" ("Your name on top, over a green rule."), "Side column" ("Invoice and customer details in a tinted column.") and "Emerald band" ("Your name in white on a green band."). A card is a drawn thumbnail (inline SVG in the tokens, `aria-hidden`), a radio with the name, and the line; the whole card is the radio's label. A card has a `field-border` edge; the selected one has a `primary` edge, a `primary-soft` fill and the checked radio, so it is never told apart by color alone. The arrow keys move the choice, and keyboard focus is the 2px `ink` ring on the radio. It is saved with the rest of the profile and is the only place the layout is chosen.
- A new user lands here once after their first sign-in, with a welcome notice and "Skip for now" beside "Save and continue"; both go to Home.

### Not found (any unknown path)
Purpose: tell a visitor that no page lives at the address they typed or followed; open to a signed-out visitor too

Notes:
- Copy: "Page not found", "There's no page at this address. Check the link, or go to your home page.", and one "Go to home" button, which opens Home (or Sign in when no one is signed in).
- It is the sign-in card's layout; the API's own "Route not found" answer is separate and never shown here.

## The invoice PDF
The one thing a business's own customers see. It is made in the browser from the invoice and the user's business profile (`FRONTEND/src/pdf/`), for the preview and for the downloads in the invoice tables.

Layouts: the profile's `invoiceLayout` picks one, on the Business page only, and every PDF uses it, including a PDF of an older invoice downloaded again; no profile, or no saved choice, is Letterhead.
- Letterhead: the business's name leads, over one `primary` rule; "Invoice #<n>" and the date sit on the right of it.
- Side column: a tinted (`canvas`) column holds the invoice number, the date, "Bill to" and the payment methods; the business, the work and the money take the rest.
- Emerald band: the business's name in white on a full-width `primary` band, with the invoice number and the date on its right.

Common to all three:
- Paper is US Letter, white, with no glass and no logo. Text is the built-in Helvetica: 10pt body, 9pt column headings, the business's name at 20pt (18pt in Side column) and the invoice number at 14pt.
- The palette is a hex copy of the tokens (`primary`, `ink`, `muted`, `line`, `canvas`, `primary-soft`) in `pdfStyles.js`, because the renderer can't read CSS variables. It reads well in black and white: nothing is told apart by color alone.
- Wording: "Bill to", "Job description", "Description", "Quantity", "Price", "Item total", "Subtotal", "Tax (<rate>%)" ("Tax" when the invoice has no rate), "Total", "Payment methods accepted" and "Thank you for your business."
- A line whose field is empty is left out, and so is a block with nothing to show: with no business profile there is no business block and no payment methods; a customer with no address has no address lines. A missing amount is a dash. Nothing prints "undefined".
- Page breaks: the column headings repeat on each page, a row is never split across pages (except one whose description is over 800 characters, which would otherwise be cut off), and the totals stay together. An invoice of two or more pages prints "Invoice #<n>, page x of y" at the foot of each page; a one-page invoice prints none. Side column repeats the invoice number, the date and the customer's name in its column from page 2.
- Long words: automatic hyphenation is off for words up to 15 characters, and an email is cut after "@", "." or "-", so no false hyphen appears.

## Interaction patterns
- Confirmations: `ConfirmDeleteDialog` (`FRONTEND/src/components/ConfirmDeleteDialog.jsx`), a MUI `Dialog` with `role="alertdialog"`, before a customer or an invoice is deleted (Home's cards, the profile, and both invoice tables). Paper over an `ink` 40% scrim; Cancel is secondary and comes first in the markup and the tab order, with focus on it; Escape, Cancel and the scrim delete nothing. The danger button is outlined until it is used, and deletes on a 1s hold or two presses:
  - Hold (pointer, Space or Enter): a `danger` fill with white text sweeps across the button over 1s, then the delete runs. Letting go early drains the fill over 250ms and deletes nothing; the hint says "Keep holding to delete. Nothing was deleted."
  - Press twice: a quick press (under 250ms), or a click that no pointer or key press started (a screen reader's activation), arms the button: it turns solid, reads "Press again to delete" and the hint says "Press again within 4 seconds to delete."; a second press deletes. After 4s it goes back to "Hold to delete, or press twice."
  - The hint is a polite live region, tied to the button by `aria-describedby`. Under reduced motion the button is solid and one press deletes, with no hint
- Switch squash: while a MUI switch is pressed its thumb stretches, and eases back when it is released (set once in `FRONTEND/src/theme.js`, so every switch has it). It does nothing under `prefers-reduced-motion`
- Skeleton fade-in: loaded content fades in over the skeleton that stood in its place (`FadeIn` in `FRONTEND/src/components/ListState.jsx`, with the empty and failed states). Skeletons pulse, and neither the pulse nor the fade runs under `prefers-reduced-motion`
- Motion: a state change that moves is eased over 200 to 220ms (a 1s hold and the odometer's 0.6s to 1.2s roll are the longer ones). CSS transitions and keyframes carry it, behind Tailwind's `motion-safe:` or a `prefers-reduced-motion: no-preference` block; MUI `Collapse` does the height changes. A sequence that has to be timed in code (the delete hold, the saved check) reads `useMediaQuery("(prefers-reduced-motion: reduce)")`. Under reduced motion nothing moves and the outcomes and focus moves are the same
- Feedback: react-toastify toasts for success and failure
- Keyboard focus: every MUI button, pagination item and switch shows a 2px `ink` ring with a 2px offset (white inside the dark navigation bar); the rule is in `FRONTEND/src/index.css`. Every link and button in the navigation bar has a 2px white ring with a 2px offset (`focus-visible:outline-white` on the links, the same `index.css` rule on MUI's Sign out button)
- Navigation: the logo and the "InvoiceMe" wordmark are one link to Home, named "InvoiceMe, home". While signed in the bar also has "Customers" and "New invoice", and the link of the current page carries `aria-current="page"` and an underline
- Account: while signed in, the navigation bar shows the signed-in name and a "Sign out" button

## Design system
Lives in: Tailwind utility classes in the JSX, and `FRONTEND/src/index.css` for the few custom classes. Components come from MUI (`@mui/material`, `@mui/x-date-pickers`), with FontAwesome icons. The six color tokens and the surface tokens live in the `@theme` block of `FRONTEND/src/index.css`, the one place a color is defined. MUI reads them through `FRONTEND/src/theme.js`, whose palette points at those CSS variables and whose component defaults are the button kinds below (primary is `contained`, secondary `outlined`, danger `contained` with `color="error"`, quiet `text`); a MUI button takes its kind from `variant` and `color`, with no color classes. Paper, light glass and dark glass are Tailwind utilities in `index.css`, `paper`, `glass-panel` and `glass-nav` (the navigation bar's); use them rather than repeating their classes. The molten backdrop is the `PageBackdrop` component, rendered once in `App.jsx`. New screens use the tokens, and Tailwind's default steps, preferring the roles above. Existing pages keep their current classes until Epic 4 restyles them.

Rules:
- New screens and components take their components from MUI (ADR-011).
- New screens and components take their colors from these tokens (the six and the surface tokens), plus `white` for paper and for text on `primary`, `primary-hover`, `danger` and dark glass. A color outside them is raised with the owner first.

## Review questions
Before approving an interface change, ask:
- Can a small-business owner finish the task without instructions?
- Does it look and feel like a financial tool?
- Does it use the same confirmation and feedback patterns as the other screens?
