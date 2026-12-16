/**
 * Customer list helpers and the customer form's rules
 * The API answers the customer list one page at a time. fetchAllCustomers walks every page and returns one array,
 * for the pages that need the whole list (the home page and the invoice picker). initialsOf is the avatar's letters.
 * validateCustomerValues follows the server's validateCustomerData in NODEAPI/utils/validators.js (ADR-003): the same
 * patterns, the same required and optional fields. A value is checked as typed (not trimmed), because the server
 * checks it as sent. Keep the two in step.
 */
import axios from "axios";
import API_ENDPOINTS from "../config/apiConfig";
import { isValidPhoneNumber, formatPhoneNumber } from "./phone";
import { NAME_PATTERN, EMAIL_PATTERN, ZIP_PATTERN, STATE_PATTERN, STATE_HINT, ZIP_HINT } from "./business";

// The server caps `limit` at PAGINATION.MAX_LIMIT (NODEAPI/utils/constants.js); keep the two in step.
const PAGE_SIZE = 100;

// Every customer, newest first, from all of the API's pages. Errors propagate to the caller.
export const fetchAllCustomers = async () => {
    const byId = new Map();
    let page = 1;
    let pages;
    do {
        const response = await axios.get(API_ENDPOINTS.CUSTOMERS.LIST, { params: { page, limit: PAGE_SIZE } });
        const body = response?.data;
        const batch = body?.data ?? body;
        // A malformed answer fails loudly: the callers show it as a toast, not an empty list that looks like no customers.
        if (!Array.isArray(batch)) throw new Error("The customer list could not be read");
        // A customer created while the pages are fetched shifts the later pages, so one can arrive twice.
        batch.forEach((customer) => {
            if (!byId.has(customer._id)) byId.set(customer._id, customer);
        });
        // An answer with no pagination block counts as the only page.
        pages = body?.pagination?.pages ?? 1;
        page += 1;
    } while (page <= pages);
    return [...byId.values()];
};

// The first letters of the first two words of a name: "Harbor View Dental" is "HV"
export const initialsOf = (name) =>
    String(name ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("");

export const EMPTY_CUSTOMER_VALUES = {
    companyName: "",
    phoneNumber: "",
    contactName: "",
    companyEmail: "",
    streetAddress: "",
    cityAddress: "",
    stateAddress: "",
    zipAddress: "",
};

// The form's values for a stored customer: the phone is shown formatted, a missing value is empty.
// The stored picture (image) is not a form field.
export const valuesFromCustomer = (customer) => ({
    companyName: customer?.companyName ?? "",
    phoneNumber: formatPhoneNumber(customer?.phoneNumber ?? ""),
    contactName: customer?.contactName ?? "",
    companyEmail: customer?.companyEmail ?? "",
    streetAddress: customer?.streetAddress ?? "",
    cityAddress: customer?.cityAddress ?? "",
    stateAddress: customer?.stateAddress ?? "",
    zipAddress: customer?.zipAddress ?? "",
});

// A message for each field the server would refuse; an empty object means the server accepts the values.
// Contact name, street and city have no rule.
export const validateCustomerValues = (values) => {
    const errors = {};
    const { companyName, phoneNumber, companyEmail, stateAddress, zipAddress } = values;

    if (!companyName) {
        errors.companyName = "Enter the company name";
    } else if (companyName.trim().length === 0 || companyName.length > 100 || !NAME_PATTERN.test(companyName)) {
        errors.companyName = "Use letters, numbers and & . , ( ) -, up to 100 characters";
    }

    if (!phoneNumber) {
        errors.phoneNumber = "Enter a 10-digit phone number";
    } else if (!isValidPhoneNumber(phoneNumber)) {
        errors.phoneNumber = "Enter a 10-digit phone number, like 555-123-4567";
    }

    if (companyEmail && (companyEmail.length > 150 || !EMAIL_PATTERN.test(companyEmail))) {
        errors.companyEmail = "Enter an email like name@example.com, up to 150 characters";
    }

    if (stateAddress && !STATE_PATTERN.test(stateAddress)) {
        errors.stateAddress = STATE_HINT;
    }

    if (zipAddress && !ZIP_PATTERN.test(zipAddress)) {
        errors.zipAddress = ZIP_HINT;
    }

    return errors;
};
