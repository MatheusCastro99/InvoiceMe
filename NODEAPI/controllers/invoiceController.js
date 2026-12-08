/**
 * Invoice Controller
 * Handles invoice generation and management. Every query is limited to the signed-in user's own
 * invoices: `ownerId` is `req.user.id` (ADR-015), never a request field.
 * API v1.0+ (v2.2: owner-scoped; v2.3: customerId)
 */

const asyncHandler = require("express-async-handler");
const InvoiceModel = require("../models/invoiceModel");
const CustomerModel = require("../models/customerModel");
const { NotFoundError } = require("../utils/errors");
const { RESPONSE_MESSAGES, STATE_TAX_RATES } = require("../utils/constants");
const { computeInvoiceTotals } = require("../utils/money");

/**
 * Get all invoices
 * @route GET /api/v2/invoices
 * @query {string} customerId - Optional, a valid id; only that customer's invoices (an unknown or foreign id matches none)
 * @returns {Array} List of the user's invoices, newest first
 */
const getInvoice = asyncHandler(async (req, res) => {
  // validateInvoiceQueryInput has already made customerId a plain 24-hex string, so it cannot be an object or an array here
  const filter = { ownerId: req.user.id };
  if (req.query.customerId !== undefined) {
    filter.customerId = req.query.customerId;
  }

  const invoices = await InvoiceModel.find(filter).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: invoices,
    count: invoices.length,
  });
});

/**
 * Create new invoice
 * @route POST /api/v2/invoices
 * @body {string} customerId - Required, the id of one of the user's customers (404 when there is none); the fields below are the copy stored on the invoice
 * @body {string} companyName - Required
 * @body {string} phoneNumber - Required
 * @body {string} dateOfService - Required, a real date as YYYY-MM-DD
 * @body {string} invoiceNumber - Required, unique among the user's invoices (trimmed, exact match)
 * @body {string} stateAddress - Required, a state in STATE_TAX_RATES
 * @body {Array} lineItems - [{ description, quantity, unitPriceCents }]; or send subtotalCents when there are none
 * @body {number} subtotalCents - Integer cents, used only when there are no lineItems
 * @returns {Object} Created invoice, with the server's lineTotalCents, subtotalCents, taxRate, taxCents, finalPriceCents
 */
const postInvoice = asyncHandler(async (req, res) => {
  // The shape of customerId was checked by the validator; the customer must also be this user's own (ADR-015)
  const customer = await CustomerModel.exists({ _id: req.body.customerId, ownerId: req.user.id });
  if (!customer) {
    throw new NotFoundError(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
  }

  // The server computes every figure (ADR-004, ADR-012); figures the client sent are not used
  const taxRate = STATE_TAX_RATES[req.body.stateAddress];
  const totals = computeInvoiceTotals({
    lineItems: req.body.lineItems,
    subtotalCents: req.body.subtotalCents,
    taxRate,
  });

  const invoice = await InvoiceModel.create({ ...req.body, ...totals, taxRate, ownerId: req.user.id });

  res.status(201).json({
    success: true,
    message: RESPONSE_MESSAGES.INVOICE_CREATED,
    data: invoice,
  });
});

/**
 * Delete invoice
 * @route DELETE /api/v2/invoices/:id
 * @param {string} id - Invoice ID
 * @returns {Object} Deleted invoice
 */
const delInvoice = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const invoice = await InvoiceModel.findOneAndDelete({ _id: id, ownerId: req.user.id });

  if (!invoice) {
    throw new NotFoundError(RESPONSE_MESSAGES.INVOICE_NOT_FOUND);
  }

  res.status(200).json({
    success: true,
    message: RESPONSE_MESSAGES.INVOICE_DELETED,
    data: invoice,
  });
});

module.exports = { getInvoice, postInvoice, delInvoice };
