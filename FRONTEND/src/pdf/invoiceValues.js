/**
 * The values the invoice PDF prints: the invoice made into one plain shape, and the text built from it.
 * Nothing here computes a figure (ADR-004): the amounts are the server's, and a missing one prints as a dash.
 */

import { PAYMENT_METHODS } from "../utils/business";

const text = (value) => (typeof value === "string" ? value : "");
const orNothing = (value) => (value === undefined || value === null ? "" : String(value));

// A tax rate as a number, or null when there is none (an old invoice, a rate sent as text that isn't one)
const rateOf = (value) => {
  const rate = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return Number.isFinite(rate) ? rate : null;
};

// One line item as the PDF prints it; a missing quantity is a dash like a missing amount
const lineOf = (row) => ({
  description: text(row?.description),
  quantity: Number.isFinite(row?.quantity) ? row.quantity : "—",
  unitPriceCents: row?.unitPriceCents,
  lineTotalCents: row?.lineTotalCents,
});

/**
 * An invoice as the router state carries it (a new one, with `customerInfo`) or as the API stores it
 * (flat customer fields). The customer's fields come from `customerInfo` when it has them, else from the
 * invoice itself, as the PDF always did. Text fields are always strings and `lineItems` is always a list:
 * an invoice stored before cents has none.
 */
export const normalizeInvoice = (invoice) => {
  const source = invoice ?? {};
  const info = source.customerInfo ?? {};
  const customer = (field) => text(info[field]) || text(source[field]);
  return {
    companyName: customer("companyName"),
    companyEmail: customer("companyEmail"),
    phoneNumber: customer("phoneNumber"),
    streetAddress: customer("streetAddress"),
    cityAddress: customer("cityAddress"),
    stateAddress: customer("stateAddress"),
    zipAddress: customer("zipAddress"),
    invoiceNumber: orNothing(source.invoiceNumber),
    dateOfService: text(source.dateOfService),
    jobDescription: text(source.jobDescription),
    lineItems: Array.isArray(source.lineItems) ? source.lineItems.map(lineOf) : [],
    subtotalCents: source.subtotalCents,
    taxRate: rateOf(source.taxRate),
    taxCents: source.taxCents,
    finalPriceCents: source.finalPriceCents,
  };
};

const join = (parts, by) => parts.filter(Boolean).join(by);

// "street" and "city, ST ZIP" as lines, each left out when it has nothing in it
export const addressLines = (street, city, state, zip) =>
  [street, join([city, join([state, zip], " ")], ", ")].filter(Boolean);

export const businessAddress = (business) =>
  join(addressLines(business.streetAddress, business.cityAddress, business.stateAddress, business.zipAddress), ", ");

// The profile's payment methods in the list's order (none without a profile)
export const methods = (business) => (business ? PAYMENT_METHODS.filter((m) => business.paymentMethods?.includes(m)) : []);

// The tax line's label: with the rate when there is one
export const taxLabel = (rate) => (rate === null ? "Tax" : `Tax (${rate}%)`);

// A word too long for its column (an email has no spaces) as lines of at most max characters, cut after "@", "." or "-" where it can
export const cutLines = (value, max) => {
  const lines = [];
  let rest = value;
  while (rest.length > max) {
    const at = Math.max(...["@", ".", "-"].map((mark) => rest.lastIndexOf(mark, max - 1))) + 1;
    const cut = at > max / 3 ? at : max;
    lines.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...lines, rest];
};
