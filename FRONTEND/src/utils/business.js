/**
 * Business profile rules
 * The client's checks follow the server's validateBusinessData in NODEAPI/utils/validators.js (ADR-003):
 * the same patterns, the same required and optional fields, the same payment-method list and invoice layouts. A value is
 * checked as typed (not trimmed), because the server checks it as sent. Keep the two in step.
 */

import { isValidPhoneNumber, formatPhoneNumber } from "./phone";

// NODEAPI/utils/constants.js (PAYMENT_METHODS): the labels, in the order the screen and the PDF show them
export const PAYMENT_METHODS = [
  "Cash",
  "Check",
  "Credit card",
  "Debit card",
  "Bank transfer",
  "Zelle",
  "Venmo",
  "PayPal",
];

// NODEAPI/utils/constants.js (INVOICE_LAYOUTS): the PDF layouts, the default first, with the name and line the Business page shows
export const INVOICE_LAYOUTS = [
  { value: "letterhead", name: "Letterhead", line: "Your name on top, over a green rule." },
  { value: "side-column", name: "Side column", line: "Invoice and customer details in a tinted column." },
  { value: "emerald-band", name: "Emerald band", line: "Your name in white on a green band." },
];

const DEFAULT_INVOICE_LAYOUT = INVOICE_LAYOUTS[0].value;

// NODEAPI/utils/validators.js (VALIDATION_PATTERNS); customers.js shares them, as the customer rules are the same
export const NAME_PATTERN = /^[a-zA-Z0-9\s\-&.,()]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ZIP_PATTERN = /^\d{5}(-\d{4})?$/;
export const STATE_PATTERN = /^[A-Z]{2}$/;

export const STATE_HINT = "2 letters, like TX";
export const ZIP_HINT = "5 digits, like 78702 or 78702-1234";

export const EMPTY_BUSINESS_VALUES = {
  businessName: "",
  phoneNumber: "",
  email: "",
  streetAddress: "",
  cityAddress: "",
  stateAddress: "",
  zipAddress: "",
  paymentMethods: [],
  invoiceLayout: DEFAULT_INVOICE_LAYOUT,
};

// The form's values for a saved profile (or for none): the phone is shown formatted
export const valuesFromProfile = (profile) =>
  profile
    ? {
        businessName: profile.businessName ?? "",
        phoneNumber: formatPhoneNumber(profile.phoneNumber ?? ""),
        email: profile.email ?? "",
        streetAddress: profile.streetAddress ?? "",
        cityAddress: profile.cityAddress ?? "",
        stateAddress: profile.stateAddress ?? "",
        zipAddress: profile.zipAddress ?? "",
        paymentMethods: Array.isArray(profile.paymentMethods) ? profile.paymentMethods : [],
        invoiceLayout: INVOICE_LAYOUTS.some((layout) => layout.value === profile.invoiceLayout) ? profile.invoiceLayout : DEFAULT_INVOICE_LAYOUT,
      }
    : EMPTY_BUSINESS_VALUES;

// A message for each field the server would refuse; an empty object means the server accepts the values.
// Street, city, the payment methods and the invoice layout have no rule the form can break: they are picked from lists.
export const validateBusinessValues = (values) => {
  const errors = {};
  const { businessName, phoneNumber, email, stateAddress, zipAddress } = values;

  if (!businessName) {
    errors.businessName = "Enter your business name";
  } else if (businessName.trim().length === 0 || businessName.length > 100 || !NAME_PATTERN.test(businessName)) {
    errors.businessName = "Use letters, numbers and & . , ( ) -, up to 100 characters";
  }

  if (!phoneNumber) {
    errors.phoneNumber = "Enter a 10-digit phone number";
  } else if (!isValidPhoneNumber(phoneNumber)) {
    errors.phoneNumber = "Enter a 10-digit phone number, like 555-123-4567";
  }

  if (email && (email.length > 150 || !EMAIL_PATTERN.test(email))) {
    errors.email = "Enter an email like name@example.com, up to 150 characters";
  }

  if (stateAddress && !STATE_PATTERN.test(stateAddress)) {
    errors.stateAddress = STATE_HINT;
  }

  if (zipAddress && !ZIP_PATTERN.test(zipAddress)) {
    errors.zipAddress = ZIP_HINT;
  }

  return errors;
};
