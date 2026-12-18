/**
 * Application Constants
 * API v1.0+
 */

// State Tax Rates (base state sales tax rates as of 2026; local taxes may apply separately)
const STATE_TAX_RATES = {
  AL: 4,
  AK: 0,
  AZ: 5.6,
  AR: 6.5,
  CA: 7.25,
  CO: 2.9,
  CT: 6.35,
  DE: 0,
  FL: 6,
  GA: 4,
  HI: 4,
  ID: 6,
  IL: 6.25,
  IN: 7,
  IA: 6,
  KS: 6.5,
  KY: 6,
  LA: 5,
  ME: 5.5,
  MD: 6,
  MA: 6.25,
  MI: 6,
  MN: 6.875,
  MS: 7,
  MO: 4.225,
  MT: 0,
  NE: 5.5,
  NV: 6.85,
  NH: 0,
  NJ: 6.625,
  NM: 4.875,
  NY: 4,
  NC: 4.75,
  ND: 5,
  OH: 5.75,
  OK: 4.5,
  OR: 0,
  PA: 6,
  RI: 7,
  SC: 6,
  SD: 4.2,
  TN: 7,
  TX: 6.25,
  UT: 6.1,
  VT: 6,
  VA: 5.3,
  WA: 6.5,
  WV: 6,
  WI: 5,
  WY: 4,
};

// The payment methods a business can list on its invoices, in the order the screen and the PDF show them (v2.4)
const PAYMENT_METHODS = [
  "Cash",
  "Check",
  "Credit card",
  "Debit card",
  "Bank transfer",
  "Zelle",
  "Venmo",
  "PayPal",
];

// The layouts an invoice PDF can use, the default first (v2.6). The business profile stores one; the frontend mirrors the list.
const INVOICE_LAYOUTS = ["letterhead", "side-column", "emerald-band"];

// API Response Messages
const RESPONSE_MESSAGES = {
  // Success Messages
  CUSTOMER_CREATED: "Customer created successfully",
  CUSTOMER_UPDATED: "Customer updated successfully",
  CUSTOMER_DELETED: "Customer deleted successfully",
  INVOICE_CREATED: "Invoice created successfully",
  INVOICE_DELETED: "Invoice deleted successfully",
  BUSINESS_SAVED: "Business details saved.",

  // Error Messages
  CUSTOMER_NOT_FOUND: "Customer not found",
  INVOICE_NOT_FOUND: "Invoice not found",
  ROUTE_NOT_FOUND: "Route not found",
  INVALID_REQUEST: "Invalid request data",
  INVALID_ID: "Invalid id format",
  CUSTOMER_ID_INVALID: "A valid customer id is required",
  INVALID_DATE_OF_SERVICE: "Date of service must be a real date in YYYY-MM-DD format",
  INVOICE_NUMBER_REQUIRED: "Invoice number is required",
  INVOICE_LAYOUT_INVALID: "Invalid invoice layout",
  STATE_REQUIRED: "State is required",
  STATE_INVALID: "State must be a valid state code",
  STATE_PARAMETER_REQUIRED: "State parameter is required",
  INVALID_STATE_CODE: "Invalid state code",
  LINE_ITEMS_INVALID: "Line items must be a list",
  LINE_ITEM_DESCRIPTION_REQUIRED: "Each line item needs a description",
  LINE_ITEM_QUANTITY_INVALID: "Each line item quantity must be more than 0, with at most 2 decimals",
  LINE_ITEM_PRICE_INVALID: "Each line item price must be a whole number of cents, 0 or more",
  SUBTOTAL_REQUIRED: "Subtotal is required when there are no line items",
  SUBTOTAL_CENTS_REQUIRED: "Subtotal is required",
  SUBTOTAL_INVALID: "Subtotal must be a whole number of cents, 0 or more",
  TAX_RATE_REQUIRED: "Tax rate is required",
  TAX_RATE_INVALID: "Tax rate must be a number from 0 to 100, with at most 3 decimals",
  AMOUNT_TOO_LARGE: "Amount is too large",
  ORIGIN_NOT_ALLOWED: "Origin not allowed",
  DUPLICATE_RECORD: "A record with this value already exists",
  SERVER_ERROR: "An error occurred while processing your request",
  DUPLICATE_CUSTOMER: "A customer with this phone number already exists",
  SIGN_IN_REQUIRED: "Sign-in required",
};

// Pagination
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
};

module.exports = {
  STATE_TAX_RATES,
  PAYMENT_METHODS,
  INVOICE_LAYOUTS,
  RESPONSE_MESSAGES,
  PAGINATION,
};
