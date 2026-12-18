---
paths:
  - "FRONTEND/src/**"
---

# Frontend essentials

The full guidelines, screen by screen, are in `Harness_Config/Context/UI_Guidelines.md`; read the section for the screen you're changing. For a UX review, use the `ux-design` skill.

- **Identity:** intuitive (a small-business owner finishes a task without instructions) and finance-like: the look and palette of a financial tool.
- **Components:** interactive controls come from MUI and toasts from `react-toastify`; tables, skeletons and tags are Tailwind on plain HTML (ADR-011).
- **State:** components change what the page shows through React state, never by reading or changing the DOM (`document.getElementById`, `querySelector`, `classList`). Field validity and its styling are state: an invalid field through MUI's `error` and `helperText`, a valid field's edge through a state-driven `className`. Mounting on `#root` in `main.jsx` is the one exception (ADR-009).
- **API calls:** every URL comes from `API_ENDPOINTS` in `src/config/apiConfig.js`; pages and components never write an API URL as a string (ADR-002).
- **API calls, token:** API calls use the global `axios`, so the auth interceptors add the token; never `fetch` or `axios.create()` (ADR-014).
- **Money:** the tax rate, the tax and the final price come from `/api/v2/tax/rate` and `/api/v2/tax/calculate`; only the displayed line totals and subtotal are derived here (ADR-004).
- **Invoice data:** an invoice shows its own stored copy of the customer's fields, never re-read by `customerId`. The PDF prints the user's business profile as it is now, read live (invoices keep no copy), and with no profile it prints no placeholder text (ADR-008, ADR-015).
- **Validation:** client checks accept and reject exactly what `NODEAPI/utils/validators.js` does (ADR-003).
- **Look:** anything the user reads figures off or types into (cards, tables, forms, the totals panel, dialogs, toasts) sits on paper: `white`, a 1px `line` border, `rounded-xl`, `shadow-card`. Glass is only the navigation bar and each page's header panel, never under `primary` text, and never on cards, tables, forms, dialogs, toasts or the PDF. Windows are 768px and wider; there is no phone layout. Details and measured contrast are in `UI_Guidelines.md`.
- **Styles:** Tailwind default classes in the JSX, with the few custom classes in `src/index.css`. New screens and components take their colors from the six tokens in the `@theme` block of `src/index.css` (`primary`, `primary-hover`, `primary-soft`, `ink`, `muted`, `danger`, as in `bg-primary` or `text-muted`) and the surface tokens (`canvas`, `glass`, `glass-dark`, `glass-edge`, `line`, `field-border`, `danger-soft`, and the `shadow-card` shadow), plus `white` for paper and for text on `primary`, `primary-hover`, `danger` and dark glass; their sizes and spacing from Tailwind's default steps, preferring the roles `UI_Guidelines.md` names, and show money in tabular figures (`tabular-nums`). MUI components take the same colors from `src/theme.js` (its palette points at those CSS variables), so a MUI button takes its kind from `variant` and `color` and carries no color classes; a card is the `paper` utility, a page's header panel is `glass-panel` and the navigation bar is `glass-nav`. A color outside these, or a size Tailwind's defaults don't provide, is raised with the owner first. The invoice PDF's palette and styles are in `FRONTEND/src/pdf/pdfStyles.js`, as hex copies of the tokens, because the PDF renderer can't read CSS variables.
- **Patterns:** a MUI `Dialog` confirms before a customer or invoice is deleted: its danger button is held for 1s or pressed twice, and pressed once under reduced motion; react-toastify toasts report success and failure; nothing moves under `prefers-reduced-motion`.
- **Accessibility:** text contrast at least 4.5:1 (3:1 for large text), a field's edge at least 3:1, targets at least 24×24 CSS pixels, an accessible name on icon-only controls, and state never shown by color alone.
- **Environment:** a new `import.meta.env` variable starts with `VITE_` and is listed in `FRONTEND/.env.example` (ADR-007).
